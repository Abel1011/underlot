// Indexes over a loaded city: buildings by block and year, risk objects, block outlines.
import type { Building, CityData, RiskPoint, Sheet } from './types';
import { type Pt, bbox } from '../geo';

export interface RiskObject {
  kind: 'building' | 'point';
  id: string;
  block: string;
  year: number;
  risk: NonNullable<Building['risk']>;
  use: string;
  label: string;
  address: string;
  building?: Building;
  point?: RiskPoint;
  /** outline for a building, null for a point */
  outline: Pt[] | null;
  at: Pt;            // vertex mean of the outline, or the point
}

export interface CityIndex {
  buildingsByBY: Map<string, Building[]>;
  buildingById: Map<string, Building>;
  risks: RiskObject[];
  blockSheets: Map<string, Sheet[]>;   // block id -> sheets, newest first
  blockIds: string[];
  osmBoxes: { bbox: [number, number, number, number]; i: number }[];
}

const cache = new WeakMap<CityData, CityIndex>();

export function getIndex(data: CityData): CityIndex {
  let idx = cache.get(data);
  if (idx) return idx;
  const buildingsByBY = new Map<string, Building[]>();
  const buildingById = new Map<string, Building>();
  const risks: RiskObject[] = [];
  for (const b of data.lots.buildings) {
    const k = `${b.block}_${b.year}`;
    let arr = buildingsByBY.get(k);
    if (!arr) buildingsByBY.set(k, (arr = []));
    arr.push(b);
    buildingById.set(b.id, b);
    if (b.risk) {
      let x = 0, y = 0;
      for (const p of b.outline_m) { x += p[0]; y += p[1]; }
      risks.push({
        kind: 'building', id: b.id, block: b.block, year: b.year, risk: b.risk, use: b.use, label: b.risk.label,
        address: b.address, building: b, outline: b.outline_m, at: [x / b.outline_m.length, y / b.outline_m.length],
      });
    }
  }
  for (const p of data.lots.risk_points) {
    risks.push({
      kind: 'point', id: p.id, block: p.block, year: p.year, risk: p.risk, use: p.use, label: p.risk.label,
      address: '', point: p, outline: null, at: p.point_m,
    });
  }
  const blockSheets = new Map<string, Sheet[]>();
  for (const s of Object.values(data.lots.sheets)) {
    let arr = blockSheets.get(s.block);
    if (!arr) blockSheets.set(s.block, (arr = []));
    arr.push(s);
  }
  for (const arr of blockSheets.values()) arr.sort((a, b) => b.year - a.year);
  const osmBoxes = data.lots.osm.map((o, i) => ({ bbox: bbox(o.outline_m), i }));
  idx = { buildingsByBY, buildingById, risks, blockSheets, blockIds: [...blockSheets.keys()].sort(), osmBoxes };
  cache.set(data, idx);
  return idx;
}
