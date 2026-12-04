import type { VerificationFile } from '../data/types';

/** A risk is verified when `verification.json` lists (block, year, risk.label). A date of null means no verification. */
export function isVerified(v: VerificationFile, block: string, year: number, label: string): boolean {
  if (!v || v.date == null) return false;
  return v.risks.some((r) => r.block === block && r.year === year && r.label === label);
}
