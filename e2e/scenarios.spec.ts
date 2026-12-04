// The full scenarios of BRIEF.md 11.3, at phone and desktop sizes (see playwright.config.ts projects).
// Figures that the approved deviations changed use the approved values (product.md: 7, 11, 17).
import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  building, centroidLonLat, expectClean, headlineText, lots, lotUrl, mToLonlat, open, r6, routeLocal, stampText, vertexMean, lonlatToM,
  type Pt,
} from './helpers';

const STAMP = { red: 'Risk on site', green: 'No risk on the sheets', gray: 'Outside the read area' };
const startHeading = (page: Page) => page.getByRole('heading', { name: /What was under your lot\?/i });
const chip = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true });
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('examples', () => {
  test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

  test('3042 St Claude Ave: risk on site, 1951, dry cleaner with solvent tank, sheet ends on 1951', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    await expect(page.locator('#card .stamp')).toContainText('1951');
    expect((await headlineText(page)).toLowerCase()).toBe('in 1951 there was a dry cleaner with solvent tank here');
    await expect(page.locator('#card .risk-card.on-site .hl').first()).toContainText("DRY CLEAN'G");
    await expect(page.locator('.tick.active')).toHaveAttribute('data-year', '1951');
    expectClean(local);
  });

  test('3201 St Claude Ave: risk on site, 1951, gas station, label starting FILLG. STA.', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/');
    await chip(page, '3201 St Claude Ave · gas station').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    expect((await headlineText(page)).toLowerCase()).toBe('in 1951 there was a gas station here');
    await expect(page.locator('#card .risk-card.on-site .hl').first()).toContainText(/^FILLG\. STA\./);
    expectClean(local);
  });

  test('2381 St Claude Ave: no risk on the sheets, St. Roch Market block c04n, Today row St Roch Market', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/');
    await chip(page, '2381 St Claude Ave · St. Roch Market').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.green);
    await expect(page.locator('#card .place')).toContainText(lots('new-orleans').blocks.c04n.replace(/ \(.*$/, ''));
    await expect(page.locator('#card .rec-row.today')).toContainText('St Roch Market');
    expectClean(local);
  });

  test('the point lon -90.048338, lat 29.968885: risk on site, 1951, a gas station as a point', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, lotUrl('new-orleans', -90.048338, 29.968885));
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    expect((await headlineText(page)).toLowerCase()).toBe('in 1951 there was a gas station here');
    await expect(page.locator('#card .rec-row[data-year="1951"] .rec-text')).toHaveText('Empty lot · Gas station on site («CONC. F.»)');
    expectClean(local);
  });

  test('Williams examples: 101 N 1st St gas station and Bill Williams Ave dry cleaner', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/?city=williams');
    await chip(page, '101 N 1st St · gas station').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    expect((await headlineText(page)).toLowerCase()).toBe('in 1948 there was a gas station here');
    // the example chips live on the start card: go home first
    await page.getByRole('link', { name: /Underlot, start/ }).click();
    await chip(page, 'Bill Williams Ave (Route 66) · dry cleaner').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    expect((await headlineText(page)).toLowerCase()).toBe('in 1948 there was a dry cleaner with solvent tank here');
    expectClean(local);
  });
});

test.describe('outside the blocks, searches and navigation', () => {
  test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

  test('a point outside the blocks: outside the read area, with the located Library sheets', async ({ page }) => {
    const local = await routeLocal(page);
    const l = lots('new-orleans');
    const cov = JSON.parse(fs.readFileSync('data/new-orleans/coverage.json', 'utf8'));
    const verts: Pt[] = Object.values<any>(l.sheets).flatMap((s) => s.block_m as Pt[]);
    const inPoly = (poly: [number, number][], x: number, y: number) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    };
    const center = cities0Center();
    let found: Pt | null = null;
    for (let r = 300; r <= 1200 && !found; r += 100) {
      for (let a = 0; a < 360 && !found; a += 30) {
        const lon = center[0] + (r * Math.cos((a * Math.PI) / 180)) / (Math.cos((center[1] * Math.PI) / 180) * 111320);
        const lat = center[1] + (r * Math.sin((a * Math.PI) / 180)) / 110574;
        const [x, y] = lonlatToM('new-orleans', lon, lat);
        const far = verts.every((v) => Math.hypot(v[0] - x, v[1] - y) > 200);
        if (far && cov.sheets.some((s: any) => inPoly(s.outline, lon, lat))) found = [r6(lon), r6(lat)];
      }
    }
    expect(found, 'a point outside the blocks and inside a located sheet').not.toBeNull();
    await open(page, lotUrl('new-orleans', found![0], found![1]));
    await expect(page.locator('#card .stamp')).toContainText(STAMP.gray);
    await expect(page.locator('#card .headline')).toHaveText(/Outside the read area/i);
    await expect(page.getByRole('heading', { name: 'Library sheets for this point' })).toBeVisible();
    await expect(page.locator('#card ol.library a').first()).toHaveAttribute('href', /loc\.gov/);
    expectClean(local);
  });

  test('search "zzqxq" shows the not-found message and leaves the previous card intact', async ({ page }) => {
    const local = await routeLocal(page);
    local.answer(() => []);
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    const before = await page.locator('#card .lot-card').innerHTML();
    const url = page.url();
    await page.getByLabel('Search address').fill('zzqxq');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#search-status')).toHaveText("Couldn't find «zzqxq». Try number and street, or tap the map. (The card is still for the previous spot.)");
    expect(await page.locator('#card .lot-card').innerHTML()).toBe(before);
    expect(page.url()).toBe(url);
    expect(local.nominatim).toHaveLength(1);
    expect(local.nominatim[0]).toContain('format=jsonv2');
    expect(local.nominatim[0]).toContain('limit=1');
    expect(local.nominatim[0]).toContain('viewbox=');
    expectClean(local);
  });

  test('a failed search says so and keeps the card', async ({ page }) => {
    const local = await routeLocal(page);
    local.answer(() => 'fail');
    await open(page, '/');
    await expect(startHeading(page)).toBeVisible();
    await page.getByLabel('Search address').fill('3042 St Claude Ave');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#search-status')).toHaveText("The search didn't respond; tap the map directly.");
    await expect(startHeading(page)).toBeVisible();
    expectClean(local);
  });

  test('two searches in a row: the box, the URL and the card show the second', async ({ page }) => {
    const local = await routeLocal(page);
    const roadway = (id: string) => {
      const [lon, lat] = centroidLonLat('new-orleans', id);
      return [lon - 0.00012, lat] as Pt;
    };
    local.answer((q) => {
      // the first reply arrives late, the second at once
      if (q.startsWith('3042')) { const [lo, la] = roadway('c11s-1951-24'); return { delayMs: 1500, rows: [{ lon: String(lo), lat: String(la), display_name: `${q}, Marigny, New Orleans` }] }; }
      const [lo, la] = roadway('c14n-1951-51');
      return [{ lon: String(lo), lat: String(la), display_name: `${q}, Marigny, New Orleans` }];
    });
    await open(page, '/');
    await expect(startHeading(page)).toBeVisible();
    const box = page.getByLabel('Search address');
    await box.fill('3042 St Claude Ave');
    await page.getByRole('button', { name: 'Check' }).click();
    await box.fill('3201 St Claude Ave');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#card .stamp')).toBeVisible();
    // let the first, late reply arrive: it must be dropped
    await page.waitForResponse(() => true, { timeout: 100 }).catch(() => {});
    await expect.poll(() => local.nominatim.length).toBe(2);
    await expect(box).toHaveValue('3201 St Claude Ave');
    const [lon] = centroidLonLat('new-orleans', 'c14n-1951-51');
    await expect.poll(() => new URL(page.url()).searchParams.get('address')).toBe('3201 St Claude Ave');
    await expect(page.locator('#card .risk-card .hl').first()).toContainText(/FILLG\. STA\./);
    await expect.poll(async () => { await new Promise((r) => setTimeout(r, 1800)); return new URL(page.url()).searchParams.get('address'); }).toBe('3201 St Claude Ave');
    await expect(box).toHaveValue('3201 St Claude Ave');
    void lon;
    expectClean(local);
  });

  test('3D view, then Back: the map returns', async ({ page }) => {
    const local = await routeLocal(page);
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    await expect(page.locator('#card .stamp')).toBeVisible();
    await page.locator('.tab[data-view="3d"]').click();
    await expect(page).toHaveURL(/#3d$/);
    await expect(page.locator('#view-3d')).toBeVisible();
    await expect(page.frameLocator('iframe[title="The block in 3D"]').locator('canvas').first()).toBeVisible({ timeout: 60_000 });
    await page.goBack();
    await expect(page.locator('#view-map')).toBeVisible();
    await expect(page.locator('#view-3d')).toBeHidden();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    expectClean(local);
  });
});

test.describe('the reveal', () => {
  test('the sheets go oldest to newest, then a tap on the record shows the verdict at once', async ({ page }) => {
    const local = await routeLocal(page);
    await page.clock.install();
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    await expect(page.locator('#card')).toHaveAttribute('data-reveal', 'running');
    await expect(page.locator('#card .verdict-parts')).toBeHidden();
    // drive the fake clock until the counter shows
    const seen: string[] = [];
    await expect.poll(async () => {
      await page.clock.runFor(250);
      const c = await page.locator('.reveal-counter').evaluate((e: HTMLElement) => (e.hidden ? '' : (e.querySelector('b')!.textContent ?? '')));
      if (c && seen[seen.length - 1] !== c) seen.push(c);
      return c;
    }, { timeout: 30_000 }).not.toBe('');
    // tap the 1908 row of the record
    await page.locator('#card .rec-row[data-year="1908"]').click();
    await expect(page.locator('#card')).toHaveAttribute('data-reveal', 'done');
    await expect(page.locator('#card .verdict-parts')).toBeVisible();
    await expect(page.locator('.reveal-counter')).toBeHidden();
    await expect(page.locator('#card .stamp')).toContainText(STAMP.red);
    await expect(page.locator('.tick.active')).toHaveAttribute('data-year', '1908');
    expect(seen.length).toBeGreaterThan(0);
    expectClean(local);
  });

  test('left alone, the reveal plays the years in order and ends on 1951 with the verdict', async ({ page }) => {
    const local = await routeLocal(page);
    await page.clock.install();
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    const seen: string[] = [];
    await expect.poll(async () => {
      await page.clock.runFor(300);
      const c = await page.locator('.reveal-counter').evaluate((e: HTMLElement) => (e.hidden ? '' : (e.querySelector('b')!.textContent ?? '')));
      if (c && seen[seen.length - 1] !== c) seen.push(c);
      return page.locator('#card').getAttribute('data-reveal');
    }, { timeout: 60_000 }).toBe('done');
    expect(seen, 'years shown, oldest to newest').toEqual([...seen].sort());
    expect(seen[seen.length - 1]).toBe('1951');
    await expect(page.locator('.tick.active')).toHaveAttribute('data-year', '1951');
    await expect(page.locator('#card .stamp')).toBeVisible();
    expectClean(local);
  });

  test('a new search during the reveal ends it at once and shows the latest result', async ({ page }) => {
    const local = await routeLocal(page);
    local.answer((q) => { const [lon, lat] = centroidLonLat('new-orleans', 'c14n-1951-51'); return [{ lon: String(lon), lat: String(lat), display_name: `${q}, New Orleans` }]; });
    await page.clock.install();
    await open(page, '/');
    await chip(page, '3042 St Claude Ave · dry cleaner').click();
    await expect(page.locator('#card')).toHaveAttribute('data-reveal', 'running');
    await page.getByLabel('Search address').fill('3201 St Claude Ave');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect.poll(async () => { await page.clock.runFor(300); return new URL(page.url()).searchParams.get('address'); }).toBe('3201 St Claude Ave');
    await expect.poll(async () => { await page.clock.runFor(300); return page.locator('#card').getAttribute('data-reveal'); }, { timeout: 60_000 }).toBe('done');
    await expect(page.getByLabel('Search address')).toHaveValue('3201 St Claude Ave');
    await expect(page.locator('#card .risk-card .hl').first()).toContainText(/FILLG\. STA\./);
    expectClean(local);
  });
});

test.describe('fit, dark mode and the data figures', () => {
  test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

  test('map, card, report and About fit the screen width', async ({ page }) => {
    const local = await routeLocal(page);
    const [lon, lat] = centroidLonLat('new-orleans', 'c11s-1951-24');
    await open(page, lotUrl('new-orleans', lon, lat, '3042 St Claude Ave'));
    await expect(page.locator('#card .stamp')).toBeVisible();
    expect(await fits(page), 'map and card').toBe(true);
    await page.locator('.tab[data-view="report"]').click();
    const frame = page.frameLocator('iframe[title="Printable report"]');
    await expect(frame.locator('h1.headline')).toBeVisible();
    expect(await frame.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'report').toBe(true);
    await page.locator('.tab[data-view="about"]').click();
    await expect(page.getByRole('heading', { name: /A lot's use history/i })).toBeVisible();
    expect(await fits(page), 'About').toBe(true);
    expectClean(local);
  });

  test('dark mode follows the system and the report stays light', async ({ page }) => {
    const local = await routeLocal(page);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await open(page, '/?city=new-orleans');
    await expect(startHeading(page)).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(15, 18, 20)');
    const [lon, lat] = centroidLonLat('new-orleans', 'c11s-1951-24');
    await open(page, `/report.html?embed=1&city=new-orleans&lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}`);
    await expect(page.locator('h1.headline')).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(232, 235, 237)');
    expectClean(local);
  });

  test('New Orleans data figures', async () => {
    const l = lots('new-orleans');
    // approved deviation 19: the corridor goes on to France St with 16 blocks of 1951
    expect(Object.keys(l.blocks)).toHaveLength(43);
    expect(Object.keys(l.sheets)).toHaveLength(120);
    expect(l.buildings.length).toBeGreaterThanOrEqual(8500 * 0.97);
    expect(l.buildings.length).toBeLessThanOrEqual(8500 * 1.03);
    // approved deviations 11 and 19: 26 risk uses in the delivered blocks and 12 in the added ones, about half as points
    const risks = l.buildings.filter((b: any) => b.risk).length + l.risk_points.length;
    expect(risks).toBe(38);
    expect(l.risk_points.length / risks).toBeGreaterThan(0.35);
    expect(l.risk_points.length / risks).toBeLessThan(0.65);
    const sheets = Object.values<any>(l.precision.sheets);
    // readings with an outline: the brief's figure (about 89%) is measured on the 104 delivered sheets; the readings of
    // the added blocks also cover house numbers and the far side of the streets
    const added = new Set(JSON.parse(fs.readFileSync('data/new-orleans/extension/city.json', 'utf8')).cases.map((c: any) => `${c.block}_${c.year}`));
    const delivered = Object.entries<any>(l.precision.sheets).filter(([k]) => !added.has(k)).map(([, v]) => v);
    expect(delivered).toHaveLength(104);
    const withOutline = delivered.reduce((s, x) => s + x.readings.with_outline, 0);
    const used = delivered.reduce((s, x) => s + x.readings.used, 0);
    expect(withOutline / used).toBeGreaterThan(0.88);
    const errs = sheets.map((s) => s.location_error_m).filter((v) => v != null).sort((a: number, b: number) => a - b);
    expect(errs[Math.floor(errs.length / 2)]).toBeGreaterThan(1.0);
    expect(errs[Math.floor(errs.length / 2)]).toBeLessThan(1.2);
    const v = JSON.parse(fs.readFileSync('data/new-orleans/verification.json', 'utf8'));
    expect(v.confirmed).toBe(26);
    expect(v.risks).toHaveLength(26);
  });

  test('Williams data figures', async () => {
    const l = lots('williams');
    expect(Object.keys(l.blocks)).toHaveLength(2);
    expect(Object.keys(l.sheets)).toHaveLength(7);
    expect(l.buildings.length).toBeGreaterThanOrEqual(140 * 0.97);
    expect(l.buildings.length).toBeLessThanOrEqual(140 * 1.03);
    expect(l.buildings.filter((b: any) => b.risk).length + l.risk_points.length).toBe(8);
  });
});

function cities0Center(): Pt {
  const c = JSON.parse(fs.readFileSync('data/cities.json', 'utf8')).find((x: any) => x.id === 'new-orleans');
  return c.center as Pt;
}
void building; void mToLonlat; void stampText; void vertexMean;
