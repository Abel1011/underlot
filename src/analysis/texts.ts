// The verdict texts of BRIEF.md section 7 and fixed UI copy, shared by the card, the report and the 3D panel.

export type Verdict = 'red' | 'amber' | 'green' | 'gray';
export type Relation = 'on site' | 'adjoining' | 'nearby' | 'in the area';

export const STAMP: Record<Verdict, string> = {
  red: 'Risk on site',
  amber: 'Risk nearby',
  green: 'No risk on the sheets',
  gray: 'Outside the read area',
};

export const ADVICE: Record<Verdict, string> = {
  red: 'Before you buy, ask for the state tank records and consider a Phase I study.',
  amber: 'Fuel and solvents move underground. Check the state tank records.',
  green: "This is not a guarantee: look at what we don't know.",
  gray: '',
};

export const OUTSIDE_HEADLINE = 'Outside the read area';
export const NO_SHEETS_HEADLINE = 'No read sheets for this point';

export const article = (name: string) => (/^[aeiou]/i.test(name) ? 'an' : 'a');

export function headlineRed(year: number, riskName: string): string {
  const n = riskName.toLowerCase();
  return `In ${year} there was ${article(n)} ${n} here`;
}
export function headlineAmber(dist: number, riskName: string, year: number): string {
  const n = riskName.toLowerCase();
  return `${Math.round(dist)} m away there was ${article(n)} ${n} in ${year}`;
}
export function headlineGreen(first: number | null, last: number | null): string {
  if (first == null || last == null) return NO_SHEETS_HEADLINE;
  return `Sheets from ${first} to ${last} show no risks nearby`;
}

// Data gaps
export const gapNoSheet = (year: number) => `${year}: no sheet for this block.`;
export const gapNotRead = (years: number[]) => `Sheets from ${years.join(', ')} not read yet.`;
export const gapAfter = (last: number) => `After ${last} there are no public sheets; aerial photos and directories cover those years.`;
export const gapDoubt = (n: number) => `${n} ${n === 1 ? 'reading' : 'readings'} in doubt: check the crop.`;

// Lot record
export const NO_SHEET_ROW = 'No sheet for this spot';
export const EMPTY_LOT = 'Empty lot';
export const UNLABELED = 'Unlabeled building';
export const OSM_UNNAMED = 'Unnamed building in OpenStreetMap';
export const OSM_NONE = 'No building in OpenStreetMap';

export const NOTICE =
  'Reviews one of the historical sources required by ASTM E1527-21: fire insurance maps. A Phase I study and any recognized environmental condition (REC) are for an environmental professional to determine (40 CFR 312.10).';

export const NONE_WITHIN_60 = 'None on site or within 60 m.';
