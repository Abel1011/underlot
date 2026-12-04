# Design: the app

Screens, copy and numbers are in BRIEF.md sections 7 to 9. This document fixes the architecture, the module interfaces, the points the brief leaves open, and how the work is staged and tested.

## Pages and build

Four HTML entries (`index.html`, `viewer.html`, `report.html`, `verify.html`), each with one entry module. Shared modules are bundled by Vite into shared chunks. three.js loads only on `viewer.html`. Leaflet loads only on `index.html`.

A small Vite plugin (`vite-plugins/data.ts`) serves `data/` at `/data/` in `dev` and copies the allowlist into `dist/data/` on `build` (`cities.json`, `*/lots.json`, `*/coverage.json`, `*/verification.json`, `*/pipeline_check.json`, `*/verification/**`, `*/sheets/**`, `*/crops/**`). Everything else in `data/` (readings, corrections, `work/`, `new-blocks/`, `CONTRACT.md`) stays out of `dist/`.

## Modules and their interfaces

```
src/data/        types.ts (mirror of CONTRACT.md), load.ts (fetch with retry), index.ts (spatial index of blocks, buildings, risks)
src/geo/         meters.ts, polygon.ts (offset, contains, distance), transform.ts (corner matrix)
src/sanborn/     key.ts (27 entries, decode, describeRisk, names of materials)
src/analysis/    analyze.ts (analyzePoint), texts.ts (verdict table), history.ts (historyLine, hatchFor), gaps.ts, verified.ts
src/shell/       topbar.ts, tabs.ts, url.ts (query and hash state), store.ts (state and events), cities.ts
src/map/         map.ts, sheets.ts (overlay and clip), layers.ts, ruler.ts, markers.ts
src/card/        start.ts, lotcard.ts, record.ts, riskcard.ts, decode.ts (chain DOM), lightbox.ts
src/search/      nominatim.ts, number.ts (placement by house number), examples.ts
src/reveal/      reveal.ts
src/viewer/      scene.ts, sheets3d.ts, buildings.ts, labels.ts (declutter), panel.ts, history.ts, precision.ts
src/report/      report.ts, sections.ts
src/about/       about.ts, illustration.ts
src/verify/      verify.ts, storage.ts
src/styles/      tokens.css, hatching.css, base.css, map.css, card.css, viewer.css, report.css, about.css, verify.css, print.css
```

### Analysis API

```ts
type Relation = 'on site' | 'adjoining' | 'nearby' | 'in the area';
analyzePoint(data: CityData, coverage: Coverage, lon: number, lat: number): Analysis
// Analysis = { lon, lat, block|null, verdict: 'red'|'amber'|'green'|'gray',
//   stamp, headline, advice, years: string,        // texts of section 7
//   risks: RiskHit[],                                // sorted by distance, then year
//   history: YearRow[],                              // one per city year, newest first
//   gaps: string[], today: TodayRow }
```

`analyzePoint` has no DOM and no fetch. The card, the report and the 3D panel call it and nothing else computes a verdict, a tier, a risk name or a history line. The 3D "Lot history" for a tapped building uses `history` stored in the building, not `analyzePoint`.

### State and URL

`store.ts` holds `{ city, lot, view, year, revealing }` and emits change events. `url.ts` is the only code that touches `location` and `history`: it writes the query with `replaceState` when a lot is chosen, pushes on a view change, and on `popstate` and `hashchange` reads the URL and calls `store.restore()`. A lot opened from a URL has no reveal. A numbered request counter in `search/` drops stale replies. A single `epoch` number increments on every search, example or map click, and every async continuation (search reply, preload, reveal step) compares its epoch before it writes to the UI.

### Sheet overlay (map)

For each block of the chosen year, one `<img>` of `image_web` in a custom pane between tiles and vectors. Its 4 crop corners (`corners_m`) are projected to layer points, and the matrix is solved from the unit square to those points and set as CSS `matrix()` with `transform-origin: 0 0`. The clip is `clip-path: polygon()` in crop pixels, computed once per block from the polygon `block_m` offset 6 m outward through the inverse of the corner transform. The pane is re-placed on `zoom`, `viewreset` and `zoomanim` (with the target zoom and center), so there is no jump during the animation.

### 3D

Scene objects follow section 8.3. Specifics:

- Local meters (x east, y north) map to three.js (x, height, −y). The origin is the city origin, and the camera starts at focus + (80, 110, 120).
- One `THREE.Group` per year holds that year's sheet meshes, line meshes, buildings and flat outlines. Changing the year toggles groups and loads textures of the new year only. Leaving a year disposes its textures.
- Sheet meshes use a shape of the block polygon offset 8 m, with UVs from the inverse corner transform, at `y = k × 0.01` where k is the block's index, so overlapping margins draw cleanly.
- Ground tiles at zoom 19 are loaded as `Image` objects with `crossOrigin = "anonymous"` and put on one canvas texture. In tests they come from the local blank tile.
- Risk labels are `CSS2DObject`s. Every 160 ms the declutter sorts visible labels by the bottom edge of their screen rectangle, nearest to the camera first, and hides any that overlaps one already placed.
- Picking: a pointer-down and pointer-up under 5 px apart casts a ray. Building meshes carry `userData.id`. Highlight sets the emissive to `#2a4a3a` and restores it.
- `renderer.setPixelRatio(min(devicePixelRatio, 2))`, render on demand when nothing animates, and stop on `visibilitychange` hidden.

### Reveal

`reveal.ts` is a small sequencer over the epoch: `await flyTo(…)` and `await preload(…)` with a 4 s cap, then for each year `setYear(y); lightRow(y); await wait(720 or 1000)`. Every `await` returns early when the epoch changed or `skip()` is called. The card has a `data-reveal` state (`running` | `done`) that CSS uses for the 18% rows and the hidden parts. With reduced motion it calls `finish()` at once.

## Decisions on points the brief leaves open

| Point | Decision | Why |
|---|---|---|
| Fonts | Self-hosted with `@fontsource/barlow-condensed` (700), `@fontsource/ibm-plex-sans` (400, 600) and `@fontsource/ibm-plex-mono` (400, 500), Latin subset files, imported in the entry modules and bundled by Vite with `font-display: swap`. System fallbacks (`system-ui`, `ui-monospace`, `Arial Narrow`) keep the layout stable. | Approved deviation 1. The only external services are the three of rule 2.3, and no test needs font routing. |
| Examples | `src/search/examples.ts` defines each example as `{ city, text, block, year, label rule, address rule? }` and resolves it against the loaded `lots.json` to exactly one building: New Orleans `c11s` 1951, label contains "DRY CLEAN'G"; `c14n` 1951, label starts with "FILLG. STA."; the St. Roch Market example is a point (lon −90.052174, lat 29.969421). Williams `m6` 1948, label "GAS & OIL" with an address starting "101 N 1st St"; `m5` 1948, label contains "DRY CLEAN". The lot opens at the mean of the outline vertices. | Approved deviation 2. Building ids come from the tracing and can differ from the brief's. A chip whose example does not resolve to exactly one building is hidden, and the data check and the e2e test fail when that happens. |
| Full crops in the build | The data plugin maps `/data/<city>/sheets/<block>_<year>.jpg` to `assets/<city>/sheets/<block>_<year>.jpg` (served in `dev`, copied into `dist/data/<city>/sheets/` on `build`). The other files come from `data/`. | Approved deviation 4. |
| Evidence image paths | `lots.json` paths are relative to the city folder and the loader prefixes `/data/<city>/`. | Spec 03. |
| "<n> buildings read" | Count of `buildings` in `lots.json`. "<n> blocks" is `Object.keys(blocks)`. "<n> risk uses" is buildings with a risk plus `risk_points`. | Faithful data. |
| Report date | `new Date().toLocaleDateString('en-US', { dateStyle: 'long' })`. | "Long US format". |
| Material names in text | The four names of `historyLine` (section 7) are "brick", "wood", "stone or concrete" and "iron", for the data values `brick`, `wood`, `stone`, `iron`. The legend uses the same four. | Section 7 lists them as "brick, wood, stone or concrete, iron". One name per data value, since the data has no separate concrete value. |
| Address in the URL | `encodeURIComponent` of the address text. Empty when the lot comes from a map click. | Section 8.1. |
| Tank registry link | `tank_registry.name` as link text, `url` as href, `note` shown after it in the report. | Sections 7 and 8.4. |
| Nominatim fixtures | Recorded once by `e2e/record-fixtures.mjs` for the queries the tests use ("3042 St Claude Ave, New Orleans", "2381 St Claude Ave", "zzqxq", a Williams address, a result near the other city), at 1 request per second with `User-Agent: underlot/0.1 (research)`, and committed in `e2e/fixtures/`. The recording needs the user's yes. | Section 11 and the network rules. |
| Time in tests | Playwright `page.clock` drives the reveal and the declutter, so no test waits for real time. | Stable tests. |
| Map click in tests | The tests click the map container at the pixel of a lon/lat given by the page's own projection. | A real user's click, but deterministic. |
| Blank tile | `e2e/fixtures/blank-tile.png`, 256 × 256. | Section 11. |
| Embedded pages | `embed=1` adds a class to `<html>` that hides the header and back links. Embedded views are `<iframe>`s of the same origin. | Section 8.1. |

## Stages

**Stage 0, foundation.** Vite, TypeScript, entries, data plugin, tokens, fonts, loader, types, Playwright config with routing helpers, the first test (a page loads, console clean).

**Stage A, map, card and search.** `geo`, `sanborn`, `analysis`, `shell`, `map`, `card`, `search`, the year ruler, URL and history, phone layout and dark mode for these screens, and the fast tests 11.1 (decoding, verdict, distance, house numbers, history).

**Stage B, 3D, report, About and verification.** `viewer`, `report`, `about`, `verify`, the "See in 3D" and report buttons, embedding, print styles, `pipeline_check` display, and tests for each (same risk name in card, report and 3D panel; the report agrees with the card).

**Stage C, reveal and polish.** `reveal`, motion, reduced motion, focus and a11y pass, the property tests, the full scenarios of 11.3, the console and request checks at phone and desktop, performance checks (load time of `lots.json`, 3D frame rate on the largest area, texture count).

## Test strategy

| Layer | What | Where |
|---|---|---|
| Fast | Behavior set of 11.1 at 375 × 812, Chromium | `tests/` |
| Property | fast-check sequences, fixed seed printed | `tests/property.spec.ts` |
| Scenarios | Table of 11.3 at 375 × 812 and 1440 × 900, light and dark for screens | `e2e/` |

Helpers (`e2e/helpers.ts`): `routeLocal(page)` (tiles, Nominatim, forbids other external requests), `clean(page)` (collects console errors, page errors, failed requests and asserts none), `lotUrl(city, lon, lat)`, and functions that read `data/*/lots.json` from disk to choose places (a risk building's centroid, a point N meters from it along a street, a building with a given number on one side).

## Correctness properties

Each property holds for every input the app can receive and is checked through the pages in a real browser, with places taken from the built data. Task numbers in `tasks.md` name the property each test covers.

### Property 1: Decoding order
*For any* risk label in the data, the decode chain on the card and in the report lists each matching key entry once, in the order of its first match in the label, and a label that matches no entry shows no chain.
**Validates: Requirements 2.2, 2.5, 7.5, 9.3**

### Property 2: One risk name everywhere
*For any* risk in the data, the name shown in the card, the report and the 3D panel equals the `risk.name` written by the pipeline.
**Validates: Requirements 2.3, 9.5, 14.1**

### Property 3: Distance never strengthens the relation
*For any* risk and any sequence of points moving away from it, the relation shown goes through on site, adjoining, nearby, in the area and none at the thresholds of section 7, and never becomes stronger as the distance grows.
**Validates: Requirements 3.2, 14.1**

### Property 4: The verdict agrees with the record
*For any* lot, the stamp is "Risk on site" exactly when the record lists a risk on the lot, and the stamp, the lot chip, the headline and the report show the same verdict.
**Validates: Requirements 3.4, 4.3, 9.5, 14.1, 14.2**

### Property 5: House numbers keep their side of the street
*For any* house number written on a building label of 1908 or later, a search that starts with that number places the lot on the side of the street with that number's parity.
**Validates: Requirements 5.6, 5.7, 14.1**

### Property 6: One view, named by the URL
*For any* sequence of searches, map clicks inside and outside the blocks, year changes, view changes, Back, Forward and reloads, exactly one view is visible, the hash names it, and the query holds the lot shown.
**Validates: Requirements 4.4, 4.5, 4.6, 14.2**

### Property 7: Back restores the previous state
*For any* such sequence, Back shows the view and the lot of the previous history entry, and Forward followed by Back returns to the same view and lot.
**Validates: Requirements 4.4, 14.2**

### Property 8: The latest action wins
*For any* overlapping searches, examples and map clicks, including one made during the reveal, the search box, the URL and the card show the latest one, and a running reveal ends at once.
**Validates: Requirements 5.2, 5.8, 6.8, 12.5**

### Property 9: Clean and local
*For any* action sequence, the console shows no error, uncaught exception or failed request, and every request stays on the site or on the routed fixtures.
**Validates: Requirements 1.3, 1.6, 14.2**

### Property 10: Verification answers persist
*For any* set of answers on the verification page, a reload restores them, and the download holds them in the format of `assets/<city>/verification.json` plus `seed` and the random-building answers.
**Validates: Requirements 11.4, 11.5**

## Performance and size

- `lots.json` of New Orleans (about 8,400 buildings with outlines and history) is the largest file. Measure its size raw and gzipped in spec 03. If its parse or transfer is a problem on a mid-range Android phone (target: card ready within 3 s on a throttled "Fast 4G" run in Playwright), report it and propose splitting per block. Do not split before measuring.
- Full crops are 1.5 to 3.5 MB each. The map uses the 1,400 px web image. The 3D viewer loads the full crop of the selected year only, for the blocks in the 230 m area.
- Build output reports the total size of `dist/`.

## Risks

- **Example resolution.** If the tracing leaves a label on zero or two outlines, an example cannot open. The data check of spec 03 reports it before the app is built.
- **Sheet overlay math.** An error shows as a sheet a few meters off. The layer audit measures it against the outlines.
- **three.js on a phone.** Many textures and meshes. Keep to the selected year, cap the pixel ratio, and test at 375 × 812 with a throttled CPU.
- **Reveal races.** The epoch rule above is the defense. The property tests include a search during the reveal.
- **Brief copy.** Strings are given exactly. A copy module holds them so a test can compare the page with the same constants the brief defines. The tests carry their own copy of the expected text, typed from the brief, so a typo in the module is caught.

## Closing: layer audit and QA pass

Start `vite preview` on the built site in the background (port 4173), give the URL to the agents, and stop the server when both are done.

1. **Layer audit.** Call `layer-auditor` with the URL, all cities, all 6 checks, screenshots for the worst cases. Save as `reports/layers-04.md`.
2. **QA pass.** Call `qa-judge` with the URL. Its network access is the real one (OpenStreetMap tiles, Nominatim, the Library of Congress links), used the way a person would, so tell it to keep searches few and spaced. Save as `reports/qa-04.md`.
3. Triage both reports. Fix each bug with a test, up to two rounds. List what remains.
