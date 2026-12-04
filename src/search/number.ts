// Placement by house number (BRIEF.md 8.2): geocoders interpolate along the street axis, so on a wide avenue the point
// falls in the roadway. The number written on a sheet of 1908 or later places the lot on the building.
import type { Building, CityData } from '../data/types';
import { type Pt, dist, lonlatToM, mToLonlat, vertexMean } from '../geo';

export const NUMBER_FROM_YEAR = 1908;
export const NUMBER_RADIUS_M = 80;

/** The 2 to 5 digit number a query starts with, or null. */
export function leadingNumber(query: string): number | null {
  const m = /^\s*(\d{2,5})(?!\d)/.exec(query);
  return m ? parseInt(m[1], 10) : null;
}

/** Does the label write this number? A range "2380-2382" or "2380-82" counts the numbers of its own parity only. */
export function labelHasNumber(label: string, n: number): boolean {
  const re = /(?<![\w])(\d{2,5})(?:\s*-\s*(\d{1,5}))?(?![\w])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(label))) {
    const a = parseInt(m[1], 10);
    if (m[2] === undefined) { if (a === n) return true; continue; }
    let b = parseInt(m[2], 10);
    if (m[2].length < m[1].length) b = parseInt(m[1].slice(0, m[1].length - m[2].length) + m[2], 10);
    if (b < a) continue;
    if (n >= a && n <= b && (n - a) % 2 === 0) return true;
  }
  return false;
}

export interface Placement { building: Building; lon: number; lat: number }

export function placeByNumber(data: CityData, query: string, lon: number, lat: number): Placement | null {
  const n = leadingNumber(query);
  if (n == null) return null;
  const o = data.lots.local_origin;
  const p = lonlatToM(lon, lat, o);
  let best: { b: Building; c: Pt; d: number } | null = null;
  for (const b of data.lots.buildings) {
    if (b.year < NUMBER_FROM_YEAR || !labelHasNumber(b.label, n)) continue;
    const c = vertexMean(b.outline_m);
    const d = dist(c, p);
    if (d > NUMBER_RADIUS_M) continue;
    if (!best || b.year > best.b.year || (b.year === best.b.year && d < best.d)) best = { b, c, d };
  }
  if (!best) return null;
  const [lo, la] = mToLonlat(best.c[0], best.c[1], o);
  return { building: best.b, lon: lo, lat: la };
}
