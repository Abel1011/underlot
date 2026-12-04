// The Sanborn key (BRIEF.md section 6): 27 entries in the order of the brief, decode and describeRisk.
// The JavaScript patterns of the brief are the reference; pipeline/common/key.py is the Python port.

export interface KeyEntry {
  sheet: string;   // text as printed on the sheet
  period: string;  // period English
  today: string;   // today's meaning
  risk: boolean;   // risk use (marked * in the brief)
  pattern: RegExp;
}

export const KEY: readonly KeyEntry[] = [
  { sheet: "FILL'G STA.", period: 'Filling station', today: 'gas station', risk: true, pattern: /FILL'?I?N?G\.?\s*STA|FILG\.?\s*STA/i },
  { sheet: 'GAS & OIL', period: 'Gas and oil', today: 'gas and oil sales', risk: true, pattern: /GAS\s*&\s*OIL/i },
  { sheet: 'AUTO REP.', period: 'Auto repair', today: 'auto repair shop', risk: true, pattern: /AUTO\s*REP/i },
  { sheet: "PAINT'G", period: 'Painting', today: 'paint shop (solvents, metals)', risk: true, pattern: /PAINT/i },
  { sheet: "DRY CLEAN'G", period: 'Dry cleaning', today: 'dry cleaning (PCE)', risk: true, pattern: /DRY\s*CLEAN/i },
  { sheet: 'SOLVENT TK.', period: 'Solvent tank', today: 'solvent tank', risk: true, pattern: /SOLVENT\s*TK/i },
  { sheet: "TK. IN GR'D", period: 'Tank in ground', today: 'buried tank', risk: true, pattern: /UNDERGROUND\s*TANK|TK\.?\s*IN\s*GR/i },
  { sheet: 'G.T.', period: 'Gasoline tank', today: 'gasoline tank', risk: true, pattern: /(^|[\s/·])G\.?\s?T\.?S?\b/i },
  { sheet: 'GASOL. ENG.', period: 'Gasoline engine', today: 'gasoline engine', risk: true, pattern: /GASO(L|LINE)?\.?\s*ENG/i },
  { sheet: 'FUEL TANK', period: 'Fuel tank', today: 'fuel tank', risk: true, pattern: /FUEL\s*TANK/i },
  { sheet: 'BL. SM.', period: 'Blacksmith', today: 'blacksmith', risk: true, pattern: /BL\.?\s?SM/i },
  { sheet: 'MACH. SH.', period: 'Machine shop', today: 'machine shop', risk: true, pattern: /MACH(INE)?\.?\s*SH/i },
  { sheet: 'DYE RM.', period: 'Dye room', today: 'dye room', risk: true, pattern: /DYE\s*R(OO)?M/i },
  { sheet: 'CONC. FL.', period: 'Concrete floor', today: 'concrete floor', risk: false, pattern: /CONC\.?\s*FL/i },
  { sheet: 'C.B.', period: 'Concrete block', today: 'concrete block', risk: false, pattern: /(^|[^A-Z])C\.\s?B\./ },
  { sheet: 'IR. RF.', period: 'Iron roof', today: 'iron roof', risk: false, pattern: /I\.?\s?R\.?\s*RF|IR\.?\s*RF/i },
  { sheet: 'SKYLTS.', period: 'Skylights', today: 'skylights', risk: false, pattern: /SKYLTS?/i },
  { sheet: 'COLS.', period: 'Columns', today: 'columns, open sides', risk: false, pattern: /\bCOLS\b/i },
  { sheet: 'ELEC. MOTOR', period: 'Electric motor', today: 'electric motor', risk: false, pattern: /ELEC\.?\s*MOTOR/i },
  { sheet: 'STEEL TRUSSES', period: 'Steel trusses', today: 'steel trusses', risk: false, pattern: /STEEL\s*TRUSS/i },
  { sheet: 'D.', period: 'Dwelling', today: 'dwelling', risk: false, pattern: /(^|[^A-Z])D\.(?![A-Z])/ },
  { sheet: 'S.', period: 'Store', today: 'store', risk: false, pattern: /(^|[^A-Z])S\.(?![A-Z])/ },
  { sheet: 'A.', period: 'Automobile (garage)', today: 'auto garage', risk: false, pattern: /(^|[^A-Z])A\.(?![A-Z])/ },
  { sheet: 'W. HO.', period: 'Warehouse', today: 'warehouse', risk: false, pattern: /W\.?\s?HO\.?|W\.H\b/ },
  { sheet: 'REST.', period: 'Restaurant', today: 'restaurant', risk: false, pattern: /\bREST\./ },
  { sheet: 'BAKE HO.', period: 'Bake house', today: 'bakery', risk: false, pattern: /BAKE\s*HO/ },
  { sheet: 'VAC.', period: 'Vacant', today: 'vacant', risk: false, pattern: /\bVAC\./ },
];

/** Entries that match the label, each once, sorted by the position of its first match. */
export function decode(label: string): KeyEntry[] {
  const found: { pos: number; order: number; entry: KeyEntry }[] = [];
  KEY.forEach((entry, order) => {
    const m = entry.pattern.exec(label || '');
    if (m) found.push({ pos: m.index, order, entry });
  });
  found.sort((a, b) => a.pos - b.pos || a.order - b.order);
  return found.map((f) => f.entry);
}

const RULES: readonly { re: RegExp; name: string; detail: string }[] = [
  { re: /UNDERGROUND TANK|TK\.? IN GR|GASO\.? TK/, name: 'Underground gasoline tank', detail: 'Underground gasoline tank: possible leaks into the soil and groundwater' },
  { re: /FUEL TANK/, name: 'Fuel tank', detail: 'Engine fuel tank: possible gasoline or oil spills' },
  { re: /DRY CLEAN.*SOLVENT|SOLVENT.*DRY CLEAN/, name: 'Dry cleaner with solvent tank', detail: 'Dry cleaner with a solvent tank: chlorinated solvents such as PCE' },
  { re: /SOLVENT/, name: 'Solvent tank', detail: 'Solvent tank: cleaning and degreasing solvents' },
  { re: /\bDYE\b/, name: 'Dye room', detail: 'Textile dye room: dyes and process chemicals, sometimes with metals' },
  { re: /BL\.?\s?SM/, name: 'Blacksmith', detail: 'Blacksmith: heavy metals, slag and coal' },
  { re: /MACH(INE|\.)?\s?SH/, name: 'Machine shop', detail: 'Machine shop: cutting oils, solvents and metals' },
  { re: /(^|[\s/])G\.?\s?TS?\b|G\.T\.S/, name: 'Gasoline tank', detail: 'Gasoline tank: possible fuel leaks and spills' },
];
const PAINT = { re: /PAINT/, name: 'Auto repair with painting', detail: 'Auto repair shop with painting: oils, solvents and paints with metals' };
const BY_TYPE: Record<string, { name: string; detail: string }> = {
  gas_station: { name: 'Gas station', detail: 'Gas station: possible buried tanks and fuel spills' },
  auto_repair: { name: 'Auto repair', detail: 'Auto repair shop or garage: oils, solvents and metals' },
  dry_cleaner: { name: 'Dry cleaner', detail: 'Dry cleaner: chlorinated solvents such as PCE' },
  foundry: { name: 'Foundry', detail: 'Foundry: heavy metals and slag' },
};

/** Risk name and detail. Tests the uppercase text "label use"; the first matching rule wins. */
export function describeRisk(type: string, label: string, use: string): { name: string; detail: string } {
  const text = `${label || ''} ${use || ''}`.toUpperCase();
  for (const r of RULES) if (r.re.test(text)) return { name: r.name, detail: r.detail };
  if (type === 'auto_repair' && PAINT.re.test(text)) return { name: PAINT.name, detail: PAINT.detail };
  return BY_TYPE[type];
}

/** The four material names used in text (one name per data value). */
export const MATERIAL_NAME: Record<string, string> = { brick: 'brick', wood: 'wood', stone: 'stone or concrete', iron: 'iron' };
