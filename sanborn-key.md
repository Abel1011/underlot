# The Sanborn key

Every Sanborn atlas came with a printed code of colors, symbols and abbreviations. Underlot reads that code on each sheet and translates it into today's risks. This file is the key as Underlot applies it. The implementations are `pipeline/common/key.py` and `src/sanborn/key.ts`, and both are tested against the same vectors (`pipeline/tests/fixtures/key_vectors.json`).

## Colors: the material

| Color on the sheet | Material |
|---|---|
| Pink | Brick |
| Yellow | Wood (the readings call it "frame") |
| Blue | Stone or concrete |
| Gray | Iron |

Underlot traces each outline by its color and checks it against the written material when the sheet writes one: written brick allows brick, concrete or stone allows stone, iron allows iron or wood, wood allows wood.

## Symbols

- Dotted line: open side, no wall.
- Circle with "G.T.": gasoline tank.
- Number inside the building: floors.
- Number by the street: the lot's address.

## Abbreviations

An asterisk marks a risk use: something that can leave fuel, solvents or metals in the soil. There are 27 entries, in this order.

| Sheet | Period English | Today's meaning |
|---|---|---|
| FILL'G STA. `*` | Filling station | gas station |
| GAS & OIL `*` | Gas and oil | gas and oil sales |
| AUTO REP. `*` | Auto repair | auto repair shop |
| PAINT'G `*` | Painting | paint shop (solvents, metals) |
| DRY CLEAN'G `*` | Dry cleaning | dry cleaning (PCE) |
| SOLVENT TK. `*` | Solvent tank | solvent tank |
| TK. IN GR'D `*` | Tank in ground | buried tank |
| G.T. `*` | Gasoline tank | gasoline tank |
| GASOL. ENG. `*` | Gasoline engine | gasoline engine |
| FUEL TANK `*` | Fuel tank | fuel tank |
| BL. SM. `*` | Blacksmith | blacksmith |
| MACH. SH. `*` | Machine shop | machine shop |
| DYE RM. `*` | Dye room | dye room |
| CONC. FL. | Concrete floor | concrete floor |
| C.B. | Concrete block | concrete block |
| IR. RF. | Iron roof | iron roof |
| SKYLTS. | Skylights | skylights |
| COLS. | Columns | columns, open sides |
| ELEC. MOTOR | Electric motor | electric motor |
| STEEL TRUSSES | Steel trusses | steel trusses |
| D. | Dwelling | dwelling |
| S. | Store | store |
| A. | Automobile (garage) | auto garage |
| W. HO. | Warehouse | warehouse |
| REST. | Restaurant | restaurant |
| BAKE HO. | Bake house | bakery |
| VAC. | Vacant | vacant |

A reader writes labels with spelling variants ("FILLG. STA.", "FILG STA", "FILLING STA."), so each entry is matched by a pattern, not by exact text. The patterns are in the brief (BRIEF.md section 6) and in `pipeline/common/key.py`.

`decode(label)` returns the entries whose pattern matches the label, each once, ordered by where its first match sits in the label. A label that matches no entry gets no decode chain. Three risk labels in the data are like that ("CONC. F.", "AUTO SALES & SERVICE" and "REP. & STGE GARAGE …"). Their risk comes from the reading's risk type, and Underlot leaves them as they are.

## From a risk label to a risk name

`describeRisk(type, label, use)` tests the uppercase text "label use" against these rules in order. The first match wins. When none matches, the name comes from the risk type.

| The text contains | Risk name | Detail |
|---|---|---|
| UNDERGROUND TANK, TK. IN GR, GASO. TK | Underground gasoline tank | Underground gasoline tank: possible leaks into the soil and groundwater |
| FUEL TANK | Fuel tank | Engine fuel tank: possible gasoline or oil spills |
| DRY CLEAN and SOLVENT (either order) | Dry cleaner with solvent tank | Dry cleaner with a solvent tank: chlorinated solvents such as PCE |
| SOLVENT | Solvent tank | Solvent tank: cleaning and degreasing solvents |
| DYE as a word | Dye room | Textile dye room: dyes and process chemicals, sometimes with metals |
| BL. SM. | Blacksmith | Blacksmith: heavy metals, slag and coal |
| MACH. SH., MACHINE SH. | Machine shop | Machine shop: cutting oils, solvents and metals |
| G.T., GT, G.TS | Gasoline tank | Gasoline tank: possible fuel leaks and spills |
| PAINT, and the type is auto repair | Auto repair with painting | Auto repair shop with painting: oils, solvents and paints with metals |
| type gas_station | Gas station | Gas station: possible buried tanks and fuel spills |
| type auto_repair | Auto repair | Auto repair shop or garage: oils, solvents and metals |
| type dry_cleaner | Dry cleaner | Dry cleaner: chlorinated solvents such as PCE |
| type foundry | Foundry | Foundry: heavy metals and slag |

The exact regular expressions are in BRIEF.md section 6. A name here is a label for a use found on a sheet. It is not a finding of contamination.
