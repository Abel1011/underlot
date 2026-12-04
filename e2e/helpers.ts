// Helpers for the browser tests. Every request stays local: tiles get one blank PNG, Nominatim is answered by the
// test, and any other request outside the origin fails the test. Places come from the built data on disk.
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page, type Route } from '@playwright/test';

const ROOT = process.cwd();
const BLANK_TILE = fs.readFileSync(path.join(ROOT, 'e2e', 'fixtures', 'blank-tile.png'));

export type Pt = [number, number];

// ---------------------------------------------------------------- data on disk
const lotsCache = new Map<string, any>();
export function lots(city: string): any {
  let l = lotsCache.get(city);
  if (!l) {
    l = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', city, 'lots.json'), 'utf8'));
    lotsCache.set(city, l);
  }
  return l;
}
export const cities = (): any[] => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'cities.json'), 'utf8'));

export function mToLonlat(city: string, [x, y]: Pt): Pt {
  const o = lots(city).local_origin;
  return [o.lon + x / (Math.cos((o.lat * Math.PI) / 180) * 111320), o.lat + y / 110574];
}
export function lonlatToM(city: string, lon: number, lat: number): Pt {
  const o = lots(city).local_origin;
  return [(lon - o.lon) * Math.cos((o.lat * Math.PI) / 180) * 111320, (lat - o.lat) * 110574];
}
export const vertexMean = (ring: Pt[]): Pt => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
export const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function building(city: string, id: string): any {
  const b = lots(city).buildings.find((x: any) => x.id === id);
  if (!b) throw new Error(`building ${id} not found`);
  return b;
}
/** lon, lat of the mean of the outline vertices of a building (how the examples open). */
export function centroidLonLat(city: string, id: string): Pt {
  const [lon, lat] = mToLonlat(city, vertexMean(building(city, id).outline_m));
  return [r6(lon), r6(lat)];
}
/** A point `meters` from [lon, lat] along a direction in degrees (0 = east, 90 = north). */
export function offsetLonLat(city: string, lon: number, lat: number, meters: number, deg: number): Pt {
  const [x, y] = lonlatToM(city, lon, lat);
  const a = (deg * Math.PI) / 180;
  const [lo, la] = mToLonlat(city, [x + meters * Math.cos(a), y + meters * Math.sin(a)]);
  return [r6(lo), r6(la)];
}

// ---------------------------------------------------------------- routing and console
export interface NominatimReply { lat: string; lon: string; display_name: string }
export interface Local {
  /** every request that went to Nominatim */
  nominatim: string[];
  errors: string[];
  external: string[];
  /** answer the next Nominatim requests with this function (query -> rows, or 'fail') */
  answer: (fn: (q: string, url: URL) => NominatimReply[] | 'fail' | { delayMs: number; rows: NominatimReply[] }) => void;
}

export async function routeLocal(page: Page): Promise<Local> {
  const local: Local = { nominatim: [], errors: [], external: [], answer: () => {} };
  let fn: Parameters<Local['answer']>[0] = () => [];
  local.answer = (f) => { fn = f; };
  // The site under test: the local preview, or the deployed copy named by E2E_BASE_URL.
  const origin = process.env.E2E_BASE_URL ? new URL(process.env.E2E_BASE_URL).origin : `http://localhost:${process.env.UNDERLOT_TEST_PORT ?? 4391}`;

  await page.route('**/*', async (route: Route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.hostname.endsWith('tile.openstreetmap.org')) return route.fulfill({ contentType: 'image/png', body: BLANK_TILE });
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const q = url.searchParams.get('q') ?? '';
      local.nominatim.push(url.toString());
      const r = fn(q, url);
      if (r === 'fail') return route.abort('failed');
      if (!Array.isArray(r)) {
        await new Promise((res) => setTimeout(res, r.delayMs));
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r.rows) }).catch(() => {});
      }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(r) });
    }
    local.external.push(url.toString());
    return route.abort('blockedbyclient');
  });

  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Aborted Nominatim requests are the tests' own failure injection, reported as a network error by Chromium.
    if (/nominatim/i.test(t) || /Failed to load resource.*ERR_FAILED/i.test(t) && local.nominatim.length) return;
    local.errors.push(`console: ${t}`);
  });
  page.on('pageerror', (e) => local.errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (u.includes('nominatim.openstreetmap.org')) return;
    // The browser cancels in-flight images when the page navigates or closes; that is not a failure of the app.
    if (r.failure()?.errorText === 'net::ERR_ABORTED') return;
    local.errors.push(`requestfailed: ${u} ${r.failure()?.errorText}`);
  });
  return local;
}

/** Asserts a clean console and no external request. */
export function expectClean(local: Local) {
  expect(local.errors, 'console, page errors and failed requests').toEqual([]);
  expect(local.external, 'requests outside the site').toEqual([]);
}

// ---------------------------------------------------------------- navigation
export function lotUrl(city: string, lon: number, lat: number, address = '', hash = ''): string {
  const q = `?city=${city}&lon=${r6(lon).toFixed(6)}&lat=${r6(lat).toFixed(6)}` + (address ? `&address=${encodeURIComponent(address)}` : '');
  return '/' + q + hash;
}

/** Moves the open page to another lot through its URL (a popstate), as the browser's own navigation would. */
export async function gotoLot(page: Page, city: string, lon: number, lat: number, address = '') {
  const url = lotUrl(city, lon, lat, address);
  await page.evaluate((u) => { history.pushState(null, '', u); window.dispatchEvent(new PopStateEvent('popstate')); }, url);
  await expect(page.locator('#card .lot-card')).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.search)).toContain(`lon=${r6(lon).toFixed(6)}`);
}

export const stampText = (page: Page) => page.locator('#card .stamp').first().innerText();
export const headlineText = (page: Page) => page.locator('#card .headline').first().innerText();

/** Web Mercator pixel offset between two lon/lat at a zoom, to click the map where a point lies. */
export function pixelOffset(lon0: number, lat0: number, lon1: number, lat1: number, zoom: number): Pt {
  const s = 256 * 2 ** zoom;
  const px = (lon: number) => ((lon + 180) / 360) * s;
  const py = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s;
  };
  return [px(lon1) - px(lon0), py(lat1) - py(lat0)];
}

/** Opens a URL and returns once the document is parsed; the sheet images keep loading after that. */
export async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
}