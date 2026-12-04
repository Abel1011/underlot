"""The Sanborn key in Python (BRIEF.md section 6).

27 entries in the order of the brief, `decode` and `describe_risk`. The patterns are the JavaScript
patterns of the brief ported flag for flag: `re.I` only where the brief writes `/i`.
Conformance with the JavaScript reference is tested through pipeline/tests/fixtures/key_vectors.json.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

I = re.I


@dataclass(frozen=True)
class Entry:
    sheet: str          # text as printed on the sheet
    period: str         # period English
    today: str          # today's meaning
    risk: bool          # risk use (marked * in the brief)
    pattern: re.Pattern


def _e(sheet, period, today, risk, pattern, flags=0):
    return Entry(sheet, period, today, risk, re.compile(pattern, flags))


KEY: tuple[Entry, ...] = (
    _e("FILL'G STA.", "Filling station", "gas station", True, r"FILL'?I?N?G\.?\s*STA|FILG\.?\s*STA", I),
    _e("GAS & OIL", "Gas and oil", "gas and oil sales", True, r"GAS\s*&\s*OIL", I),
    _e("AUTO REP.", "Auto repair", "auto repair shop", True, r"AUTO\s*REP", I),
    _e("PAINT'G", "Painting", "paint shop (solvents, metals)", True, r"PAINT", I),
    _e("DRY CLEAN'G", "Dry cleaning", "dry cleaning (PCE)", True, r"DRY\s*CLEAN", I),
    _e("SOLVENT TK.", "Solvent tank", "solvent tank", True, r"SOLVENT\s*TK", I),
    _e("TK. IN GR'D", "Tank in ground", "buried tank", True, r"UNDERGROUND\s*TANK|TK\.?\s*IN\s*GR", I),
    _e("G.T.", "Gasoline tank", "gasoline tank", True, r"(^|[\s/·])G\.?\s?T\.?S?\b", I),
    _e("GASOL. ENG.", "Gasoline engine", "gasoline engine", True, r"GASO(L|LINE)?\.?\s*ENG", I),
    _e("FUEL TANK", "Fuel tank", "fuel tank", True, r"FUEL\s*TANK", I),
    _e("BL. SM.", "Blacksmith", "blacksmith", True, r"BL\.?\s?SM", I),
    _e("MACH. SH.", "Machine shop", "machine shop", True, r"MACH(INE)?\.?\s*SH", I),
    _e("DYE RM.", "Dye room", "dye room", True, r"DYE\s*R(OO)?M", I),
    _e("CONC. FL.", "Concrete floor", "concrete floor", False, r"CONC\.?\s*FL", I),
    _e("C.B.", "Concrete block", "concrete block", False, r"(^|[^A-Z])C\.\s?B\."),
    _e("IR. RF.", "Iron roof", "iron roof", False, r"I\.?\s?R\.?\s*RF|IR\.?\s*RF", I),
    _e("SKYLTS.", "Skylights", "skylights", False, r"SKYLTS?", I),
    _e("COLS.", "Columns", "columns, open sides", False, r"\bCOLS\b", I),
    _e("ELEC. MOTOR", "Electric motor", "electric motor", False, r"ELEC\.?\s*MOTOR", I),
    _e("STEEL TRUSSES", "Steel trusses", "steel trusses", False, r"STEEL\s*TRUSS", I),
    _e("D.", "Dwelling", "dwelling", False, r"(^|[^A-Z])D\.(?![A-Z])"),
    _e("S.", "Store", "store", False, r"(^|[^A-Z])S\.(?![A-Z])"),
    _e("A.", "Automobile (garage)", "auto garage", False, r"(^|[^A-Z])A\.(?![A-Z])"),
    _e("W. HO.", "Warehouse", "warehouse", False, r"W\.?\s?HO\.?|W\.H\b"),
    _e("REST.", "Restaurant", "restaurant", False, r"\bREST\."),
    _e("BAKE HO.", "Bake house", "bakery", False, r"BAKE\s*HO"),
    _e("VAC.", "Vacant", "vacant", False, r"\bVAC\."),
)

assert len(KEY) == 27


def decode(label: str) -> list[Entry]:
    """Entries that match the label, sorted by the position of their first match."""
    found = []
    for order, e in enumerate(KEY):
        m = e.pattern.search(label or "")
        if m:
            found.append((m.start(), order, e))
    found.sort(key=lambda t: (t[0], t[1]))
    return [e for _, _, e in found]


# ---------------------------------------------------------------- describeRisk
# (pattern, name, detail), tested in order against the uppercase text "label use"
_RULES = (
    (re.compile(r"UNDERGROUND TANK|TK\.? IN GR|GASO\.? TK"), "Underground gasoline tank",
     "Underground gasoline tank: possible leaks into the soil and groundwater"),
    (re.compile(r"FUEL TANK"), "Fuel tank", "Engine fuel tank: possible gasoline or oil spills"),
    (re.compile(r"DRY CLEAN.*SOLVENT|SOLVENT.*DRY CLEAN"), "Dry cleaner with solvent tank",
     "Dry cleaner with a solvent tank: chlorinated solvents such as PCE"),
    (re.compile(r"SOLVENT"), "Solvent tank", "Solvent tank: cleaning and degreasing solvents"),
    (re.compile(r"\bDYE\b"), "Dye room", "Textile dye room: dyes and process chemicals, sometimes with metals"),
    (re.compile(r"BL\.?\s?SM"), "Blacksmith", "Blacksmith: heavy metals, slag and coal"),
    (re.compile(r"MACH(INE|\.)?\s?SH"), "Machine shop", "Machine shop: cutting oils, solvents and metals"),
    (re.compile(r"(^|[\s/])G\.?\s?TS?\b|G\.T\.S"), "Gasoline tank", "Gasoline tank: possible fuel leaks and spills"),
)
_PAINT = (re.compile(r"PAINT"), "Auto repair with painting",
          "Auto repair shop with painting: oils, solvents and paints with metals")
_BY_TYPE = {
    "gas_station": ("Gas station", "Gas station: possible buried tanks and fuel spills"),
    "auto_repair": ("Auto repair", "Auto repair shop or garage: oils, solvents and metals"),
    "dry_cleaner": ("Dry cleaner", "Dry cleaner: chlorinated solvents such as PCE"),
    "foundry": ("Foundry", "Foundry: heavy metals and slag"),
}


def describe_risk(risk_type: str, label: str, use: str) -> tuple[str, str]:
    """Risk name and detail. The first matching rule wins; otherwise the name comes from the type."""
    text = f"{label or ''} {use or ''}".upper()
    for pat, name, detail in _RULES:
        if pat.search(text):
            return name, detail
    if risk_type == "auto_repair" and _PAINT[0].search(text):
        return _PAINT[1], _PAINT[2]
    name, detail = _BY_TYPE[risk_type]
    return name, detail


def _main(argv=None) -> int:
    """python -m pipeline.common.key --vectors in.json --out out.json

    Reads a list of vectors (type, label, use) and writes, for each, the entries decode finds
    (by sheet text) and the risk name and detail, in the shape of key_vectors.json.
    """
    import argparse
    import json
    from pathlib import Path

    ap = argparse.ArgumentParser(prog="pipeline.common.key")
    ap.add_argument("--vectors", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    vectors = json.loads(Path(args.vectors).read_text(encoding="utf-8"))
    out = []
    for v in vectors:
        row = {"label": v["label"], "entries": [e.sheet for e in decode(v["label"])]}
        if v.get("type"):
            row["name"], row["detail"] = describe_risk(v["type"], v["label"], v.get("use", ""))
        out.append(row)
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"key: {len(out)} vectors")
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
