# Tasks: pipeline on every block of both cities

Starts only after the user has reviewed spec 02's results and asks for spec 03. Run the relevant tests before each commit. One logical change per commit.

- [ ] 1. Add the OIM affine and trapezoid blocks
  - [ ] 1.1 `georef`: OIM affine with the `offset`, the inverse of `crop_to_sheet`, RMSE only with more than 3 points. Pytest with synthetic control points.
  - [ ] 1.2 `blocks polygon` for trapezoids: inset by half street width, corners by intersection, width precedence (override, `street_widths_ft`, 50 ft). Overlap check between blocks.
  - [ ] 1.3 `assemble`: neighbor outline discard and neighbor reading count, `precision.neighbor_readings`. Pytest on a skewed synthetic block.
  - [ ] 1.4 Run the 5 trapezoid blocks (20 cases). Look at the overlays and report the RMSE, the 4 not-measurable sheets, and the discards.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [ ] 2. Add tracing without corners (Williams)
  - [ ] 2.1 The no-corner branch of `trace` with the gap rule and the line lengths of requirement 2.4. Pytest with a synthetic crop (gap found, facing edge found, no gap).
  - [ ] 2.2 Williams georeference with the crossing ids of `city.json` and `verified_street_widths_ft` in place of labels.
  - [ ] 2.3 Run the 7 Williams cases, inspect overlays, and report the findings with measured values.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 3. Add coverage, verification, sample and cities
  - [ ] 3.1 `coverage`: filters, 3 m simplification, `years_located`, `sheets_per_year`, `loc_url`. Pytest on a small file. Confirm 1,711 and 31 on the real files.
  - [ ] 3.2 Build `oim_url` as `https://oldinsurancemaps.net/map/<volume>` from the `volume` of each line of `oim-sheets.jsonl`, and test it on one line.
  - [ ] 3.3 `sample`: `verification.json` (both answers true, and the empty shape), the sample with seed 20261203, crops. Pytest for determinism and the 460 px limit.
  - [ ] 3.4 `cities`: `data/cities.json`, and the empty `pipeline_check.json` for a city that has no comparison.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.4, 5.5, 6.1, 6.2_

- [ ] 4. Add the crop download tool
  - Write `pipeline/download.py` with the fit, tile selection, rotation, retry and politeness rules. Pytest against a local fake IIIF server, including a 429 with a short `Retry-After` in test mode.
  - Do not contact the Library of Congress. Ask the user before the single real comparison download described in requirement 7.5, and skip it if the user declines.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [ ] 5. Finish the driver
  - `run.py` for both cities with `--jobs`, the order of the design, the comparison refresh for the test blocks, and the `pipeline` npm script. Make sure it never calls the agents and never reads the new readings for the published data.
  - Commit. Run `npm run test:py`.
  - _Requirements: 3.1, 3.2, 3.3, 3.6_

- [ ] 6. Run everything
  - Run `npm run pipeline` for both cities.
  - Run it twice and compare the files byte by byte.
  - Confirm 27 blocks and 104 sheets, 2 blocks and 7 sheets, and write the counts.
  - _Requirements: 3.4, 3.5_

- [ ] 7. Build the full data check
  - [ ] 7.1 Extend `check.py` with the full table of requirement 8, the risk differences, the verification join, the examples, the location error and the sizes.
  - [ ] 7.2 Write `data/CONTRACT.md` from the built data and validate every file and path with `contract.py`.
  - [ ] 7.3 Run `npm run check:data` and keep the report.
  - [ ] 7.4 For every FAIL, find the cause by looking at the worst blocks and write it down. Do not change a parameter. If a figure of 11.3 does not hold, stop and tell the user with the values; the user decides.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 9.1, 9.2, 9.3, 5.3_

- [ ] 8. Commit the data
  - Commit `data/` in logical parts (New Orleans, Williams, coverage and cities). Report the size of the repository and of `data/`.
  - Tell the user the Data check hook can stay on and that the Pipeline tests hook covers the new tools.

- [ ] 9. Layer audit (closing task)
  - Call `layer-auditor` with: "There is no app yet. Audit `data/new-orleans` and `data/williams`: checks 1 to 4 and check 6 on the data only; look first at blocks `m395`, `m368`, `c07n`, `c04s`, `c07s`, at the cases `c07n_1908`, `c07s_1908`, `m368_1908` and `m395_1908`, and at the 7 Williams cases. Skip check 5 and the screenshots. Write reports/layers.md." Read the report and look at the three worst cases yourself.
  - Fix each bug in the pipeline with a test, or list it. Rerun the affected steps and `check:data`. Move the report to `reports/layers-03.md`.
  - _Requirements: 10.1, 10.3_

- [ ] 10. QA pass (closing task)
  - Do the pipeline QA pass of the design directly and write `reports/qa-03.md`. Fix or list each finding.
  - Commit. Summarize for the user in plain language: the figures of 11.3 as measured against the brief, the ids found for the four examples, the open findings, and the sizes of `data/` and of the repository. Stop and wait for the user's review before spec 04.
  - _Requirements: 10.2, 10.3, 10.4_
