// Figures of the About page, all computed from the city data (BRIEF.md 8.5).
import type { CityData } from '../data/types';

export const DEFAULT_REVIEWER = 'Claude Opus';

export interface Figures {
  buildings: number;
  risks: number;
  medianError: { value: number; sheets: number } | null;
  verification: { kind: 'verified'; v: number; n: number } | { kind: 'reviewed'; r: number; n: number; discarded: number | null };
  agreement: { label: [number, number]; use: [number, number]; risk: [number, number] } | null;
}

export function computeFigures(data: CityData): Figures {
  const { lots, verification, check } = data;
  const riskBuildings = lots.buildings.filter((b) => b.risk);
  const n = riskBuildings.length + lots.risk_points.length;

  const errs = Object.values(lots.precision.sheets)
    .map((s) => s.location_error_m)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  const medianError = errs.length ? { value: errs[Math.floor(errs.length / 2)], sheets: errs.length } : null;

  const rr = lots.precision.risk_review;
  const reviewer = (check as { reviewer?: string }).reviewer || DEFAULT_REVIEWER;
  let vfig: Figures['verification'];
  if (verification.date != null) {
    vfig = { kind: 'verified', v: verification.confirmed, n };
  } else {
    const risks = [...riskBuildings.map((b) => b.risk!), ...lots.risk_points.map((p) => p.risk)];
    const bReaders = [...riskBuildings.map((b) => b.reader), ...lots.risk_points.map((p) => p.read_by)];
    let r = 0;
    risks.forEach((k, i) => { if (k.reviewed_by || k.read_by === reviewer || bReaders[i] === reviewer) r++; });
    const discarded = rr && Number.isFinite(rr.proposed) && Number.isFinite(rr.correct) ? rr.proposed - rr.correct : null;
    vfig = { kind: 'reviewed', r, n, discarded };
  }

  const t = check.totals ?? {};
  const agreement = (t.compared ?? 0) > 0
    ? {
        label: [t.label_match ?? 0, t.label_pairs ?? 0] as [number, number],
        use: [t.use_match ?? 0, t.compared] as [number, number],
        risk: [t.risk_match ?? 0, t.compared] as [number, number],
      }
    : null;

  return { buildings: lots.buildings.length, risks: n, medianError, verification: vfig, agreement };
}

export const fmtInt = (n: number) => n.toLocaleString('en-US');
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)} %` : 'n/a');
