// Reading schema check.
//   node .kiro/hooks/scripts/check-readings.mjs
// Validates every data/<city>/readings/<block>_<year>.json against the readings schema of BRIEF.md section 3:
// the case exists in assets/<city>/city.json, every point lies inside its crop, every risk is in the allowed
// list, and the fields have the right types. Exit 1 lists the problems with file and reading index.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const RISKS = new Set(["gas_station", "auto_repair", "dry_cleaner", "foundry"]);
const problems = [];

// width and height of a JPEG from its SOF marker
function jpegSize(file) {
  const b = fs.readFileSync(file);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

const dataDir = path.join(ROOT, "data");
let cities = [];
try { cities = fs.readdirSync(dataDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}

let checked = 0;
for (const city of cities) {
  const dir = path.join(dataDir, city, "readings");
  if (!fs.existsSync(dir)) continue;
  let cases = new Set();
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", city, "city.json"), "utf8"));
    cases = new Set(cfg.cases.map((c) => `${c.block}_${c.year}`));
  } catch {
    problems.push(`assets/${city}/city.json: missing or unreadable`);
  }
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const rel = `data/${city}/readings/${f}`;
    const key = f.replace(/\.json$/, "");
    checked++;
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { problems.push(`${rel}: not valid JSON (${e.message})`); continue; }
    if (cases.size && !cases.has(key)) problems.push(`${rel}: ${key} is not a case in assets/${city}/city.json`);
    if (doc.case !== key) problems.push(`${rel}: "case" is ${JSON.stringify(doc.case)}, expected "${key}"`);
    if (typeof doc.reader !== "string" || !doc.reader) problems.push(`${rel}: "reader" is missing`);
    if (!Array.isArray(doc.readings)) { problems.push(`${rel}: "readings" is not a list`); continue; }
    const img = path.join(ROOT, "assets", city, "sheets", `${key}.jpg`);
    const size = fs.existsSync(img) ? jpegSize(img) : null;
    doc.readings.forEach((r, i) => {
      const at = `${rel} reading ${i}`;
      const p = r.point_px;
      if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) problems.push(`${at}: point_px must be [x, y]`);
      else if (size && (p[0] < 0 || p[1] < 0 || p[0] >= size[0] || p[1] >= size[1])) problems.push(`${at}: point_px ${JSON.stringify(p)} is outside the ${size[0]}×${size[1]} crop`);
      if (r.label != null && typeof r.label !== "string") problems.push(`${at}: label must be text`);
      if (r.risk != null && !RISKS.has(r.risk)) problems.push(`${at}: risk "${r.risk}" is outside ${[...RISKS].join(", ")} (use null)`);
      if (r.sure != null && typeof r.sure !== "boolean") problems.push(`${at}: sure must be true or false`);
      for (const k of ["floors", "height_ft"]) if (r[k] != null && !Number.isFinite(r[k])) problems.push(`${at}: ${k} must be a number`);
    });
  }
}

if (problems.length) {
  // the hook keeps the last lines of the output, so the problems come first and the summary last
  const shown = problems.slice(0, 50);
  const more = problems.length > shown.length ? `\n... and ${problems.length - shown.length} more` : "";
  process.stderr.write(shown.join("\n") + more + `\nReading schema: ${problems.length} problem(s) in ${checked} file(s).\n`);
  process.exit(1);
}
process.stdout.write(`Reading schema: ${checked} file(s) clean.\n`);
