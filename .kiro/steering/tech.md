---
inclusion: always
---
# Underlot: stack and environment

## Stack (BRIEF.md section 10)

- App: Vite + TypeScript with plain modules, multi-page (`index.html`, `viewer.html`, `report.html`, `verify.html`). No UI framework. Leaflet 1.9 for the map. three.js with OrbitControls and CSS2DRenderer for the 3D viewer. Fonts are self-hosted with `@fontsource/barlow-condensed` (700), `@fontsource/ibm-plex-sans` (400, 600) and `@fontsource/ibm-plex-mono` (400, 500), Latin subset only, imported from the entry modules so Vite bundles the files.
- Pipeline: Python 3.12 with OpenCV and NumPy, command-line tools in `pipeline/`. Polygon work (intersection, union, IoU, hull, point distance) uses shapely.
- Tests: Playwright on the built site served by `vite preview`, fast-check for property sequences, pytest for the pipeline.
- Publishing: static site on Vercel (`dist/` with `data/`), deployed with the Vercel CLI.

## Dependencies

Use what is installed and install what is missing. Pin every version (`requirements.txt`, `package.json` with exact versions).

State on this machine when the specs were written:

| Present | Missing (install when the task needs it) |
|---|---|
| Python 3.12.10 with numpy 2.5.4 and pillow 13.0.0, Node 24, npm 11, git 2.54 | opencv-python-headless, shapely, pytest, vite, typescript, leaflet, three, the three @fontsource packages, @playwright/test and its Chromium, fast-check; the Vercel CLI is already installed for the user |

Look up current library APIs with the context7 MCP server before using an API from memory (Leaflet, three.js, Vite, Playwright, OpenCV, shapely).

## npm scripts (BRIEF.md section 14)

`dev`, `build`, `preview`, `test` (fast set, builds first), `test:e2e` (full scenarios, builds first), `test:py` (pytest in `pipeline/tests/`), `pipeline` (every step of section 4 for both cities), `check:data` (`pipeline/check.py`).

## This machine

- Windows with **Windows PowerShell 5.1**. There is no `&&`: chain commands with `;` or make separate calls. Use `cwd` instead of `cd`.
- The console code page is not UTF-8. Python opens every text file with `encoding="utf-8"` (the default is cp1252). Never write JSON or source files with PowerShell `Set-Content` or `>` (they add a BOM or change the encoding): write them with the file tools, Python or Node.
- Put throwaway scripts in `.tmp/`, run them, and keep output short. Scripts finish on their own.
- Servers and watchers run with `run_in_background` and are stopped when done. Never leave `vite preview`, a browser or a Python process running at the end of a turn.
- Network calls follow the politeness rules in `workflow.md`.
- Norton intercepts TLS here and its root certificate is in the Windows store, so Node tools fail with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Set the system certificates in the same command, keep strict SSL on: `$env:NODE_OPTIONS='--use-system-ca'; npm install --save-exact <packages>` (same for `npx playwright install chromium` and any `npx`).

## Browser-side limits (BRIEF.md section 2)

The static site runs on its own in the browser. Its only external calls are OpenStreetMap tiles, Nominatim (one search per submit, biased to the city), and links to the Library of Congress (rule 2.3). Fonts, scripts and data come from the site itself. Nothing else leaves the page. Data loading uses `fetch` with up to 5 attempts (waits of 300 ms times the attempt number).
