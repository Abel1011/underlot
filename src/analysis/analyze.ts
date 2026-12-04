// analyzePoint (BRIEF.md section 7). No DOM, no fetch. The card, the report and the 3D panel call this and nothing else
// computes a verdict, a tier, a risk name or a history line.
import type { Building, CityData, Coverage } from '../data/types';
import { type RiskObject, getIndex } from '../data';
import { type Pt, contains, dist, distToPolygon, insideCorners, lonlatToM, round6 } from '../geo';
import { MATERIAL_NAME } from '../sanborn/key';
import { isVerified } from './verified';
import * as T from './texts';
import type { Relation, Verdict } from './texts';

export type { Relation, Verdict };

export interface RiskHit {
  obj: RiskObject;
  id: string;
  kind: 'building' | 'point';
  year: number;
  block: string;
  name: string;
  detail: string;
  label: string;
  use: string;
  address: string;
  distance: number;
  relation: Relation;
  verified: boolean;
  inDoubt: boolean;
  /** all labels of the building joined (decode chain input), or the point's label */
  decodeLabel: string;
  sheetNumber: string;
}

export type Hatch = 'dense' | 'loose' | 'none';

export interface YearRow {
  year: number;
  sheet: boolean;
  text: string;
  /** material of the first building, for the swatch */
  material: string | null;
  hatch: Hatch;
  bold: boolean;
  buildingIds: string[];
  doubt: number;
}

export interface TodayRow { text: string; name: string | null; osmId: string | null }

export interface Analysis {
  lon: number;
  lat: number;
  point: Pt;
  block: string | null;
  blockName: string | null;
  verdict: Verdict;
  stamp: string;
  stampYears: string;
  headline: string;
  advice: string;
  risks: RiskHit[];
  history: YearRow[];
  gaps: string[];
  today: TodayRow;
  /** located Library sheets that cover the point, per year (used outside the read area) */
  librarySheets: { year: number; title: string; loc_url: string }[];
  /** the risk the headline is about */
  lead: RiskHit | null;
}

export const TIER = { onSite: 3, onSitePoint: 10, adjoining: 25, nearby: 60, area: 150 } as const;
const NEIGHBOR_BLOCK_M = 15;
const NEXT_DOOR_M = 8;

export function relationFor(d: number, isPoint: boolean): Relation | null {
  if (d <= (isPoint ? TIER.onSitePoint : TIER.onSite)) return 'on site';
  if (d <= TIER.adjoining) return 'adjoining';
  if (d <= TIER.nearby) return 'nearby';
  if (d <= TIER.area) return 'in the area';
  return null;
}

function pointInLonLat(poly: [number, number][], lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function decodeLabelOf(o: RiskObject): string {
  if (o.kind === 'point') return o.point!.label;
  return o.building!.label;
}

export function chooseBlock(data: CityData, p: Pt): string | null {
  const idx = getIndex(data);
  let best: string | null = null;
  let bestD = Infinity;
  for (const id of idx.blockIds) {
    let d = Infinity;
    for (const s of idx.blockSheets.get(id)!) d = Math.min(d, distToPolygon(s.block_m, p));
    if (d === 0) return id;
    if (d < bestD) { bestD = d; best = id; }
  }
  return bestD <= NEIGHBOR_BLOCK_M ? best : null;
}

export function buildingText(b: Building, nextDoor: boolean): string {
  const unlabeled = b.label === '(unlabeled)' || b.use === 'Unlabeled';
  let t = `${unlabeled ? T.UNLABELED : b.use} · ${MATERIAL_NAME[b.material] ?? b.material}`;
  if (b.floors > 1) t += ` · ${b.floors} floors`;
  if (nextDoor) t += ' (next door)';
  return t;
}

const fmtD = (d: number) => (Math.round(d * 10) / 10).toString();

export function analyzePoint(data: CityData, coverage: Coverage, lonIn: number, latIn: number): Analysis {
  const idx = getIndex(data);
  const lon = round6(lonIn), lat = round6(latIn);
  const p = lonlatToM(lon, lat, data.lots.local_origin);
  const years = data.lots.years;
  const block = chooseBlock(data, p);

  // Risks within 150 m, sorted by distance then year.
  const hits: RiskHit[] = [];
  for (const o of idx.risks) {
    const d = o.outline ? distToPolygon(o.outline, p) : dist(o.at, p);
    const relation = relationFor(d, o.kind === 'point');
    if (!relation) continue;
    const verified = isVerified(data.verification, o.block, o.year, o.risk.label);
    hits.push({
      obj: o, id: o.id, kind: o.kind, year: o.year, block: o.block, name: o.risk.name, detail: o.risk.detail,
      label: o.risk.label, use: o.use, address: o.address, distance: d, relation, verified,
      inDoubt: o.kind === 'building' && o.building!.status === 'in doubt' && !verified,
      decodeLabel: decodeLabelOf(o),
      sheetNumber: data.lots.sheets[`${o.block}_${o.year}`]?.sheet_number ?? '',
    });
  }
  hits.sort((a, b) => a.distance - b.distance || a.year - b.year);

  // Today: the OSM building that contains the point.
  let today: TodayRow = { text: T.OSM_NONE, name: null, osmId: null };
  for (const { bbox: bb, i } of idx.osmBoxes) {
    if (p[0] < bb[0] || p[0] > bb[2] || p[1] < bb[1] || p[1] > bb[3]) continue;
    const o = data.lots.osm[i];
    if (contains(o.outline_m, p)) {
      today = o.name ? { text: o.name, name: o.name, osmId: o.osm_id } : { text: T.OSM_UNNAMED, name: null, osmId: o.osm_id };
      break;
    }
  }

  // Located Library sheets covering the point.
  const librarySheets = coverage.sheets
    .filter((s) => pointInLonLat(s.outline, lon, lat))
    .map((s) => ({ year: s.year, title: s.title, loc_url: s.loc_url }))
    .sort((a, b) => a.year - b.year);

  if (!block) {
    return {
      lon, lat, point: p, block: null, blockName: null, verdict: 'gray', stamp: T.STAMP.gray, stampYears: '',
      headline: T.OUTSIDE_HEADLINE, advice: T.ADVICE.gray, risks: hits, history: [], gaps: [], today, librarySheets, lead: null,
    };
  }

  // History, one row per city year, newest first.
  const history: YearRow[] = [];
  const doubtIds = new Set<string>();
  for (const year of [...years].sort((a, b) => b - a)) {
    const key = `${block}_${year}`;
    const sheet = data.lots.sheets[key];
    const covers = !!sheet && insideCorners(sheet.corners_m, p);
    if (!covers) {
      history.push({ year, sheet: false, text: T.NO_SHEET_ROW, material: null, hatch: 'none', bold: false, buildingIds: [], doubt: 0 });
      continue;
    }
    const list = idx.buildingsByBY.get(key) ?? [];
    const onSiteHit = hits.find((h) => h.year === year && h.relation === 'on site');
    let chosen: { b: Building; nextDoor: boolean }[] = list.filter((b) => contains(b.outline_m, p)).map((b) => ({ b, nextDoor: false }));
    if (!chosen.length) {
      const riskB = onSiteHit && onSiteHit.kind === 'building' && onSiteHit.distance <= NEXT_DOOR_M ? onSiteHit.obj.building! : null;
      if (riskB) chosen = [{ b: riskB, nextDoor: true }];
      else {
        let nb: Building | null = null, nd = Infinity;
        for (const b of list) {
          const d = distToPolygon(b.outline_m, p);
          if (d < nd) { nd = d; nb = b; }
        }
        if (nb && nd <= NEXT_DOOR_M) chosen = [{ b: nb, nextDoor: true }];
      }
    }
    let text = chosen.length ? chosen.map((c) => buildingText(c.b, c.nextDoor)).join('; ') : T.EMPTY_LOT;
    // The year's on-site risk is a different object than the buildings shown.
    if (onSiteHit && !chosen.some((c) => c.b.id === onSiteHit.id)) {
      text += onSiteHit.distance < 0.05
        ? ` · ${onSiteHit.name} on site («${onSiteHit.label}»)`
        : ` · ${onSiteHit.name} at ${fmtD(onSiteHit.distance)} m («${onSiteHit.label}»)`;
    }
    const near = hits.some((h) => h.year === year && (h.relation === 'adjoining' || h.relation === 'nearby'));
    const hatch = hatchFor(!!onSiteHit, near);
    let doubt = 0;
    for (const c of chosen) if (c.b.status === 'in doubt') { doubt++; doubtIds.add(c.b.id); }
    history.push({
      year, sheet: true, text, material: chosen[0]?.b.material ?? null, hatch, bold: !!onSiteHit,
      buildingIds: chosen.map((c) => c.b.id), doubt,
    });
  }

  // Verdict.
  const onSite = hits.filter((h) => h.relation === 'on site');
  const close = hits.filter((h) => h.relation === 'adjoining' || h.relation === 'nearby');
  const sheetYears = history.filter((r) => r.sheet).map((r) => r.year).sort((a, b) => a - b);
  let verdict: Verdict, headline: string, lead: RiskHit | null = null, behind: RiskHit[] = [];
  if (onSite.length) {
    verdict = 'red'; lead = onSite[0]; behind = onSite;
    headline = T.headlineRed(lead.year, lead.name);
  } else if (close.length) {
    verdict = 'amber'; lead = close[0]; behind = close;
    headline = T.headlineAmber(lead.distance, lead.name, lead.year);
  } else {
    verdict = 'green';
    headline = T.headlineGreen(sheetYears[0] ?? null, sheetYears[sheetYears.length - 1] ?? null);
  }
  const stampYears = [...new Set(behind.map((h) => h.year))].sort((a, b) => a - b).join(' · ');

  // Gaps.
  const gaps: string[] = [];
  for (const r of [...history].sort((a, b) => a.year - b.year)) if (!r.sheet) gaps.push(T.gapNoSheet(r.year));
  const unread = [...new Set(librarySheets.map((s) => s.year).filter((y) => !years.includes(y)))].sort((a, b) => a - b);
  if (unread.length) gaps.push(T.gapNotRead(unread));
  gaps.push(T.gapAfter(Math.max(...years)));
  if (doubtIds.size) gaps.push(T.gapDoubt(doubtIds.size));

  return {
    lon, lat, point: p, block, blockName: data.lots.blocks[block] ?? block, verdict, stamp: T.STAMP[verdict], stampYears,
    headline, advice: T.ADVICE[verdict], risks: hits, history, gaps, today, librarySheets, lead,
  };
}

/** Dense when the year has an on-site risk, loose when an adjoining or nearby one, none otherwise. */
export function hatchFor(onSite: boolean, near: boolean): Hatch {
  return onSite ? 'dense' : near ? 'loose' : 'none';
}
