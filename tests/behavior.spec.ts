// The fast set (BRIEF.md 11.1) at 375 x 812. Every test drives the pages like a person. Expected values come from the
// reference vectors of spec 02, the built data on disk and the texts of the brief, never from the app's own modules.
import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  building, centroidLonLat, expectClean, gotoLot, headlineText, lots, lotUrl, mToLonlat, offsetLonLat, open, r6, routeLocal,
  stampText, vertexMean,
  type Pt,
} from '../e2e/helpers';

const vectors: { label: string; entries: string[]; name?: string }[] = JSON.parse(fs.readFileSync('pipeline/tests/fixtures/key_vectors.json', 'utf8'));
const chainFor = (label: string) => vectors.find((v) => v.label === label)?.entries ?? null;

const card = (page: Page, id: string) => page.locator(`#card .risk-card[data-risk-id="${id}"]`);

// -------------------------------------------------------------------------------- 7.1 Property 1 and 2
// One risk of each type: new-orleans gas station, auto repair with painting, dry cleaner and foundry (machine shop).
const ONE_PER_TYPE: [string, string][] = [
  ['gas_station', 'c11s-1951-15'],
  ['auto_repair', 'c01n-1951-51'],
  ['dry_cleaner', 'c11s-1951-24'],
  ['foundry', 'c11s-1908-141'],
];

test.describe('decoding on screen (Property 1) and one risk name everywhere (Property 2)', () => {
  for (const [type, id] of ONE_PER_TYPE) {
    test(`${type}: ${id}`, async ({ page }) => {
      const local = await routeLocal(page);
      const b = building('new-orleans', id);
      expect(b.risk.type).toBe(type);
      const expectedChain = chainFor(b.label);
      expect(expectedChain, `reference vector for «${b.label}»`).not.toBeNull();
      const [lon, lat] = centroidLonLat('new-orleans', id);

      // The card
      await open(page, lotUrl('new-orleans', lon, lat, ''));
      const rc = card(page, id);
      await expect(rc).toBeVisible();
      await expect(rc.locator('.risk-name')).toContainText(b.risk.name);
      const chips = await rc.locator('.decode-row .chip').allInnerTexts();
      expect(chips, 'chain in label order, each entry once').toEqual(expectedChain);
      expect(new Set(chips).size).toBe(chips.length);
      await expect(rc.locator('.hl')).toHaveText(b.risk.label);

      // The report
      await open(page, `/report.html?embed=1&city=new-orleans&lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}`);
      const finding = page.locator('article.finding', { hasText: b.risk.name }).first();
      await expect(finding).toBeVisible();
      const reportChips = await finding.locator('.decode-row .chip').allInnerTexts();
      expect(reportChips).toEqual(expectedChain);

      // The 3D panel
      await open(page, `/viewer.html?embed=1&city=new-orleans&id=${id}&lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}`);
      await expect(page.locator('article.v-risk h4.v-risk-title', { hasText: b.risk.name }).first()).toBeVisible({ timeout: 60_000 });
      expectClean(local);
    });
  }

  test('a label that matches no key entry shows its detail and no chain (CONC. F. point)', async ({ page }) => {
    const local = await routeLocal(page);
    const p = lots('new-orleans').risk_points.find((x: any) => x.label === 'CONC. F.');
    const [lon, lat] = mToLonlat('new-orleans', p.point_m);
    await open(page, lotUrl('new-orleans', lon, lat));
    const rc = card(page, p.id);
    await expect(rc).toBeVisible();
    await expect(rc.locator('.hl')).toHaveText('CONC. F.');
    await expect(rc.locator('.detail')).toHaveText(p.risk.detail);
    await expect(rc.locator('.decode')).toHaveCount(0);
    expectClean(local);
  });
});

// -------------------------------------------------------------------------------- 7.2 Property 4
// BRIEF.md 11.3: the St. Roch Market example reads "No risk on the sheets"; the others read "Risk on site".
const EXAMPLES: { city: 'new-orleans' | 'williams'; chip: string; name: string; red: boolean }[] = [
  { city: 'new-orleans', chip: '3042 St Claude Ave · dry cleaner', name: 'dry cleaner with solvent tank', red: true },
  { city: 'new-orleans', chip: '3201 St Claude Ave · gas station', name: 'gas station', red: true },
  { city: 'new-orleans', chip: '2381 St Claude Ave · St. Roch Market', name: '', red: false },
  { city: 'williams', chip: '101 N 1st St · gas station', name: 'gas station', red: true },
  { city: 'williams', chip: 'Bill Williams Ave (Route 66) · dry cleaner', name: 'dry cleaner with solvent tank', red: true },
];

test.describe('the verdict agrees with the record (Property 4)', () => {
  for (const ex of EXAMPLES) {
    test(`${ex.chip}`, async ({ page }) => {
      const local = await routeLocal(page);
      await open(page, `/?city=${ex.city}`);
      await page.getByRole('button', { name: ex.chip, exact: true }).click();
      await expect(page.locator('#card .stamp')).toBeVisible();
      const stamp = (await stampText(page)).replace(/\s+/g, ' ').toLowerCase();
      const headline = await headlineText(page);
      // the stamp reads "Risk on site" exactly when the record lists a risk on the lot
      const boldRows = await page.locator('#card .rec-row.bold').count();
      expect(stamp.includes('risk on site')).toBe(boldRows > 0);
      if (ex.red) {
        expect(stamp).toContain('risk on site');
        expect(headline.toLowerCase()).toMatch(/^in \d{4} there was an? .+ here$/);
        if (ex.name) expect(headline.toLowerCase()).toContain(ex.name);
        await expect(page.locator('.lot-chip')).toContainText('Risk on site');
      } else {
        expect(stamp).toContain('no risk on the sheets');
        expect(headline.toLowerCase()).toMatch(/^sheets from \d{4} to \d{4} show no risks nearby$/);
        await expect(page.locator('.lot-chip')).toContainText('No risk on the sheets');
      }
      // the report agrees
      await page.locator('.tab[data-view="report"]').click();
      const frame = page.frameLocator('iframe[title="Printable report"]');
      await expect(frame.locator('h1.headline')).toBeVisible();
      expect((await frame.locator('h1.headline').innerText()).toLowerCase()).toBe(headline.toLowerCase());
      expect((await frame.locator('.stamp').first().innerText()).replace(/\s+/g, ' ').toLowerCase()).toContain(stamp.replace(/ \d{4}.*$/, ''));
      expectClean(local);
    });
  }

  test('a lot far from every risk reads "No risk on the sheets" and its record has no bold row', async ({ page }) => {
    const local = await routeLocal(page);
    const [lon, lat] = centroidLonLat('new-orleans', 'c15s-1951-93');
    await open(page, lotUrl('new-orleans', lon, lat, ''));
    await expect(page.locator('#card .stamp')).toContainText('No risk on the sheets');
    expect(await page.locator('#card .rec-row.bold').count()).toBe(0);
    await expect(page.locator('#card .headline')).toContainText(/^Sheets from \d{4} to \d{4} show no risks nearby$/i);
    await expect(page.locator('#card')).toContainText('None on site or within 60 m.');
    await expect(page.locator('#card')).not.toContainText(/contaminated|\bclean\b|\bsafe\b/i);
    expectClean(local);
  });
});

// -------------------------------------------------------------------------------- 7.3 Property 3
test.describe('distance never strengthens the relation (Property 3)', () => {
  test('walking away from the dry cleaner, the relation goes on site, adjoining, nearby, in the area, none', async ({ page }) => {
    const local = await routeLocal(page);
    const id = 'c11s-1951-24';
    const [lon0, lat0] = centroidLonLat('new-orleans', id);
    await open(page, lotUrl('new-orleans', lon0, lat0));
    await expect(card(page, id)).toBeVisible();
    const rank: Record<string, number> = { 'on site': 4, adjoining: 3, nearby: 2, 'in the area': 1, none: 0 };
    const seen: string[] = [];
    let last = 5;
    for (let d = 0; d <= 200; d += 4) {
      const [lon, lat] = offsetLonLat('new-orleans', lon0, lat0, d, 90);
      await gotoLot(page, 'new-orleans', lon, lat);
      const tag = card(page, id).locator('.tag').first();
      const rel = (await card(page, id).count()) === 0 ? 'none' : ((await tag.textContent()) ?? '').split(' · ')[0].trim();
      expect(rank[rel], `relation «${rel}» at ${d} m`).toBeDefined();
      expect(rank[rel], `at ${d} m (${rel}) after ${seen[seen.length - 1]}`).toBeLessThanOrEqual(last);
      last = rank[rel];
      if (seen[seen.length - 1] !== rel) seen.push(rel);
    }
    expect(seen).toEqual(['on site', 'adjoining', 'nearby', 'in the area', 'none']);
    expectClean(local);
  });
});

// -------------------------------------------------------------------------------- 7.4 Property 5
/** A building of 1908 or later whose label writes exactly one house number, a number no other label writes. */
function numberedBuildings(city: string) {
  const all = lots(city).buildings.filter((b: any) => b.year >= 1908);
  const count = new Map<number, number>();
  const own = new Map<any, number[]>();
  for (const b of all) {
    const nums = [...String(b.label).matchAll(/(?<![\w-])(\d{3,5})(?![\w-])/g)].map((m) => parseInt(m[1], 10));
    own.set(b, nums);
    for (const n of new Set(nums)) count.set(n, (count.get(n) ?? 0) + 1);
  }
  return all
    .filter((b: any) => own.get(b)!.length === 1 && count.get(own.get(b)![0]) === 1 && !/-/.test(b.label))
    .map((b: any) => ({ b, n: own.get(b)![0], c: vertexMean(b.outline_m) as Pt }));
}

test.describe('house numbers keep their side of the street (Property 5)', () => {
  test('the same roadway point gives the even and the odd number their own side', async ({ page }) => {
    const local = await routeLocal(page);
    const cand = numberedBuildings('new-orleans');
    // an even and an odd building 30 to 70 m apart
    let pair: any = null;
    for (const a of cand) for (const b of cand) {
      if (a.n % 2 === 0 && b.n % 2 === 1 && a.b.block !== b.b.block) {
        const d = Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]);
        if (d > 25 && d < 70) { pair = { a, b }; break; }
      }
    }
    expect(pair, 'an even and an odd numbered building across a street in the data').not.toBeNull();
    const mid: Pt = [(pair.a.c[0] + pair.b.c[0]) / 2, (pair.a.c[1] + pair.b.c[1]) / 2];
    const [mlon, mlat] = mToLonlat('new-orleans', mid);
    local.answer((q) => [{ lon: String(mlon), lat: String(mlat), display_name: `${q}, Marigny, New Orleans, Louisiana` }]);
    await open(page, '/?city=new-orleans');
    await expect(page.getByRole('heading', { name: /What was under your lot\?/i })).toBeVisible();
    for (const side of [pair.a, pair.b, pair.a]) {
      await page.getByLabel('Search address').fill(`${side.n} St Claude Ave, New Orleans`);
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('#search-status'), `search for ${side.n}`).not.toHaveText(/^(Searching…)?$/);
      const want = mToLonlat('new-orleans', side.c);
      await expect.poll(() => page.evaluate(() => new URLSearchParams(location.search).get('lon')), { timeout: 20_000 }).toBe(r6(want[0]).toFixed(6));
      expect(new URL(page.url()).searchParams.get('lat')).toBe(r6(want[1]).toFixed(6));
      await expect(page.locator('#search-status')).toContainText(`placed by the number written on the ${side.b.year} sheet`);
    }
    expectClean(local);
  });
});

// -------------------------------------------------------------------------------- 7.5
test('the point example reads "Empty lot · Gas station on site («CONC. F.»)" in 1951', async ({ page }) => {
  const local = await routeLocal(page);
  await open(page, lotUrl('new-orleans', -90.048338, 29.968885));
  await expect(page.locator('#card .stamp')).toContainText('Risk on site');
  await expect(page.locator('#card .rec-row[data-year="1951"] .rec-text')).toHaveText('Empty lot · Gas station on site («CONC. F.»)');
  expectClean(local);
});

// -------------------------------------------------------------------------------- Stage B: 13.3, 13.4
test.describe('embedded views, About and verification', () => {
  test('the viewer and the report hide their header when embedded and show a way back when standalone', async ({ page }) => {
    const local = await routeLocal(page);
    const [lon, lat] = centroidLonLat('new-orleans', 'c11s-1951-24');
    const q = `city=new-orleans&lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}`;
    await open(page, `/report.html?embed=1&${q}`);
    await expect(page.getByText('Ready to hand to an environmental professional.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Back to the map/ })).toHaveCount(0);
    await open(page, `/report.html?${q}`);
    await expect(page.getByRole('link', { name: /Back to the map/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Print or save as PDF/ })).toBeVisible();
    await open(page, `/viewer.html?embed=1&${q}&id=c11s-1951-24`);
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('link', { name: /Back to the map/ })).toHaveCount(0);
    await open(page, `/viewer.html?${q}&id=c11s-1951-24`);
    await expect(page.getByRole('link', { name: /Back to the map/ })).toBeVisible({ timeout: 60_000 });
    expectClean(local);
  });

  for (const city of ['new-orleans', 'williams'] as const) {
    test(`About figures come from the data (${city})`, async ({ page }) => {
      const local = await routeLocal(page);
      const l = lots(city);
      const buildings = l.buildings.length.toLocaleString('en-US');
      const risks = l.buildings.filter((b: any) => b.risk).length + l.risk_points.length;
      const errs = Object.values<any>(l.precision.sheets).map((s) => s.location_error_m).filter((v) => v != null).sort((a: number, b: number) => a - b);
      const median = errs[Math.floor(errs.length / 2)].toFixed(2);
      await open(page, `/?city=${city}#about`);
      const about = page.locator('#view-about');
      await expect(about).toContainText(buildings);
      await expect(about).toContainText(`median of ${errs.length} sheets`);
      await expect(about).toContainText(`${median} m`);
      // "26/38 risks verified by a person" (New Orleans: the delivered blocks are verified, the added ones reviewed)
      // and "8/8 risks reviewed" (Williams)
      const ver = JSON.parse(fs.readFileSync(`data/${city}/verification.json`, 'utf8'));
      const shown = city === 'new-orleans' ? ver.confirmed : risks;
      await expect(about).toContainText(`${shown}/${risks}`);
      await expect(about).toContainText(city === 'new-orleans' ? 'risks verified by a person, after the model review' : 'risks reviewed');
      await expect(about).toContainText('Underlot recognizes 27 abbreviations.');
      const compared = JSON.parse(fs.readFileSync(`data/${city}/pipeline_check.json`, 'utf8')).totals.compared;
      if (compared > 0) await expect(about.getByText('Reader agreement').first()).toBeVisible();
      else await expect(about.getByText('Reader agreement')).toHaveCount(0);
      expectClean(local);
    });
  }

  test('a report link without a lot opens the map and the address names the map', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/?city=new-orleans#report');
    await expect(page.locator('#view-map')).toBeVisible();
    await expect(page.locator('#view-report')).toBeHidden();
    await expect.poll(() => new URL(page.url()).hash).toBe('');
    expectClean(local);
  });

  test('verification answers persist across a reload and download in the format of the assets file (Property 10)', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/verify.html?city=new-orleans');
    // A first visit starts from the 26 confirmations recorded for the city.
    await expect(page.getByText(/Risks confirmed: 26\/38/)).toBeVisible();
    await expect(page.getByText(/26 risk answers come from the review of/)).toBeVisible();
    await expect(page.getByRole('group', { name: /Legible\?/ }).first().getByRole('radio', { name: 'Yes' })).toBeChecked();
    // Change one answer: it persists across a reload.
    await page.getByRole('group', { name: /In place\?/ }).first().getByText('No', { exact: true }).click();
    await expect(page.getByText(/Risks confirmed: 25\/38/)).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Risks confirmed: 25\/38/)).toBeVisible();
    await expect(page.getByRole('group', { name: /In place\?/ }).first().getByRole('radio', { name: 'No' })).toBeChecked();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download results' }).click()]);
    expect(download.suggestedFilename()).toBe('verification.json');
    const out = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
    const asset = JSON.parse(fs.readFileSync('assets/new-orleans/verification.json', 'utf8'));
    for (const k of Object.keys(asset)) expect(Object.keys(out), `key ${k}`).toContain(k);
    expect(out.seed).toBe(JSON.parse(fs.readFileSync('data/new-orleans/verification/sample.json', 'utf8')).seed);
    expect(out.confirmed).toBe(25);
    expect(out.risks).toHaveLength(26);
    expect(out.risks[0]).toMatchObject({ legible: true, in_place: false });
    for (const k of Object.keys(asset.risks[0])) expect(Object.keys(out.risks[0])).toContain(k);
    expectClean(local);
  });
});
