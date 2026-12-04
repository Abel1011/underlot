---
inclusion: always
---
# Underlot: how the work runs

## Work order (BRIEF.md section 12)

1. Specifications, reviewed by the author before any code. **No code is written until the user approves the specs.**
2. `02-pipeline-test-blocks`: the pipeline on the test blocks (BRIEF.md 11.4).
3. `03-pipeline-all-blocks`: the pipeline on every block of both cities, with the data tests (11.3).
4. `04-app`: map, card and search; then 3D, report, About and verification; last, the reveal and the polish.
5. A QA pass and a layer audit close each of 2, 3, 4 and 6.
6. `06-publishing`: Netlify.

Specs are in `.kiro/specs/<number>-<name>/` (requirements, design, tasks). Start the next spec only when the user asks. Each spec ends with its two closing tasks, then stops for the user's review.

## Git (BRIEF.md section 13)

- Local repository in the project folder, branch `main`, no remote, nothing pushed.
- Local config: `user.name` "Abel Mendez", `user.email` "Abel1011@users.noreply.github.com".
- One logical change per commit. English. A short imperative subject ("Add the year ruler"), and a body only when it says what changed and why.
- The message holds only the subject and the body. No trailers, no co-author lines, no tool names. Abel Mendez is the sole author.
- `.tmp/` and `reports/` are in `.gitignore`.
- Never run `git reset --hard`, force push, `git clean` or delete branches unless the user asks.

## Sub-agents (in `.kiro/agents/`, already set up)

Sub-agents do not load steering. They read `BRIEF.md` as their prompts say. Give each a precise prompt.

| Agent | Model | Use | Writes |
|---|---|---|---|
| `sanborn-reader` | Claude Sonnet 5.5 | Read one case from its strips (BRIEF.md 4, step 3). Reader name in the file: "Claude Sonnet". No shell. | `data/<city>/readings/<case>.json` |
| `risk-reviewer` | Claude Opus 5.5 | Review the proposed risks of a city on the crops (step 4). Reviewer name for the build: "Claude Opus". No shell. | `data/<city>/corrections.json`, `reports/risk-review-<city>.md` |
| `qa-judge` | Claude Sonnet 5.5 | Use the running app through the browser, phone and desktop, light and dark. Needs an app URL. | `reports/qa.md` |
| `layer-auditor` | Claude Opus 5.5 | Check that sheet, outlines, OSM, risk marks, 2D and 3D, and years agree. Measures with scripts in `.tmp/`. | `reports/layers.md` |

Independent calls in the same turn run in parallel: run the readers in batches of at most 4. After an agent finishes, read its output and its file; do not trust the summary alone. The agents overwrite `reports/qa.md` and `reports/layers.md`, so after each run move the file to `reports/qa-<spec>.md` or `reports/layers-<spec>.md`.

## Hooks (in `.kiro/hooks/`, already set up; do not edit)

| Hook | State | What it does |
|---|---|---|
| Assets guard | on | Blocks writes and shell commands that change `assets/`. |
| Reading schema | on | After a save in `data/<city>/readings/`, validates the file (known case, points inside the crop, allowed risks, types). Fix every problem it lists. |
| Pipeline tests | on | Runs `npm run test:py` (the fast set) when `pipeline/` changed. |
| Data check | on | Runs `npm run check:data` when `data/` or `pipeline/` changed. |
| Behavior tests | off | Runs `npm test` when `src/`, `tests/` or `e2e/` changed. |
| Browser scenarios | off | Runs `npm run test:e2e` when `src/`, `e2e/` or `data/` changed. |
| Sanborn key | off | Compares `src/sanborn/key.ts` with BRIEF.md section 6. |

The user turns the "off" hooks on. When the thing a hook runs first exists, tell the user in the task summary that it can be turned on. After 3 failures in a row a hook stops handing the failure back: read its output and fix it, or ask the user.

## Checkpoints

- Run the relevant tests before every commit. Do not commit a red tree. `npm run test:py` runs the fast pytest set (`-m "not slow"`); `npm run test:py:all` runs the whole suite, including the end-to-end tests marked `slow`. Run the whole suite once at the end of each spec.
- Specs 03 and 04 run back to back. Stop only for a decision that changes the published data or the design. Anything else goes in the spec's report and the work continues.
- A check or test fails twice for the same reason: stop guessing, read the output, and either fix the cause or report it. Do not loosen a test or a threshold to get green.
- Hard-to-reverse or outside actions need the user's yes first: deleting data, anything that goes on the network beyond the listed APIs, creating a Netlify site, a production deploy.

## Network politeness

- Nominatim: at most 1 request per second, `User-Agent: underlot/0.1 (research)`, only to record test fixtures, never in a test run.
- Library of Congress crops (download tool): the User-Agent and pacing of BRIEF.md section 4 ("Adding blocks"), one crop at a time. Tests use a local fake server.
- OpenStreetMap tiles: only from the browser. Tests serve a local blank tile.

## Reports

Reports go to `reports/` (ignored by git): `data-check.md` (written by `pipeline/check.py`), `risk-review-<city>.md`, `layers-<spec>.md`, `qa-<spec>.md`, `spec-review.md`. Each finding has what was measured and what was expected.
