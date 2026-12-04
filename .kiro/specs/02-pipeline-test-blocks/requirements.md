# Requirements: pipeline on the test blocks (work order step 2)

## Introduction

This spec builds the per-case pipeline of BRIEF.md section 4 and proves it on the two test blocks of section 11.4: New Orleans `c11s` (1893, 1896, 1908, 1951) and `c14n` (1896, 1908, 1951). That is 7 cases. Each case gets a new reading by the `sanborn-reader` agent, a risk review by the `risk-reviewer` agent, and goes from `assets/` to `data/`. The published data of the test blocks is always built from the readings in `assets/` plus the corrections of `assets/`. The new readings and the reviewer's corrections feed only a comparison run, whose result is measured against the readings and risks in `assets/` and written to `data/new-orleans/pipeline_check.json`.

**In scope.** Repository and tooling, the Sanborn key in Python, and the tools for steps 1 (rectangular blocks and the corridor generator), 2 (tracing with corners), 3, 4, 5, 6 (similarity), 7, 8, and the first version of 11 (`check.py`), plus the pytest cases of BRIEF.md 11.2 that apply to those tools.

**Out of scope (spec 03).** Trapezoid blocks and the OIM affine, tracing without corners (Williams), coverage (step 9), the verification sample (step 10), the crop download tool, `cities.json`, and the full figures of 11.3.

**Inputs checked while writing this spec.** `c11s` has 4 cases and 6 proposed risks in the assets after corrections: 1908 "ELEC. MOTOR MACHINE SHOP." and, in 1951, "S  DRY CLEAN'G. CONC. SOLVENT TK FL. 1ST. (3042-44)", "FILLG STA. CONC. FL. C.B.? (3060)" and "1  FILLG STA.". `c14n` has "FILLG. STA. CONC. FL. 1ST (3201)" in 1951, and its "2 C.B. 21'" risk is nulled by a correction. After corrections the test blocks hold 5 risks: 4 in `c11s`, 1 in `c14n`. Both blocks are rectangular (no `trapezoid`), have `block_corners_px`, and use the similarity georeference.

## Requirements

### Requirement 1: Repository and tooling

**User story:** As the author, I want a local repository and a working toolchain from the first commit, so that every change is traceable and the hooks have something to run.

1. WHEN the project is set up, THE repository SHALL be a local git repository on branch `main` with no remote, with `user.name` "Abel Mendez" and `user.email` "Abel1011@users.noreply.github.com" in its local config.
2. WHEN `.gitignore` is read, IT SHALL list `.tmp/`, `reports/`, `node_modules/`, `dist/`, `__pycache__/`, `.pytest_cache/` and `.venv/`.
3. WHEN the first commit is made, IT SHALL contain `BRIEF.md`, `assets/` exactly as delivered and `.kiro/`, with a subject and no trailer.
4. WHEN any commit is made, ITS message SHALL hold only an English imperative subject and an optional body, with Abel Mendez as the only author.
5. WHEN `git status` and `git diff` are run after any task, THEY SHALL show no change under `assets/`.
6. WHEN dependencies are installed, `requirements.txt` SHALL pin `opencv-python-headless`, `shapely`, `pytest`, `numpy` and `pillow` to exact versions, and `package.json` SHALL define `pipeline`, `test:py` and `check:data`.

### Requirement 2: Tool conventions

**User story:** As the author, I want every step to be a small command-line tool with predictable behavior, so that a single block and year can be rerun alone.

1. WHEN a tool runs with `--city`, THE tool SHALL read its parameters from `assets/<city>/city.json` and process every case, or only those selected by `--block` and `--year`.
2. WHEN a tool runs twice on the same inputs, THE second run SHALL write byte-identical files.
3. WHEN a tool writes a file, THE path SHALL be under `data/<city>/`, `.tmp/` or `reports/`.
4. WHEN a case fails, THE tool SHALL print the case and the cause, continue with the other cases, and exit 1.
5. WHEN a constant of BRIEF.md section 4 is used, IT SHALL be read from `pipeline/params.py`, where it has a name and a comment citing the step.

### Requirement 3: Sanborn key in Python

**User story:** As the author, I want the pipeline to name risks exactly as the app will, so that the card, the report and the 3D panel never disagree.

1. WHEN `pipeline.common.key` is loaded, IT SHALL hold the 27 entries of BRIEF.md section 6 in order, each with sheet text, period English, today's meaning, risk mark and pattern, with the patterns ported flag for flag.
2. WHEN `decode(label)` runs, IT SHALL return each matching entry once, sorted by the position of its first match.
3. WHEN `describe_risk(type, label, use)` runs, IT SHALL test the uppercase text "label use" against the rules in order, the first match wins, and a label that matches no rule gets the name of its type.
4. WHEN the conformance vectors in `pipeline/tests/fixtures/key_vectors.json` are run, EVERY vector SHALL pass. The vectors cover the 35 risk labels of the assets after corrections and one synthetic case per rule of the table.
5. WHEN `sanborn-key.md` is read, IT SHALL show the colors, symbols, 27 abbreviations and the `describeRisk` table in plain language, with the same entries and order as the brief.

### Requirement 4: Blocks (step 1)

**User story:** As the author, I want blocks defined from the city file and from the street grid, so that new blocks can be added by rule.

1. WHEN `blocks generate` runs for New Orleans, IT SHALL list each pair of consecutive cross streets that both cross the main street and the side street and is at most `max_block_m` long along the main street, with id `c<NN><side>`, street names in short form (Saint→St, North→N, Avenue→Ave, Street→St, Place→Pl), and on the `n` side the side street on top and on the `s` side the main street on top.
2. WHEN the generated list is compared with the `c` blocks of `city.json`, EVERY `c` block of `city.json` SHALL be in the list with the same four streets, and the differences SHALL be written to the report.
3. WHEN a block is not a trapezoid, ITS polygon SHALL be the rectangle of the block edges traced on the crop (step 2), carried to meters by the georeference.
4. WHEN a block has a corner that deviates more than 5° from 90°, THE tool SHALL flag it as a trapezoid and report that it belongs to spec 03.

### Requirement 5: Tracing (step 2, with corners)

**User story:** As the author, I want each building outlined by its color on the crop, so that readings can be attached to real shapes.

1. WHEN a case is traced, THE tool SHALL compute ink, long lines, block edges and colors with the parameters of BRIEF.md section 4, step 2, including the yellowed-paper rule.
2. WHEN `block_corners_px` exists, EACH approximate edge SHALL be the crossing center plus or minus half that street's width times `px_per_ft`, snapped to the nearest long line within 90 px, and the facing edge SHALL be the nearest long line 35 to 95 ft outward, or unknown.
3. WHEN cells are formed, EACH 4-connected free region of at least 40 ft² inside the block SHALL be a cell, and EACH color part SHALL follow the close, open, area, fill, 30% color and dilate rules of the brief.
4. WHEN a part is thinner than 5 ft, or is brick whose median brightness is more than 18 below the brick median, THE tool SHALL drop it and write it to the tracing output with its reason ("strip" or "crayon mark").
5. WHEN outlines are numbered, THEIR ids SHALL be `<block>-<year>-NN` by rows of 40 px from the top, then left to right, and outlines SHALL be simplified at 1.5 px.
6. WHEN the tracing output is read, IT SHALL hold, per case, the ink parameters, the long lines, the block edges (with the facing edges), the outlines (polygon in crop pixels, material, id) and the dropped parts with reasons.

### Requirement 6: Reading (step 3)

**User story:** As the author, I want each crop read again by an AI reader on strips with a coordinate ruler, so that the readings can be compared with the delivered ones.

1. WHEN `strips` runs for a case, IT SHALL cut the approximate block (from `block_corners_px`) plus 260 px left and right and 220 px top and bottom into at least 2 columns and 3 rows of at most 1,800 × 1,300 px, with 60 px and 40 px overlaps, and write them with an index to `.tmp/strips/<city>/<case>/`.
2. WHEN a strip is drawn, IT SHALL have green tick marks every 100 px labeled with the full-crop coordinate, x along the top and y along the left.
3. WHEN the `sanborn-reader` finishes a case, ITS file SHALL be `data/<city>/readings/<case>.json` with `case`, `reader` "Claude Sonnet", `readings` and `street_width_labels`, and the reading-schema hook SHALL report no problem.
4. WHEN a readings file is imported, A reading with `block` or `year` different from its case SHALL be skipped, a point outside the crop SHALL get `discarded` with its reason, a `risk` outside `gas_station`, `auto_repair`, `dry_cleaner` and `foundry` SHALL become null, and `material_label` SHALL be kept only when it starts with `br`, `conc`, `c.b`, `cb`, `fr` or `ir`.
5. WHEN the published data is built, THE pipeline SHALL use the readings in `assets/` for every case, and the new readings SHALL be used only by the comparison run (requirement 12).
6. WHEN an input reading contains Spanish, THE import SHALL map it to US English and list each mapping in its output. The known mapping is "(fondo)" to "(rear)".

### Requirement 7: Review (step 4)

**User story:** As the author, I want every proposed risk checked on its crop by a second model, so that a wrong risk does not reach a land buyer.

1. WHEN the `risk-reviewer` finishes a city, `data/<city>/corrections.json` SHALL hold `changes` and `risk_points` in the format of `assets/<city>/corrections.json`, a `risk_review` entry per reviewed reader with `proposed` and `correct`, and a decision with a reason for every proposed risk of the new readings.
2. WHEN corrections are merged for the comparison run, THE ones in `assets/` SHALL apply first and the ones in `data/` after them, matched by case and `label_starts_with` on the label as read. The published build SHALL use only the corrections of `assets/`.
3. WHEN a risk is built, A risk read by the reviewer itself SHALL carry no `reviewed_by`, and a risk from a case covered by `risk_review` (by case key or by its reader) SHALL carry the reviewer's name, given as the `--reviewer` parameter.

### Requirement 8: Street widths (step 5)

**User story:** As the author, I want each street width measured on the crop and compared with the labeled one, so that a scale or tracing error shows.

1. WHEN a side has a visible facing edge and its street is outside `median_avenues` and the block's overrides, THE measured width SHALL be the distance between both edges and the street center SHALL be their midpoint.
2. WHEN a side has no visible facing edge or its street is in `median_avenues` or in the overrides, THE street center SHALL be the block edge plus half the typical width.
3. WHEN a label is chosen, IT SHALL be the first `NN'` label of `street_width_labels` inside the street band (between both edges, or 70 ft outward from the block edge) and within 200 px of the block along the street.
4. WHEN measured and labeled widths are compared, A difference within 10% SHALL be `consistent`, a larger one `in doubt`, a side with no label `no label`, and a side with a hidden facing edge `far side not visible`.

### Requirement 9: Georeference (step 6, similarity)

**User story:** As the author, I want each sheet placed on today's map from its street crossings, so that old outlines sit over the right ground.

1. WHEN a case is georeferenced, THE tool SHALL fit a similarity by least squares from the 4 street centers measured on the crop (y flipped) to the crossings in `osm.json`, in local meters.
2. WHEN the fit has more than 3 points, THE tool SHALL report the RMSE in meters.
3. WHEN a synthetic crop with known crossings is georeferenced, THE recovered transform SHALL be within 0.1 m of the known one.

### Requirement 10: Assembly (step 7)

**User story:** As the author, I want outlines, readings and risks combined into buildings with their evidence, so that the app has one file per city to read.

1. WHEN outlines are filtered, THOSE covering more than 25% of the block area, and those with solidity below 0.5 and 10 m² or more, SHALL be discarded, each with its reason in `precision`.
2. WHEN a reading is assigned, IT SHALL belong to the outline that contains it, or to the nearest outline within 12 px if that outline is 15 m² or more, and outlines under 15 m² SHALL keep only the labels that fall inside them.
3. WHEN building fields are written, THEY SHALL follow the brief: use (unique uses joined with " + "), label (joined with " | "), first address, floors with its source (largest written number, else height ÷ 12 ft rounded and at least 1, else 1 "assumed (no number on the sheet)"), height, roof and area; an outline with no reading gets use "Unlabeled", an empty label and 1 floor assumed.
4. WHEN a building is marked, IT SHALL be `in doubt` with its reasons when the tracing merged several separately labeled buildings, when the reader marked its reading unsure, or when the traced color disagrees with the written material (brick allows brick, concrete or stone allows stone, iron allows iron or wood, wood allows wood).
5. WHEN a risk reading has no outline, IT SHALL be saved as a risk point at its label, with its use carrying " (no color outline: open area)", and the `risk_points` of the merged corrections SHALL join the same list.
6. WHEN a risk is written, `risk.name` and `risk.detail` SHALL be the output of `describe_risk`, `risk.label` SHALL be the label cut before its first " (" (a risk point keeps its full label), and `risk.evidence` SHALL read "Sheet <n> of <year>: label «…»" plus " at <address>" when known.
7. WHEN a building is written, IT SHALL carry `history` (for each year of the block, the buildings overlapping it by 15% or more, else the nearest within 12 m, marked next door with its distance), `today` (the OSM footprint covering at least 30% of it, by name), `iou_osm` (the best IoU with an OSM footprint) and `osm_id`.
8. WHEN precision is written per sheet, IT SHALL hold the location error, the scale from the georeference against the scale bar, measured versus labeled street widths, color versus written material, readings with an outline and labels left without one, outlines in doubt, discarded outlines, and the OSM agreement (median IoU per footprint over the parts that fall at least 50% inside it, footprints at IoU 0.5 or more and 0.7 or more, and the whole-block IoU).
9. WHEN `lots.json` is validated, IT SHALL conform to BRIEF.md section 5 as checked by `pipeline/common/contract.py`.

### Requirement 11: Images (steps 7 and 8)

**User story:** As the author, I want each risk to carry its evidence crop and each sheet its web and line versions, so that the app can show the proof.

1. WHEN a risk crop is made, IT SHALL show the sheet around the outline (an 80 px box for a point) with a 90 px margin, a 6 px ink (#13171a) line with a 3 px acid green (#c8e62f) line inside, at most 520 px per side, JPEG quality 88.
2. WHEN sheet images are made, THE full crop SHALL NOT be copied (it stays in `assets/<city>/sheets/`; `lots.json` records `sheets/<case>.jpg` as its `image` path and the build supplies the file), the web version SHALL be 1,400 px on the long side at JPEG quality 74, and the line drawing SHALL be the ink mask dilated 3×3 once more, halved with area averaging, as a PNG with a transparent background, stroke #e8e1d3 and alpha equal to ink times 1.3.

### Requirement 12: Check and test-block results (step 11 and BRIEF.md 11.4)

**User story:** As the author, I want the new readings measured against the delivered ones, so that I know how far the pipeline can be trusted on blocks that have no reading yet.

1. WHEN `check.py` runs on the test blocks, IT SHALL measure overlap between blocks, every building at 25% or less of its block, every building of 10 m² or more with solidity 0.5 or more, every risk's `name` and `detail` equal to `describe_risk`, readings with an outline, median location error, and the risk count against the expected 5 (4 in `c11s`, 1 in `c14n`) listing each risk that differs.
2. WHEN reader agreement is computed, IT SHALL count, per case and in total, how many new readings match the `assets/` readings in label, use and risk, where a reading matches when it falls on the same outline, and the matching rule SHALL be written in the output. THE label figure SHALL compare labels after removing house numbers and address ranges and collapsing repeated abbreviations, and SHALL keep the exact-text figure as a second number.
3. WHEN the risks of the test blocks are compared, THE new risks (after the review) SHALL be listed against the `assets/` risks with their corrections, and every difference SHALL have a stated reason from the review report.
4. WHEN the check finishes, IT SHALL write `reports/data-check.md` and `data/new-orleans/pipeline_check.json`, and exit 1 when a check that has a fixed expectation fails.
5. WHEN the examples of the test blocks are checked, EXACTLY ONE building of `c11s` in 1951 SHALL have a label containing "DRY CLEAN'G", and EXACTLY ONE building of `c14n` in 1951 SHALL have a label starting with "FILLG. STA.". The ids found SHALL be reported. They can differ from the ids in the brief (`c11s-1951-22`, `c14n-1951-46`), because the examples are defined by address and label.

### Requirement 13: Behavior tests (BRIEF.md 11.2)

**User story:** As the author, I want the pipeline tests to drive the tools like a user, so that a change to a tool cannot break the data silently.

1. WHEN `npm run test:py` runs, IT SHALL run pytest tests that call the tools through their command line on small fixtures and check the files they write.
2. WHEN the tracing test runs, A synthetic crop with buildings of the four Sanborn colors on yellowed paper, a yard and a red crayon mark SHALL give one outline per building with its material, no outline for the yard, and the crayon mark and any thin strip listed as dropped with their reasons.
3. WHEN the georeference test runs, A crop with known crossings SHALL recover the similarity within 0.1 m and report the RMSE.
4. WHEN the assembly test runs, A large outline SHALL be discarded with its reason, labels inside an outline, within 12 px, and next to an outline under 15 m² SHALL land on the right building, and the risk name and detail SHALL match the table for every risk label in the data.
5. WHEN the street-width test runs, A width within 10% of the label SHALL be `consistent` and one outside it `in doubt`.
6. WHEN the reading-import test runs, A file with a point outside the crop, an unknown risk and a material taken from the color SHALL come out with the discard reason, a null risk and no `material_label`.
7. WHEN the end-to-end test runs on `c11s`, THE chain from `assets/` to `data/` SHALL give its buildings, risks and precision figures, and the output SHALL validate against section 5.

### Requirement 14: Closing

**User story:** As the author, I want the part checked before it is handed over, so that I review something that was already inspected.

1. WHEN the work of this spec is done, A layer audit SHALL run on the test blocks (sheet against outlines, outlines against OSM, risk marks, blocks, years) and its report SHALL be saved as `reports/layers-02.md`.
2. WHEN the audit is done, A pipeline QA pass SHALL run (see the design) and its report SHALL be saved as `reports/qa-02.md`.
3. WHEN either report lists a bug in the pipeline, THE bug SHALL be fixed with a test, or listed for the user with its measurement.
4. WHEN the closing tasks are done, THE work SHALL stop for the user's review before spec 03 starts.
