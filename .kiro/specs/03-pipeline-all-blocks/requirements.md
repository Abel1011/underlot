# Requirements: pipeline on every block of both cities (work order step 3)

## Introduction

Spec 02 built the per-case tools and proved them on `c11s` and `c14n`. This spec finishes the pipeline and runs it on everything: New Orleans (27 blocks, 104 block-year cases) and Williams (2 blocks, 7 cases). It adds what spec 02 left out, builds every file of the data contract (BRIEF.md section 5), and checks the result against the data figures of section 11.3.

**Added here.** Trapezoid blocks and the OIM affine georeference (5 New Orleans blocks, 20 cases), tracing without corners (Williams), coverage (step 9), the verification sample and `verification.json` (step 10), `cities.json`, the crop download tool, the full `check.py`, and `npm run pipeline` for both cities.

**Facts about the inputs, measured while writing this spec.**
- Trapezoid blocks, all with `georeference: "oim_control_points"`: `m395`, `m368`, `c07n`, `c04s`, `c07s`. Their 20 cases are the "20 sheets by OIM affine"; the other 84 use similarity.
- Four of those 20 cases have exactly 3 control points (`c07n_1908`, `c07s_1908`, `m368_1908`, `m395_1908`). A 3-point affine fits exactly, so its RMSE is not measurable. That leaves 100 measurable sheets, the "100 sheets" of the About figure (1.12 m).
- After the corrections of `assets/` the assets hold 27 risk readings in New Orleans, and 26 once the two approved corrections of `data/new-orleans/corrections.json` are applied (approved deviation 11) and 8 in Williams (7 readings and 1 risk point `GASO. TK. IN GR'D`), the figures of 11.3. The coverage rule of the brief gives 1,711 located sheets in New Orleans (from 1,907 lines, 115 index plans left out) and 31 in Williams (from 35 lines).
- Verification keys depend on the tracing. Four entries use the label cut before " (" ("S  DRY CLEAN'G. CONC. SOLVENT TK FL. 1ST.", "FILLG STA. CONC. FL. C.B.?", "Fill'g Sta. / C. Pilast'd Walls 14' / Auto Rep.", "FILLG. STA. CONC. FL. 1ST"), so those four risks must end up on an outline. One entry uses its full label with parentheses (`c01n`, 1951, "CONC FL / FILLG STA (1107, 1109, 1101)"), so it must end up a risk point. The "27 of 27 confirmed" figure therefore tests the tracing as well as the data. The new readings of `c11s` and `c14n` can change two of these labels.
- Williams has no `block_corners_px`, no `oim` and no verification file.
- The new readings of `c11s` and `c14n` from spec 02 exist in `data/new-orleans/readings/`. They are used only for the comparison in `pipeline_check.json`. The published data is built from the readings and corrections of `assets/` (approved deviation 3), so the 27 verified risks keep their labels.

## Requirements

### Requirement 1: Trapezoid blocks and the OIM affine

**User story:** As the author, I want skewed blocks placed from the volunteers' control points and shaped from the real street grid, so that they do not overlap their neighbors.

1. WHEN a block has `georeference: "oim_control_points"`, THE tool SHALL carry the case's control points (plus `offset`) to crop pixels through the inverse of `crop_to_sheet` and fit an affine by least squares.
2. WHEN the case has more than 3 control points, THE tool SHALL report the RMSE in meters, and with 3 or fewer SHALL report it as not measurable.
3. WHEN a trapezoid block's polygon is built, IT SHALL be made from the 4 crossings of its streets in `osm.json`, each side moved inward by half that street's width (`street_width_overrides_ft` of the block, else `street_widths_ft`, else 50 ft), each corner being the intersection of two neighboring inset sides.
4. WHEN an outline of a trapezoid block has its center more than 2 m outside the real polygon, IT SHALL be discarded with the reason in `precision`.
5. WHEN a reading of a trapezoid block lies more than 2 m outside the real polygon, IT SHALL be counted apart as belonging to the neighbor and SHALL not be used for any outline.
6. WHEN the georeference test runs, A synthetic crop SHALL recover the OIM affine within 0.1 m and report the RMSE, and a trapezoid fixture SHALL get its real polygon, with neighbor outlines and readings set apart (BRIEF.md 11.2).
7. WHEN the blocks of New Orleans are compared, THE overlap between any two block polygons SHALL be 0 m².

### Requirement 2: Tracing without corners (Williams)

**User story:** As the author, I want the Williams crops traced although they carry no corner positions, so that both cities use the same tools.

1. WHEN a case has no `block_corners_px`, THE tool SHALL look for the street from the crop center outward on each side, as the first gap between two consecutive long lines that, after trimming 8 px from each line, is at least 38 ft minus 16 px wide and has under 3% Sanborn color and under 12% ink.
2. WHEN a vertical street is searched, THE test SHALL run between 30% and 70% of the crop height, and a horizontal street from the left block edge + 10 px to the right block edge − 10 px.
3. WHEN no such gap exists on a side, THE outermost long line SHALL be the block edge and the facing edge SHALL be unknown.
4. WHEN a horizontal line is required without corners, IT SHALL be 50% of the traced block width, and a vertical line 15% of the crop height.
5. WHEN the Williams cases are traced, THE result SHALL be inspected as overlays and the findings reported with measured values.
6. WHEN the Williams georeference runs, IT SHALL use the 4 crossings of each block from `osm.json` (the crossing ids are those of `city.json`), a similarity, and the widths in `verified_street_widths_ft` in place of labels for `m6_1910` and `m6_1948`.

### Requirement 3: Every case, with the data of the assets

**User story:** As the author, I want one command to rebuild the data of both cities, so that the result can be reproduced and reviewed.

1. WHEN `npm run pipeline` runs, IT SHALL process every block and year of both cities in the order of the pipeline design, including import and merge of the readings and corrections that exist, and SHALL not call the agents.
2. WHEN the published data is built, THE pipeline SHALL use the readings in `assets/` and the corrections in `assets/` for every case, and SHALL ignore `data/<city>/readings/` and `data/<city>/corrections.json`.
3. WHEN `npm run pipeline` finishes, THE comparison of the test blocks (`work/compare/` and `pipeline_check.json`) SHALL be refreshed from the new readings, and SHALL not change `lots.json`.
4. WHEN `npm run pipeline` finishes, `data/<city>/lots.json` SHALL exist for both cities with 27 blocks and 104 sheets (New Orleans) and 2 blocks and 7 sheets (Williams).
5. WHEN the pipeline runs a second time on unchanged inputs, ITS files SHALL be byte-identical.
6. WHEN several cases are processed, THE tool SHALL accept `--jobs N` to trace in parallel and SHALL keep its output deterministic.

### Requirement 4: Coverage (step 9)

**User story:** As the author, I want every located Library of Congress sheet near the area listed, so that the app can show what was not read yet.

1. WHEN coverage is built, IT SHALL keep each line of `oim-sheets.jsonl` that has a mask, an IIIF link and at least 3 control points, and leave out index plans (mask area above 200,000 m²).
2. WHEN the counts are checked, NEW ORLEANS SHALL have 1,711 located sheets and WILLIAMS 31.
3. WHEN a sheet is written, IT SHALL carry `year`, `title`, `volume`, `page`, `iiif`, `loc_url`, `oim_url` and its `outline` in lon/lat simplified at 3 m, and the file SHALL carry `years_located` and `sheets_per_year`.
4. WHEN `loc_url` is built, IT SHALL be `https://www.loc.gov/item/<volume>/`, the form used by the `loc_url` of every case in `city.json`.
5. WHEN `oim_url` is built, IT SHALL be `https://oldinsurancemaps.net/map/<volume>`, with `volume` from the line of `oim-sheets.jsonl` (approved deviation 5). THE form was decided by the user and SHALL not be checked on the network or changed.

### Requirement 5: Verification and its sample (step 10)

**User story:** As the author, I want the person's confirmations carried into the data and a sample for the verification page, so that "verified by a person" is true and checkable.

1. WHEN `verification.json` is built for New Orleans, IT SHALL hold the risks of `assets/new-orleans/verification.json` whose `legible` and `in_place` answers are both true and that match a risk of the built data, keyed by block, year and label, with `date` and `confirmed` (the number of risks listed). An entry whose risk was removed by a correction (`c11s` 1951, "FILLG STA. CONC. FL. C.B.?") is left out and listed in the check report.
2. WHEN a city has no verification file in `assets/`, ITS `data/<city>/verification.json` SHALL be `{"date": null, "confirmed": 0, "risks": []}`, so that the app does not request a missing file.
3. WHEN verification is joined to the risks, EACH confirmed entry SHALL match one risk by block, year and the `risk.label` stored in `lots.json`, and any entry without a risk, or risk read by a person but not confirmed, SHALL be listed in the check.
4. WHEN the sample is built, IT SHALL hold every risk use plus 20 random labeled buildings without risk drawn with seed 20261203, each with a crop (70 px margin, 5 px ink and 2 px acid line, at most 460 px, JPEG quality 90), in `verification/sample.json` and `verification/crops/`.
5. WHEN the sample is built twice, IT SHALL be identical.

### Requirement 6: Cities file

**User story:** As the author, I want one small file that lists the cities, so that the app can start without loading a whole city.

1. WHEN `cities.json` is built, IT SHALL hold per city `id`, `name`, `short_name`, `description`, `center`, `tank_registry`, `located_sheets`, `blocks_processed` and `years`, with counts computed from the built data.
2. WHEN a city has no test-block comparison (Williams), ITS `data/<city>/pipeline_check.json` SHALL be `{"date": null, "cases": {}, "totals": {"compared": 0}}`, so that the app never requests a missing file. This extends section 5, which lists the file for New Orleans only; it is reported to the user in the summary.

### Requirement 7: Crop download tool (BRIEF.md 4, "Adding blocks")

**User story:** As the author, I want to add a block from the Library of Congress without redoing the pipeline by hand.

1. WHEN a block and year are given, THE tool SHALL fit an affine from the sheet's OIM control points, carry the block's 4 crossings to sheet pixels and download only the 512 px IIIF tiles that cover the block plus 75 ft of street.
2. WHEN the crop is saved, IT SHALL be rotated so the top edge (nw to ne) is horizontal, saved as JPEG quality 92, and the tool SHALL write `crop_to_sheet`, `px_per_ft` (from OIM) and `block_corners_px`.
3. WHEN tiles are requested, THE tool SHALL send `User-Agent: underlot/0.1 (research)`, take one crop at a time, two tiles in parallel with a 0.25 s pause, try up to 6 times with waits of 2 + 3n s, and on HTTP 429 wait the time in `Retry-After` (60 s at least).
4. WHEN the tool is tested, THE test SHALL use a local fake IIIF server and never contact the Library of Congress.
5. WHEN a real download is wanted, IT SHALL need the user's approval, and one existing crop SHALL be the only one fetched for comparison.
6. WHEN the tool writes its output, IT SHALL write under `data/<city>/new-blocks/`, never in `assets/`.

### Requirement 8: Full data check (step 11 and BRIEF.md 11.3)

**User story:** As the author, I want the built data compared with the figures of the brief, so that I know what holds and what does not.

1. WHEN `check.py` runs, IT SHALL measure per city: overlap between blocks; every building at 25% or less of its block; every building of 10 m² or more with solidity 0.5 or more; every risk's `name` and `detail` equal to `describe_risk` of its type, label and use; the number of risks against 27 (New Orleans) and 8 (Williams), listing each risk that differs; readings with an outline; median location error; verified risks; and block, sheet and building counts.
2. WHEN the figures of 11.3 are compared, THE checks SHALL be: New Orleans 27 blocks, 104 combinations, buildings within ±3% of 8,400, 26 risks (approved deviation 11; the brief says 27), 0 m² overlap, 26 of 26 risks confirmed; Williams 2 blocks, 7 combinations, buildings within ±3% of 140, 8 risks.
3. WHEN a figure is given as "about" or "close to" in the brief and has no stated tolerance (readings with an outline near 89%, median location error near 1.1 m, about half of the risks as points), THE check SHALL print the measured value beside the brief's value and the difference, and SHALL not fail.
4. WHEN the median location error is computed, IT SHALL use the measurable RMSE values sorted and the one at index ⌊n/2⌋, with n their count (100 in New Orleans).
5. WHEN `check.py` finishes, IT SHALL write `reports/data-check.md` with each check, its measured value, its expected value and PASS, FAIL or REPORTED, and exit 1 when any FAIL.
6. WHEN the size of the data is measured, THE report SHALL list the total size of `data/` as the app reads it, the size of each `lots.json` raw and gzipped, the count and total size of the images in `data/`, and separately the size of the full crops that the build takes from `assets/`.
7. WHEN the example lots of the app are checked, EACH SHALL be found by address and label and resolve to exactly one building that carries a risk of the kind the example names: New Orleans `c11s` 1951 with a label containing "DRY CLEAN'G" (dry cleaner with solvent tank); `c14n` 1951 with a label starting with "FILLG. STA." (gas station); Williams `m6` 1948 with label "GAS & OIL" and an address starting with "101 N 1st St" (gas station); Williams `m5` 1948 with a label containing "DRY CLEAN" (dry cleaner). THE ids found SHALL be reported, and the point lon −90.048338, lat 29.968885 SHALL fall in a 1951 sheet of `c08n` with the risk point labeled «CONC. F.» and no building in that year.
8. WHEN any of those fails, THE result SHALL be reported to the user with the measured values. THE pipeline's parameters and the numbering rule SHALL not be changed to make it pass.

### Requirement 9: Data contract

**User story:** As the author, I want the app to rely on a stable data shape, so that spec 04 can be built without reading the pipeline.

1. WHEN `data/` is built, EVERY file of section 5 SHALL exist and validate against `contract.py`, and every path inside `lots.json` (images, crops) SHALL point to a file that exists in `data/<city>/`, except `image` (full crop), which SHALL point to a file that exists at `assets/<city>/sheets/<case>.jpg`.
2. WHEN `contract.py` is run, IT SHALL list each problem as file, path and message.
3. WHEN the contract is final, A document `data/CONTRACT.md` SHALL describe each file and field with an example taken from the built data, as the reference for spec 04.

### Requirement 10: Closing

**User story:** As the author, I want the part checked before it is handed over.

1. WHEN the work of this spec is done, A layer audit SHALL run on both cities and its report SHALL be saved as `reports/layers-03.md`.
2. WHEN the audit is done, A pipeline QA pass SHALL run and its report SHALL be saved as `reports/qa-03.md`.
3. WHEN either report lists a bug in the pipeline, THE bug SHALL be fixed with a test or listed for the user with its measurement.
4. WHEN the closing tasks are done, THE work SHALL stop for the user's review before spec 04 starts.
