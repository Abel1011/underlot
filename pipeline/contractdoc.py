"""Writes data/CONTRACT.md: the reference of the data the app reads, with examples taken from the built data.

    python -m pipeline.contractdoc
"""
from __future__ import annotations

import json

from .common import city as C


def short(obj, n=3):
    """A JSON example with long lists cut to n items and a note."""
    def cut(v):
        if isinstance(v, list) and len(v) > n and all(not isinstance(x, (dict,)) for x in v):
            return [cut(x) for x in v[:n]] + [f"... {len(v) - n} more"]
        if isinstance(v, list):
            return [cut(x) for x in v[:n]] + ([f"... {len(v) - n} more"] if len(v) > n else [])
        if isinstance(v, dict):
            return {k: cut(x) for k, x in v.items()}
        return v
    return json.dumps(cut(obj), ensure_ascii=False, indent=2)


def main(argv=None) -> int:
    root = C.root()
    no = C.read_json(root / "data" / "new-orleans" / "lots.json")
    w = C.read_json(root / "data" / "williams" / "lots.json")
    risk_b = next(b for b in no["buildings"] if b["risk"] and b["year"] == 1951)
    plain_b = next(b for b in no["buildings"] if not b["risk"] and b["label"] and b["year"] == 1908)
    point = next(p for p in no["risk_points"] if p["block"] == "c08n")
    sheet = no["sheets"]["c11s_1951"]
    prec = no["precision"]["sheets"]["c11s_1951"]
    cities = C.read_json(root / "data" / "cities.json")
    cov = C.read_json(root / "data" / "new-orleans" / "coverage.json")
    ver = C.read_json(root / "data" / "new-orleans" / "verification.json")
    sample = C.read_json(root / "data" / "new-orleans" / "verification" / "sample.json")
    chk = C.read_json(root / "data" / "new-orleans" / "pipeline_check.json")
    hist = dict(risk_b)
    hist["history"] = [h for h in risk_b["history"][:3]]
    cov_sheet = cov["sheets"][0]
    totals = {"new-orleans": (len(no["buildings"]), sum(1 for b in no["buildings"] if b["risk"]) + len(no["risk_points"]), len(no["risk_points"])),
              "williams": (len(w["buildings"]), sum(1 for b in w["buildings"] if b["risk"]) + len(w["risk_points"]), len(w["risk_points"]))}
    md = f"""# Data contract

What the app reads, as built by the pipeline (BRIEF.md section 5, with the approved deviations of `.kiro/steering/product.md`).
Every example below comes from the built data. Lists are cut to a few items and marked "... n more".

All coordinates in `lots.json` are **local meters**, x east and y north of `local_origin` (lon, lat), with
`x = (lon - lon0) * cos(lat0) * 111320` and `y = (lat - lat0) * 110574`. Crop pixels have their origin at the top left, y down.
Paths inside `lots.json` are relative to `data/<city>/`.

| File | What it holds |
|---|---|
| `data/cities.json` | one entry per city |
| `data/<city>/lots.json` | blocks, sheets, buildings, risk points, today's OSM, precision, sources |
| `data/<city>/coverage.json` | every located Library of Congress sheet around the area |
| `data/<city>/verification.json` | the risks confirmed by a person |
| `data/<city>/verification/sample.json` + `verification/crops/` | the sample for the verification page |
| `data/<city>/pipeline_check.json` | reader agreement of the test blocks |
| `data/<city>/sheets/<block>_<year>_web.jpg`, `_lines.png` | 1,400 px web image for the map, line drawing for "Lines only" |
| `data/<city>/sheets/<block>_<year>.jpg` | the full crop, **supplied by the build from `assets/<city>/sheets/`** (not stored in `data/`) |
| `data/<city>/crops/<id>.jpg` | evidence crop of each risk |

Built figures: New Orleans {totals['new-orleans'][0]:,} buildings, {totals['new-orleans'][1]} risk uses ({totals['new-orleans'][2]} as risk points); Williams {totals['williams'][0]} buildings, {totals['williams'][1]} risk uses ({totals['williams'][2]} as risk points).
`BRIEF.md` 11.3 says 27 risk uses in New Orleans; 26 is approved deviation 11.

## `cities.json`

A list. Each entry: `id`, `name`, `short_name`, `description`, `center` [lon, lat], `tank_registry` (`name`, `url`, `note`), `located_sheets`, `blocks_processed`, `years`.

```json
{short(cities[0])}
```

## `lots.json`

Top-level keys: `city`, `name`, `description`, `local_origin` (`lon`, `lat`), `years`, `blocks` (id to name), `sheets`, `buildings`, `risk_points`, `osm`, `streets`, `precision`, `sources`.

### `sheets["<block>_<year>"]`

`block`, `year`, `title`, `sheet_number`, `loc_url`, `iiif`, `image` (full crop, supplied by the build), `image_web`, `image_lines`, `crop_to_sheet` (2x3 from crop px to full-sheet px),
`crop_size` [W, H], `corners_m` (the 4 crop corners: top-left, top-right, bottom-right, bottom-left, in meters), `block_m` (the real block polygon: for a trapezoid block the inset crossings, otherwise the traced rectangle).

```json
{short(sheet)}
```

### `buildings[]`

`id` (`<block>-<year>-NN`; ids come from the tracing and are not those of the brief), `block`, `year`, `sheet` (title), `reader`, `material` (`brick`, `wood`, `stone`, `iron`), `area_m2`, `use`, `label`,
`address`, `floors`, `floors_source`, `height_ft`, `roof`, `status` (`consistent` or `in doubt`), `doubt_reasons`, `outline_m`, `history`, `today`, `iou_osm`, `osm_id`, `risk`.

`history`: one entry per city year: `{{year, sheet: bool, buildings: [{{id, use, material, floors, risk (name or null), next_door, distance_m}}]}}`.
`sheet: false` means no sheet for this block and year ("no sheet for this block"); `sheet: true` with an empty list means an empty lot; `next_door` marks the nearest building within 12 m, with its distance.
`today`: `null` or `{{osm_id, name}}` (the OpenStreetMap footprint covering at least 30% of the building; `name` can be empty, which the app writes "Unnamed building in OpenStreetMap").

A building with a risk:

```json
{short(hist, 4)}
```

A building without risk:

```json
{short({k: plain_b[k] for k in ("id", "block", "year", "material", "area_m2", "use", "label", "address", "floors", "floors_source", "status", "doubt_reasons", "today", "iou_osm", "risk")})}
```

A building holds one risk. A second risk reading on the same outline becomes a risk point (see below); `precision.sheets[..].risks_sharing_an_outline` lists them.

### `risk` (on a building or a risk point)

`type` (`gas_station`, `auto_repair`, `dry_cleaner`, `foundry`), `name`, `detail` (both from `describeRisk`), `label` (the risk reading's label cut before its first " ("; a risk point keeps its full label),
`evidence`, `source` (Library of Congress URL), `crop`, `read_by`, `reviewed_by` (a name or null). The `name` and `detail` are what the card, the report and the 3D viewer show.

### `risk_points[]`

A risk with no color outline, or one that shares the outline of another risk. `id` (`<block>-<year>-ptNN`), `block`, `year`, `label`, `use` (ends with " (no color outline: open area)",
or " (shares the outline of <id> with another risk use)"), `read_by`, `point_m` [x, y], `risk`.

```json
{short(point, 4)}
```

### `osm` and `streets`

`osm`: today's buildings `{{osm_id, name, type, levels, outline_m}}`. `streets`: `{{name, line_m}}`. Both are the whole city file of OpenStreetMap, in the same local meters.

### `precision`

`precision.sheets["<block>_<year>"]`: `location_error_m` (null when not measurable: 3 or fewer control points), `georeference` (`similarity` or `oim_affine`), `scale_ratio`,
`street_widths` (per side: `street`, `measured_ft`, `labeled_ft`, `delta_pct`, `status` of `consistent`, `in doubt`, `no label`, `far side not visible`), `color_vs_material`, `neighbor_readings`,
`readings` (`used`, `with_outline`, `without_outline`, `discarded`, `skipped`), `outlines` (`traced`, `kept`, `in_doubt`, `dropped_parts`), `discarded_outlines` (each with its reason),
`risks_sharing_an_outline`, `osm` (`footprints_in_block`, `footprints_matched`, `median_iou`, `footprints_iou_0_5`, `footprints_iou_0_7`, `block_iou`).

```json
{short(prec, 3)}
```

`precision.risk_review`: `{{reviews: [{{key, reader, proposed, correct, source}}], proposed, correct}}` (the reviewer is "Claude Opus").

### `sources`

`sheets`, `osm`, `georeference`: the text the report prints.

## `coverage.json`

`city`, `years_located`, `sheets_per_year`, `sheets[]` (`year`, `title`, `volume`, `page`, `iiif`, `loc_url`, `oim_url`, `outline` as lon/lat), `left_out` (counts, for the record).
The outlines are in **longitude and latitude**, simplified at 3 m.

```json
{short(cov_sheet, 3)}
```

## `verification.json`

`date`, `confirmed` (the number of risks listed), `risks[]` (`block`, `year`, `label`, `legible`, `in_place`). A city without verification has `date: null`, `confirmed: 0`, `risks: []`.
The key is `(block, year, label)` with the label as stored in `lots.json` (`risk.label`).

```json
{short(ver, 2)}
```

## `verification/sample.json`

`seed`, `city`, `risks[]` (every risk use: `kind` building or point, `id`, `block`, `year`, `label`, `use`, `crop`, `risk` {{`type`, `name`, `detail`}}, `read_by`, `reviewed_by`),
`random[]` (20 labeled buildings without risk: `id`, `block`, `year`, `label`, `use`, `material`, `floors`, `floors_source`, `risk: null`, `crop`). Crops are in `verification/crops/`.

```json
{short({"seed": sample["seed"], "city": sample["city"], "risks": sample["risks"][:1], "random": sample["random"][:1]}, 2)}
```

## `pipeline_check.json`

`date`, `city`, `rule` (the matching rule in words), `reviewer`, `cases` (per case: `compared`, `label_pairs`, `label_match`, `label_match_all`, `label_exact`, `use_match`, `risk_match`, `only_new`, `only_assets`, ...),
`totals` (the same counts), `risks`. A city without a comparison has `{{"date": null, "cases": {{}}, "totals": {{"compared": 0}}}}`: show "Reader agreement" only when `totals.compared` is above 0.

```json
{short({"date": chk["date"], "totals": chk["totals"], "rule": chk["rule"][:80] + "..."}, 3)}
```

## Things the app must know

- Example buildings are found by address and label, not by id (see `.kiro/steering/product.md`, deviation 2).
- Full crops are served at `/data/<city>/sheets/<block>_<year>.jpg` by the build from `assets/`.
- Some sheets are placed less well than the median (see `reports/data-check.md`): `precision.sheets[..].location_error_m` and `scale_ratio` say how much.
- Three risk labels match no abbreviation of the key; their risk comes from `risk.type`.
"""
    (root / "data" / "CONTRACT.md").write_text(md, encoding="utf-8", newline="\n")
    print(f"contractdoc: data/CONTRACT.md written ({len(md.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
