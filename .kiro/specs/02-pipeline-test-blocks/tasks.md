# Tasks: pipeline on the test blocks

Do not start until the user has approved the specs. Run the relevant tests before each commit. One logical change per commit.

- [x] 1. Set up the repository and tooling
  - Run `git init -b main` in the project folder, set the local identity, write `.gitignore`, and make the first commit with `BRIEF.md`, `assets/` and `.kiro/`.
  - Install `opencv-python-headless`, `shapely` and `pytest`, pin them with numpy and pillow in `requirements.txt`. Create `package.json` with `pipeline`, `test:py` and `check:data`.
  - Create `pipeline/` with `params.py`, `common/`, `tests/`, and a `conftest.py` that builds temporary fixtures.
  - Confirm `git status` is clean under `assets/`.
  - Put every constant of BRIEF.md section 4 that later tasks use in `params.py` with its name and a comment citing the step. Later tasks add to it and never inline a constant.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.5_

- [x] 2. Build the Sanborn key in Python
  - [x] 2.1 Write `pipeline/common/key.py` with the 27 entries, `decode` and `describe_risk`, patterns ported flag for flag.
  - [x] 2.2 Write `pipeline/tests/fixtures/key_vectors.json` from the 35 risk labels in the assets (after corrections) plus one synthetic case per rule of the table, and a pytest that runs them. Check the output with the JavaScript patterns of the brief in Node for the same vectors.
  - [x] 2.3 Write `sanborn-key.md`.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 3. Build shared geometry and city access
  - [x] 3.1 `common/geo.py`: local meters (both directions), similarity fit with RMSE, affine apply and inverse, polygon helpers, with round-trip tests.
  - [x] 3.2 `common/city.py`: cases, crossings, reading and corrections file resolution (`data/` before `assets/`).
  - [x] 3.3 `common/contract.py`: validators for the `lots.json` structure of section 5.
  - _Requirements: 2.1, 2.3, 9.1, 10.9_

- [x] 4. Build tracing (step 2, with corners)
  - [x] 4.1 Ink mask, long lines (gap closing, run lengths, merging), and tests on a synthetic crop.
  - [x] 4.2 Block edges from `block_corners_px` with snapping and the facing edge.
  - [x] 4.3 Colors with the yellowed-paper rule.
  - [x] 4.4 Cells, parts, strips, crayon marks, outlines, ids, simplification, `dropped` with reasons.
  - [x] 4.5 Write the pytest for tracing (yellowed paper, four colors, yard, crayon mark, thin strip).
  - [x] 4.6 Run on the 7 cases and look at each result as an overlay in `.tmp/overlays/`. Report the readings-with-outline ratio of the assets readings per case. If a case looks wrong, stop and report before changing anything.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 13.2_

- [x] 5. Build the block tool (step 1)
  - [x] 5.1 `blocks generate`: the corridor rule; test that every `c` block of New Orleans `city.json` is generated with the same streets, and write the differences to the report.
  - [x] 5.2 `blocks polygon`: rectangle from traced edges for non-trapezoid blocks; trapezoid flag with the 5° rule.
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 6. Build street widths and similarity georeference (steps 5 and 6)
  - [x] 6.1 `widths`: centers, measured and labeled widths, the four statuses; pytest for the 10% rule.
  - [x] 6.2 `georef`: similarity from the 4 street centers to the `osm.json` crossings, RMSE when more than 3 points; pytest with known crossings within 0.1 m.
  - [x] 6.3 Run both on the 7 cases and list the measured widths, labels, statuses and RMSE.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 13.3, 13.5_

- [x] 7. Build reading import and review merge (steps 3 and 4)
  - [x] 7.1 `strips`: cut and annotate, with `index.json`; look at two strips to confirm the ticks match the full-crop coordinates.
  - [x] 7.2 `readings`: import check, Spanish mapping, `discarded` reasons; pytest with the three problems.
  - [x] 7.3 `review`: `list` and `merge`, with the `--reviewer` rule for `reviewed_by`.
  - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 7.2, 7.3, 13.6_

- [x] 8. Build assembly (step 7)
  - [x] 8.1 Outline filters with reasons, ownership by contain or 12 px, building fields and floors source, doubt reasons.
  - [x] 8.2 Risks: `describe_risk`, cut label, evidence text, risk points, `reviewed_by`.
  - [x] 8.3 History, today, `iou_osm`, `osm_id`.
  - [x] 8.4 Precision per sheet with the OSM agreement figures, and `risk_review`.
  - [x] 8.5 Write `lots.json` and validate it with the contract validator. pytest for the assembly cases.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 13.4_

- [x] 9. Build images (step 8 and evidence crops)
  - Evidence crops (ink 6 px and acid 3 px lines, margin, size, quality), web version, line drawing from the same `ink_mask()` as the tracing. The full crop is not copied: read it from `assets/` and record `sheets/<case>.jpg` as the `image` path. Check one of each by eye.
  - _Requirements: 11.1, 11.2_

- [x] 10. Build the driver and the end-to-end test
  - `pipeline/run.py` with `--only`, `--reviewer`, the order of the design, and the `pipeline` npm script. A failing case prints its case and cause, the run goes on with the other cases, and the exit code is 1 (test it with one broken case in a fixture).
  - pytest: `c11s` from `assets/` to `data/` (buildings, risks, precision, contract). Run it. Run the whole chain twice and compare the files (byte-identical).
  - Commit. Tell the user the Pipeline tests hook can now be turned on.
  - _Requirements: 2.2, 2.4, 13.1, 13.7_

- [x] 11. Read the test blocks again (step 3)
  - Cut strips for the 7 cases. Call `sanborn-reader` for each, in batches of at most 4 in parallel, with the prompt of the design. Fix every problem the reading-schema hook lists. Read each agent's summary and open its file: count the readings, the unsure ones and the risks.
  - Import the 7 files. List every discard. These readings are for the comparison only; the published data keeps using the `assets/` readings.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 12. Review the risks (step 4)
  - Run `review list`. Call `risk-reviewer` for `new-orleans` with the prompt of the design. Read `reports/risk-review-new-orleans.md`, spot-check 2 decisions on the crops, and confirm `data/new-orleans/corrections.json` has the `risk_review` entries.
  - _Requirements: 7.1_

- [x] 13. Build the data check and measure the test blocks
  - [x] 13.1 `check.py` with the checks of requirement 12.1, the risk comparison and the example-label check (one building each).
  - [x] 13.2 The comparison run (`work/compare/`) on the new readings, reader agreement and `pipeline_check.json` with the matching rule.
  - [x] 13.3 Run the published chain on `c11s` and `c14n` from `assets/`, then the comparison. Write `reports/data-check.md`. Report every measured value. If a check with a fixed expectation fails, stop and tell the user. Do not change a parameter to pass it.
  - [x] 13.4 Commit the data. Tell the user the Data check hook can now be turned on.
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

- [x] 14. Layer audit (closing task)
  - Call `layer-auditor` with: "There is no app yet. Audit `data/new-orleans` for blocks `c11s` and `c14n`: checks 1 to 4, and check 6 on the data only. Skip check 5 and the screenshots. Write reports/layers.md." Read the report and look at the worst case yourself.
  - Fix every bug in the pipeline with a test, or list it for the user. Rerun the affected steps and the data check. Move the report to `reports/layers-02.md`.
  - _Requirements: 14.1, 14.3_

- [x] 15. QA pass (closing task)
  - `qa-judge` needs a running app, so do the pipeline QA pass of the design directly: contact sheet, each risk crop, each precision figure, a second run compared byte by byte, bad inputs, and `assets/` untouched. Write `reports/qa-02.md`. Fix or list each finding.
  - Commit. Summarize for the user in plain language: what was built, the measured results of the test blocks (reader agreement, location error, risks found against the assets), the findings that are still open, and which hooks can be turned on. Stop and wait for the user's review before spec 03.
  - _Requirements: 14.2, 14.3, 14.4_
