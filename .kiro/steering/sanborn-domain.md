---
inclusion: fileMatch
fileMatchPattern: ["src/sanborn/**", "src/analysis/**", "src/card/**", "src/report/**", "src/viewer/**", "pipeline/**/*.py", "sanborn-key.md", "tests/**", "e2e/**"]
---
# Sanborn domain rules

Source of truth: BRIEF.md section 6 (key, patterns, `describeRisk`) and section 7 (analysis). The tables there are the specification. Copy them exactly into code, do not paraphrase them, and keep the order.

## Reading a sheet

- Color is material: pink brick, yellow wood (called "frame" in the readings), blue stone or concrete, gray iron. Material colors are reserved for what comes from the sheets and are never used for anything else in the UI.
- Abbreviations give the use. 27 entries, in the order of the brief, 13 of them marked as risk uses (`*`).
- Symbols: dotted line is an open side (no wall). A circle with "G.T." is a gasoline tank. A number inside a building is its floors. A number by the street is the lot's address.
- Risk types in the data: `gas_station`, `auto_repair`, `dry_cleaner`, `foundry`. Anything else is null.

## Two implementations, one behavior

The pipeline writes `risk.name` and `risk.detail` with `describeRisk` (Python port). The app decodes labels with `decode` and re-derives names in tests (TypeScript, `src/sanborn/key.ts`). They must agree:

- Both are tested against one set of conformance vectors, `pipeline/tests/fixtures/key_vectors.json` (label, use, type → entries found, name, detail), built from the 35 risk labels in the assets plus one synthetic case per rule.
- The JavaScript patterns of the brief are the reference. Port them to Python `re` case flag for case flag: `/i` only where the brief marks it (the `C.B.`, `D.`, `S.`, `A.`, `W. HO.`, `REST.`, `BAKE HO.` and `VAC.` patterns are case-sensitive).
- `describeRisk` tests the uppercase text "label use" and the first matching rule wins.
- `decode(label)` returns each matching entry once, sorted by the position of its first match in the label.

## Known label behavior (checked against the assets)

Three risk labels in the assets match no risk abbreviation of the key: "CONC. F." (New Orleans, `c08n_1951`, the point example), "AUTO SALES & SERVICE" and "REP. & STGE GARAGE (30 CARS, IRON POSTS, CONC. FL...)" (Williams, `m5_1948`). Their risk name comes from the type. The card and the report show the label and the detail, and leave out the decode chain when `decode` finds no entry. Do not edit these labels or add patterns to make them decode.

## Verdict language

Red "Risk on site", amber "Risk nearby", green "No risk on the sheets", gray "Outside the read area". Distance tiers: on site 3 m (10 m for a risk point), adjoining 25 m, nearby 60 m, in the area 150 m. Use these words exactly as the brief does, and never "contaminated", "clean" or "safe".
