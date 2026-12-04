// Property sequences (BRIEF.md 11.1, Properties 6 to 9 and 4). fast-check drives random action sequences through the UI
// and checks the invariants after each action. The seed is printed by fast-check when a sequence fails; replay it with
// UNDERLOT_SEEDS=<seed> npx playwright test tests/property.spec.ts
import fc from 'fast-check';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { centroidLonLat, expectClean, mToLonlat, offsetLonLat, open, routeLocal, building, lots, vertexMean, type Pt } from '../e2e/helpers';

type View = 'map' | '3d' | 'report' | 'about';
type Action =
  | { k: 'search'; q: number }
  | { k: 'click'; dx: number; dy: number }
  | { k: 'zoomOut' }
  | { k: 'year'; i: number }
  | { k: 'view'; v: View }
  | { k: 'back' }
  | { k: 'forward' }
  | { k: 'reload' };

const SEARCHES = ['3042 St Claude Ave', '3201 St Claude Ave', '2381 St Claude Ave', 'zzqxq'];
const STAMPS: Record<string, string> = { red: 'Risk on site', amber: 'Risk nearby', green: 'No risk on the sheets', gray: 'Outside the read area' };
const HASH: Record<View, string> = { map: '', '3d': '#3d', report: '#report', about: '#about' };

const actionArb: fc.Arbitrary<Action> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ k: fc.constant('search' as const), q: fc.integer({ min: 0, max: SEARCHES.length - 1 }) }) },
  { weight: 4, arbitrary: fc.record({ k: fc.constant('click' as const), dx: fc.integer({ min: -140, max: 140 }), dy: fc.integer({ min: -220, max: 220 }) }) },
  { weight: 1, arbitrary: fc.constant({ k: 'zoomOut' } as Action) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('year' as const), i: fc.integer({ min: 0, max: 5 }) }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant('view' as const), v: fc.constantFrom<View>('map', '3d', 'report', 'about') }) },
  { weight: 2, arbitrary: fc.constant({ k: 'back' } as Action) },
  { weight: 1, arbitrary: fc.constant({ k: 'forward' } as Action) },
  { weight: 1, arbitrary: fc.constant({ k: 'reload' } as Action) },
);

interface Entry { hash: string; lon: string | null; lat: string | null }
const seeds = (process.env.UNDERLOT_SEEDS ?? '20261203,7,424242').split(',').map((s) => parseInt(s, 10));

function answers(local: Awaited<ReturnType<typeof routeLocal>>) {
  const roadway = (id: string): Pt => {
    const [lon, lat] = centroidLonLat('new-orleans', id);
    return offsetLonLat('new-orleans', lon, lat, 14, 270);
  };
  local.answer((q) => {
    if (q.startsWith('3042')) { const [lo, la] = roadway('c11s-1951-24'); return [{ lon: String(lo), lat: String(la), display_name: `${q}, Marigny, New Orleans, Louisiana` }]; }
    if (q.startsWith('3201')) { const [lo, la] = roadway('c14n-1951-51'); return [{ lon: String(lo), lat: String(la), display_name: `${q}, Marigny, New Orleans, Louisiana` }]; }
    if (q.startsWith('2381')) return [{ lon: '-90.052174', lat: '29.969421', display_name: `${q}, St. Roch, New Orleans, Louisiana` }];
    return [];
  });
}

async function observe(page: Page) {
  return page.evaluate(() => {
    const q = new URLSearchParams(location.search);
    const views = [...document.querySelectorAll<HTMLElement>('main.views > .view')].filter((v) => !v.hidden).map((v) => v.id);
    return {
      hash: location.hash, lon: q.get('lon'), lat: q.get('lat'), histLen: history.length, views, bodyView: document.body.dataset.view ?? '',
      chip: (document.querySelector('.lot-chip') as HTMLElement | null)?.hidden === false ? (document.querySelector('.chip-text')?.textContent ?? '') : null,
      verdict: (document.querySelector('#card .lot-card') as HTMLElement | null)?.dataset.verdict ?? null,
      stamp: document.querySelector('#card .stamp span:nth-child(2)')?.textContent ?? null,
      headline: document.querySelector('#card .headline')?.textContent ?? null,
      lotCard: !!document.querySelector('#card .lot-card'),
      reportDisabled: (document.querySelector('.tab[data-view="report"]') as HTMLButtonElement).disabled,
    };
  });
}

/** Properties 4 and 6: one view visible, the hash names it, the query holds the lot, the chip and stamp agree. */
async function checkInvariants(page: Page, label: string) {
  await expect.poll(async () => {
    const o = await observe(page);
    const want = { '': 'view-map', '#3d': 'view-3d', '#report': 'view-report', '#about': 'view-about' }[o.hash] ?? 'view-map';
    const lotShown = o.lotCard;
    const problems: string[] = [];
    if (o.views.length !== 1) problems.push(`views visible: ${o.views.join(',') || 'none'}`);
    // Report without a lot falls back to Map: it must never be the visible view without a lot.
    if (o.views[0] !== want && !(o.hash === '#report' && o.lon == null && o.views[0] === 'view-map')) problems.push(`hash ${o.hash || '(none)'} but view ${o.views[0]}`);
    if (lotShown && (o.lon == null || o.lat == null)) problems.push('a lot card is shown but the query holds no lot');
    if (!lotShown && o.lon != null && o.chip == null && o.views[0] === 'view-map') problems.push('the query holds a lot but no card or chip shows it');
    if (o.verdict) {
      const stamp = STAMPS[o.verdict];
      if (o.stamp !== stamp) problems.push(`stamp «${o.stamp}» but verdict ${o.verdict}`);
      if (o.chip != null && !o.chip.endsWith(' · ' + stamp)) problems.push(`chip «${o.chip}» vs stamp «${stamp}»`);
      if (o.verdict === 'red' && !/^In \d{4} there was an? /.test(o.headline ?? '')) problems.push(`red headline «${o.headline}»`);
      if (o.verdict === 'amber' && !/^\d+ m away there was an? /.test(o.headline ?? '')) problems.push(`amber headline «${o.headline}»`);
      if (o.verdict === 'green' && !/^(Sheets from \d{4} to \d{4} show no risks nearby|No read sheets for this point)$/.test(o.headline ?? '')) problems.push(`green headline «${o.headline}»`);
    }
    return problems.join('; ');
  }, { message: label, timeout: 10_000 }).toBe('');
}

async function run(browser: Browser, actions: Action[]) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce', hasTouch: false });
  const page = await ctx.newPage();
  const local = await routeLocal(page);
  answers(local);
  // These sequences check the shell (views, URL, history, verdict). The embedded 3D viewer renders WebGL in software
  // here and takes seconds per frame, so it is replaced by a light page; the viewer has its own tests.
  await page.route(/\/viewer\.html/, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>3D</title><main>3D view</main>' }));
  await open(page, '/?city=new-orleans');
  await expect(page.getByRole('heading', { name: /What was under your lot\?/i })).toBeVisible();
  const first = await observe(page);
  const entries: Entry[] = [{ hash: first.hash, lon: first.lon, lat: first.lat }];
  let idx = 0;
  const trail: string[] = [];
  try {
    for (const a of actions) {
      trail.push(JSON.stringify(a));
      if (process.env.UNDERLOT_TRACE) console.log(`${new Date().toISOString().slice(11, 19)} ${trail.join(' ')}`);
      const before = await observe(page);
      let navigation: 'push' | 'replace' | 'back' | 'forward' | 'none' = 'replace';
      switch (a.k) {
        case 'search': {
          // The search box lives in the Map view; a person can only search from there.
          if (before.views[0] !== 'view-map') { navigation = 'none'; break; }
          await page.getByLabel('Search address').fill(SEARCHES[a.q]);
          await page.getByRole('button', { name: 'Check' }).click();
          await expect(page.locator('#search-status')).not.toHaveText('Searching…');
          if (SEARCHES[a.q] === 'zzqxq') await expect(page.locator('#search-status')).toContainText("Couldn't find");
          else await expect(page.locator('#search-status')).not.toHaveText('');
          break;
        }
        case 'click': {
          if (before.views[0] !== 'view-map') { navigation = 'none'; break; }
          await page.locator('#map').scrollIntoViewIfNeeded();
          const box = (await page.locator('#map').boundingBox())!;
          const x = box.x + box.width / 2 + a.dx;
          const y = box.y + box.height / 2 + Math.max(-box.height / 2 + 30, Math.min(a.dy, box.height / 2 - 90));
          // The year ruler, the zoom buttons and the markers sit over the map: a click there is not a map click.
          const onMap = await page.evaluate(([px, py]) => {
            const el = document.elementFromPoint(px, py);
            return !!el && !!el.closest('#map') && !el.closest('.leaflet-control, .leaflet-marker-icon, .ruler, .reveal-counter');
          }, [x, y]);
          if (!onMap) { navigation = 'none'; break; }
          await page.mouse.click(x, y);
          await expect(page.locator('#card .lot-card')).toBeVisible();
          break;
        }
        case 'zoomOut':
          if (before.views[0] !== 'view-map') { navigation = 'none'; break; }
          await page.locator('.leaflet-control-zoom-out').click();
          navigation = 'none';
          break;
        case 'year': {
          if (before.views[0] !== 'view-map') { navigation = 'none'; break; }
          const ticks = page.locator('.tick');
          const n = await ticks.count();
          await ticks.nth(a.i % n).click();
          navigation = 'none';
          break;
        }
        case 'view': {
          if (a.v === 'report' && before.reportDisabled) { navigation = 'none'; break; }
          if (HASH[a.v] === before.hash) { navigation = 'none'; break; }
          await page.locator(`.tab[data-view="${a.v}"]`).click();
          navigation = 'push';
          break;
        }
        case 'back':
          if (idx === 0) { navigation = 'none'; break; }
          await page.goBack({ waitUntil: 'domcontentloaded' });
          navigation = 'back';
          break;
        case 'forward':
          if (idx >= entries.length - 1) { navigation = 'none'; break; }
          await page.goForward({ waitUntil: 'domcontentloaded' });
          navigation = 'forward';
          break;
        case 'reload':
          await page.reload({ waitUntil: 'domcontentloaded' });
          await expect(page.locator('main.views')).toBeVisible();
          navigation = 'replace';
          break;
      }
      await checkInvariants(page, `after ${a.k}`);
      const after = await observe(page);
      const ent: Entry = { hash: after.hash, lon: after.lon, lat: after.lat };
      if (navigation === 'push' || (navigation === 'replace' && after.histLen === before.histLen + 1)) {
        entries.splice(idx + 1); entries.push(ent); idx++;
      } else if (navigation === 'back' || navigation === 'forward') {
        idx += navigation === 'back' ? -1 : 1;
        // Property 7: Back and Forward show the view and the lot of that history entry
        expect(ent, `${navigation} restores entry ${idx} (${trail.join(' ')})`).toEqual(entries[idx]);
      } else if (navigation === 'replace') {
        entries[idx] = ent;
      }
    }
    expectClean(local);
  } catch (e) {
    (e as Error).message += `\nactions: ${trail.join(' ')}`;
    throw e;
  } finally {
    await ctx.close();
  }
}

for (const seed of seeds) {
  test(`random action sequences keep one view, the URL, Back and the verdict in step (seed ${seed})`, async ({ browser }) => {
    test.setTimeout(10 * 60_000);
    await fc.assert(
      fc.asyncProperty(fc.array(actionArb, { minLength: 3, maxLength: 8 }), async (actions) => { await run(browser, actions); }),
      { seed, numRuns: 3, verbose: 1 },
    );
  });
}

// keep helpers referenced for type-checking of unused imports
void building; void lots; void vertexMean; void mToLonlat;
