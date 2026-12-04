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
| 4 | Section 5: full crop in the case's data. | The full crops stay in `assets/` and are not published. The pipeline writes a 1,600 px version of each crop (`sheets/<block>_<year>_3d.jpg`, JPEG 72) for the 3D viewer, which keeps the published site small. |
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
| 15 | Section 4, step 2, tracing without corners: the street is the first gap that passes the color and ink test. | Among the gaps that pass, the pair whose block length matches the length expected from the OSM crossings (distance between the two crossings minus half of each street width, times `px_per_ft`) within 10% is chosen; when no pair is within 10%, the first gap of each side is used. Applies to every case without corners (Williams). `m6_1898` and `m6_1901` stay as they come out (no risk on them). |
| 16 | Section 3, `city.json`/`osm.json`: Franklin Ave is 60 ft wide and a crossing is the point stored in `osm.json`. | In `pipeline/params.py` (assets/ stays as delivered): Franklin Ave is 128 ft (the width labeled on the sheets) and a divided avenue (`median_avenues`); a crossing whose street lines meet at 2 or more nodes in the `streets` of `osm.json` is the mean of every one of those nodes (the brief's rule; `osm.json` holds one node for Franklin Ave x Marais St and Franklin Ave x N Rampart St). The real polygons of `c07n`, `c07s`, `m395` and `m368` are rebuilt. |
| 17 | Section 11.3: about 8,400 buildings in New Orleans and about 140 in Williams (±3%). | About 7,900 in New Orleans (±3%), since readings with an outline reach 90%; measured 7,748 after deviations 15 and 16, inside 7,663 to 8,137. Williams keeps the brief's about 140: after deviation 15 it has 143, inside 136 to 144 (the author chose 140 over the earlier 130, which was set while block 5 of 1948 was missing a third of its buildings). |
| 18 | Section 4, step 7: in trapezoid blocks, readings more than 2 m outside the real polygon belong to the neighbor. | A **risk** reading in that margin that no other block of the same year claims (no other block polygon within 2 m) stays in its own block as a risk point, with the use ending " (outside the block polygon, and no neighbor block claims it)". A risk that another block claims still goes to that neighbor. Needed after deviation 16: the verified `c07n` 1951 auto-repair mark now falls 3.0 m outside the rebuilt polygon and no block owns it, which would have dropped a verified risk. |
| 19 | Section 1: 27 blocks of the St Claude Ave corridor, between Elysian Fields Ave and Desire St. | The corridor goes on to France St: 16 more blocks (`c16n` to `c23s`), 1951 sheets only, added after the delivery through `data/new-orleans/extension/` (crops downloaded with the crop download tool, labels read by `sanborn-reader`, risks reviewed on the crops). New Orleans has 43 blocks, 120 sheets, about 8,500 buildings and 38 risk uses: 26 in the delivered blocks, all confirmed by a person, and 12 in the added blocks, reviewed on the crops. |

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
