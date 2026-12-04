# Underlot

Underlot reads the historic Sanborn fire insurance maps of a few city blocks and tells you what each lot was used for over the years, and whether any of those uses (gas stations, auto repair shops, dry cleaners with solvent tanks, buried tanks, blacksmiths, machine shops, dye rooms) is a soil contamination risk. It is a quick reference to decide whether a Phase I environmental site assessment (ASTM E1527-21) is worth paying for.

The Sanborn maps (1867 to 1970, Library of Congress) are written in a language almost nobody reads today: colors for the building material, abbreviations for the use, symbols for tanks, walls and floors. Underlot traces the buildings, reads the labels, decodes each abbreviation and shows the chain on screen: what the sheet says, what it meant then, and what it means for the soil now.

What it covers:

- **New Orleans, Louisiana:** the St. Claude Ave corridor (Marigny, St. Roch and Bywater), 43 blocks between Elysian Fields Ave and France St, 120 sheets of 1887, 1893, 1896, 1908 and 1951. 8,509 buildings and 38 risk uses; the 26 risks of the first 27 blocks are confirmed by a person.
- **Williams, Arizona:** downtown on Route 66, 2 blocks, 7 sheets of 1892 to 1948, 143 buildings and 8 risk uses.

The sheets sit on today's map with a median location error of about 1 m.

## Run it

You need Node 22 or later.

```
npm install
npm run dev
```

Open the address Vite prints. The app is a static site: the data it reads is already built in `data/`, so it needs no server code, accounts or keys.

- **Map:** search an address or tap the map. The sheets of the chosen year sit over today's map, and the lot card gives the verdict, the year-by-year record and each risk with its evidence crop and its decoded label.
- **3D:** the block in 3D, year by year, with the risk labeled on its building.
- **Report:** a printable page to hand to an environmental professional.
- **About:** how it works, the Sanborn key and the sources.
- **Verify:** `verify.html?city=new-orleans`, to check the readings by looking at them.

To build the static site: `npm run build` (output in `dist/`).

## The data pipeline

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

`assets/` holds the inputs as delivered (sheet crops, readings, corrections, OpenStreetMap extract, the OldInsuranceMaps.net index and the person's verification) and is never written. Blocks added later live in `data/new-orleans/extension/`, with crops fetched by the crop download tool (`python -m pipeline.download`).

## Run the tests

```
npm test                # build, then the fast browser set, the property sequences and the smoke tests (Playwright)
npm run test:e2e        # the full scenarios at phone and desktop sizes
npm run test:py         # the pipeline tests (pytest); npm run test:py:all adds the slow end-to-end ones
```

Every test drives a public interface: the app in a real browser, and the pipeline through its command-line tools and the files they write. Property tests use fast-check: random sequences of searches, map clicks, year changes, view changes, Back, Forward and reloads, checking after each step that one view is visible, the URL names it and the verdict agrees everywhere.

## Built with Kiro

The project was built in Kiro from a written brief. Everything Kiro used is in `.kiro/`:

- **Steering:** product rules and approved deviations, tech, structure, workflow, and file-pattern steering for the pipeline, geometry, the Sanborn domain, the design system, the app and testing.
- **Specs:** the pipeline on the test blocks, the pipeline on every block, the app and publishing, with numbered correctness properties linked to their requirements and tests; and two bugfix specs (`03a-williams-street-gap`, `03b-franklin-ave-crossings`).
- **Hooks:** an assets guard, a readings schema check, the pipeline tests, the data check, the behavior tests, the browser scenarios and the Sanborn key check. They run once per turn, skip when nothing changed, stop after three failures in a row and close their whole process tree on their own time limit.
- **Custom agents:** `sanborn-reader`, `risk-reviewer`, `qa-judge` and `layer-auditor`, each allowed to write only to its own folder.
- **MCP servers:** Playwright and context7.

## Layout

```
src/              the app: map, card, search, reveal, 3D viewer, report, About, verification
pipeline/         the data pipeline, its tests (pipeline/tests/) and the data check
data/             what the app reads, built by the pipeline (and the added blocks in data/new-orleans/extension/)
assets/           the inputs as delivered
tests/ e2e/       browser tests (fast set, properties, scenarios)
vite-plugins/     serves data/ in development and copies it into the build
.kiro/            steering, specs, hooks, agents and MCP settings
```

## Sources and licences

- Sanborn Map Company fire insurance maps: Library of Congress, Geography and Map Division (no known restrictions).
- Sheet placement: control points by OldInsuranceMaps.net volunteers, refined with OpenStreetMap street crossings.
- Today's buildings and streets: © OpenStreetMap contributors, ODbL.

The code is under the MIT licence. See [LICENSE](LICENSE).
