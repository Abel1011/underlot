// Examples (approved deviation 2): each is defined by its address and the label its building must find,
// and is resolved against lots.json to exactly one building. A chip that does not resolve is hidden.
import type { CityData } from '../data/types';
import { vertexMean, mToLonlat } from '../geo';

interface ExampleDef {
  city: string;
  text: string;            // chip text "<address> · <note>"
  address: string;         // goes into the search box
  block?: string;
  year?: number;
  label?: (l: string) => boolean;
  addressRule?: (a: string) => boolean;
  point?: [number, number]; // lon, lat
}

export interface Example { text: string; address: string; lon: number; lat: number }

const DEFS: ExampleDef[] = [
  { city: 'new-orleans', text: '3042 St Claude Ave · dry cleaner', address: '3042 St Claude Ave', block: 'c11s', year: 1951, label: (l) => l.includes("DRY CLEAN'G") },
  { city: 'new-orleans', text: '3201 St Claude Ave · gas station', address: '3201 St Claude Ave', block: 'c14n', year: 1951, label: (l) => l.startsWith('FILLG. STA.') },
  { city: 'new-orleans', text: '2381 St Claude Ave · St. Roch Market', address: '2381 St Claude Ave', point: [-90.052174, 29.969421] },
  { city: 'williams', text: '101 N 1st St · gas station', address: '101 N 1st St', block: 'm6', year: 1948, label: (l) => l === 'GAS & OIL', addressRule: (a) => a.startsWith('101 N 1st St') },
  { city: 'williams', text: 'Bill Williams Ave (Route 66) · dry cleaner', address: 'Bill Williams Ave (Route 66)', block: 'm5', year: 1948, label: (l) => l.includes('DRY CLEAN') },
];

/** Resolves the examples of a city. Entries that do not resolve to exactly one building are left out. */
export function resolveExamples(data: CityData): { examples: Example[]; unresolved: string[] } {
  const examples: Example[] = [];
  const unresolved: string[] = [];
  for (const d of DEFS) {
    if (d.city !== data.info.id) continue;
    if (d.point) { examples.push({ text: d.text, address: d.address, lon: d.point[0], lat: d.point[1] }); continue; }
    const found = data.lots.buildings.filter((b) =>
      b.block === d.block && b.year === d.year && d.label!(b.label) && (!d.addressRule || d.addressRule(b.address)));
    if (found.length !== 1) { unresolved.push(`${d.text} (${found.length} found)`); continue; }
    const [lon, lat] = mToLonlat(...vertexMean(found[0].outline_m), data.lots.local_origin);
    examples.push({ text: d.text, address: d.address, lon, lat });
  }
  return { examples, unresolved };
}
