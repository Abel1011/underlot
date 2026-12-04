# Design: pipeline on the test blocks

The algorithms and parameters are those of BRIEF.md section 4. This document does not restate them. It fixes what the brief leaves open: modules, file formats between steps, how the agents are driven, and how the results are measured.

## Data flow

```
assets/<city>/{city.json, sheets/, readings/, corrections.json, osm.json}
        │
        ▼ trace            data/<city>/work/trace/<case>.json
        ▼ strips (.tmp)    .tmp/strips/<city>/<case>/*.jpg + index.json
        │        sanborn-reader ──► data/<city>/readings/<case>.json
        ▼ readings import  data/<city>/work/imported/<case>.json
        │        risk-reviewer  ──► data/<city>/corrections.json
        ▼ review merge     data/<city>/work/corrections.merged.json (comparison run only)
        ▼ widths           data/<city>/work/widths/<case>.json
        ▼ georef           data/<city>/work/georef/<case>.json
        ▼ blocks           data/<city>/work/blocks/<block>.json (polygon in m)
        ▼ assemble         data/<city>/lots.json  (+ work/assembled/<case>.json)
        ▼ images           data/<city>/sheets/*_web.jpg, *_lines.png, data/<city>/crops/*
        ▼ check            reports/data-check.md, data/new-orleans/pipeline_check.json
```

The numbering of the brief is not the order of execution: the georeference needs the street centers of step 5, which need the tracing of step 2, and the polygon of a rectangular block needs the georeference. `pipeline/run.py` runs the tools in this order and accepts `--only c11s,c14n`.

## Modules

| Module | Responsibility |
|---|---|
| `pipeline/params.py` | Every constant of section 4, named and cited. |
| `pipeline/common/geo.py` | Local meters, similarity fit, affine apply and inverse, polygon helpers on shapely. |
| `pipeline/common/city.py` | Load `city.json`, `osm.json`, cases, crossings; resolve a reading file and a corrections file. |
| `pipeline/common/key.py` | The 27 entries, `decode`, `describe_risk`. |
| `pipeline/common/contract.py` | Validators for `lots.json` (section 5). Hand-written, no schema library. |
| `pipeline/blocks.py` | `generate` (corridor rule) and `polygon` (rectangle from traced edges; trapezoid flag). |
| `pipeline/trace.py` | Ink mask, long lines, block edges, colors, cells, parts, outlines, dropped parts. Exposes `ink_mask()` for the line drawing. |
| `pipeline/strips.py` | Cut and annotate strips. |
| `pipeline/readings.py` | Import check. |
| `pipeline/review.py` | `list` the proposed risks for the reviewer, `merge` corrections. |
| `pipeline/widths.py` | Street centers, measured and labeled widths. |
| `pipeline/georef.py` | Similarity (this spec). |
| `pipeline/assemble.py` | Outlines, ownership, fields, doubt, risks, history, today, precision, `lots.json`. |
| `pipeline/images.py` | Evidence crops, web version, line drawing. |
| `pipeline/check.py` | Checks and `pipeline_check.json`. |
| `pipeline/run.py` | Driver for `npm run pipeline`. |

## Formats between steps

- **Trace output** (`work/trace/<case>.json`): `case`, `crop_size`, `params` (the thresholds actually used, including the yellowed-paper saturation threshold), `lines` (`vertical`, `horizontal`, each with position and extent), `edges` (`x0`, `x1`, `y0`, `y1` as pixel positions, and `facing`: per side a position or null), `outlines` (`id`, `material`, `polygon` in crop px, `cell`), `dropped` (`polygon`, `material`, `reason`: `strip` or `crayon mark`).
- **Imported readings** (`work/imported/<case>.json`): the reader's fields plus `index` (position in the source file), `source` (`data` or `assets`), `discarded` (reason or absent), `mapped` (list of Spanish-to-English mappings applied). The raw reader files are never rewritten.
- **Merged corrections**: the `assets/` file first, then the `data/` file, with `changes`, `risk_points` and `risk_review` concatenated, each entry tagged with its `source`.
- **Widths**: per side: `edge_px`, `facing_px` or null, `center_px`, `measured_ft` or null, `labeled_ft` or null, `status`.
- **Georef**: `kind` ("similarity"), `matrix` (2×3, crop px with y flipped to meters), `rmse_m` or null, `points` (crop px, meters, residual).
- **`lots.json`** follows section 5. Paths inside it are relative to the city folder.

## Decisions on points the brief leaves open

| Point | Decision | Why |
|---|---|---|
| Id numbering reference point | Rows of 40 px use the outline's centroid y (`floor(cy / 40)`), then centroid x. | The brief says "by rows of 40 px from the top, then left to right" and names no point. Ids can differ from the brief's examples; the app finds example buildings by address and label (approved deviation 2), so nothing depends on a particular id. |
| Which readings the published data uses | Always `assets/` readings plus `assets/` corrections (approved deviation 3). The comparison run (`work/compare/`) uses the new reading where one exists, plus the corrections of `assets/` and then of `data/`. | The 27 verified risks keep their labels. |
| Full crops | Not copied. `lots.json` `image` is `sheets/<block>_<year>.jpg`, and the app's build supplies the file from `assets/` (approved deviation 4). `images.py` reads the crop from `assets/`. | The repository stores each image once. |
| Reader agreement rule | Per outline, readings are paired one to one by label similarity. `label_match`: the label keys are equal, where the key is the uppercase label with house numbers and address ranges removed (3 to 5 digits, with a range such as -02, a fraction such as 1/3 or a half sign), empty parentheses removed, punctuation removed, and repeated abbreviations collapsed ("D D" and "D" give the same key). `label_exact`: the labels are equal as text (uppercase, letters and digits only), kept as a second number. `use_match`: equal as text in that same way. `risk_match`: equal risk types (null counts). A reading is counted when the new and the assets readings fall on the same outline. Unmatched readings on either side are counted and reported. The user asked for the house-number rule after the first run, because the delivered labels carry house numbers that the new readings write apart. | BRIEF.md 11.4 gives "label, use and risk matches" without a rule. The rule is printed in `pipeline_check.json`. |
| OSM agreement per footprint | For each OSM footprint, take the sheet outlines that fall at least 50% inside it, union them, and compute IoU with the footprint. Report the median over footprints, the counts at 0.5 and 0.7, and the whole-block IoU (union of block outlines against union of OSM footprints clipped to the block). | The brief names the figures, not the exact union. |
| Building `iou_osm` | The best IoU of the outline with any single OSM footprint. | Section 5 field, "best IoU with OSM". |
| Reviewer name | `--reviewer "Claude Opus"` given by `pipeline/run.py` from a constant. | The assets name only the readers. The Williams risk point read by "Claude Opus" shows the reviewer is that model. To be confirmed by the user. |
| Risk labels | `risk.label` is cut before the first " (" for a risk on an outline, and kept whole for a risk point. | Section 5. Verification lookup in spec 03 keys on this exact string. |
| Geometry library | shapely (installed with the pipeline). | The brief names OpenCV and NumPy, which have no exact polygon union, intersection or hull. |

## Agent hand-offs

**Reading.** For each case:
1. `python -m pipeline.strips --city new-orleans --block <b> --year <y>` writes the strips and `index.json` (strip file, offset of its top left in the crop, size).
2. Call `sanborn-reader` with: "Read new-orleans <case>. Strips are in `.tmp/strips/new-orleans/<case>/` (index.json lists them with their offsets). Write `data/new-orleans/readings/<case>.json`." The agent has no shell and reads the images itself.
3. The reading-schema hook validates the file on save. Fix what it lists, or ask the agent to fix it.
4. `python -m pipeline.readings --city new-orleans --block <b> --year <y>` imports it. Discards are listed in the task notes.

The 7 cases run in batches of at most 4 in parallel. Blocks and years are independent.

**Review.** `python -m pipeline.review list --city new-orleans --only c11s,c14n` writes `reports/risk-candidates-new-orleans.md` (case, label, use, risk, point, source) from the new readings plus the assets readings of the same cases. Then call `risk-reviewer` for `new-orleans`, with the list, and the instruction to restrict its work to the cases of the test blocks, to add a `risk_review` entry per reader (`reader`, `proposed`, `correct`) to `data/new-orleans/corrections.json`, and to write its table to `reports/risk-review-new-orleans.md`. Read the table and spot-check at least 2 decisions on the crops.

## Measuring the test blocks (BRIEF.md 11.4)

`pipeline/check.py` compares the published build of the 7 cases (the `assets/` readings and corrections) with a comparison run on the new readings (same tracing, corrections of `assets/` and then of `data/`), written to `data/<city>/work/compare/`. The comparison never touches `lots.json`. It writes per case:

- `readings_new`, `readings_assets`, `compared`, `label_match`, `label_exact`, `use_match`, `risk_match`, `only_new`, `only_assets`, `outside_new`, `outside_assets`;
- `location_error_m` (RMSE of the similarity);
- `risks_new` and `risks_assets` (block, year, label, type), and the list of differences.

`pipeline_check.json` holds `date`, `rule` (the matching rule text), `cases`, and `totals`. About and the 3D panel read it in spec 04, so its field names are fixed here: `cases[<case>]`, `totals.label_match`, `totals.label_exact`, `totals.use_match`, `totals.risk_match`, `totals.compared`.

No numeric threshold is set for agreement. The numbers are reported as measured. A case with no match at all is a finding.

## Test strategy

Tests are in `pipeline/tests/` and run the tools as subprocesses.

| Test | Fixture | Checks |
|---|---|---|
| tracing | Generated: yellowed paper, four colors, a yard, a red crayon mark, a 4 ft strip | One outline per building with material, none for the yard, `dropped` has the crayon mark and the strip with reasons. |
| georeference | Generated crop with known crossings and a small `city.json`/`osm.json` | Matrix within 0.1 m, RMSE reported for 4 points. |
| assembly | Small trace, readings and city file | Large outline discarded with reason, label at 12 px, small outline keeps only inner labels, name and detail from the table. |
| street widths | Small trace and labels | 10% rule and the four statuses. |
| reading import | A readings file with the three problems and a Spanish address | Discard reason, null risk, no `material_label`, mapping listed. |
| key | `key_vectors.json` | 35 risk labels and one case per rule. |
| blocks | Real `city.json` and `osm.json` | Every `c` block generated, with the same streets. |
| `c11s` end to end | `assets/` | Buildings, risks, precision, contract validation. |

## Risks

- **Tracing quality is unknown until it runs.** There are no reference outlines in `assets/`. The proxies are readings with an outline (the brief's 89% is for the whole city), OSM IoU and the audit overlays. If `c11s` or `c14n` come out far from those, stop and report the measurements before tuning anything.
- **Reader cost.** 7 readings with image strips. Batches of 4 keep it bounded.
- **Example buildings.** The examples are found by label (one building each in `c11s` 1951 and `c14n` 1951). If the tracing merges two labeled buildings or splits one, a label can match zero or two outlines. Report it with the measured ids.
- **The hook and discards.** The reading-schema hook rejects a reader file with a point outside the crop. That is wanted: the reader fixes it. The import's `discarded` flag covers files that reach the pipeline another way.

## Closing: QA pass and layer audit

The `qa-judge` agent needs a running app, and none exists until spec 04. For this spec:

- **Layer audit.** Run `layer-auditor` with the instruction that no app exists: do checks 1 to 4 and the data side of 6 on `new-orleans` `c11s` and `c14n`, skip check 5 and the screenshots, and write `reports/layers.md`. Rename it to `reports/layers-02.md`.
- **QA pass (pipeline).** Done directly, not by `qa-judge`: build a contact sheet in `.tmp/` of the 7 sheets with their outlines and risk marks, open each risk crop, read each `precision` figure, run every tool twice and compare the files, run the tools with a missing input and a bad `--block`, and confirm that `git status` shows nothing under `assets/`. Write `reports/qa-02.md`, one finding per line with what was done, expected and observed.
