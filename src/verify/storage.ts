// Verification answers, saved in localStorage per city under `underlot.verify.<city>`.
// This is the only localStorage use of the app.
//
// Stored shape (answers are strings so "not answered" differs from "Can't tell"):
//   { risks:  { [itemId]: { legible?: 'yes'|'no'|'unsure', in_place?: 'yes'|'no',
//                           legible_note?: string, in_place_note?: string } },
//     random: { [buildingId]: { material?|floors?|use?|risk?|outline?: 'right'|'wrong',
//                               <field>_note?: string } } }
import type { SampleFile } from '../data/types';

export const RISK_Q = ['legible', 'in_place'] as const;
export const RANDOM_FIELDS = ['material', 'floors', 'use', 'risk', 'outline'] as const;
export type RiskQ = (typeof RISK_Q)[number];
export type RandomField = (typeof RANDOM_FIELDS)[number];

export type Answers = {
  risks: Record<string, Partial<Record<RiskQ, string>> & Record<string, string | undefined>>;
  random: Record<string, Record<string, string | undefined>>;
};

const key = (city: string) => `underlot.verify.${city}`;

export function loadAnswers(city: string): Answers {
  try {
    const raw = localStorage.getItem(key(city));
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') return { risks: p.risks ?? {}, random: p.random ?? {} };
    }
  } catch { /* unreadable or blocked storage: start empty */ }
  return { risks: {}, random: {} };
}

/** True when this browser already holds answers for the city. */
export function hasStoredAnswers(city: string): boolean {
  try { return localStorage.getItem(key(city)) != null; } catch { return false; }
}

/** Fills the risk answers from the city's verification file (block, year and label match), so a new reviewer
 * starts from the confirmations already recorded. Returns how many risks were filled. */
export function seedFromVerification(sample: SampleFile, a: Answers,
  v: { risks?: { block: string; year: number; label: string; legible: boolean | null; in_place: boolean | null }[] }): number {
  const ans = (b: boolean | null | undefined) => (b === true ? 'yes' : b === false ? 'no' : undefined);
  let n = 0;
  for (const r of sample.risks) {
    const m = v.risks?.find((x) => x.block === r.block && x.year === r.year && x.label === r.label);
    if (!m) continue;
    const legible = m.legible === null ? 'unsure' : ans(m.legible);
    const inPlace = ans(m.in_place);
    if (!legible && !inPlace) continue;
    a.risks[r.id] = { ...(legible ? { legible } : {}), ...(inPlace ? { in_place: inPlace } : {}) };
    n++;
  }
  return n;
}

export function saveAnswers(city: string, a: Answers): void {
  try { localStorage.setItem(key(city), JSON.stringify(a)); } catch { /* storage full or blocked */ }
}

export const riskDone = (a: Answers, id: string) => !!a.risks[id]?.legible && !!a.risks[id]?.in_place;
export const randomDone = (a: Answers, id: string) => RANDOM_FIELDS.every((f) => !!a.random[id]?.[f]);

export function summarize(sample: SampleFile, a: Answers) {
  const reviewed = sample.risks.filter((r) => riskDone(a, r.id)).length + sample.random.filter((r) => randomDone(a, r.id)).length;
  const confirmed = sample.risks.filter((r) => a.risks[r.id]?.legible === 'yes' && a.risks[r.id]?.in_place === 'yes').length;
  const fields = RANDOM_FIELDS.map((f) => {
    const answered = sample.random.filter((r) => a.random[r.id]?.[f]);
    const right = answered.filter((r) => a.random[r.id]?.[f] === 'right').length;
    return { field: f, right, answered: answered.length };
  });
  return { reviewed, total: sample.risks.length + sample.random.length, confirmed, risks: sample.risks.length, fields };
}

const tri = (v?: string) => (v === 'yes' ? true : v === 'no' ? false : v === 'unsure' ? null : undefined);

/** Same shape as assets/<city>/verification.json (`date`, `confirmed`, `risks`: block, year, label, legible,
 * in_place), plus `seed` and `random`: one entry per building with any answer,
 * { id, block, year, material, floors, use, risk, outline (true = right, false = wrong, null = not answered),
 *   <field>_note (text, only when typed) }. Risk entries add `legible_note` / `in_place_note` when typed. */
export function buildResults(sample: SampleFile, a: Answers, today: string) {
  const risks = sample.risks
    .filter((r) => a.risks[r.id]?.legible || a.risks[r.id]?.in_place)
    .map((r) => {
      const x = a.risks[r.id];
      const o: Record<string, unknown> = {
        block: r.block, year: r.year, label: r.label,
        legible: tri(x.legible) ?? null,
        in_place: tri(x.in_place) ?? null,
      };
      if (x.legible_note?.trim()) o.legible_note = x.legible_note.trim();
      if (x.in_place_note?.trim()) o.in_place_note = x.in_place_note.trim();
      return o;
    });
  const random = sample.random
    .filter((r) => RANDOM_FIELDS.some((f) => a.random[r.id]?.[f]))
    .map((r) => {
      const x = a.random[r.id];
      const o: Record<string, unknown> = { id: r.id, block: r.block, year: r.year };
      for (const f of RANDOM_FIELDS) {
        o[f] = x[f] === 'right' ? true : x[f] === 'wrong' ? false : null;
        const note = x[f + '_note']?.trim();
        if (note) o[f + '_note'] = note;
      }
      return o;
    });
  const confirmed = sample.risks.filter((r) => a.risks[r.id]?.legible === 'yes' && a.risks[r.id]?.in_place === 'yes').length;
  return { date: today, confirmed, risks, seed: sample.seed, random };
}
