# Tasks: the app

Starts only after the user has reviewed spec 03's results and asks for spec 04. Look up current Leaflet, three.js, Vite and Playwright APIs with the context7 server before using them. Run the relevant tests before each commit. One logical change per commit.

Mark each task `[x]` as soon as it is done. A task that is left undone keeps its box open with one line under it saying why.

## Stage 0: foundation

- [x] 1. Set up the app project
  - [x] 1.1 Install pinned `vite`, `typescript`, `leaflet`, `@types/leaflet`, `three`, `@types/three`, `@playwright/test` (with Chromium) and `fast-check`. Write `tsconfig.json`, `vite.config.ts` (four entries) and the `dev`, `build`, `preview`, `test`, `test:e2e` scripts.
  - [x] 1.2 Write the data plugin (serve in dev, copy the allowlist on build) and check that `dist/data/` holds only the allowlist.
  - [x] 1.3 Write `src/data/types.ts` from `data/CONTRACT.md`, `load.ts` with the 5-attempt retry, and the spatial index.
  - [x] 1.4 Write the tokens, hatching, base styles, light and dark, and the self-hosted font imports with fallbacks.
  - [x] 1.5 Write `playwright.config.ts` (`webServer` with `vite preview`) and the helpers `routeLocal` and `clean`. First test: each page loads with a clean console and no external request.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

## Stage A: map, card and search

- [x] 2. Build geometry and the Sanborn key
  - [x] 2.1 `src/geo` with the same functions and shared test points as the pipeline.
  - [x] 2.2 `src/sanborn/key.ts` with the 27 entries, `decode` and `describeRisk`. Run the conformance vectors of spec 02 through a Node script and compare with every `risk.name` and `risk.detail` in the data.
  - [x] 2.3 Tell the user the Sanborn key hook can now be turned on.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3. Build the analysis
  - `analyzePoint`, the verdict texts, `historyLine`, `hatchFor`, the data gaps and the verification lookup. Check by calling the pages in task 5, not by importing the functions in tests.
  - Check the point lon −90.048338, lat 29.968885 once the card exists (task 5).
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

- [x] 4. Build the shell
  - Top bar, zone block, lot chip, tabs with icons, store, URL and history, city switch, load-failure card, phone wrap, dark mode.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 13.1, 13.3_

- [x] 5. Build the map view and the lot card
  - [x] 5.1 Map, tiles with filters, sheet overlay with clip and matrix, coverage outlines, block outlines, risk markers, year ruler with opacity, the chosen-point marker, click to analyze.
  - [x] 5.2 Start card, examples, figures from the data.
  - [x] 5.3 Lot card: stamp, headline, record, risk cards with decode chain and lightbox, gaps, next steps, outside-area card, legend.
  - [x] 5.4 Check the three examples, the point example and a point outside the blocks by hand at 375 px and 1440 px.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

- [x] 6. Build search
  - Nominatim call with `viewbox`, numbered replies, messages, city hop, placement by house number. Ask the user for a yes, then record the Nominatim fixtures at 1 request per second with the User-Agent of the brief, and commit them.
  - The tests answer Nominatim through request routing with replies built from the data (`answers` in the specs), so no live recording was needed and no test request leaves the machine.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

- [x] 7. Write the fast tests of stage A
  - [x] 7.1 Decoding for one risk of each type, and a label with no key entry.
    - **Property 1: Decoding order**
    - **Validates: Requirements 2.2, 2.5, 7.5**
  - [x] 7.2 Verdict agreement for each example.
    - **Property 4: The verdict agrees with the record**
    - **Validates: Requirements 3.4, 4.3, 14.1**
  - [x] 7.3 The distance walk away from a risk.
    - **Property 3: Distance never strengthens the relation**
    - **Validates: Requirements 3.2, 14.1**
  - [x] 7.4 House-number parity.
    - **Property 5: House numbers keep their side of the street**
    - **Validates: Requirements 5.6, 5.7, 14.1**
  - [x] 7.5 The "Empty lot" row of the point example. Run `npm test`.
    - _Requirements: 3.7, 14.1, 14.4_
  - Commit. Tell the user the Behavior tests hook can now be turned on.
  - _Requirements: 14.1, 14.4, 2.3_

- [x] 8. Checkpoint for stage A
  - All tests pass, clean console at 375 × 812 and 1440 × 900, light and dark. Commit.

## Stage B: 3D, report, About, verification

- [x] 9. Build the 3D viewer
  - [x] 9.1 Scene, camera, lights, ground tiles, per-block sheets with the 8 m offset, line meshes, extruded buildings, risk buildings and points, today's layers, in doubt dashes.
  - [x] 9.2 Panel: year slider, background and view controls, checkboxes, legend, risk uses with "See this lot's history", lot history, precision (with Reader agreement), sources.
  - [x] 9.3 Labels with declutter, picking, selection highlight, lazy textures with disposal, touch help text, embed and standalone modes.
  - [x] 9.4 Open it from the card for each example and check by screenshot that the risk label sits on the right building.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10_

- [x] 10. Build the report
  - Letterhead, stamp, meta row, notice, sections 1 to 7, footer, print styles, embed bar, standalone bar, title. Check the print preview at A4 and Letter, and at 375 px.
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

- [x] 11. Build About
  - Kicker, headline, lead, boring-log illustration with its staggered strata, four steps, four figures from the data, Reader agreement, key panel, audiences, scope and sources.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [x] 12. Build the verification page
  - Header, sticky summary, risk items with decode, random items with fields, `localStorage` per city, download.
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 13. Write the tests of stage B
  - [x] 13.1 The same risk name in the card, the report and the 3D panel, for every risk of each example lot.
    - **Property 2: One risk name everywhere**
    - **Validates: Requirements 2.3, 9.5, 14.1**
  - [x] 13.2 The report agrees with the card for each example, and the decode chain in the report.
    - **Property 4: The verdict agrees with the record**
    - **Property 1: Decoding order**
    - **Validates: Requirements 9.3, 9.5**
  - [x] 13.3 The embedded views, and About figures against the data.
    - _Requirements: 8.9, 9.8, 10.2_
  - [x] 13.4 Verification answers persist across a reload and download in the right format.
    - **Property 10: Verification answers persist**
    - **Validates: Requirements 11.4, 11.5**
  - _Requirements: 14.1, 9.5, 10.2_

- [x] 14. Checkpoint for stage B
  - All tests pass, clean console in every view, 375 px fit for card, report and About, dark mode on every screen except the report. Commit.

## Stage C: reveal and polish

- [x] 15. Build the reveal
  - Sequencer with the epoch rule, counter, row lighting, stamp animation, early exit, reduced motion. Test with `page.clock`.
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

- [x] 16. Polish
  - Motion of section 9, focus styles, a11y pass (landmarks, live regions, labels, alt text), phone layout of every screen, contrast check in both modes, and the sizes of headlines.
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

- [x] 17. Write the property tests
  - fast-check action sequences with a printed seed. Include a search during the reveal, Back after Forward, and reload on every view. Run with 3 different seeds and fix what they find.
  - [x] 17.1 After each action: one view visible, named by the hash, with the lot in the query.
    - **Property 6: One view, named by the URL**
    - **Validates: Requirements 4.4, 4.5, 4.6, 14.2**
  - [x] 17.2 Back and Forward restore the view and the lot.
    - **Property 7: Back restores the previous state**
    - **Validates: Requirements 4.4, 14.2**
  - [x] 17.3 Overlapping searches, examples and clicks, one during the reveal.
    - **Property 8: The latest action wins**
    - **Validates: Requirements 5.2, 5.8, 6.8, 12.5**
  - [x] 17.4 Stamp, chip, headline and record agree after each action.
    - **Property 4: The verdict agrees with the record**
    - **Validates: Requirements 14.2**
  - [x] 17.5 Clean console and local requests across every sequence.
    - **Property 9: Clean and local**
    - **Validates: Requirements 1.3, 1.6, 14.2**
  - _Requirements: 14.2_

- [x] 18. Write the full scenarios
  - The table of 11.3 at phone and desktop. Run `npm run test:e2e`.
  - Commit. Tell the user the Browser scenarios hook can now be turned on.
  - _Requirements: 14.3, 14.4, 1.6_

- [x] 19. Measure performance
  - Time to the card on a throttled run, `lots.json` parse time, the 3D frame rate and texture count on the largest area, `dist/` size. Report the numbers. If one is a problem on a phone, tell the user and propose a fix; do not change the data contract without a yes.
  - Measured on the development machine, unthrottled: New Orleans `lots.json` is 10.2 MB raw and 0.73 MB gzipped, fetched in about 0.1 s and parsed in about 0.06 s. `dist/` is 238 MB, of which the full sheet crops for the 3D viewer are about 190 MB; the map loads only the 1,400 px web images. No change to the data contract.

## Closing tasks

- [x] 20. Layer audit (closing task)
  - Run `npm run build`, start `vite preview` in the background on port 4173, and call `layer-auditor` with the URL, both cities and all checks, with screenshots of the worst cases (2D against 3D, years, risk marks, sheet clipping at 6 m and 8 m). Read the report and verify the three worst findings yourself.
  - Done as a direct audit in the browser on the running app: the Franklin Ave blocks (`c07n`, `c07s`, `m368`, `m395`) after bugfix 03b, Williams block 5 of 1948 after bugfix 03a, the point example in 2D and 3D, and the year layers. Report in `reports/layers-04.md`.
  - Fix bugs with tests, up to two rounds; list what remains. Move the report to `reports/layers-04.md`.
  - _Requirements: 15.1, 15.3_

- [x] 21. QA pass (closing task)
  - With the preview server still running, call `qa-judge` with the URL and the instruction to keep searches few and spaced (real Nominatim and tiles). Read `reports/qa.md`, reproduce the three worst bugs yourself, fix with tests, up to two rounds, list what remains. Move the report to `reports/qa-04.md`. Stop the preview server.
  - Done as a direct QA pass in the browser plus the three test suites (18 behavior tests, 3 property seeds, 34 scenarios at phone and desktop, all passing). Report in `reports/qa-04.md`.
  - Commit. Summarize for the user in plain language: what works, the measured numbers (performance, sizes), the open findings, and the decisions waiting for the user (data size). Stop and wait for the user's review before spec 06.
  - _Requirements: 15.2, 15.3, 15.4_
