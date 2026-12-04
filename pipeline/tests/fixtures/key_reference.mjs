// Reference implementation of the Sanborn key in JavaScript, typed from BRIEF.md section 6.
// It builds pipeline/tests/fixtures/key_vectors.json: the vectors both the Python port
// (pipeline/common/key.py) and, later, src/sanborn/key.ts must reproduce.
//   node pipeline/tests/fixtures/key_reference.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..", "..");

export const KEY = [
  ["FILL'G STA.", true, /FILL'?I?N?G\.?\s*STA|FILG\.?\s*STA/i],
  ["GAS & OIL", true, /GAS\s*&\s*OIL/i],
  ["AUTO REP.", true, /AUTO\s*REP/i],
  ["PAINT'G", true, /PAINT/i],
  ["DRY CLEAN'G", true, /DRY\s*CLEAN/i],
  ["SOLVENT TK.", true, /SOLVENT\s*TK/i],
  ["TK. IN GR'D", true, /UNDERGROUND\s*TANK|TK\.?\s*IN\s*GR/i],
  ["G.T.", true, /(^|[\s/·])G\.?\s?T\.?S?\b/i],
  ["GASOL. ENG.", true, /GASO(L|LINE)?\.?\s*ENG/i],
  ["FUEL TANK", true, /FUEL\s*TANK/i],
  ["BL. SM.", true, /BL\.?\s?SM/i],
  ["MACH. SH.", true, /MACH(INE)?\.?\s*SH/i],
  ["DYE RM.", true, /DYE\s*R(OO)?M/i],
  ["CONC. FL.", false, /CONC\.?\s*FL/i],
  ["C.B.", false, /(^|[^A-Z])C\.\s?B\./],
  ["IR. RF.", false, /I\.?\s?R\.?\s*RF|IR\.?\s*RF/i],
  ["SKYLTS.", false, /SKYLTS?/i],
  ["COLS.", false, /\bCOLS\b/i],
  ["ELEC. MOTOR", false, /ELEC\.?\s*MOTOR/i],
  ["STEEL TRUSSES", false, /STEEL\s*TRUSS/i],
  ["D.", false, /(^|[^A-Z])D\.(?![A-Z])/],
  ["S.", false, /(^|[^A-Z])S\.(?![A-Z])/],
  ["A.", false, /(^|[^A-Z])A\.(?![A-Z])/],
  ["W. HO.", false, /W\.?\s?HO\.?|W\.H\b/],
  ["REST.", false, /\bREST\./],
  ["BAKE HO.", false, /BAKE\s*HO/],
  ["VAC.", false, /\bVAC\./],
];

const RULES = [
  [/UNDERGROUND TANK|TK\.? IN GR|GASO\.? TK/, "Underground gasoline tank", "Underground gasoline tank: possible leaks into the soil and groundwater"],
  [/FUEL TANK/, "Fuel tank", "Engine fuel tank: possible gasoline or oil spills"],
  [/DRY CLEAN.*SOLVENT|SOLVENT.*DRY CLEAN/, "Dry cleaner with solvent tank", "Dry cleaner with a solvent tank: chlorinated solvents such as PCE"],
  [/SOLVENT/, "Solvent tank", "Solvent tank: cleaning and degreasing solvents"],
  [/\bDYE\b/, "Dye room", "Textile dye room: dyes and process chemicals, sometimes with metals"],
  [/BL\.?\s?SM/, "Blacksmith", "Blacksmith: heavy metals, slag and coal"],
  [/MACH(INE|\.)?\s?SH/, "Machine shop", "Machine shop: cutting oils, solvents and metals"],
  [/(^|[\s/])G\.?\s?TS?\b|G\.T\.S/, "Gasoline tank", "Gasoline tank: possible fuel leaks and spills"],
];
const PAINT = [/PAINT/, "Auto repair with painting", "Auto repair shop with painting: oils, solvents and paints with metals"];
const BY_TYPE = {
  gas_station: ["Gas station", "Gas station: possible buried tanks and fuel spills"],
  auto_repair: ["Auto repair", "Auto repair shop or garage: oils, solvents and metals"],
  dry_cleaner: ["Dry cleaner", "Dry cleaner: chlorinated solvents such as PCE"],
  foundry: ["Foundry", "Foundry: heavy metals and slag"],
};

export function decode(label) {
  const hits = [];
  KEY.forEach(([sheet, , re], order) => {
    const m = re.exec(label);
    if (m) hits.push({ at: m.index, order, sheet });
  });
  hits.sort((a, b) => a.at - b.at || a.order - b.order);
  return hits.map((h) => h.sheet);
}

export function describeRisk(type, label, use) {
  const text = `${label} ${use}`.toUpperCase();
  for (const [re, name, detail] of RULES) if (re.test(text)) return { name, detail };
  if (type === "auto_repair" && PAINT[0].test(text)) return { name: PAINT[1], detail: PAINT[2] };
  const [name, detail] = BY_TYPE[type];
  return { name, detail };
}

// ---- vectors
const vectors = [];
const add = (source, type, label, use) => {
  vectors.push({ source, type, label, use, entries: decode(label), ...describeRisk(type, label, use) });
};

// the 35 risk labels of the assets after their corrections (exported by pipeline/tests/fixtures/export_risks.py)
const risks = JSON.parse(fs.readFileSync(path.join(here, "risk_labels.json"), "utf8"));
for (const r of risks) add(`assets ${r.city} ${r.case}`, r.risk, r.label, r.use);

// one synthetic case per rule of the table, and one per type
const synth = [
  ["gas_station", "UNDERGROUND TANK", ""], ["gas_station", "TK. IN GR'D", ""], ["gas_station", "GASO. TK.", ""],
  ["gas_station", "FUEL TANK", ""], ["dry_cleaner", "DRY CLEAN'G SOLVENT TK.", ""], ["dry_cleaner", "SOLVENT TK. DRY CLEAN'G", ""],
  ["auto_repair", "SOLVENT TK.", ""], ["dry_cleaner", "DYE RM.", ""], ["foundry", "BL. SM.", ""],
  ["foundry", "MACH. SH.", ""], ["foundry", "MACHINE SH.", ""], ["gas_station", "G.T.", ""], ["gas_station", "G.T.S", ""],
  ["gas_station", "COLS. G T.", ""], ["auto_repair", "AUTO REP. PAINT'G", ""], ["auto_repair", "AUTO REP.", ""],
  ["gas_station", "FILL'G STA.", ""], ["dry_cleaner", "DRY CLEAN'G", ""], ["foundry", "", "Foundry"],
  ["gas_station", "CONC. F.", "Filling station booth"],
];
for (const [t, l, u] of synth) add("synthetic rule", t, l, u);

// decode patterns that are not risk uses, one or two each, plus negatives
const plain = [
  "CONC. FL.", "C.B.", "2 C.B. 21'", "IR. RF.", "I.R. RF.", "SKYLTS.", "COLS.", "ELEC. MOTOR", "STEEL TRUSSES",
  "D. D.", "S.", "A.", "A. 3 CARS", "W. HO.", "W.H", "REST.", "BAKE HO.", "VAC.", "DWELLING", "D.S", "ABC D.E",
  "S  DRY CLEAN'G. CONC. SOLVENT TK FL. 1ST.", "3042-44 D", "",
];
for (const l of plain) vectors.push({ source: "synthetic decode", type: null, label: l, use: "", entries: decode(l) });

fs.writeFileSync(path.join(here, "key_vectors.json"), JSON.stringify(vectors, null, 1) + "\n", "utf8");
console.log(`key_vectors.json: ${vectors.length} vectors`);
