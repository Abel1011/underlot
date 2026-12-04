// Conformance of src/sanborn/key.ts with the vectors of spec 02 and with every risk of the data.
// Run: node tests/key-conformance.mjs
import fs from 'node:fs';
import { decode, describeRisk } from '../src/sanborn/key.ts';

let bad = 0;
const vectors = JSON.parse(fs.readFileSync('pipeline/tests/fixtures/key_vectors.json', 'utf8'));
for (const v of vectors) {
  const entries = decode(v.label).map((e) => e.sheet);
  if (JSON.stringify(entries) !== JSON.stringify(v.entries)) { bad++; console.log('DECODE', v.label, entries, v.entries); }
  if (v.type) {
    const d = describeRisk(v.type, v.label, v.use || '');
    if (d.name !== v.name || d.detail !== v.detail) { bad++; console.log('DESCRIBE', v.label, d.name, v.name); }
  }
}
let n = 0;
for (const city of ['new-orleans', 'williams']) {
  const lots = JSON.parse(fs.readFileSync(`data/${city}/lots.json`, 'utf8'));
  const items = [...lots.buildings.filter((b) => b.risk).map((b) => [b.risk, b.use]), ...lots.risk_points.map((p) => [p.risk, p.use])];
  for (const [r, use] of items) {
    n++;
    // the pipeline describes with the full reading label, which risk.label cuts; compare name for types only when label alone is enough
    const d = describeRisk(r.type, r.label, use);
    if (d.name !== r.name && !/\(/.test(r.label)) { bad++; console.log('DATA', city, r.label, d.name, '!=', r.name); }
  }
}
console.log(`${vectors.length} vectors, ${n} risks in data, ${bad} mismatches`);
process.exit(bad ? 1 : 0);
