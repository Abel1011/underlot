# Underlot

![Underlot: what was under your lot? The map with the 1951 Sanborn sheet over today's streets, and a phone showing the evidence of a dry cleaner with a solvent tank](docs/images/cover.png)

Underlot reads the historic Sanborn fire insurance maps of a few city blocks and tells you what each lot was used for over the years, and whether any of those uses (gas stations, auto repair shops, dry cleaners with solvent tanks, buried tanks, blacksmiths, machine shops, dye rooms) is a soil contamination risk. It is a quick reference to decide whether a Phase I environmental site assessment (ASTM E1527-21) is worth paying for.

**Live site:** https://underlot.vercel.app

## A map language, read again

In the United States, whoever buys contaminated land can inherit the cleanup. That is why the Phase I review (ASTM E1527-21) has to look at a lot's past uses, and its main source is the Sanborn fire insurance maps. Between 1867 and 1970 they drew every building in thousands of cities, and the Library of Congress keeps them online.

They are written in a language almost nobody reads today: colors for the building material, abbreviations for the use, symbols for tanks, walls and floors. Each atlas shipped with a printed key, and a consultant still goes through the sheets by hand. Underlot traces the buildings, reads the labels, decodes each abbreviation and shows the chain on screen: what the sheet says, what it meant then, and what it means for the soil now.

![A forgotten map language, read again: a 1951 sheet, the DRY CLEAN'G label, and the key from the sheet's abbreviation to today's risk](docs/images/resurrection.png)

What it covers:

- **New Orleans, Louisiana:** the St. Claude Ave corridor (Marigny, St. Roch and Bywater), 43 blocks between Elysian Fields Ave and France St, 120 sheets of 1887, 1893, 1896, 1908 and 1951. 8,509 buildings and 38 risk uses; the 26 risks of the first 27 blocks are confirmed by a person, and the 12 of the 16 blocks added later were reviewed on the crops.
- **Williams, Arizona:** downtown on Route 66, 2 blocks, 7 sheets of 1892 to 1948, 143 buildings and 8 risk uses.

The sheets sit on today's map with a median location error of 1.06 m in New Orleans (116 sheets) and 0.92 m in Williams (7 sheets).

Underlot is a quick reference. The environmental conclusion, including any recognized environmental condition (REC), belongs to an environmental professional, and the app and the report say so.

## The app

![The map: the 1951 sheet over today's streets, the verdict "Risk on site 1951" and the lot record back to 1887](docs/images/app-map.png)

- **Map:** search an address or tap the map. The sheets of the chosen year sit over today's map, clipped to their blocks, with a year ruler and an opacity slider. A search that starts with a house number lands on the building whose label carries that number on a sheet of 1908 or later, on the side of the street with that number's parity.
- **Reveal:** after a search, the sheets play year by year while each year of the lot record lights up, and the verdict lands as a stamp.
- **Lot card:** the verdict, the record from today back to the oldest sheet, and each risk on site, adjoining or within 60 m, with its evidence crop, the label as written and the decode chain.

![On an Android phone: search, the verdict and the record, and the evidence decoded](docs/images/app-phone.png)

- **3D:** the blocks in three.js, year by year, with buildings raised by floors and colored by material, risk buildings in acid green with their labels, and the sheet, today's map or only the ink lines as background.

![The 3D view of the block in 1951, with the dry cleaner and the gas station labeled](docs/images/app-3d.png)

- **Report:** a printable page to hand to an environmental professional: sources reviewed with their Library of Congress links, the lot record, the risks within 150 m with their crops and decode chains, data gaps, next steps, method and precision.

![The printable report](docs/images/app-report.png)

- **About:** the Sanborn key that Underlot reads, how the data was made, and the figures, all read from the data.
- **Verify:** `verify.html?city=new-orleans`, where a person checks each risk crop and a random sample of buildings and downloads the answers in the format the pipeline reads.

![Williams, Arizona: a 1948 gas station on Route 66](docs/images/app-williams.png)

![The verification page: is the label legible, is the box in place](docs/images/app-verify.png)

Every risk shows who read its label and who reviewed it: the labels were read by AI reader agents and checked on the crops, and the risks of the first 27 New Orleans blocks were also checked by a person.

## Run it

You need Node 22 or later.

```
npm install
npm run dev
```

Open the address Vite prints. The app is a static site: the data it reads is already built in `data/`, so it needs no server code, accounts or keys.

To build the static site: `npm run build` (output in `dist/`).

## The data pipeline

![From a 1951 sheet to a verdict: the sheet, the tracing, the reading and the verdict](docs/images/how-it-works.png)

`pipeline/` holds one Python command-line tool per step (Python 3.12 with OpenCV, NumPy and shapely; `pip install -r requirements.txt`):

1. **Blocks** from the corridor's streets and today's street crossings (OpenStreetMap).
2. **Tracing:** buildings by their Sanborn color, block edges from the street lines.
3. **Reading:** labels read from strips of each crop with a coordinate ruler.
4. **Review:** each proposed risk checked on the crop.
5. **Street widths**, measured against the widths written on the sheet.
6. **Georeference:** similarity from the street crossings, or an affine fit from OldInsuranceMaps.net control points for trapezoid blocks.
7. **Assembly:** buildings, risks, history across years, today's footprint and precision figures per sheet.
8. **Images:** the web and 3D versions of each sheet, the line drawing and the evidence crops.
9. **Coverage, verification sample and check.**

```
npm run pipeline        # rebuilds both cities into data/
npm run check:data      # writes reports/data-check.md
```

Every numeric threshold lives once in `pipeline/params.py`, and two runs of the pipeline write byte-identical files.

`assets/` holds the inputs as delivered (sheet crops, readings, corrections, OpenStreetMap extract, the OldInsuranceMaps.net index and the person's verification) and is never written. Blocks added later live in `data/new-orleans/extension/`, with crops fetched by the crop download tool (`python -m pipeline.download`).

## How it works

### Architecture

```
sheet crops (Library of Congress)
control points (OldInsuranceMaps.net)   -->  pipeline/ (Python, OpenCV)  -->  data/<city>/lots.json + images  -->  static site
streets and buildings (OpenStreetMap)          one CLI per step                 built ahead of time                 Vite, TypeScript,
                                                                                                                    Leaflet, three.js
```

Everything heavy happens ahead of time. The site only reads `data/`, so it runs on any static host with no server code, and its only outside services are the map tiles and the address search.

### Tracing a sheet (`pipeline/trace.py`)

- **Ink:** a pixel is ink when its gray value is below 100, or below 170 and 28 below the mean of its 41 x 41 neighborhood. The ink mask gives the line drawing and the long street lines.
- **Block edges:** long vertical and horizontal runs of ink are merged into lines, and each block edge snaps to the nearest long line. On sheets with no drawn block corners (Williams), a street is a gap at least 38 ft wide with under 3% Sanborn color and under 12% ink, and among those gaps the pair whose block length matches the length expected from the OpenStreetMap crossings within 10% is chosen.
- **Buildings by color:** each Sanborn material has its own HSV range: pink brick, yellow wood, blue stone and gray iron. Yellowed paper looks like wood, so when a crop has enough yellow paper the wood threshold is set for that sheet with Otsu's method.
- **Clean outlines:** morphological open and close separate walls and parts, strips narrower than 5 ft and hand-drawn crayon marks are filtered out, and an outline is dropped when it covers more than 25% of its block or its solidity is under 0.5 (yards, frames, whole-block shapes).

Every one of these numbers lives once in `pipeline/params.py`.

### Reading and review

Each crop is cut into overlapping strips with green tick marks every 100 px labeled in full-crop coordinates, so the reader can give each label its exact pixel. The reader writes one readings file per block and year (label as written, use, floors, material, risk type), a schema check validates it on save, and a reviewer confirms, corrects or rejects each proposed risk on its crop. The labels are then matched to the traced outlines. The same 27-entry key decodes them in Python and in TypeScript, and both are tested against shared vectors (see [sanborn-key.md](sanborn-key.md)).

### Placing the sheet on today's map (`pipeline/georef.py`)

- **Rectangular blocks:** a similarity transform (scale, rotation, shift) from the four street crossings on the crop to the same crossings in OpenStreetMap, each moved inward by half the street's width.
- **Trapezoid blocks:** an affine transform from the OldInsuranceMaps.net control points of the sheet.
- **Divided avenues:** a crossing where the streets meet at two or more nodes is the mean of those nodes, and the avenue uses the width written on the sheet.
- **Location error:** the RMSE of the residuals at the control points, reported for every sheet with more than 3 points, plus a check of the fitted scale against the sheet's scale bar. The median is 1.06 m over 116 New Orleans sheets and 0.92 m over 7 Williams sheets.

### The verdict (`src/analysis/analyze.ts`)

One function, `analyzePoint`, computes everything the card, the report and the 3D panel show, so the three can never disagree. Each risk within 150 m gets a relation by distance:

| Relation | Distance |
|---|---|
| on site | 3 m or less (10 m for a risk drawn as a point, such as a tank) |
| adjoining | 25 m or less |
| nearby | 60 m or less |
| in the area | 150 m or less, context only |

The stamp follows: **Risk on site** when the lot itself had a risk use, **Risk nearby** when one was adjoining or within 60 m, **No risk on the sheets** otherwise, and **Outside the read area** for a point beyond the read blocks. The record lists, for each year with a sheet, the building on the lot (or the one next door), its use and its material.

### Finding the lot

Geocoders interpolate house numbers along the street axis, so on a wide avenue the point lands in the roadway. When a search starts with a 2 to 5 digit number, Underlot looks for buildings within 80 m whose label on a sheet of 1908 or later carries that number (a range such as "2380-82" counts only the numbers of its own parity, one side of the street) and places the lot on that building.

### Map, 3D and state

- **Map:** each block's sheet is one image placed with a CSS `matrix()` so its four corners land on their computed positions, and clipped to the block polygon plus 6 m.
- **3D:** three.js extrudes each outline by its floors (3 m per floor), colors it by material, and lays the 1,600 px sheet, today's map or the line drawing underneath.
- **State in the URL:** the city and the lot live in the query and the view in the hash, so Back, Forward, reload and shared links all restore the same screen.

### The data contract

`data/<city>/lots.json` holds the blocks, the sheets with their transforms and precision, the buildings (outline, use, label, floors, material, history across years, today's OpenStreetMap footprint, risk) and the risk points. New Orleans is 11.1 MB raw and 0.8 MB gzipped. `data/CONTRACT.md` documents every field, and the data check validates both cities against it.

## Run the tests

```
npm test                # build, then the fast browser set, the property sequences and the smoke tests (Playwright)
npm run test:e2e        # the full scenarios at phone and desktop sizes
npm run test:py         # the pipeline tests (pytest); npm run test:py:all adds the slow end-to-end ones
```

Every test drives a public interface: the app in a real browser, and the pipeline through its command-line tools and the files they write. Property tests use fast-check: random sequences of searches, map clicks, year changes, view changes, Back, Forward and reloads, checking after each step that one view is visible, the URL names it and the verdict agrees everywhere.

## Built with Kiro

![Built in Kiro, layer by layer: steering, specs, correctness properties, bugfix specs and tested code, with hooks, custom agents, MCP, an assets guard and the crop download tool alongside](docs/images/built-with-kiro.png)

Underlot was built in the Kiro IDE with spec-driven development. Every part of the work started as a spec in `.kiro/specs/` (requirements, a design and a task list), the specs were reviewed before any code was written, and Kiro then worked through the tasks in order: the pipeline on two test blocks, every block of both cities, the app, and publishing. Everything Kiro used is in `.kiro/`.

### Steering (`.kiro/steering/`, 10 files)

| File | Loaded | What it holds |
|---|---|---|
| `product.md` | always | What Underlot claims and what it does not, who it is for, and the table of 19 decisions approved after reading the specs |
| `structure.md` | always | Repository and data layout |
| `tech.md` | always | Stack, pinned dependencies, npm scripts, machine notes |
| `workflow.md` | always | Work order, git rules, when to call each agent, the hooks |
| `app.md` | `src/**`, pages, Vite config | App rules: modules, state and URL, external services |
| `design-system.md` | CSS, pages, `src/**` | The "boring log" visual design: tokens, hatching, one acid hazard color |
| `geometry.md` | pipeline, geo, analysis, map, viewer | Local meters, crossings, polygons, transforms |
| `pipeline.md` | `pipeline/**`, `data/**/*.json` | Pipeline rules: one tool per step, params in one place, byte-identical output |
| `sanborn-domain.md` | key, analysis, card, report, viewer, tests | The Sanborn key, the risk names and the labels that match no key entry |
| `testing.md` | tests, e2e, pytest config | Behavior tests on public interfaces only |

That table is how decisions survive between sessions. Whenever a spec left a point open, or the data could not meet a figure a requirement asked for, Kiro stopped and asked. Each answer became a numbered row in `product.md` (for example decision 15, the Williams street rule, and decision 19, the 16 added blocks), and the affected spec was updated, so later sessions read the decision instead of guessing it. One rule in that file shapes much of the work: never tune a parameter to make a figure pass; report the measured value and stop.

### Specs (`.kiro/specs/`)

| Spec | Type | What it covers |
|---|---|---|
| `02-pipeline-test-blocks` | feature | The pipeline on the two test blocks `c11s` and `c14n` (14 requirements) |
| `03-pipeline-all-blocks` | feature | Every block of both cities, trapezoid blocks, Williams without block corners, coverage, verification sample, the crop download tool (10 requirements) |
| `04-app` | feature | Map, card, search, reveal, 3D, report, About, verification page, phone and dark mode (15 requirements, 10 correctness properties) |
| `06-publishing` | feature | The static build on Vercel: headers and content security policy, size gate, preview deploy, checks against the deployed site, production (7 requirements) |
| `03a-williams-street-gap` | bugfix | An empty lot taken for a street in Williams |
| `03b-franklin-ave-crossings` | bugfix | A divided avenue that moved three New Orleans block polygons |

The four feature specs hold 46 requirements with 249 WHEN/SHALL acceptance criteria. Each ends with two closing tasks, a layer audit and a QA pass, and then stops for the author's review.

### Correctness properties (spec 04)

The design of `04-app` lists ten properties. Each one names the requirements it validates, and each test task names the property it covers:

1. Decoding order
2. One risk name everywhere (card, report and 3D panel)
3. Distance never strengthens the relation
4. The verdict agrees with the record
5. House numbers keep their side of the street
6. One view, named by the URL
7. Back restores the previous state
8. The latest action wins, even during the reveal
9. Clean and local: no console error, no request outside the site
10. Verification answers persist

Properties 6 to 9 run as fast-check sequences in a real browser on the built site, with a printed seed to replay any failure.

### Bugfix specs

The layer audit of spec 03 measured the sheets against today's streets and found two defects. Each became a bugfix spec with current, expected and unchanged behavior, and each design starts with a property that reproduces the defect before the fix.

- **`03a-williams-street-gap`:** the Williams sheets have no block corners, so tracing finds streets as gaps between long ink lines. On block 5 of 1948, an empty lot labeled "AUTO PARKING" passed for N 3rd St. The block came out 144 × 177 ft instead of 144 × 303 ft and the sheet landed 13 to 27 m off. The fix picks the gap whose block length matches the one expected from the OpenStreetMap crossings. The sheet error went from 13.4 m to under 1 m, and the six risks on that sheet moved onto their buildings.
- **`03b-franklin-ave-crossings`:** Franklin Ave is a divided avenue labeled 128 ft on the sheets, and two of its crossings were stored as single nodes on one carriageway. Three block polygons landed 10 to 24 m off. The fix takes the mean of every node where the streets meet and the width written on the sheet, and keeps a verified risk that no block claimed.

### Hooks (`.kiro/hooks/`, 7, all on)

| Hook | Trigger | What it does |
|---|---|---|
| Assets guard | before any file write or shell command | Blocks changes to `assets/`, the delivered input |
| Reading schema | a readings file is saved | Validates it against the readings schema (known case, points inside the crop, allowed risks, field types) |
| Sanborn key | `src/sanborn/key.ts` is saved | An agent hook that compares the key with the 27-entry key table and checks that every risk label in the data decodes |
| Pipeline tests | the agent finishes a turn | `npm run test:py` when `pipeline/` changed |
| Data check | the agent finishes a turn | `npm run check:data` when `data/` or `pipeline/` changed |
| Behavior tests | the agent finishes a turn | `npm test` when `src/`, `tests/` or `e2e/` changed |
| Browser scenarios | the agent finishes a turn | `npm run test:e2e` when `src/`, `e2e/` or `data/` changed |

The command hooks share one runner, `.kiro/hooks/scripts/run-on-change.mjs`, written so a hook can never loop or leave processes behind: it skips when nothing it watches changed, runs one copy at a time, stops handing a failure back to the agent after 3 failures in a row, and ends the whole process tree (test runner, preview server, browser) on its own time limit, set below the hook's timeout. The two browser hooks were turned on once the app and its tests existed.

### Custom agents (`.kiro/agents/`, 4)

| Agent | Role | Can write | Used for |
|---|---|---|---|
| `sanborn-reader` | Reads the labels of one block on one sheet from strips with a coordinate ruler | `data/*/readings/**` only, no shell | The test blocks of spec 02 and the 16 added blocks |
| `risk-reviewer` | Confirms, corrects or rejects each proposed risk on its crop | `data/*/corrections.json` and its report, no shell | The New Orleans risk review of spec 02 |
| `layer-auditor` | Checks sheet against outlines, outlines against OpenStreetMap, risk marks, 2D against 3D and the year of each layer | `reports/` and `.tmp/` only | The audits of specs 02 and 03; the second one found both bugfix defects |
| `qa-judge` | Uses the app through the browser like a demanding consultant, at phone and desktop sizes, light and dark | `reports/qa.md` only, no shell | Ready for the app; the QA passes of this build ran directly in the session, the pipeline ones before any app existed |

Narrow write access is what makes the agents easy to trust: a reader can only write readings, a reviewer only corrections, an auditor only reports.

### MCP (`.kiro/settings/mcp.json`)

- **Playwright** (pinned), for the agents that check the running app in a browser.
- **context7** (pinned), which the spec 04 tasks use to look up current Leaflet, three.js, Vite and Playwright APIs before writing code.

### Growing the data

Spec 03 also built a crop download tool. It fits the OldInsuranceMaps.net control points of a sheet and downloads only the IIIF tiles that cover a new block plus its streets. It later carried the New Orleans corridor from 27 to 43 blocks, from Desire St to France St: the tool fetched the 1951 crops, `sanborn-reader` read them, the risks were reviewed on the crops, and the data check counts them apart from the blocks a person verified, all without touching `assets/` (decision 19).

### Publishing

Spec 06 deploys the prebuilt `dist/` with the Vercel CLI. `public/vercel.json` carries the security headers and an enforcing content security policy, and the end-to-end set and a header check ran against the deployed site.

## Layout

```
src/              the app: map, card, search, reveal, 3D viewer, report, About, verification
pipeline/         the data pipeline, its tests (pipeline/tests/) and the data check
data/             what the app reads, built by the pipeline (and the added blocks in data/new-orleans/extension/)
assets/           the inputs as delivered
tests/ e2e/       browser tests (fast set, properties, scenarios)
vite-plugins/     serves data/ in development and copies it into the build
docs/images/      the pictures in this README
.kiro/            steering, specs, hooks, agents and MCP settings
```

## Sources and licences

- Sanborn Map Company fire insurance maps: Library of Congress, Geography and Map Division (no known restrictions).
- Sheet placement: control points by OldInsuranceMaps.net volunteers, refined with OpenStreetMap street crossings.
- Today's buildings and streets: © OpenStreetMap contributors, ODbL.

The code is under the MIT licence. See [LICENSE](LICENSE).
