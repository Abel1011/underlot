# Design: pipeline on every block of both cities

Algorithms and constants are those of BRIEF.md section 4. This document covers what is added to the design of spec 02 and what the brief leaves open.

## What changes in the modules

| Module | Change |
|---|---|
| `pipeline/georef.py` | Adds `kind: "oim_affine"`: control points plus `offset` → full-sheet px → crop px by the inverse of `crop_to_sheet` → least-squares affine to meters. `rmse_m` is null when 3 or fewer points. |
| `pipeline/blocks.py` | `polygon` builds the real polygon of a trapezoid block from the 4 `osm.json` crossings, inset by half street width. Overlap check between all block polygons. |
| `pipeline/trace.py` | Adds the no-corner branch (Williams): street search from the crop center, with the 38 ft − 16 px gap rule. |
| `pipeline/assemble.py` | Neighbor rules for trapezoid blocks: discard outlines whose center is more than 2 m outside, count readings more than 2 m outside apart (`precision.neighbor_readings`). |
| `pipeline/coverage.py` | Step 9. |
| `pipeline/sample.py` | Step 10 and `verification.json`. |
| `pipeline/cities.py` | Builds `data/cities.json`. |
| `pipeline/download.py` | Crop download tool. |
| `pipeline/check.py` | Full figures table, sizes, examples. |
| `pipeline/run.py` | Both cities, `--jobs`, refresh of the test-block comparison. Never reads new readings for the published data. |
| `data/CONTRACT.md` | Reference for spec 04, written from the built data. |

## Order of the run

Per city, tracing runs first for all cases (parallel with `--jobs`), then widths and georef per case, then the block polygons (all blocks of the city, so overlap can be tested), then assembly per block (it needs all the years of the block for `history` and `today`), then images, then `coverage`, `sample`, `cities`, `check`.

## Decisions on points the brief leaves open

| Point | Decision | Why |
|---|---|---|
| Which readings the shipped data uses | Always the readings and corrections of `assets/` (approved deviation 3). New readings and the reviewer's corrections feed only `work/compare/` and `pipeline_check.json`. | The 27-risk and 27-of-27 figures were written for the `assets/` readings. |
| Full crops | Not copied into `data/`. The build copies them from `assets/<city>/sheets/` into `dist/data/<city>/sheets/` (approved deviation 4). `contract.py` checks that each `image` exists in `assets/`. | The repository stores each image once. |
| Figures with a tolerance | Exact checks fail the run: block and combination counts, 26 and 8 risks (26 is approved deviation 11), 0 m² overlap, 26 of 26 verified, 2 and 7. Buildings fail outside ±3% of 8,400 and 140 (the tolerance of 11.3). "About" and "close to" figures are reported with the difference and never fail. | The brief gives one tolerance. Inventing others would make the check say more than the brief does. |
| Empty verification | `data/<city>/verification.json` is written for every city. Without a source file it is `{"date": null, "confirmed": 0, "risks": []}`, and the app reads `date: null` as "no verification". | The app must not request a missing file (console and request checks fail on a 404). |
| Empty `pipeline_check.json` | Written for Williams as `{"date": null, "cases": {}, "totals": {"compared": 0}}`. The app shows "Reader agreement" only when `totals.compared` is above 0. | Same reason as the empty verification file. It extends section 5 by one file, and the summary tells the user. |
| Verification key | `(block, year, risk.label as stored in lots.json)`. | Section 5. |
| Random sample | `random.Random(20261203).sample(sorted_ids, 20)` over the labeled buildings without risk of the city, sorted by id. 20 per city. | The brief gives the seed and the count, not the draw. |
| Sample fields | Each item: `kind` (`risk` or `random`), `id`, `block`, `year`, `label`, `crop`, and for random items the readings to check (`material`, `floors`, `use`, `risk`). Risk items add `risk` (name, detail, decode chain keys) and `read_by`, `reviewed_by`. | The verification page of spec 04 needs these and no more. |
| `oim_url` | `https://oldinsurancemaps.net/map/<volume>`, `volume` from `oim-sheets.jsonl` (approved deviation 5). | The user's decision. Not checked on the network. |
| Examples | Resolved by `(block, year, label rule, optional address rule)` to exactly one building each. The check prints the id found. | Approved deviation 2. |
| `loc_url` | `https://www.loc.gov/item/<volume>/`. | Matches `city.json`. |
| Coverage outline simplification | Douglas–Peucker at 3 m in local meters, then back to lon/lat. | Section 9 says "simplified at 3 m". |
| Coverage area | Shoelace area of the mask in local meters of the city origin. | Verified: with this rule the brief's 1,711 and 31 come out exactly. |
| Download output | `data/<city>/new-blocks/<block>_<year>.jpg` and `.json` with `crop_to_sheet`, `px_per_ft`, `block_corners_px`. | `assets/` is read-only and `city.json` cannot be edited. A person merges the result by hand. |
| Size report | The report lists sizes and does not set limits. | Spec 06 decides what to do about them. |

## Neighbor handling in trapezoid blocks

The sheet crop of a trapezoid block includes parts of the neighbor blocks. With the real polygon of the block in meters:

- an outline whose center is more than 2 m outside it is discarded with reason "neighbor margin" (counted in `precision.discarded`);
- a reading more than 2 m outside it is not assigned and is counted in `precision.neighbor_readings`, so the readings-with-outline figure does not penalize it;
- risk readings in the neighbor margin are not turned into risk points of this block. They are listed in the check as "risk in neighbor margin" with their case, so that the block that owns them is known to have it.

## Check report

`reports/data-check.md` has one table per city: check, measured, expected, result (PASS, FAIL or REPORTED). Then:

1. Risk differences, one line per risk that differs (`city - case - label - type - in data / expected`).
2. Verification join: confirmed entries without a risk, risks without a confirmation.
3. Examples: the four buildings found by address and label, with their ids, and the point example.
4. Location error: the sorted RMSE count, median, and the cases not measurable.
5. Sizes: `data/` as the app reads it, and the full crops taken from `assets/`.
6. Reader agreement of the test blocks, read from `pipeline_check.json`. It is not part of the published data.

## Test strategy

New pytest cases, run through the tools:

| Test | Checks |
|---|---|
| OIM affine | Synthetic control points and `crop_to_sheet`; recovered within 0.1 m; RMSE reported with 4 points, null with 3. |
| Trapezoid | Synthetic skewed block: polygon from inset crossings, neighbor outline discarded, neighbor reading counted apart. |
| No-corner tracing | Synthetic crop with a street gap: edges found, facing edge found, and a case with no gap gives an unknown facing edge. |
| Coverage | A small `oim-sheets.jsonl`: index plan removed, sheet with 2 control points removed, outline simplified, counts. |
| Sample | Same seed gives the same draw; crops 460 px at most; every risk present. |
| Verification | Both answers true kept, others dropped; empty file shape for a city without one. |
| Download | Local fake IIIF server: only the tiles covering block plus 75 ft requested, `User-Agent` sent, retry on 500, wait on 429 with a short `Retry-After` in test mode, output written under `data/`. |
| Contract | `lots.json` of both cities validates; a broken copy fails with the file and path. |

## Risks

- **Run time.** 111 large crops (up to 3,500 × 3,000 px) through 41×41 local means and 25 px morphology. Cache the trace and run with `--jobs`. A full run is a few minutes of CPU, not a concern for correctness.
- **The figures can miss.** Buildings (8,400 ±3%), readings with an outline (89%), median error (1.1 m) and 26 of 26 verified depend on how close the pipeline follows the brief. If a figure misses, report the value, look at the worst blocks, and ask. Do not change a parameter.
- **Trapezoid blocks are the likeliest to show errors** (overlap between neighbors, 4 sheets with exactly 3 control points). The layer audit looks at them first.
- **Repository size.** The full crops (about 181 MB) live only in `assets/`. `data/` holds web versions, line drawings and crops. Report the size of `data/` and of the repository at the end.

## Closing: QA pass and layer audit

Same shape as spec 02, with both cities and the whole data set:

- **Layer audit.** Run `layer-auditor` on `new-orleans` and `williams`, with the instruction that no app exists: checks 1 to 4 and the data side of 6, plus a special look at the 5 trapezoid blocks, the 4 sheets with 3 control points, and the Williams cases. Save as `reports/layers-03.md`.
- **QA pass (pipeline).** Done directly: validate the contract on both cities, open the contact sheets of every block, open every risk crop (35), check the 4 example buildings and the point example, rerun the whole pipeline and compare byte by byte, run `check:data`, and look at the repository size. Save as `reports/qa-03.md`.
