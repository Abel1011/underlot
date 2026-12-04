---
inclusion: always
---
# Underlot: repository layout and data layout

## Top level

```
BRIEF.md                 the specification (do not edit without the user)
assets/                  pipeline input, read-only, exactly as delivered
data/                    everything the pipeline computes (committed)
pipeline/                Python tools, one per step of BRIEF.md section 4; pipeline/tests/ (pytest)
src/                     app modules (TypeScript); src/styles/ for CSS
index.html viewer.html report.html verify.html
tests/                   fast Playwright set and fast-check property sequences
e2e/                     full Playwright scenarios and recorded fixtures
sanborn-key.md           the key in prose (deliverable, BRIEF.md section 6)
public/vercel.json       publishing settings (headers), copied into dist/
.kiro/                   steering, specs, hooks, agents, MCP (hooks, agents and MCP are the user's: do not edit)
.tmp/  reports/         local only, in .gitignore
```

## `assets/` (read-only)

`assets/<city>/` holds `city.json`, `sheets/`, `readings/`, `corrections.json`, `verification.json` (New Orleans only), `osm.json`, `oim-sheets.jsonl`. Nothing in it is created, changed or deleted. The assets-guard hook blocks writes and shell commands that change it. If a command is blocked, do not rephrase it to get around the guard: write the output to `data/<city>/` instead.

## `data/` layout

```
data/
  cities.json
  <city>/
    lots.json  coverage.json  verification.json  pipeline_check.json (new-orleans)
    sheets/<block>_<year>_web.jpg      1,400 px, map
    sheets/<block>_<year>_lines.png    line drawing, "Lines only"
    crops/<risk id>.jpg                evidence crops
    verification/sample.json  verification/crops/*.jpg
    readings/<block>_<year>.json       new readings written by the sanborn-reader agent (comparison only)
    corrections.json                   written by the risk-reviewer agent (comparison only)
    work/                              intermediate files of the steps (trace, imported, widths, georef, assembled, compare)
```

- The app reads only `cities.json`, `<city>/lots.json`, `coverage.json`, `verification.json`, `verification/`, `pipeline_check.json`, `sheets/` and `crops/`. The build copies those into `dist/data/`. `readings/`, `corrections.json` and `work/` are not published.
- The full crop of each case (`image` in `lots.json`, `sheets/<block>_<year>.jpg`) is not stored in `data/`. The build (and the dev server) take it from `assets/<city>/sheets/<block>_<year>.jpg` and put it at `dist/data/<city>/sheets/<block>_<year>.jpg`. The repository holds each image once.
- Paths inside `lots.json` are relative to the city folder.
- Ids: building `<block>-<year>-NN`; sheet key `<block>_<year>`; evidence crop file named after its building id, or `<block>-<year>-pt<NN>` for a risk point.

## `pipeline/` tools

One module per step, run as `python -m pipeline.<tool> --city <id> [--block <id>] [--year <yyyy>]`:
`blocks`, `trace`, `strips`, `readings` (import check), `review` (merge corrections), `widths`, `georef`, `assemble`, `images`, `coverage`, `sample`, `check`, `download`, `run` (the `npm run pipeline` driver). Shared code in `pipeline/common/` (geometry, city file access, the contract validator, the Sanborn key in Python). Parameters in `pipeline/params.py`.

## `src/` modules (BRIEF.md section 10)

`geo`, `sanborn` (`key.ts`, `decode`), `analysis`, `map`, `card`, `search`, `reveal`, `viewer`, `report`, `about`, `verify`, plus `data` (loading and types), `shell` (top bar, tabs, URL state) and `theme`. One set of risk names (from the data) and one set of verdict texts serve the card, the report and the viewer.
