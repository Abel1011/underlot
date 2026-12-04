import type { CityInfo } from '../data/types';

export interface GeoResult { lon: number; lat: number; display: string }

export const VIEWBOX_LON = 0.08;
export const VIEWBOX_LAT = 0.06;
export const OTHER_CITY_DEG = 0.3;

/** One request per submit: format=jsonv2, limit=1, viewbox of the city center +-0.08 lon, +-0.06 lat. */
export async function geocode(query: string, city: CityInfo, signal?: AbortSignal): Promise<GeoResult | null> {
  const [lon, lat] = city.center;
  const viewbox = [lon - VIEWBOX_LON, lat + VIEWBOX_LAT, lon + VIEWBOX_LON, lat - VIEWBOX_LAT].join(',');
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&viewbox=${viewbox}&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  if (!rows.length) return null;
  return { lon: parseFloat(rows[0].lon), lat: parseFloat(rows[0].lat), display: rows[0].display_name };
}

/** First three comma parts of the result. */
export const statusFromDisplay = (display: string) => display.split(',').slice(0, 3).map((s) => s.trim()).join(', ');

/** A city whose center lies within 0.3 degrees of the result, other than the current one. */
export function cityNear(cities: CityInfo[], current: string, lon: number, lat: number): CityInfo | null {
  for (const c of cities) {
    if (c.id === current) continue;
    if (Math.abs(c.center[0] - lon) <= OTHER_CITY_DEG && Math.abs(c.center[1] - lat) <= OTHER_CITY_DEG) return c;
  }
  return null;
}
