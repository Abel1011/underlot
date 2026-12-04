---
inclusion: fileMatch
fileMatchPattern: ["pipeline/**", "data/**/*.json"]
---
# Pipeline rules

Spec for the steps: BRIEF.md section 4. Data contract: section 5. Tests: 11.2 and 11.4.

## Tool conventions

- One module per step: `python -m pipeline.<tool> --city <id> [--block <id>] [--year <yyyy>]`. Without `--block` and `--year` a tool does every case of the city. Each reads its parameters from `assets/<city>/city.json`.
- Every numeric constant of section 4 (thresholds, kernel sizes, margins, ratios) lives once in `pipeline/params.py`, named, with a comment that cites the step. No constant is changed to improve a result.
- Write only under `data/<city>/`, `.tmp/` and `reports/`. Never under `assets/`.
- Deterministic: the same inputs give byte-identical outputs (sorted keys, fixed rounding, seed 20261203 where the brief uses a seed, sorted iteration of files and cases).
- Read and write text with `encoding="utf-8"`. Write JSON with `ensure_ascii=False`, 2-space indent for small files and compact separators for `lots.json`.
- Print one line per case (`tool city block_year: result`). Exit 0 on success and 1 when any case failed. A failure names the case and the cause.
- A tool never calls the network, except `download`.

## Order of the steps

The numbering of section 4 is not the order of execution. Per case:
`trace` (2) → `readings` import (3) → `review` merge (4) → `widths` (5) → `georef` (6) → `blocks` polygon (1) → `assemble` (7) → `images` (8).
Per city after all cases: `assemble` history and today, `coverage` (9), `sample` (10), `check` (11).
Georeference needs the street centers of step 5, and step 5 needs the tracing of step 2. The block rectangle of step 1 for non-trapezoid blocks needs the georeference.

## Readings

- The reader's raw files live in `data/<city>/readings/` (checked by the reading-schema hook). The import tool never rewrites them. It writes the checked version, with `discarded` reasons, to `data/<city>/work/imported/<case>.json`.
- The published data (`lots.json` and everything the app reads) is always built from `assets/<city>/readings/` and `assets/<city>/corrections.json`. New readings in `data/<city>/readings/` and the reviewer's `data/<city>/corrections.json` are used only by the comparison run (`work/compare/`) that feeds `pipeline_check.json`. The comparison uses the new reading where one exists, and `assets/` corrections followed by `data/` corrections.
- A reading whose `block` or `year` differs from its case belongs to another case and is skipped. A point outside the crop is discarded with its reason. A `risk` outside the four allowed types becomes null. `material_label` is kept only when it starts with `br`, `conc`, `c.b`, `cb`, `fr` or `ir` (case-insensitive).
- Corrections: `changes` match by case and `label_starts_with` on the label as read, in file order. Entries of `data/<city>/corrections.json` with `"published": true` apply to the published data too; the others apply only to the comparison.
- `--jobs N` on `trace` and `images` (and through `pipeline.run`) processes cases in parallel; output files and printed order stay deterministic.
- Full crops are never copied into `data/`. The pipeline reads them from `assets/` and records `sheets/<block>_<year>.jpg` as the `image` path, which the build satisfies.

## Reviewer and reader names

The reader name comes from the readings file. The reviewer name is a parameter of the build (`--reviewer "Claude Opus"`). A risk read by the reviewer itself carries no `reviewed_by`. A risk from a case covered by `risk_review` (by case key or by its reader) carries the reviewer's name.

## Honest output

- A reading is never moved, edited or deleted by the pipeline except through `corrections.json`.
- An outline or reading the pipeline cannot place is kept with a reason (dropped parts, discarded outlines, `discarded` readings, "in doubt" reasons). Nothing disappears silently.
- Areas are in square meters, distances in meters, local coordinates rounded to 0.01 m, pixel coordinates to 0.1 px in files.
