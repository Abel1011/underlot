# Data contract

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
| `data/<city>/sheets/<block>_<year>_3d.jpg` | 1,600 px version of the crop for the 3D viewer (the full crops stay in `assets/`, approved deviation 4) |
| `data/<city>/crops/<id>.jpg` | evidence crop of each risk |

Built figures: New Orleans 8,509 buildings, 38 risk uses (18 as risk points); Williams 143 buildings, 8 risk uses (2 as risk points).
`BRIEF.md` 11.3 says 27 risk uses in New Orleans; 26 is approved deviation 11, and the 16 blocks added to France St bring it to 38 (deviation 19).

## `cities.json`

A list. Each entry: `id`, `name`, `short_name`, `description`, `center` [lon, lat], `tank_registry` (`name`, `url`, `note`), `located_sheets`, `blocks_processed`, `years`.

```json
{
  "id": "new-orleans",
  "name": "New Orleans, Louisiana",
  "short_name": "New Orleans",
  "description": "St. Claude Ave corridor (Marigny, St. Roch and Bywater): 43 blocks between Elysian Fields Ave and France St.",
  "center": [
    -90.051,
    29.969
  ],
  "tank_registry": {
    "name": "LDEQ underground storage tank records (EDMS, Louisiana)",
    "url": "https://edms.deq.louisiana.gov",
    "note": "Search by address or site name; records that are not online can be requested as a public records request."
  },
  "located_sheets": 1711,
  "blocks_processed": 43,
  "years": [
    1887,
    1893,
    1896,
    "... 2 more"
  ]
}
```

## `lots.json`

Top-level keys: `city`, `name`, `description`, `local_origin` (`lon`, `lat`), `years`, `blocks` (id to name), `sheets`, `buildings`, `risk_points`, `osm`, `streets`, `precision`, `sources`.

### `sheets["<block>_<year>"]`

`block`, `year`, `title`, `sheet_number`, `loc_url`, `iiif`, `image` (full crop, supplied by the build), `image_web`, `image_lines`, `crop_to_sheet` (2x3 from crop px to full-sheet px),
`crop_size` [W, H], `corners_m` (the 4 crop corners: top-left, top-right, bottom-right, bottom-left, in meters), `block_m` (the real block polygon: for a trapezoid block the inset crossings, otherwise the traced rectangle).

```json
{
  "block": "c11s",
  "year": 1951,
  "title": "New Orleans, La. | 1951 | Vol. 9 p913",
  "sheet_number": "913",
  "loc_url": "https://www.loc.gov/item/sanborn03376_034/",
  "iiif": "https://tile.loc.gov/image-services/iiif/service:gmd:gmd401m:g4014m:g4014nm:g03376195009:03376_09_1950-0913",
  "image": "sheets/c11s_1951_3d.jpg",
  "image_web": "sheets/c11s_1951_web.jpg",
  "image_lines": "sheets/c11s_1951_lines.png",
  "crop_to_sheet": [
    [
      0.9999999677914531,
      -0.00025380522697010397,
      711.4918042477007
    ],
    [
      0.00025380522697010397,
      0.9999999677914531,
      2165.0807054719435
    ]
  ],
  "crop_size": [
    4370,
    3782
  ],
  "corners_m": [
    [
      467.83,
      -74.5
    ],
    [
      682.59,
      -131.27
    ],
    [
      633.46,
      -317.13
    ],
    "... 1 more"
  ],
  "block_m": [
    [
      485.67,
      -122.06
    ],
    [
      645.47,
      -164.3
    ],
    [
      614.81,
      -280.26
    ],
    "... 1 more"
  ]
}
```

### `buildings[]`

`id` (`<block>-<year>-NN`; ids come from the tracing and are not those of the brief), `block`, `year`, `sheet` (title), `reader`, `material` (`brick`, `wood`, `stone`, `iron`), `area_m2`, `use`, `label`,
`address`, `floors`, `floors_source`, `height_ft`, `roof`, `status` (`consistent` or `in doubt`), `doubt_reasons`, `outline_m`, `history`, `today`, `iou_osm`, `osm_id`, `risk`.

`history`: one entry per city year: `{year, sheet: bool, buildings: [{id, use, material, floors, risk (name or null), next_door, distance_m}]}`.
`sheet: false` means no sheet for this block and year ("no sheet for this block"); `sheet: true` with an empty list means an empty lot; `next_door` marks the nearest building within 12 m, with its distance.
`today`: `null` or `{osm_id, name}` (the OpenStreetMap footprint covering at least 30% of the building; `name` can be empty, which the app writes "Unnamed building in OpenStreetMap").

A building with a risk:

```json
{
  "id": "m395-1951-06",
  "block": "m395",
  "year": 1951,
  "sheet": "New Orleans, La. | 1951 | Vol. 1 p24",
  "reader": "Claude Opus",
  "material": "wood",
  "area_m2": 188.2,
  "use": "Auto repair + Service station",
  "label": "AUTO REP. · CONC. | FILG. STA · CONC. FL.",
  "address": "corner of Marais and Almonaster (now Franklin Ave)",
  "floors": 1,
  "floors_source": "number of floors on the sheet",
  "height_ft": null,
  "roof": null,
  "status": "in doubt",
  "doubt_reasons": [
    "the traced color (wood) disagrees with the written material (Conc.)"
  ],
  "outline_m": [
    [
      50.28,
      89.67
    ],
    [
      51.15,
      89.61
    ],
    [
      51.24,
      89.04
    ],
    [
      52.97,
      88.37
    ],
    "... 22 more"
  ],
  "history": [
    {
      "year": 1887,
      "sheet": false,
      "buildings": []
    },
    {
      "year": 1893,
      "sheet": true,
      "buildings": [
        {
          "id": "m395-1893-02",
          "use": "Unlabeled",
          "material": "wood",
          "floors": 1,
          "risk": null,
          "next_door": false,
          "distance_m": 0.0
        }
      ]
    },
    {
      "year": 1896,
      "sheet": true,
      "buildings": [
        {
          "id": "m395-1896-02",
          "use": "Unlabeled",
          "material": "wood",
          "floors": 1,
          "risk": null,
          "next_door": false,
          "distance_m": 0.0
        }
      ]
    }
  ],
  "today": {
    "osm_id": "way/350479555",
    "name": ""
  },
  "iou_osm": 0.306,
  "osm_id": "way/350479555",
  "risk": {
    "type": "auto_repair",
    "name": "Auto repair",
    "detail": "Auto repair shop or garage: oils, solvents and metals",
    "label": "AUTO REP. · CONC.",
    "evidence": "Sheet 24 of 1951: label «AUTO REP. · CONC.» at corner of Marais and Almonaster (now Franklin Ave)",
    "source": "https://www.loc.gov/item/sanborn03376_024/",
    "crop": "crops/m395-1951-06.jpg",
    "read_by": "Claude Opus",
    "reviewed_by": null
  }
}
```

A building without risk:

```json
{
  "id": "m394-1908-04",
  "block": "m394",
  "year": 1908,
  "material": "wood",
  "area_m2": 18.72,
  "use": "Unlabeled annex",
  "label": "(unlabeled)",
  "address": "",
  "floors": 1,
  "floors_source": "number of floors on the sheet",
  "status": "in doubt",
  "doubt_reasons": [
    "the reader marked its reading unsure"
  ],
  "today": null,
  "iou_osm": 0.0,
  "risk": null
}
```

A building holds one risk. A second risk reading on the same outline becomes a risk point (see below); `precision.sheets[..].risks_sharing_an_outline` lists them.

### `risk` (on a building or a risk point)

`type` (`gas_station`, `auto_repair`, `dry_cleaner`, `foundry`), `name`, `detail` (both from `describeRisk`), `label` (the risk reading's label cut before its first " ("; a risk point keeps its full label),
`evidence`, `source` (Library of Congress URL), `crop`, `read_by`, `reviewed_by` (a name or null). The `name` and `detail` are what the card, the report and the 3D viewer show.

### `risk_points[]`

A risk with no color outline, or one that shares the outline of another risk. `id` (`<block>-<year>-ptNN`), `block`, `year`, `label`, `use` (ends with " (no color outline: open area)",
or " (shares the outline of <id> with another risk use)"), `read_by`, `point_m` [x, y], `risk`.

```json
{
  "id": "c08n-1951-pt01",
  "block": "c08n",
  "year": 1951,
  "label": "CONC. F.",
  "use": "Filling station booth (no color outline: open area)",
  "read_by": "Claude Sonnet",
  "point_m": [
    256.7,
    -12.74
  ],
  "risk": {
    "type": "gas_station",
    "name": "Gas station",
    "detail": "Gas station: possible buried tanks and fuel spills",
    "label": "CONC. F.",
    "evidence": "Sheet 911 of 1951: label «CONC. F.»",
    "source": "https://www.loc.gov/item/sanborn03376_034/",
    "crop": "crops/c08n-1951-pt01.jpg",
    "read_by": "Claude Sonnet",
    "reviewed_by": "Claude Opus"
  }
}
```

### `osm` and `streets`

`osm`: today's buildings `{osm_id, name, type, levels, outline_m}`. `streets`: `{name, line_m}`. Both are the whole city file of OpenStreetMap, in the same local meters.

### `precision`

`precision.sheets["<block>_<year>"]`: `location_error_m` (null when not measurable: 3 or fewer control points), `georeference` (`similarity` or `oim_affine`), `scale_ratio`,
`street_widths` (per side: `street`, `measured_ft`, `labeled_ft`, `delta_pct`, `status` of `consistent`, `in doubt`, `no label`, `far side not visible`), `color_vs_material`, `neighbor_readings`,
`readings` (`used`, `with_outline`, `without_outline`, `discarded`, `skipped`), `outlines` (`traced`, `kept`, `in_doubt`, `dropped_parts`), `discarded_outlines` (each with its reason),
`risks_sharing_an_outline`, `osm` (`footprints_in_block`, `footprints_matched`, `median_iou`, `footprints_iou_0_5`, `footprints_iou_0_7`, `block_iou`).

```json
{
  "location_error_m": 0.312,
  "georeference": "similarity",
  "scale_ratio": 1.0056,
  "street_widths": {
    "x0": {
      "street": "Montegut St",
      "measured_ft": 44.6,
      "labeled_ft": null,
      "delta_pct": null,
      "status": "no label"
    },
    "x1": {
      "street": "Clouet St",
      "measured_ft": 44.5,
      "labeled_ft": null,
      "delta_pct": null,
      "status": "no label"
    },
    "y0": {
      "street": "St Claude Ave",
      "measured_ft": null,
      "labeled_ft": null,
      "delta_pct": null,
      "status": "far side not visible"
    },
    "y1": {
      "street": "N Rampart St",
      "measured_ft": 45.9,
      "labeled_ft": 45.0,
      "delta_pct": 1.9,
      "status": "consistent"
    }
  },
  "color_vs_material": {
    "written": 2,
    "disagree": 0
  },
  "neighbor_readings": {
    "count": 0,
    "risks": [],
    "unclaimed_risks_kept_as_points": []
  },
  "readings": {
    "used": 64,
    "with_outline": 58,
    "without_outline": 6,
    "discarded": 0,
    "skipped": 0
  },
  "outlines": {
    "traced": 139,
    "kept": 139,
    "in_doubt": 7,
    "dropped_parts": 6
  },
  "discarded_outlines": [],
  "risks_sharing_an_outline": [],
  "osm": {
    "footprints_in_block": 50,
    "footprints_matched": 46,
    "median_iou": 0.738,
    "footprints_iou_0_5": 39,
    "footprints_iou_0_7": 24,
    "block_iou": 0.624
  }
}
```

`precision.risk_review`: `{reviews: [{key, reader, proposed, correct, source}], proposed, correct}` (the reviewer is "Claude Opus").

### `sources`

`sheets`, `osm`, `georeference`: the text the report prints.

## `coverage.json`

`city`, `years_located`, `sheets_per_year`, `sheets[]` (`year`, `title`, `volume`, `page`, `iiif`, `loc_url`, `oim_url`, `outline` as lon/lat), `left_out` (counts, for the record).
The outlines are in **longitude and latitude**, simplified at 3 m.

```json
{
  "year": 1885,
  "title": "New Orleans, La. | 1885 | Vol. 1 p10L",
  "volume": "sanborn03376_001",
  "page": "10L",
  "iiif": "https://tile.loc.gov/image-services/iiif/service:gmd:gmd401m:g4014m:g4014nm:g03376188501:03376_01_1885-0010L",
  "loc_url": "https://www.loc.gov/item/sanborn03376_001/",
  "oim_url": "https://oldinsurancemaps.net/map/sanborn03376_001",
  "outline": [
    [
      -90.067503,
      29.930118
    ],
    [
      -90.067175,
      29.93119
    ],
    [
      -90.070555,
      29.931956
    ],
    "... 8 more"
  ]
}
```

## `verification.json`

`date`, `confirmed` (the number of risks listed), `risks[]` (`block`, `year`, `label`, `legible`, `in_place`). A city without verification has `date: null`, `confirmed: 0`, `risks: []`.
The key is `(block, year, label)` with the label as stored in `lots.json` (`risk.label`).

```json
{
  "date": "2026-12-03",
  "confirmed": 26,
  "risks": [
    {
      "block": "c08s",
      "year": 1887,
      "label": "BL. SM.",
      "legible": true,
      "in_place": true
    },
    {
      "block": "c01s",
      "year": 1908,
      "label": "FUEL TANK · GASOLINE ENG.",
      "legible": true,
      "in_place": true
    },
    "... 24 more"
  ]
}
```

## `verification/sample.json`

`seed`, `city`, `risks[]` (every risk use: `kind` building or point, `id`, `block`, `year`, `label`, `use`, `crop`, `risk` {`type`, `name`, `detail`}, `read_by`, `reviewed_by`),
`random[]` (20 labeled buildings without risk: `id`, `block`, `year`, `label`, `use`, `material`, `floors`, `floors_source`, `risk: null`, `crop`). Crops are in `verification/crops/`.

```json
{
  "seed": 20261203,
  "city": "new-orleans",
  "risks": [
    {
      "kind": "building",
      "id": "c01n-1951-51",
      "block": "c01n",
      "year": 1951,
      "label": "4 W.G. SKYLTS / AUTO PAINTG & REP. / CONC. FL. / PILAST'D. WALLS / MSB. RF. STEEL TRUSSES",
      "use": "Auto repair (painting and repair)",
      "crop": "verification/crops/c01n-1951-51.jpg",
      "risk": {
        "type": "auto_repair",
        "name": "Auto repair with painting",
        "detail": "Auto repair shop with painting: oils, solvents and paints with metals"
      },
      "read_by": "Claude Sonnet",
      "reviewed_by": "Claude Opus"
    }
  ],
  "random": [
    {
      "kind": "building",
      "id": "c01s-1951-47",
      "block": "c01s",
      "year": 1951,
      "label": "1½ D. (2219) | S. (2221)",
      "use": "Dwelling + Store",
      "material": "wood",
      "floors": 1,
      "floors_source": "number of floors on the sheet",
      "risk": null,
      "crop": "verification/crops/c01s-1951-47.jpg"
    }
  ]
}
```

## `pipeline_check.json`

`date`, `city`, `rule` (the matching rule in words), `reviewer`, `cases` (per case: `compared`, `label_pairs`, `label_match`, `label_match_all`, `label_exact`, `use_match`, `risk_match`, `only_new`, `only_assets`, ...),
`totals` (the same counts), `risks`. A city without a comparison has `{"date": null, "cases": {}, "totals": {"compared": 0}}`: show "Reader agreement" only when `totals.compared` is above 0.

```json
{
  "date": "2026-12-03",
  "totals": {
    "compared": 375,
    "label_pairs": 328,
    "label_match": 252,
    "label_match_all": 252,
    "label_exact": 30,
    "use_match": 249,
    "risk_match": 375,
    "only_new": 178,
    "only_assets": 11,
    "outside_new": 158,
    "outside_assets": 12,
    "readings_new": 711,
    "readings_assets": 398
  },
  "rule": "A new reading and a reading of assets/ are compared when they fall on the same t..."
}
```

## Things the app must know

- Example buildings are found by address and label, not by id (see `.kiro/steering/product.md`, deviation 2).
- Full crops are served at `/data/<city>/sheets/<block>_<year>.jpg` by the build from `assets/`.
- Some sheets are placed less well than the median (see `reports/data-check.md`): `precision.sheets[..].location_error_m` and `scale_ratio` say how much.
- Three risk labels match no abbreviation of the key; their risk comes from `risk.type`.
