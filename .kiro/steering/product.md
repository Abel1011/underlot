---
inclusion: always
---
# Underlot: product rules

Underlot reads the historic Sanborn fire insurance maps of a few city blocks and tells a person what each lot was used for over the years, and whether any use (gas station, auto repair, dry cleaner with solvents, buried tank, blacksmith, machine shop, dye room) is a soil contamination risk. It is a quick reference before an ASTM E1527-21 Phase I study.

## The brief is the specification

`BRIEF.md` is the specification. Specs in `.kiro/specs/` and these steering files are derived from it. When any of them disagrees with the brief, the brief wins: stop, tell the user, and do not pick silently. The one exception is the list of approved deviations below, which the user decided after reading the specs. `BRIEF.md` itself is not edited.

The brief is long. Read the sections you need, not the whole file.

## Approved deviations from BRIEF.md

| # | Brief says | Decision |
|---|---|---|
| 1 | Section 10: fonts from Google Fonts. | Fonts are self-hosted with `@fontsource` (Barlow Condensed, IBM Plex Sans, IBM Plex Mono). The app's external services are the three of rule 2.3 only. |
| 2 | Section 8.2: examples open the buildings `c11s-1951-22`, `c14n-1951-46`, `m6-1948-01`, `m5-1948-04`. | Each example is defined by its address and the label its building must find. Building ids come from the tracing and can differ from the brief's. |
| 3 | Section 4, step 3: a new reading replaces the one in `assets/`. | The published data always builds from the readings in `assets/` plus the corrections of `assets/`, and the entries of `data/<city>/corrections.json` marked `"published": true` (corrections the author approved). The new readings of `c11s` and `c14n` and the reviewer's other decisions feed only the comparison written to `pipeline_check.json` ("Reader agreement"). |
| 4 | Section 5: full crop in the case's data. | The full crops are not copied into `data/`. The build copies them from `assets/<city>/sheets/` into `dist/data/<city>/sheets/`, so the repository stores each image once. |
| 5 | Section 5: `oim_url`, form not given. | `oim_url = https://oldinsurancemaps.net/map/<volume>`, with `volume` from `oim-sheets.jsonl`. |
| 6 | Section 5: `verification.json` and `pipeline_check.json` for New Orleans. | Williams also gets an empty `verification.json` (`{"date": null, "confirmed": 0, "risks": []}`) and an empty `pipeline_check.json` (`{"date": null, "cases": {}, "totals": {"compared": 0}}`). |
| 7 | Section 10: Python with OpenCV and NumPy. | shapely is added for polygon work. |
| 8 | Section 4, step 4: reviewer name is a build parameter. | The reviewer name is "Claude Opus". |
| 9 | Section 4, step 3: the Spanish "(fondo)" in addresses. | Mapped to "(rear)" at import, and reported. |
| 10 | Section 6: key and patterns. | Kept exactly. Three risk labels match no abbreviation and show no decode chain. |
| 11 | Section 11.3: New Orleans has 27 risk uses, 27 of 27 confirmed. | 26 risk uses, 26 of 26 verified. Two corrections in `data/new-orleans/corrections.json`: the filling station at 3201 (`c14n_1951`) is moved onto the yellow building where "STA" is written, and the second reading of the station at 3060 (`c11s_1951`, on the concrete-block building) loses its risk, so the risk stays on `c11s-1951-15`. The data check and the tests use 26. Williams stays at 8. |
| 12 | Section 4, step 5: the labeled width is the first `NN'` label in the street band. | A label inside the crossing square of two streets is skipped, so a street never takes the avenue's own label. |
| 13 | Section 4, step 1: a block is a trapezoid when a corner deviates more than 5° from 90°. | `trapezoid` in `city.json` is the authority. The computed flags are only reported. |
| 14 | Section 4, step 11 and 11.4: reader agreement. | The label figure counts pairs where both readings have a label (house numbers removed, repeated abbreviations collapsed). The figure over all pairs and the exact-text figure are kept as other numbers. |

| Topic | BRIEF.md section |
|---|---|
| Product, scope, cities, devices | 1 |
| Project rules (static site, faithful data, assets/ read-only) | 2 |
| Input files and their schemas | 3 |
| Pipeline steps 1 to 11, crop download tool | 4 |
| Data contract of `data/` | 5 |
| Sanborn key, patterns, `decode`, `describeRisk` | 6 |
| `analyzePoint`, tiers, verdict, texts, history lines | 7 |
| Screens: shell, map, card, 3D, report, About, verification, phone, dark | 8 |
| Visual design tokens and components | 9 |
| Technical design | 10 |
| Quality: tests, scenarios, figures, test blocks | 11 |
| Work order | 12 |
| Repository and git | 13 |
| Deliverables | 14 |

## What the product claims, and what it does not

- It is a quick reference to decide whether a Phase I is worth paying for. The environmental conclusion, including any recognized environmental condition (REC), belongs to an environmental professional. Never write copy that concludes contamination, clears a lot, or says "safe".
- Faithful data (brief section 2, rule 4): the app shows what is implemented, and every figure it prints comes from the data. Do not hard-code a count, a year, a distance or a percentage in the UI. Do not invent a reading, a risk, an address or a date.
- Never tune a parameter, a threshold or a reading to make a published figure come out. The figures in section 11.3 are checks. When one misses, report the measured value and stop for the user. Parameters change only when the brief says so.

## Language

The app, its copy, code, comments, docs, tests and commit messages are in US English. Input data written in Spanish is mapped at import and the mapping is reported. Known case: 12 addresses in the New Orleans readings end in "(fondo)", which becomes "(rear)".

## Coverage and devices

- New Orleans, Louisiana: the St. Claude Ave corridor, 27 blocks, 104 block-year combinations, sheets of 1887, 1893, 1896, 1908 and 1951.
- Williams, Arizona: blocks 5 and 6 downtown, 2 blocks, 7 combinations, sheets of 1892, 1898, 1901, 1910 and 1948.
- Main target: Android phones with Chrome (375 px wide and up, no sideways scroll). Also desktop browsers.

## Who it is for

A person about to buy or lease a lot, the environmental consultant who receives the evidence in order (sheet and Library of Congress link), and neighbors or journalists researching a corner. Copy is plain, short and specific. The card and the report say the same thing because they share one analysis.
