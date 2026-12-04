// The area the 3D viewer loads (BRIEF.md 8.3): blocks within 230 m of the focus, today's buildings within 290 m,
// and the years that have sheets there. Nothing here is hard-coded data: everything comes from lots.json.
import type { Building, CityData, OsmBuilding, OsmStreet, RiskPoint, Sheet } from '../data/types';
import { getIndex, type RiskObject } from '../data';
import { type Pt, contains, dist, distToPolygon, lonlatToM, vertexMean } from '../geo';

export const BLOCK_RADIUS_M = 230;
export const OSM_RADIUS_M = 290;
export const STREET_LABEL_M = 170;

export interface Params {
  city: string;
  lon: number | null;
  lat: number | null;
  id: string | null;
  year: number | null;
}

export type Selection =
  | { kind: 'building'; b: Building }
  | { kind: 'point'; p: RiskPoint }
  | { kind: 'osm'; o: OsmBuilding };

export interface Area {
  data: CityData;
  focus: Pt;
  blocks: string[]; // sorted block ids in the area
  blockIndex: Map<string, number>; // stacking index k of each block
  sheets: Sheet[]; // sheets of the area blocks, all years
  years: number[]; // years with sheets in the area, ascending
  buildings: Building[];
  points: RiskPoint[];
  risks: RiskObject[]; // risk uses in the area, sorted by year
  osm: OsmBuilding[]; // today's buildings within 290 m
  streets: OsmStreet[]; // today's streets with at least one vertex within 300 m
  /** year to open on, and what to select there */
  initialYear: number;
  initialSelection: Selection | null;
  /** lon and lat for the way back to the map */
  lonlat: [number, number] | null;
}

export function parseParams(search: string): Params {
  const q = new URLSearchParams(search);
  const num = (k: string) => {
    const v = q.get(k);
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return { city: q.get('city') ?? 'new-orleans', lon: num('lon'), lat: num('lat'), id: q.get('id'), year: num('year') };
}

/** Last part of a sheet title after "|", trimmed. */
export function titlePart(title: string): string {
  const i = title.lastIndexOf('|');
  return (i >= 0 ? title.slice(i + 1) : title).trim();
}

export function buildArea(data: CityData, params: Params): Area {
  const { lots } = data;
  const idx = getIndex(data);
  const origin = lots.local_origin;

  // Focus: id, else lon/lat, else the latest risk building.
  let focus: Pt | null = null;
  let selected: Selection | null = null;
  let openYear: number | null = null;
  const byId = params.id ? idx.buildingById.get(params.id) : undefined;
  const pointById = params.id ? lots.risk_points.find((p) => p.id === params.id) : undefined;
  if (byId) {
    focus = vertexMean(byId.outline_m);
    selected = { kind: 'building', b: byId };
    openYear = byId.year;
  } else if (pointById) {
    focus = pointById.point_m;
    selected = { kind: 'point', p: pointById };
    openYear = pointById.year;
  } else if (params.lon != null && params.lat != null) {
    focus = lonlatToM(params.lon, params.lat, origin);
    if (params.year != null) {
      // A risk point of that year at the lot.
      let best: RiskPoint | null = null;
      let bd = 30;
      for (const p of lots.risk_points) {
        if (p.year !== params.year) continue;
        const d = dist(p.point_m, focus);
        if (d <= bd) { bd = d; best = p; }
      }
      if (best) {
        selected = { kind: 'point', p: best };
        focus = best.point_m;
      }
      openYear = params.year;
    }
  }
  if (!focus) {
    const latest = [...idx.risks].sort((a, b) => b.year - a.year)[0];
    if (latest) {
      focus = latest.at;
      selected = latest.kind === 'building' ? { kind: 'building', b: latest.building! } : { kind: 'point', p: latest.point! };
      openYear = latest.year;
    } else {
      focus = [0, 0];
    }
  }

  // Blocks within 230 m of the focus (newest sheet's block polygon).
  const blocks: string[] = [];
  for (const [block, sheets] of idx.blockSheets) {
    if (distToPolygon(sheets[0].block_m, focus) <= BLOCK_RADIUS_M) blocks.push(block);
  }
  blocks.sort();
  const inArea = new Set(blocks);
  const blockIndex = new Map(blocks.map((b, i) => [b, i]));
  const sheets = Object.values(lots.sheets).filter((s) => inArea.has(s.block));
  const years = [...new Set(sheets.map((s) => s.year))].sort((a, b) => a - b);
  const buildings = lots.buildings.filter((b) => inArea.has(b.block));
  const points = lots.risk_points.filter((p) => inArea.has(p.block));
  const risks = idx.risks.filter((r) => inArea.has(r.block)).sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  const osm = lots.osm.filter((o) => distToPolygon(o.outline_m, focus!) <= OSM_RADIUS_M);
  const streets = lots.streets.filter((s) => s.line_m.some((p) => dist(p, focus!) <= OSM_RADIUS_M + 10));

  // Year to open on.
  if (selected == null && params.lon != null && params.lat != null) {
    // the most recent building at the point
    let best: Building | null = null;
    for (const b of buildings) {
      if (contains(b.outline_m, focus) && (!best || b.year > best.year)) best = b;
    }
    if (best) {
      selected = { kind: 'building', b: best };
      openYear = best.year;
    }
  }
  let initialYear = openYear != null && years.includes(openYear) ? openYear : years[years.length - 1];
  if (initialYear == null) initialYear = 0;
  if (selected) {
    const y: number = selected.kind === 'building' ? selected.b.year : selected.kind === 'point' ? selected.p.year : initialYear!;
    if (y !== initialYear) selected = null;
  }
  const lonlat = params.lon != null && params.lat != null ? ([params.lon, params.lat] as [number, number]) : null;
  return { data, focus, blocks, blockIndex, sheets, years, buildings, points, risks, osm, streets, initialYear, initialSelection: selected, lonlat };
}
