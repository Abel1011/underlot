// Mirror of data/CONTRACT.md (BRIEF.md section 5). Coordinates in lots.json are local meters.

export type Pt = [number, number];
export type Ring = Pt[];
export type RiskType = 'gas_station' | 'auto_repair' | 'dry_cleaner' | 'foundry';
export type Material = 'brick' | 'wood' | 'stone' | 'iron';

export interface CityInfo {
  id: string;
  name: string;
  short_name: string;
  description: string;
  center: [number, number];
  tank_registry: { name: string; url: string; note: string };
  located_sheets: number;
  blocks_processed: number;
  years: number[];
}

export interface Sheet {
  block: string;
  year: number;
  title: string;
  sheet_number: string;
  loc_url: string;
  iiif: string;
  image: string;
  image_web: string;
  image_lines: string;
  crop_to_sheet: number[][];
  crop_size: [number, number];
  corners_m: Ring;
  block_m: Ring;
}

export interface Risk {
  type: RiskType;
  name: string;
  detail: string;
  label: string;
  evidence: string;
  source: string;
  crop: string;
  read_by: string;
  reviewed_by: string | null;
}

export interface HistoryBuilding {
  id: string;
  use: string;
  material: Material;
  floors: number;
  risk: string | null;
  next_door: boolean;
  distance_m: number;
}

export interface HistoryYear {
  year: number;
  sheet: boolean;
  buildings: HistoryBuilding[];
}

export interface Building {
  id: string;
  block: string;
  year: number;
  sheet: string;
  reader: string;
  material: Material;
  area_m2: number;
  use: string;
  label: string;
  address: string;
  floors: number;
  floors_source: string;
  height_ft: number | null;
  roof: string | null;
  status: 'consistent' | 'in doubt';
  doubt_reasons: string[];
  outline_m: Ring;
  history: HistoryYear[];
  today: { osm_id: string; name: string } | null;
  iou_osm: number;
  osm_id?: string | null;
  risk: Risk | null;
}

export interface RiskPoint {
  id: string;
  block: string;
  year: number;
  label: string;
  use: string;
  read_by: string;
  point_m: Pt;
  risk: Risk;
}

export interface OsmBuilding {
  osm_id: string;
  name: string;
  type?: string;
  levels: number | null;
  outline_m: Ring;
}

export interface OsmStreet {
  name: string;
  line_m: Pt[];
}

export interface StreetWidth {
  street: string;
  measured_ft: number | null;
  labeled_ft: number | null;
  delta_pct: number | null;
  status: string;
}

export interface SheetPrecision {
  location_error_m: number | null;
  georeference: string;
  scale_ratio: number;
  street_widths: Record<string, StreetWidth>;
  color_vs_material: { written: number; disagree: number };
  readings: { used: number; with_outline: number; without_outline: number; discarded: number; skipped: number };
  outlines: { traced: number; kept: number; in_doubt: number; dropped_parts: number };
  osm: { footprints_in_block: number; footprints_matched: number; median_iou: number | null; footprints_iou_0_5: number; footprints_iou_0_7: number; block_iou: number | null };
  [k: string]: unknown;
}

export interface Precision {
  sheets: Record<string, SheetPrecision>;
  risk_review?: { reviews: { key: string; reader: string; proposed: number; correct: number; source?: string }[]; proposed: number; correct: number };
  [k: string]: unknown;
}

export interface LotsFile {
  city: string;
  name: string;
  description: string;
  local_origin: { lon: number; lat: number };
  years: number[];
  blocks: Record<string, string>;
  sheets: Record<string, Sheet>;
  buildings: Building[];
  risk_points: RiskPoint[];
  osm: OsmBuilding[];
  streets: OsmStreet[];
  precision: Precision;
  sources: { sheets: string; osm: string; georeference: string };
}

export interface CoverageSheet {
  year: number;
  title: string;
  volume: string;
  page: string;
  iiif: string;
  loc_url: string;
  oim_url: string;
  outline: [number, number][];
}

export interface Coverage {
  city: string;
  years_located: number[];
  sheets_per_year: Record<string, number>;
  sheets: CoverageSheet[];
  left_out?: unknown;
}

export interface VerificationFile {
  date: string | null;
  confirmed: number;
  risks: { block: string; year: number; label: string; legible: boolean | null; in_place: boolean | null }[];
}

export interface PipelineCheck {
  date: string | null;
  cases: Record<string, unknown>;
  totals: Record<string, number>;
  rule?: string;
  reviewer?: string;
}

export interface SampleRisk {
  kind: 'building' | 'point';
  id: string;
  block: string;
  year: number;
  label: string;
  use: string;
  crop: string;
  risk: { type: RiskType; name: string; detail: string };
  read_by: string;
  reviewed_by: string | null;
}

export interface SampleRandom {
  kind: 'building';
  id: string;
  block: string;
  year: number;
  label: string;
  use: string;
  material: Material;
  floors: number;
  floors_source: string;
  risk: null;
  crop: string;
}

export interface SampleFile {
  seed: number;
  city: string;
  risks: SampleRisk[];
  random: SampleRandom[];
}

/** Everything the app holds for one city. */
export interface CityData {
  info: CityInfo;
  lots: LotsFile;
  coverage: Coverage;
  verification: VerificationFile;
  check: PipelineCheck;
}
