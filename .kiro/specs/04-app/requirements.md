# Requirements: the app (work order step 4)

## Introduction

The app is a static site, Vite + TypeScript, that reads the files of `data/` (BRIEF.md section 5) and lets a person check a lot: the map with the sheets, the lot card, the 3D viewer, the printable report, About and the verification page. It is built in three stages, in the order of the brief: map, card and search; then 3D, report, About and verification; last, the reveal and the polish.

The screens, texts, numbers and behavior are those of BRIEF.md section 8, the analysis of section 7, the key of section 6 and the design of section 9. The requirements below say what to check and cite the sections. They do not restate the brief's tables and copy: the exact texts of section 8 and the verdict table of section 7 are the expected values of the tests.

The data comes from spec 03 and is described in `data/CONTRACT.md`. This spec does not change the pipeline. If the data lacks something the app needs, the gap is reported to the user.

## Requirements

### Requirement 1: Foundation

**User story:** As the author, I want a build that serves the pages and the data and a test setup that stays local, so that every later task can be checked in a real browser.

1. WHEN `npm run build` runs, IT SHALL produce `dist/` with `index.html`, `viewer.html`, `report.html` and `verify.html`, and `dist/data/` holding only the files the app reads (`cities.json`, each city's `lots.json`, `coverage.json`, `verification.json`, `pipeline_check.json`, `verification/`, `sheets/`, `crops/`).
2. WHEN `npm run dev`, `preview`, `test` and `test:e2e` are run, THEY SHALL exist and `test` and `test:e2e` SHALL build first and start `vite preview` through Playwright's `webServer` setting and stop it at the end.
3. WHEN a test runs, EVERY request SHALL stay local: Nominatim from recorded fixtures through request routing, `tile.openstreetmap.org` with one local blank tile, and any other request outside the origin SHALL fail the test (the fonts are self-hosted and load from the site).
4. WHEN data is fetched, THE loader SHALL try up to 5 times with waits of 300 ms times the attempt number.
5. WHEN the page loads in light or dark mode, THE color tokens, hatching, type and backgrounds of BRIEF.md section 9 SHALL apply, and the report SHALL stay light.
6. WHEN the console is watched in any test, IT SHALL show no error, no uncaught exception and no failed request.

### Requirement 2: Geometry and the Sanborn key

**User story:** As the author, I want one decoding of the key and one set of geometry helpers, so that the card, the report and the viewer cannot disagree.

1. WHEN `src/sanborn/key.ts` is read, IT SHALL hold the 27 entries of BRIEF.md section 6 in order with sheet text, period English, today's meaning, risk mark and pattern.
2. WHEN `decode(label)` runs, IT SHALL return each matching entry once, sorted by the position of its first match.
3. WHEN `describeRisk(type, label, use)` runs for every risk label in the data, ITS name and detail SHALL equal the `risk.name` and `risk.detail` written by the pipeline, and SHALL pass the conformance vectors of spec 02.
4. WHEN geometry helpers run, THEY SHALL give the local meters, polygon offset, point in polygon and distances of section 4 and section 10, with the same results as the pipeline on the shared test points.
5. WHEN a risk label matches no entry of the key ("CONC. F.", "AUTO SALES & SERVICE", "REP. & STGE GARAGE …"), THE card and the report SHALL show the label and the detail and no decode chain.

### Requirement 3: Analysis of a point

**User story:** As a buyer, I want one analysis of my lot behind the card and the report, so that both say the same thing.

1. WHEN `analyzePoint(data, coverage, lon, lat)` runs, IT SHALL round the coordinates to 6 decimals and choose the block whose `block_m` contains the point, else the nearest processed block within 15 m, else report the point outside the read area.
2. WHEN a risk is classified, ITS relation SHALL be on site (3 m or less; 10 m for a risk point), adjoining (25 m), nearby (60 m) or in the area (150 m, context only), by distance to its outline (0 inside) or to its point, and the list SHALL be sorted by distance, then year.
3. WHEN the lot history is built, EACH city year SHALL show whether a sheet of that block and year covers the point (`corners_m`), the buildings that contain the point (else the on-site risk building within 8 m, else the nearest building within 8 m marked next door), and the on-site risk of that year.
4. WHEN the verdict is chosen, IT SHALL be red with any risk on site, amber with any adjoining or nearby, green otherwise, gray outside the read area, with the stamp, headline and advice texts of section 7, including "a" or "an" before the lowercase risk name and the years behind the stamp joined with " · ".
5. WHEN the data gaps are listed, THEY SHALL be the four sentences of section 7 with the years computed from the data (years without a sheet, located years not read, the year after which there are no public sheets, readings in doubt).
6. WHEN a history row is written, IT SHALL follow `historyLine` of section 7 ("No sheet for this spot", "<use> · <material> · N floors", "Unlabeled building", "Empty lot", " (next door)", the risk suffix with "at <d> m" or "on site"), and `hatchFor` SHALL give dense, loose or none.
7. WHEN the point lon −90.048338, lat 29.968885 is analyzed, THE 1951 row SHALL read "Empty lot · Gas station on site («CONC. F.»)".
8. WHEN a risk is checked for verification, IT SHALL be found by block, year and its stored `risk.label` in `verification.json`, and a `date` of null SHALL mean no verification exists for the city.

### Requirement 4: Shell, URL and navigation

**User story:** As a user, I want one page with four views, a back button that works and a link that reopens my lot.

1. WHEN a page is open, THE top bar SHALL be 58 px with the 3 px dense-hatching strip, the logo and wordmark, the zone block ("<SHORT NAME> / <description up to " (" or ":">"), the lot chip when a lot is chosen, and the tabs Map, 3D, Report and About with line icons.
2. WHEN no lot is chosen, THE Report tab SHALL be disabled with the title "Pick a lot first".
3. WHEN a lot is chosen, THE chip SHALL show the verdict swatch and "<address, or block name up to " (", or lat, lon with 5 decimals> · <stamp>", have the title "Back to the lot card on the map", and open the Map view on click.
4. WHEN the view changes, THE hash SHALL be none, `#3d`, `#report` or `#about`, a history entry SHALL be pushed, and Back and Forward SHALL restore the view, and the lot when the query names another city or lot, or clear the lot when the query has none.
5. WHEN a lot is chosen, THE query SHALL be `?city=<id>&lon=<6 decimals>&lat=<6 decimals>&address=<text>` and SHALL be replaced, not pushed.
6. WHEN a URL with `lon` and `lat` is opened, IT SHALL open that lot at zoom 18 without the reveal, in the view named by the hash, and Report without a lot SHALL fall back to Map.
7. WHEN the city is switched with the segmented control, THE search box, status line, marker and lot SHALL clear, Report SHALL disable, `?city=<id>` SHALL be set, the map SHALL fit all blocks (padding 30 px, zoom 18 at most), and the default city SHALL be `new-orleans`.
8. WHEN a city fails to load, THE app SHALL show the card "Couldn't load the data for <city>" with "Reload the page. (<error>)".

### Requirement 5: Search

**User story:** As a buyer, I want to type an address and land on the right lot, even when the geocoder puts it in the roadway.

1. WHEN the form is submitted, THE app SHALL call Nominatim once with `format=jsonv2&limit=1` and a `viewbox` of the city center ±0.08° longitude and ±0.06° latitude, label the field "Search address" with placeholder "Lot address", and show "Searching…" while waiting.
2. WHEN a reply arrives after a newer search, an example or a map click, IT SHALL be dropped.
3. WHEN nothing is found, THE status SHALL read "Couldn't find «<query>». Try number and street, or tap the map." plus " (The card is still for the previous spot.)" when a lot is open, and the open card SHALL stay as it was.
4. WHEN the request fails, THE status SHALL read "The search didn't respond; tap the map directly."
5. WHEN a result is found, THE status SHALL show the first three comma parts of the result, and a result within 0.3° of another city's center SHALL open that city first without refitting the map.
6. WHEN the query starts with a 2 to 5 digit number, THE app SHALL look for buildings from sheets of 1908 or later within 80 m whose label contains that number, preferring the latest year, then the nearest, count a range such as "2380-2382" or "2380-82" for its own parity only, place the lot at the building's centroid (mean of its outline vertices), and add " · placed by the number written on the <year> sheet".
7. WHEN the number belongs to a building on one side of the street, THE lot SHALL be on the side with that parity.
8. WHEN two searches are made in a row, THE box, the URL and the card SHALL show the second.

### Requirement 6: Map view

**User story:** As a buyer, I want to see the old sheet over today's map and move through the years.

1. WHEN the Map view is open on desktop, IT SHALL show the map on the left and a 460 px panel on the right, and on a phone (820 px and narrower) the map at 56vh with the panel below.
2. WHEN no lot is chosen, THE start card SHALL show the headline "What was under your lot?" with "under" highlighted, the line "Gas stations, repair shops, dry cleaners and buried tanks, read from the insurance maps of <first year> to <last year>.", the example chips, three figures ("<n> buildings read", "<n> blocks", "<n> risk uses") computed from the data, and the city description.
3. WHEN an example is clicked, IT SHALL open the lot directly with the reveal and without a search. THE building examples SHALL be defined by address and by the label their building must find, resolved against the data to exactly one building and opened at the mean of its outline vertices: "3042 St Claude Ave · dry cleaner" (`c11s`, 1951, label contains DRY CLEAN'G), "3201 St Claude Ave · gas station" (`c14n`, 1951, label starts with FILLG. STA.), "101 N 1st St · gas station" (`m6`, 1948, label GAS & OIL, address starting 101 N 1st St) and "Bill Williams Ave (Route 66) · dry cleaner" (`m5`, 1948, label contains DRY CLEAN). "2381 St Claude Ave · St. Roch Market" SHALL open the point lon −90.052174, lat 29.969421. Building ids can differ from those in the brief.
4. WHEN an example does not resolve to exactly one building, ITS chip SHALL be hidden, and the tests SHALL fail.
5. WHEN the map is drawn, IT SHALL use OpenStreetMap tiles in grayscale (the dark-mode filter in dark mode) with the attribution of section 8.2, and the sheet of each block of the chosen year as a CSS `matrix()` image in its own pane, clipped to its block polygon offset 6 m outward, re-placed on zoom and during the zoom animation.
6. WHEN a year is chosen, THE located sheets of that year (coverage) SHALL show as faint dashed outlines, each block's outline as a dashed ink line (filled acid at 12% on Today), and the risk markers of that year (all years on Today) as 16 px hatched circles with the tooltip "<year> · <risk name>".
7. WHEN the year ruler is used, IT SHALL list "Sheet", the city years and "Today", an opacity slider (0 to 1, step 0.05, default 0.92), and opening a city SHALL select its latest year.
8. WHEN the map is clicked, THAT point SHALL be analyzed without the reveal, keeping the zoom, and any pending search SHALL be cancelled.
9. WHEN a lot is chosen, THE address SHALL go into the search box, the marker (30 px white circle with an ink crosshair) SHALL move, the card SHALL render, Report SHALL enable, the chip SHALL appear, the sheet year SHALL jump to the year of the on-site risk if any, and the map SHALL center on the lot (zoom 18, or the current zoom when higher, for an address).

### Requirement 7: Lot card

**User story:** As a buyer, I want the verdict, the evidence and what to do next in one place.

1. WHEN a lot inside the read area is analyzed, THE card SHALL show the stamp, the headline, the advice, the place line, the buttons "Printable report" and "See in 3D", the lot record, the risk uses with evidence, "What we don't know" and "Next steps" with the registry link and the link "Verify the readings →".
2. WHEN the lot record is drawn, IT SHALL list Today on top and the oldest year at the bottom, with a material swatch, the row text, a 34 px hatching column, bold rows for on-site risks, the highlighted year of the map, and a tap on a year row (title "See the <year> sheet on the map") SHALL switch the map to that sheet.
3. WHEN the Today row is written, IT SHALL show the OSM name, "Unnamed building in OpenStreetMap" or "No building in OpenStreetMap".
4. WHEN a risk card is drawn, IT SHALL show the 104 px evidence crop (a tap opens it full screen and a tap closes it), "<year> · <risk name>" with its distance tag, "The sheet reads" and the label, the decode chain, the detail, the sheet link to the Library of Congress, and "Read by … · reviewed by … · verified by a person." with each part only when it applies, plus the tag "reading in doubt" for a building in doubt that is not verified.
5. WHEN the decode chain is drawn, EACH abbreviation found SHALL show as chip → period English (mono) → today's meaning, risk abbreviations on acid with the meaning in bold, in label order, each entry once.
6. WHEN there are no risks within 60 m, THE card SHALL read "None on site or within 60 m." and a collapsed "<n> more in the area (60-150 m)" SHALL list the rest.
7. WHEN a point is outside the read area, THE card SHALL show the gray stamp, "Outside the read area", "Underlot read the blocks outlined on the map: <zone>.", any risk uses within 150 m, and "Library sheets for this point" listing the located sheets that cover it per year, linked to the Library of Congress.
8. WHEN the side panel ends, IT SHALL show the Legend and the line with the link to About.

### Requirement 8: 3D viewer

**User story:** As a consultant, I want to see the block in 3D year by year, with the risk labeled on the building.

1. WHEN `viewer.html` opens, IT SHALL load the blocks within 230 m of the focus (`id`, else `lon` and `lat`, else the latest risk building), today's buildings within 290 m and the years with sheets there, and show "Loading the block…" meanwhile.
2. WHEN the scene is drawn, IT SHALL use the camera, lights, ground tiles, per-block sheet meshes with the 8 m offset and stacked heights, line-drawing meshes, extruded buildings at 3 m per floor, risk buildings, risk points, today's streets, footprints and buildings of BRIEF.md 8.3, with colors from section 9.
3. WHEN the controls are used, THE year slider and its "Today" tick, the background control ("Sanborn sheet", "Sheet over map", "Today's map", "Lines only"), the sheet opacity (0.15 to 1, default 0.85), the "3D" and "Outlines on the map" control and the five checkboxes SHALL behave as in section 8.3.
4. WHEN a sheet texture is needed, IT SHALL load only the selected year's textures, and dispose the ones that leave the scene.
5. WHEN risk labels are shown, THEY SHALL read "⚠ <risk name>" with the sheet title part, year and label as in section 8.3, and every 160 ms the overlapping ones SHALL be hidden, nearest to the camera first.
6. WHEN a building, point or today's building is tapped (movement under 5 px), IT SHALL highlight and fill "Lot history" with the text of section 8.3.
7. WHEN the panel is drawn, IT SHALL list the legend, the risk uses sorted by year (each with "See this lot's history"), the collapsed "Precision and AI checks" (with "Reader agreement" when `totals.compared` is above 0), "Verify the readings →" and "Sources".
8. WHEN the viewer is opened from the card, IT SHALL open on the on-site risk and its year, else on the most recent building at the point, and carry `lon` and `lat` for the way back.
9. WHEN the viewer is embedded with `embed=1`, ITS header and back links SHALL hide, and standalone it SHALL show "← Back to the map" with the same city and point.
10. WHEN the device is touch (`pointer: coarse`), THE help text SHALL read "Drag to rotate · pinch to zoom · tap a building", else "Drag to rotate · scroll to zoom · tap a building".

### Requirement 9: Report

**User story:** As a consultant, I want a printable page I can hand to an environmental professional.

1. WHEN `report.html` opens, IT SHALL be on light paper, 900 px wide at most, with the letterhead, stamp, headline, advice, meta row, the notice, and sections 1 to 7 as in section 8.4.
2. WHEN the sources table is drawn, EACH located year SHALL show its sheets, "Yes" for read and "No (pending)" for not read, and the Library of Congress link.
3. WHEN the risk findings are drawn, EACH SHALL carry the 200 px crop, "<year> · <name>: <relation> (<d> m)", the decode chain, the detail, the evidence, the source and who read it, or "No risk uses within 150 m on the processed sheets."
4. WHEN the method section is drawn, IT SHALL use the first wording when any block of the city uses `oim_control_points` and the second otherwise, join the readers with " and ", write the review sentence only when `risk_review` has proposals, and show the per-sheet table of the block (year, location error as "<n> m" or "not measurable", reader, readings with an outline, outlines in doubt).
5. WHEN the report and the card describe the same lot, THE stamp, headline, risks and record SHALL be the same.
6. WHEN the report is printed, THE bar SHALL hide, hatching and stamps SHALL keep their colors, and the title SHALL be "Underlot · Report · <address or block or city>".
7. WHEN the report is viewed at 375 px, ITS tables SHALL fit with long links wrapping, and under 700 px the findings SHALL stack with the crop at full width.
8. WHEN the report is embedded, IT SHALL show the bar "Print or save as PDF" and "Ready to hand to an environmental professional."; standalone, "Print or save as PDF" and "← Back to the map".

### Requirement 10: About

**User story:** As a visitor, I want to understand what the app reads, how, and what it does not claim.

1. WHEN About opens, IT SHALL show the kicker, the headline "A lot's use history, in seconds", the lead and the boring-log illustration with its five strata.
2. WHEN the four steps and the four figures are drawn, THE counts SHALL come from the data (located sheets, buildings, risks, the median of the measurable location errors at index ⌊n/2⌋ over n sheets, and "<v>/<N> risks verified by a person, after the model review", or "<r>/<N> risks reviewed" with "(<k> false proposals discarded)" when the city has no verification).
3. WHEN "Reader agreement" is shown, IT SHALL read `pipeline_check.json` and appear only when `totals.compared` is above 0.
4. WHEN the key panel is drawn, IT SHALL show the four colors, the first 9 risk abbreviations plus CONC. FL., D., S. and A., the symbols with their examples, and the sentence "Underlot recognizes 27 abbreviations." with 27 taken from the key.
5. WHEN "Who it's for", "Its scope" and "Sources" are drawn, THEY SHALL carry the text of section 8.5, with the last year from the data and the link to the verification page.

### Requirement 11: Verification page

**User story:** As the author or a reviewer, I want to confirm the readings by looking at them.

1. WHEN `verify.html?city=<id>` opens, IT SHALL show the header, the sticky summary ("Reviewed: <n>/<N>", "Risks confirmed: <n>/<risks>", the agreement of each random-building field, "Download results") and the two lists of section 8.6.
2. WHEN a risk item is drawn, IT SHALL show its crop, the line "<i>. Building <id> | No outline · <block> · <year> sheet · read by … · reviewed by …", "Underlot reads it as <name>:" with the decode chain, and the questions "Legible?" (Yes, No, Can't tell) and "In place?" (Yes, No), each with a text field.
3. WHEN a random building is drawn, IT SHALL show Material, Floors, Use, Risk and Outline with Right and Wrong and a correction field.
4. WHEN an answer is given, IT SHALL be saved in `localStorage` per city (yes true, no false, can't tell null), and a reload SHALL restore it.
5. WHEN results are downloaded, THE file SHALL be `verification.json` in the format of `assets/<city>/verification.json` plus `seed` and the random-building answers.

### Requirement 12: The reveal

**User story:** As a visitor, I want to watch the sheets stack up on my lot before the verdict.

1. WHEN a lot is opened from a search or an example inside the read area, and `prefers-reduced-motion` is off, THE map SHALL fly to the lot at zoom 18 in 1.1 s while the sheets of blocks within 400 m preload, and start the sequence after both, or after 4 s.
2. WHEN the sequence runs, THE sheets SHALL go oldest to newest, only years with a sheet, 720 ms each and 1,000 ms on the final year (the on-site risk year, else the year on the ruler when it started), with the counter (year in Barlow Condensed 64 px on acid with a 2 px ink border, "SANBORN SHEET" under it; 40 px on a phone).
3. WHEN a year of the record lights up, THE unseen rows SHALL stay at 18% opacity and the stamp, headline, advice, place line and buttons SHALL stay hidden.
4. WHEN the sequence ends, THE counter SHALL hide, the map SHALL settle on the final year and the verdict SHALL arrive with the stamp animation.
5. WHEN the record or ruler is tapped, or a new search, example or map click happens, THE sequence SHALL end at once and show the result.
6. WHEN `prefers-reduced-motion` is on, THE reveal SHALL go straight to the result and all transitions and animations SHALL be off.

### Requirement 13: Phone, dark mode and accessibility

**User story:** As an Android Chrome user, I want everything to fit and read well.

1. WHEN the width is 820 px or less, THE top bar SHALL wrap (logo and chip at most 52vw on the first line, zone hidden, tabs on a 42 px second line that scrolls sideways), the page SHALL scroll as a whole, the year ruler SHALL move to the top right, compact and without labels, and the headlines SHALL shrink to the sizes of section 8.7.
2. WHEN the width is 375 px, THE map, card, report and About SHALL fit with no sideways scroll.
3. WHEN dark mode is on, THE tokens, map filter, 3D background and risk text color SHALL follow section 9 and section 8.8.
4. WHEN a control is used by keyboard, IT SHALL show the focus style of section 9, and every button, tab, input and the enlarged crop SHALL be reachable and operable.
5. WHEN the page is read by a screen reader, THE search status SHALL be a live region, the active tab SHALL be marked, inputs SHALL be labeled, and evidence crops SHALL have alt text.

### Requirement 14: Behavior tests (BRIEF.md 11.1 and 11.3)

**User story:** As the author, I want tests that use the app like a person, so that a change cannot break a flow silently.

1. WHEN `npm test` runs, THE fast set at 375 × 812 in Chromium SHALL cover: the decoding chain for one risk of each type (label → abbreviation → period English → meaning, in order, each once, and the same risk name in the card, the report and the 3D panel); the verdict agreeing across stamp, chip, headline and report for each example; the distance relation going on site → adjoining → nearby → in the area → none, never stronger, along a line of points away from a risk; a house-number search picking the side with that parity; and the "Empty lot · <risk> on site" row.
2. WHEN the property tests run, RANDOM action sequences (search, map click inside and outside blocks, year change, view change, Back, Forward, reload) SHALL leave one view visible with the hash naming it and the query holding the lot, Back returning to the previous view and lot, the stamp, chip, headline and record agreeing, and the console clean. A failure SHALL print the seed.
3. WHEN `npm run test:e2e` runs, THE table of BRIEF.md 11.3 SHALL pass at phone and desktop sizes: the three examples, the point example, a point outside the blocks (with the located Library sheets), "zzqxq" with the previous card intact, two searches in a row, 3D then Back, the reveal then a tap on the record, the 375 px fit and a clean console.
4. WHEN a test needs a place on the map, IT SHALL come from the built data (a building, its centroid, a distance from a risk), not from fixed coordinates, except the two points the brief names.

### Requirement 15: Closing

**User story:** As the author, I want the app inspected by an independent agent before I review it.

1. WHEN the work of this spec is done, A layer audit SHALL run with the running app's URL, covering all the checks, and its report SHALL be saved as `reports/layers-04.md`.
2. WHEN the audit is done, THE `qa-judge` SHALL run on the same URL, and its report SHALL be saved as `reports/qa-04.md`.
3. WHEN either report lists a bug, THE bug SHALL be fixed with a test, or listed for the user with its measurement.
4. WHEN the closing tasks are done, THE work SHALL stop for the user's review before spec 06 starts.
