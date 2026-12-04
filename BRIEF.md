# UNDERLOT: build brief

Underlot reads the historic Sanborn fire insurance maps of a few city blocks and tells you what each lot was used for over the years and whether any of those uses (gas station, auto repair, dry cleaner with solvents, buried tanks, blacksmith, machine shop, dye room) is a soil contamination risk. It is a quick reference before an ASTM E1527-21 Phase I.

Treat this document as the specification. Build the app and its data pipeline from it and from `assets/`. The app, its copy, code, comments, docs and tests are in US English.

## 1. The product

**The problem.** In the United States, whoever buys contaminated land can inherit the cleanup cost (CERCLA). The pre-purchase environmental review, ASTM E1527-21 ("Phase I"), requires a look at the lot's historical uses, and the main source is the Sanborn fire insurance maps (1867 to 1970, Library of Congress). Today a consultant reads them by hand, sheet by sheet.

**Who it is for.**
- Someone about to buy or lease a lot who wants to know whether paying for a study is worth it.
- The environmental consultant, who receives the evidence in order, with the sheet and the Library of Congress link.
- Neighbors and journalists researching a corner.

**The goal.** Read again the language of the Sanborn maps: a code of colors (material), abbreviations (use), symbols and numbers that almost nobody can read today. Underlot decodes it, translates it into today's risks and shows that decoding in the app, step by step.

**Scope.** Underlot is a quick reference to decide whether a Phase I is worth it. The environmental conclusion, including any recognized environmental condition (REC), belongs to an environmental professional. It covers the processed blocks of two places:
- **New Orleans, Louisiana**: the St. Claude Ave corridor (Marigny, St. Roch and Bywater), 27 blocks between Elysian Fields Ave and Desire St, sheets of 1887, 1893, 1896, 1908 and 1951.
- **Williams, Arizona**: downtown on Route 66, blocks 5 and 6 between Railroad Ave and Bill Williams Ave, sheets of 1892, 1898, 1901, 1910 and 1948.

**Target devices.** Main target: Android phones with Chrome. Also desktop browsers.

## 2. Project rules

1. **Static site.** The app shows areas that are already processed. All processing happens during development and its result is files (JSON and images) in `data/`.
2. **The app runs on its own in the browser.** All its code runs in the browser.
3. **External services of the app**, all called from the browser: OpenStreetMap tiles, address search with Nominatim (one search per submit, biased to the city), and links to the Library of Congress.
4. **Faithful data.** The app shows what is implemented, and every figure it prints comes from the data.
5. **`assets/` is the pipeline input** and stays exactly as delivered. Everything computed goes to `data/`.

## 3. Assets

`assets/` holds the inputs already gathered for two cities, in English. The pipeline reads them and writes `data/`.

```
assets/
  new-orleans/   27 blocks, 104 block-year combinations, 1887 to 1951
  williams/      2 blocks, 7 block-year combinations, 1892 to 1948
    city.json          the city and its parameters
    sheets/            crop of each block on its sheet: <block>_<year>.jpg
    readings/          labels read on each crop: <block>_<year>.json
    corrections.json   review of the risks on the crops
    verification.json  risks confirmed by a person (New Orleans only)
    osm.json           OpenStreetMap: today's buildings, streets and crossings
    oim-sheets.jsonl   index of the sheets placed on the map by OldInsuranceMaps.net
```

**`city.json`:**
- `id`, `name`, `short_name`, `state`, `description` (one line, shown in the app);
- `local_origin` and `center` as [lon, lat];
- `years`, `tank_registry` (`name`, `url`, `note`) and `sources` (`sheets`, `georeference`);
- `street_widths_ft`: typical width of each street in feet;
- `median_avenues` (New Orleans): avenues with a median, where the far curb line seen on the crop is the median;
- `verified_street_widths_ft` (Williams): street widths labeled on the sheet and checked by hand, per case;
- `crossings`: [vertical street, horizontal street, crossing id in `osm.json` `crossings`];
- `blocks`: by id, `name`, `streets` (`x0` west or left, `x1` east or right, `y0` top, `y1` bottom, as the sheet is drawn) and, when it applies, `trapezoid: true`, `georeference: "oim_control_points"` and `street_width_overrides_ft`;
- `cases`: one per block and year, with `block`, `year`, `sheet_number`, `volume`, `title`, `iiif`, `loc_url`, `image`, `readings`, `crop_to_sheet` (2×3 matrix from crop pixels to full-sheet pixels), `px_per_ft` and, in New Orleans, `block_corners_px` (`nw`, `ne`, `se`, `sw`: street-crossing centers in crop pixels) and `oim` (`slug`, `offset`, `control_points` with `px` on the full sheet and `lonlat`);
- in New Orleans, `corridor`: `main_street`, `sides` (`n`, `s`), `cross_streets` in order, and `max_block_m`.

**`readings/<block>_<year>.json`:** `case`, `reader` (the reader's name), `readings` and, often, `street_width_labels` (`text` such as `45'`, `point_px`). Each reading has `point_px` (crop pixels), `label` (as written on the sheet), `use`, `floors`, `height_ft`, `material_label` (the material written on the sheet, such as `Br.` or `C.B.`), `material`, `color`, `roof`, `risk` (`gas_station`, `auto_repair`, `dry_cleaner`, `foundry` or null) and `sure`. Some readings carry `block`, `year` and `address`; a reading whose `block` or `year` differs from its case belongs to another case and is skipped.

**`corrections.json`:**
- `changes`: `case`, `label_starts_with`, `set` (any of `risk`, `use`, `label`, `point_px`) and, optionally, `reason`, applied to the readings of that case whose label starts with that text;
- `risk_points`: risks added as points (`case`, `point_px`, `label`, `risk`, `use`, `reader`);
- `risk_review`: per review, `reader` (whose proposals were reviewed), `proposed` and `correct`.

**`verification.json`:** `date`, `confirmed` and `risks`, each with `block`, `year`, `label` and the person's two answers (`legible`, `in_place`).

**`osm.json`:** `source`, `buildings` (`osm_id`, `name`, `type`, `levels`, `outline_lonlat`), `streets` (`name`, `type`, `line_lonlat`) and `crossings` (id to [lon, lat], the mean of the nodes where the two streets meet; a divided avenue gives 2 or 4 nodes).

**`oim-sheets.jsonl`:** one line per located sheet or sheet part: `volume`, `volume_title`, `year`, `slug`, `title`, `category`, `page`, `iiif`, `document_size`, `part_size`, `offset`, `extent`, `mask` (outline on the map, lon/lat), `transform`, `rmse` and `control_points`.

## 4. Data pipeline

Input: `assets/<city>/`. Output: `data/<city>/` (section 5). Each step is a Python command-line tool in `pipeline/`, run per city (and per block and year where it applies), and reads its parameters from `city.json`. Geometry uses local meters: x east and y north of `local_origin`, with x = (lon − lon0) × cos(lat0) × 111,320 and y = (lat − lat0) × 110,574. One foot is 0.3048 m.

**1. Blocks.**
- Blocks come from `city.json`. To add blocks on a corridor: each pair of consecutive cross streets that both cross the main street and the side street forms a block if its length along the main street is `max_block_m` or less; the id is `c<NN><side>` (NN = two-digit, 1-based position of the first cross street in `cross_streets`, side `n` or `s`); street names take the short form of the crossing ids in `osm.json` (Saint→St, North→N, Avenue→Ave, Street→St, Place→Pl). On the `n` side the side street is on top; on the `s` side the main street is.
- A block is a trapezoid when any corner deviates more than 5° from 90°; it then uses `georeference: "oim_control_points"`.
- **Real block polygon (trapezoids):** the 4 crossings of its streets in `osm.json`, each side moved inward by half that street's width (`street_width_overrides_ft` of the block, else `street_widths_ft`, else 50 ft); each corner is the intersection of two neighboring inset sides.
- **Other blocks:** the rectangle of the block edges traced on the crop (step 2), carried to meters by the georeference.

**2. Tracing** (OpenCV, on each crop).
- **Ink:** gray below 100, or below 170 and 28 below the local 41×41 mean; dilated 3×3.
- **Long lines:** after closing gaps of up to 16 px along each column (or row), columns with a continuous ink run of at least 15% of the crop height for vertical lines, and 30% of the approximate block width for horizontal lines (50% of the traced block width when there are no corners); columns 3 px or closer form one line at their mean position, and lines closer than 20 px are one line, the longest kept.
- **Block edges with corners** (`block_corners_px`): the approximate edge is each crossing center plus or minus half that street's width × `px_per_ft`. Each edge snaps to the nearest long line within 90 px, and the facing block edge is the nearest long line 35 to 95 ft outward.
- **Block edges without corners** (Williams): from the crop center outward on each side, the street is the first gap between two consecutive long lines that, after trimming 8 px from each line, is at least 38 ft minus 16 px wide and has under 3% Sanborn color and under 12% ink; vertical streets are tested between 30% and 70% of the crop height, horizontal streets from the left block edge + 10 px to the right block edge − 10 px. With no such gap, the outermost long line is the block edge and the facing edge is unknown.
- **Colors** (OpenCV HSV, H 0 to 179): brick (pink) H ≥ 163 or ≤ 9, S ≥ 28, V ≥ 120; wood (yellow) H 17 to 34, S ≥ 46, V ≥ 150; stone or concrete (blue) H 84 to 128, S ≥ 14, V ≥ 110; iron (gray) S ≤ 14, V 115 to 190.
- **Yellowed paper:** when the crop has more than 5,000 yellow pixels (H 15 to 36, V ≥ 115), an Otsu threshold on their saturation, clamped to 46 to 120, separates paper from wood fill; wood becomes H 17 to 34, S ≥ that threshold, V ≥ 115.
- **Cells:** straight walls are sealed (opening with a 41 px line, closing with a 25 px line), the block rectangle is drawn as a 5 px border, and each 4-connected free region inside the block of at least 40 ft² is a cell. In each cell, each color is a part: close 25×25, open 7×7, keep components of at least 40 ft², fill holes, close 25×25, keep it when at least 30% of it has the color, dilate 5×5, approximate the polygon at 4 px. A part thinner than 5 ft (minimum-area rectangle) is a strip and is dropped. Brick parts whose median brightness is more than 18 below the brick median are hand-drawn red crayon marks and are dropped. Each dropped part goes to the tracing output with its reason (strip or crayon mark).
- Outline ids are `<block>-<year>-NN`, numbered by rows of 40 px from the top, then left to right. Outlines are simplified at 1.5 px before use.

**3. Reading.** The vision reader reads each crop in strips with a coordinate ruler and writes its readings to `data/<city>/readings/` with the schema of `readings/`. When there is no new reading, the pipeline uses the one in `assets/`.
- **Strips:** the approximate block plus 260 px left and right and 220 px top and bottom, cut into at least 2 columns and 3 rows of at most 1,800 × 1,300 px, with 60 px and 40 px overlaps. Each strip has green tick marks every 100 px labeled with the full-crop coordinate (x along the top, y along the left).
- **Import check:** a reading whose point falls outside the crop gets `discarded` with its reason, and assembly skips it; a `risk` outside the allowed list becomes null; `material_label` is kept only when it starts with `br`, `conc`, `c.b`, `cb`, `fr` or `ir` (a material taken from the color would make the color check circular).

**4. Review.** The risk reviewer looks at each proposed risk on the crop and confirms, corrects (label, use or point) or rejects it, writing the change and its reason to `data/<city>/corrections.json`. When the box is offset, it moves the point onto what the label names. These corrections add to the ones in `assets/`. A risk read by the reviewer itself carries no `reviewed_by`; a risk from a case covered by `risk_review` (by case key or by its reader) carries the reviewer's name, given to the build tool as a parameter.

**5. Street widths.** For each side of the block: when the facing block edge is visible and the street is outside `median_avenues` and the block's overrides, the measured width is the distance between both edges and the street center is their midpoint. Otherwise the center is the block edge plus half the typical width. The labeled width is the first `NN'` label in `street_width_labels` that falls inside the street band (between both edges, or 70 ft outward from the block edge) and within 200 px of the block along the street; for cases in `verified_street_widths_ft` those values replace the labels. A measured width within 10% of the labeled one is `consistent`, otherwise `in doubt`; a side with no label is `no label`, and one whose facing edge is hidden is `far side not visible`.

**6. Georeference.**
- **Similarity** by least squares on the 4 street crossings: street center measured on the crop against the crossing in `osm.json` (image y grows downward). The error (RMSE) is reported when there are more than 3 points.
- **OIM affine** for blocks with `georeference: "oim_control_points"`: the case's control points (plus `offset`) carried to crop pixels through the inverse of `crop_to_sheet`, fitted by least squares.
- New Orleans figures: 84 sheets by similarity, 20 by OIM affine.

**7. Assembly.**
- **Outlines discarded**, each with its reason in `precision`:
  - those covering more than 25% of the block area (the block itself or a yard);
  - those with solidity below 0.5 (area over convex hull area) and 10 m² or more: strips, frames and yards;
  - in trapezoid blocks, those whose center lies more than 2 m outside the real polygon (the neighbor's margin).
- In trapezoid blocks, readings more than 2 m outside the real polygon belong to the neighbor and are counted apart.
- **Label ownership:** a reading belongs to the outline that contains it, or to the nearest outline within 12 px if that outline measures 15 m² or more. Outlines under 15 m² keep only the labels that fall inside them.
- **Building fields:** use (unique uses joined with " + "), label (labels joined with " | "), first address, floors (the largest written number of floors, "number of floors on the sheet"; else the labeled height ÷ 12 ft, "derived from the labeled height (NN')"; else 1, "assumed (no number on the sheet)"), height, roof, area. Floors from the height are rounded, at least 1. An outline with no reading gets use "Unlabeled", an empty label, 1 floor and "assumed (no number on the sheet)".
- **In doubt**, with reasons: the tracing merged several separately labeled buildings; the reader marked its reading unsure; the traced color disagrees with the written material (written brick allows brick; concrete or stone allows stone; iron allows iron or wood; wood allows wood).
- **Risk without outline:** saved as a risk point at its label, with the crop centered on it. The risk points of `corrections.json` join the same list.
- **Risk name and detail:** the pipeline computes them with `describeRisk` (section 6) and writes them to `risk.name` and `risk.detail`; the card, the report and the 3D viewer show those two fields as written.
- **Evidence crops:** each risk gets a crop of the sheet with its outline (or an 80 px box for a point), 90 px margin, drawn as a 6 px ink (#13171a) line with a 3 px acid green (#c8e62f) line inside, at most 520 px per side, JPEG quality 88.
- **History of each building** (3D panel): for each year, the buildings of the same block that overlap it by 15% or more, or else the nearest one within 12 m (marked next door, with its distance).
- **Today:** the OSM footprint covering at least 30% of the old building gives its name; each building also stores its best IoU with OSM.
- **Precision per sheet:** location error (RMSE), scale from the georeference against the scale bar, measured versus labeled street widths, color versus written material, readings with an outline and the labels left without one, outlines in doubt, discarded outlines, and OSM agreement (median IoU per footprint over the parts that fall at least 50% inside it, footprints at IoU ≥ 0.5 and ≥ 0.7, and the whole-block IoU).

**8. Images.**
- Full crop, for the 3D viewer.
- Web version of 1,400 px on the long side, JPEG quality 74, for the map.
- Line drawing for "Lines only": the ink mask of step 2 dilated 3×3 once more, halved with area averaging, as a PNG with a transparent background, stroke #e8e1d3 and alpha = ink × 1.3.

**9. Coverage.** From `oim-sheets.jsonl`, every sheet with a mask, an IIIF link and at least 3 control points, leaving out index plans (mask area above 200,000 m²), with its outline simplified at 3 m. New Orleans has 1,711 located sheets; Williams has 31.

**10. Verification sample.** Every risk use plus 20 random labeled buildings without risk (seed 20261203), each with a crop (70 px margin, 5 px ink and 2 px acid line, at most 460 px, JPEG quality 90).

**11. Check.** `pipeline/check.py` measures, per city: overlap between blocks (0 m²); every building at 25% or less of its block, and every building of 10 m² or more with solidity 0.5 or more; every risk's `name` and `detail` equal to `describeRisk` of its type, label and use; the number of risks per city equal to the figures of section 11.3 (27 in New Orleans, 8 in Williams), listing each risk that differs; readings with an outline; median location error; and verified risks. It writes `reports/data-check.md`.

**Adding blocks.** The pipeline includes a crop download tool:
- it fits an affine transform from the sheet's OIM control points, carries the block's 4 crossings to sheet pixels and downloads only the 512 px IIIF tiles that cover the block plus 75 ft of street;
- it rotates the crop so the top edge (nw to ne) is horizontal, saves it as JPEG quality 92 and writes `crop_to_sheet`, `px_per_ft` (from OIM) and `block_corners_px`;
- User-Agent `underlot/0.1 (research)`, one crop at a time, two tiles in parallel with a 0.25 s pause, up to 6 attempts with 2 + 3n s waits, and on HTTP 429 the wait in `Retry-After` (60 s at least).

## 5. App data contract (`data/`)

- `cities.json`: per city, `id`, `name`, `short_name`, `description`, `center`, `tank_registry`, `located_sheets`, `blocks_processed` and `years`.
- `<city>/lots.json`:
  - `city`, `name`, `description`, `local_origin` (`lon`, `lat`); every coordinate is in meters east and north of that origin;
  - `years`; `blocks`: id to name;
  - `sheets`: by `<block>_<year>`: `block`, `year`, `title`, `loc_url`, `iiif`, `image` (full), `image_web`, `image_lines`, `crop_to_sheet`, `crop_size` [W, H], `corners_m` (the 4 crop corners: top-left, top-right, bottom-right, bottom-left) and `block_m` (the real block polygon);
  - `buildings`: `id`, `block`, `year`, `sheet` (title), `reader`, `material` (`brick`, `wood`, `stone`, `iron`), `area_m2`, `use`, `label`, `address`, `floors`, `floors_source`, `height_ft`, `roof`, `status` (`consistent` or `in doubt`), `doubt_reasons`, `outline_m`, `history`, `today`, `iou_osm`, `osm_id` and `risk`;
  - `risk`: `type`, `name`, `detail`, `label` (the risk reading's label, cut before its first " (" when it has one; a risk point keeps its full label), `evidence` ("Sheet <n> of <year>: label «…»", plus " at <address>" when known), `source` (Library of Congress URL), `crop`, `read_by` and `reviewed_by`;
  - `risk_points`: `block`, `year`, `label`, `use` (with " (no color outline: open area)"), `read_by`, `point_m` and `risk`;
  - `osm`: today's buildings (`osm_id`, `name`, `type`, `levels`, `outline_m`); `streets`: `name`, `line_m`;
  - `precision`: per sheet (section 4, step 7) and `risk_review`;
  - `sources`: `sheets`, `osm`, `georeference`.
- `<city>/coverage.json`: per located sheet `year`, `title`, `volume`, `page`, `iiif`, `loc_url`, `oim_url` and `outline` (lon/lat), plus `years_located` and `sheets_per_year`.
- `<city>/verification.json`: the confirmed risks (both answers yes), keyed by block, year and label; the app shows "verified by a person" for those.
- `<city>/verification/sample.json` and its crops: the sample of section 4, step 10.
- `new-orleans/pipeline_check.json`: the test-block results of section 11.4, written by `pipeline/check.py`.

## 6. The Sanborn key (`src/sanborn/key.ts` and `sanborn-key.md`)

**Colors (material):** pink, brick. Yellow, wood. Blue, stone or concrete. Gray, iron.

**Symbols:**
- dotted line: open side, no wall;
- circle with "G.T.": gasoline tank;
- number inside the building: floors;
- number by the street: the lot's address.

**Abbreviations.** `*` = risk use. 27 entries, in this order.

| Sheet | Period English | Today's meaning |
|---|---|---|
| FILL'G STA. `*` | Filling station | gas station |
| GAS & OIL `*` | Gas and oil | gas and oil sales |
| AUTO REP. `*` | Auto repair | auto repair shop |
| PAINT'G `*` | Painting | paint shop (solvents, metals) |
| DRY CLEAN'G `*` | Dry cleaning | dry cleaning (PCE) |
| SOLVENT TK. `*` | Solvent tank | solvent tank |
| TK. IN GR'D `*` | Tank in ground | buried tank |
| G.T. `*` | Gasoline tank | gasoline tank |
| GASOL. ENG. `*` | Gasoline engine | gasoline engine |
| FUEL TANK `*` | Fuel tank | fuel tank |
| BL. SM. `*` | Blacksmith | blacksmith |
| MACH. SH. `*` | Machine shop | machine shop |
| DYE RM. `*` | Dye room | dye room |
| CONC. FL. | Concrete floor | concrete floor |
| C.B. | Concrete block | concrete block |
| IR. RF. | Iron roof | iron roof |
| SKYLTS. | Skylights | skylights |
| COLS. | Columns | columns, open sides |
| ELEC. MOTOR | Electric motor | electric motor |
| STEEL TRUSSES | Steel trusses | steel trusses |
| D. | Dwelling | dwelling |
| S. | Store | store |
| A. | Automobile (garage) | auto garage |
| W. HO. | Warehouse | warehouse |
| REST. | Restaurant | restaurant |
| BAKE HO. | Bake house | bakery |
| VAC. | Vacant | vacant |

**Matching patterns** (JavaScript, same order; `/i` = case-insensitive):

```
FILL'G STA.    /FILL'?I?N?G\.?\s*STA|FILG\.?\s*STA/i
GAS & OIL      /GAS\s*&\s*OIL/i
AUTO REP.      /AUTO\s*REP/i
PAINT'G        /PAINT/i
DRY CLEAN'G    /DRY\s*CLEAN/i
SOLVENT TK.    /SOLVENT\s*TK/i
TK. IN GR'D    /UNDERGROUND\s*TANK|TK\.?\s*IN\s*GR/i
G.T.           /(^|[\s/·])G\.?\s?T\.?S?\b/i
GASOL. ENG.    /GASO(L|LINE)?\.?\s*ENG/i
FUEL TANK      /FUEL\s*TANK/i
BL. SM.        /BL\.?\s?SM/i
MACH. SH.      /MACH(INE)?\.?\s*SH/i
DYE RM.        /DYE\s*R(OO)?M/i
CONC. FL.      /CONC\.?\s*FL/i
C.B.           /(^|[^A-Z])C\.\s?B\./
IR. RF.        /I\.?\s?R\.?\s*RF|IR\.?\s*RF/i
SKYLTS.        /SKYLTS?/i
COLS.          /\bCOLS\b/i
ELEC. MOTOR    /ELEC\.?\s*MOTOR/i
STEEL TRUSSES  /STEEL\s*TRUSS/i
D. S. A.       /(^|[^A-Z])X\.(?![A-Z])/   with X = D, S or A
W. HO.         /W\.?\s?HO\.?|W\.H\b/
REST.          /\bREST\./
BAKE HO.       /BAKE\s*HO/
VAC.           /\bVAC\./
```

`decode(label)` returns the matching entries sorted by the position of their first match in the label.

**`describeRisk(type, label, use)`** gives the risk name and detail. It tests the uppercase text "label use" against these rules in order and the first match wins; when none matches, the name comes from the type. In the table, `\|` is the regex alternation bar.

| Rule | Name | Detail |
|---|---|---|
| `UNDERGROUND TANK\|TK\.? IN GR\|GASO\.? TK` | Underground gasoline tank | Underground gasoline tank: possible leaks into the soil and groundwater |
| `FUEL TANK` | Fuel tank | Engine fuel tank: possible gasoline or oil spills |
| `DRY CLEAN.*SOLVENT\|SOLVENT.*DRY CLEAN` | Dry cleaner with solvent tank | Dry cleaner with a solvent tank: chlorinated solvents such as PCE |
| `SOLVENT` | Solvent tank | Solvent tank: cleaning and degreasing solvents |
| `\bDYE\b` | Dye room | Textile dye room: dyes and process chemicals, sometimes with metals |
| `BL\.?\s?SM` | Blacksmith | Blacksmith: heavy metals, slag and coal |
| `MACH(INE\|\.)?\s?SH` | Machine shop | Machine shop: cutting oils, solvents and metals |
| `(^\|[\s/])G\.?\s?TS?\b\|G\.T\.S` | Gasoline tank | Gasoline tank: possible fuel leaks and spills |
| `PAINT`, only for `auto_repair` | Auto repair with painting | Auto repair shop with painting: oils, solvents and paints with metals |
| type `gas_station` | Gas station | Gas station: possible buried tanks and fuel spills |
| type `auto_repair` | Auto repair | Auto repair shop or garage: oils, solvents and metals |
| type `dry_cleaner` | Dry cleaner | Dry cleaner: chlorinated solvents such as PCE |
| type `foundry` | Foundry | Foundry: heavy metals and slag |

## 7. Analysis of a point

`analyzePoint(data, coverage, lon, lat)` drives the card and the report, so both say the same thing. Coordinates are rounded to 6 decimals (about 10 cm) first, as in the URL.

**Block.** The block whose `block_m` contains the point; else the nearest processed block within 15 m (an address often falls on the sidewalk or the street). With no block, the point is outside the read area.

**Distance tiers** from the point to each risk (distance to the outline, 0 inside; to the point for risk points):

| Relation | Distance |
|---|---|
| on site | 3 m or less (10 m for a risk point, which only marks where its label is) |
| adjoining | 25 m or less (corridor lots are about 9 to 10 m wide) |
| nearby | 60 m or less (fuel and solvents migrate underground) |
| in the area | 150 m or less, context only |

Risks are sorted by distance, then year.

**Lot history**, per city year:
- the year has a sheet when a sheet of this same block and year covers the point (`corners_m`);
- the buildings that contain the point; when none does, the on-site risk building of that year if it lies within 8 m, else the nearest building within 8 m, marked next door when it is outside;
- the on-site risk of that year, if any.

**Verdict:** red when any risk is on site; amber when any is adjoining or nearby; green otherwise; gray outside the read area.

**Data gaps** ("What we don't know"):
- "<year>: no sheet for this block." for each year without a sheet;
- "Sheets from <years> not read yet." for the years of located sheets (coverage) that cover the point and lie outside the processed years;
- "After <last year> there are no public sheets; aerial photos and directories cover those years.";
- "<n> reading(s) in doubt: check the crop." for buildings in doubt in the history.

**Today:** the OSM building that contains the point.

**Texts**, shared by card and report:

| Verdict | Stamp | Headline | Advice |
|---|---|---|---|
| red | Risk on site | In <year> there was <a/an name> here | Before you buy, ask for the state tank records and consider a Phase I study. |
| amber | Risk nearby | <d> m away there was <a/an name> in <year> | Fuel and solvents move underground. Check the state tank records. |
| green | No risk on the sheets | Sheets from <first> to <last> show no risks nearby, with the first and last years that have a sheet for the point (or "No read sheets for this point" when none has) | This is not a guarantee: look at what we don't know. |
| gray | Outside the read area | Outside the read area | |

The headline uses the first on-site risk (red) or the nearest adjoining or nearby risk (amber), with its name in lowercase after "a" or "an" ("In 1951 there was a dry cleaner with solvent tank here", "39 m away there was a gas station in 1951"). The stamp carries, in small type, the years of the risks behind it (on-site risks for red; adjoining and nearby risks otherwise), joined with " · ".

**Record row text** (`historyLine`):
- no sheet: "No sheet for this spot";
- each building: "<use> · <material name>" (brick, wood, stone or concrete, iron) plus " · N floors" when more than one, with "Unlabeled building" for unlabeled ones and " (next door)" when it is the nearest one; no building: "Empty lot";
- when the year's on-site risk is a different object (a risk point or the neighbor's outline): " · <risk name> at <d> m («label»)", or " · <risk name> on site («label»)" at 0 m.
- Example: the point lon −90.048338, lat 29.968885 reads in 1951 "Empty lot · Gas station on site («CONC. F.»)".

**Hatching per year** (`hatchFor`): dense when that year has an on-site risk; loose when it has an adjoining or nearby one; none otherwise.

## 8. Screens and behavior

### 8.1 Shell and navigation

One page with a top bar and four views that share the chosen lot: **Map · 3D · Report · About**. The 3D viewer (`viewer.html`) and the report (`report.html`) are their own pages, embedded in the shell with `embed=1` (which hides their own header and back links) and usable on their own. The verification tool (`verify.html`) is a separate page.

**Top bar** (58 px, card background, a 3 px strip of dense hatching along its top edge, a soft shadow):
- logo and wordmark (link to the start);
- zone block: the city's short name in bold over the start of its description (up to " (" or ":"), for example "NEW ORLEANS / St. Claude Ave corridor", uppercase mono 10.5 px with a left divider;
- **lot chip**, shown once a lot is chosen, in every view: a round hatching swatch (dense, loose or empty by verdict) and "<address, or block name up to " (", or lat, lon with 5 decimals> · <stamp>", for example "3042 St Claude Ave · Risk on site"; title "Back to the lot card on the map"; a click opens the Map view;
- view tabs on the right, each with a line icon (folded map, cube, document, circled i): Map, 3D, Report, About. Report stays disabled, with the title "Pick a lot first", until a lot is chosen. The active tab has a 4 px dense-hatching bar with an ink border under it.

**URL and history.** The query holds the state: `?city=<id>&lon=<6 decimals>&lat=<6 decimals>&address=<text>`. The view is the hash: none for Map, `#3d`, `#report`, `#about`. Each view change pushes a history entry, so Back (and the Android back gesture) returns to the previous view; `popstate` and `hashchange` restore the view from the hash and, when the query names another city or lot than the one shown, open that city and lot (no reveal), or clear the lot when the query has none. Opening a URL with `lon` and `lat` opens that lot at zoom 18 (no reveal) in the hash's view. Report without a lot falls back to Map. Choosing a lot replaces the query with `replaceState`.

**City switch.** A segmented control above the search ("New Orleans" | "Williams"). Switching clears the search box, the status line, the marker and the chosen lot, disables Report, sets `?city=<id>`, loads the city and fits the map to all its blocks (padding 30 px, zoom 18 at most). The default city is `new-orleans`. A load failure shows a card "Couldn't load the data for <city>" with "Reload the page. (<error>)".

### 8.2 Map view

Desktop: the map on the left and a 460 px side panel on the right (panel background with the contour lines and the drafting grid, scrollable, 24 × 26 px padding).

**Start card** (before a lot is chosen):
- headline "What was <em>under</em> your lot?" (Barlow Condensed 46 px, the word "under" on an acid green highlight);
- "Gas stations, repair shops, dry cleaners and buried tanks, read from the insurance maps of <first year> to <last year>.";
- the examples as dashed chips "<address> · <note>";
- three figures (Barlow Condensed 34 px) between a 1.5 px ink rule above and a 1 px border rule below: "<n> buildings read", "<n> blocks", "<n> risk uses";
- the city description in small type.

**Examples** (they open the lot directly, with the reveal, and bypass the search):
- New Orleans: "3042 St Claude Ave · dry cleaner" (building `c11s-1951-22`), "3201 St Claude Ave · gas station" (building `c14n-1951-46`), "2381 St Claude Ave · St. Roch Market" (point lon −90.052174, lat 29.969421).
- Williams: "101 N 1st St · gas station" (building `m6-1948-01`), "Bill Williams Ave (Route 66) · dry cleaner" (building `m5-1948-04`).
- A building example opens at the centroid of its outline (the mean of its outline vertices).

**Search.** A search field with a magnifier icon, placeholder "Lot address", label "Search address", and a primary button "Check". Submitting calls Nominatim (`format=jsonv2&limit=1`) with a `viewbox` of the city center ± 0.08° longitude and ± 0.06° latitude.
- Each search gets a number; a reply that arrives after a newer search, an example or a map click is dropped.
- While waiting: "Searching…".
- Not found: "Couldn't find «<query>». Try number and street, or tap the map." plus " (The card is still for the previous spot.)" when a lot is open; the open card stays as it was.
- Network failure: "The search didn't respond; tap the map directly."
- Found: the status shows the first three comma parts of the result. When the result lies within 0.3° of another city's center, that city opens first (without refitting the map).
- **Placement by house number:** geocoders interpolate numbers along the street axis, so on a wide avenue with a median the point falls in the roadway. When the query starts with a 2 to 5 digit number, the app looks for buildings from sheets of 1908 or later (the numbering still in use) within 80 m whose label contains that number, preferring the latest year, then the nearest. A label range such as "2380-2382" or "2380-82" counts the numbers of its own parity only (one side of the street). The lot is that building's centroid (the mean of its outline vertices), and the status adds " · placed by the number written on the <year> sheet".
- Then the Map view opens and the lot is analyzed with the reveal.

**Map.**
- OpenStreetMap tiles (`tile.openstreetmap.org`, max zoom 20, native 19) in grayscale (`grayscale(1) contrast(.88) brightness(1.06)`; in dark mode `grayscale(1) invert(.93) contrast(.9) brightness(.82)`), so the sheets stand out in color. Attribution: "© OpenStreetMap contributors · sheets: Library of Congress / OldInsuranceMaps".
- **Sheet overlay:** the web image of each sheet of the chosen year, in its own pane between the tiles and the vector layers, placed with a CSS `matrix()` so its 4 crop corners land on `corners_m`, recomputed on zoom and during the zoom animation. Each sheet is clipped with `clip-path: polygon()` to its block polygon offset 6 m outward, side by side (each side moved along its outward normal, each new corner where neighboring sides meet), converted to crop pixels with the inverse of the corner transform. Each sheet then stays on its own block and today's streets show between blocks.
- Located sheets of the chosen year (coverage) as faint dashed outlines (ink, weight 0.8, opacity 0.25, dash "2 4").
- Each block's outline (from that year's sheet when there is one), dashed ink (weight 1.3, opacity 0.8, dash "5 4"); on Today it is filled acid green at 12%.
- Risk markers at each risk's centroid (the mean of its outline vertices) or point: a 16 px circle with dense hatching, 2 px ink border and a white halo, with the tooltip "<year> · <risk name>"; only the chosen year's (all years on Today).
- The chosen point: a 30 px white circle with an ink crosshair.
- A click on the map analyzes that point (no reveal, keeps the zoom, cancels any pending search).

**Year ruler**, floating at the bottom center of the map: the label "Sheet", the city years and "Today" as ticks on a hairline (the active one with a 10 px acid dot with an ink border), and "Opacity" with a slider (0 to 1, step 0.05, default 0.92) for the sheets. Opening a city selects its latest year.

**Choosing a lot** (search, example, map click or URL):
- the address goes into the search box; the marker moves; the card renders; Report enables; the lot chip appears;
- the sheet year jumps to the year of the on-site risk, if there is one;
- on a phone the card scrolls into view;
- without the reveal, the map centers on the lot (zoom 18, or the current zoom when higher, for an address; else the current zoom).

**Reveal** (search or example, unless `prefers-reduced-motion` is on, and only inside the read area):
1. The map flies to the lot at zoom 18 in 1.1 s while the nearby sheets (blocks within 400 m) preload; the sequence starts after both, or after 4 s at most.
2. The sheets go year by year, oldest to newest (only years with a sheet), 720 ms each and 1,000 ms on the final year (the year of the on-site risk, else the year on the ruler when the reveal started). A big counter sits at the top left of the map: the year in Barlow Condensed 64 px on acid green with a 2 px ink border, and "SANBORN SHEET" in small mono under it.
3. Each stratum of the record lights up in its year (unseen rows at 18% opacity); the stamp, headline, advice, place line and buttons stay hidden.
4. At the end the counter hides, the map settles on the final year and the verdict arrives with the stamp animation.
- A tap on the record or on the ruler, a new search, an example or a map click ends it at once and shows the result.

**Lot card** (inside the read area):
- the stamp, the headline (Barlow Condensed 38 px), the advice, and a place line "<address> · <block name>" under a dashed rule;
- buttons "Printable report" (primary, opens Report) and "See in 3D";
- **Lot record** (heading "Lot record"): a log with columns "Year | Use per the sheet", today on top and the oldest year at the bottom. The Today row shows the OSM name, "Unnamed building in OpenStreetMap" or "No building in OpenStreetMap". Each year row shows a material swatch, the row text and a 34 px right column with that year's hatching; rows with an on-site risk are bold; the row of the year on the map is highlighted. A tap on a year row (title "See the <year> sheet on the map") switches the map to that sheet. Under it, "↑ Today" and "Oldest ↓", and a key: dense swatch "Risk use on site", loose swatch "Within 60 m", wood swatch "Material per the sheet".
- **"Risk uses, with their evidence"**: the risk cards on site, adjoining and nearby, or "None on site or within 60 m."; then a collapsed "<n> more in the area (60-150 m)".
- **"What we don't know"**: the data gaps.
- **"Next steps"**: "Look up the address in the <registry name>." (linked), "Ask the seller for tank removal papers.", and, unless green, "If doubt remains, commission a Phase I study."
- the link "Verify the readings →".

**Risk card:**
- the evidence crop, 104 px square with an ink border; on hover it lifts with an acid and ink offset shadow; a tap opens it full screen (dark backdrop, image up to 92vw × 88vh; a tap closes it);
- "<year> · <risk name>" with a distance tag "<relation> · <d> m" (only "<relation>" at 0 m; acid for on site, ink outline for adjoining and nearby, plain for in the area);
- "The sheet reads" and the label on an acid highlight in mono;
- **the decode chain** of the building's label (all its labels joined) or of the point's label, one line per abbreviation found: abbreviation chip → period English in mono → today's meaning; risk abbreviations get an acid chip and their meaning in bold;
- the detail;
- "Sheet <n> of <year>" linked to the Library of Congress, then " · Library of Congress";
- "Read by <reader> · reviewed by <reviewer> · verified by a person." (each part only when it applies), plus a tag "reading in doubt" for a building in doubt that is not yet verified by a person.

**Outside the read area:** the gray stamp, the headline "Outside the read area" and "Underlot read the blocks outlined on the map: <zone>." Then, when there are any, "Risk uses read nearby (150 m)" with their cards, and "Library sheets for this point": a record listing, per located year, the sheets that cover the point (the last part of each title after "|", linked to the Library of Congress).

**Side panel footer:** a "Legend" (Brick, Wood, Stone or concrete, Iron, Risk use, Block read with a dashed square) and "A quick reference before a Phase I study. The Sanborn key, how it works and sources →" (opens About).

### 8.3 3D view (`viewer.html`)

**Layout:** the scene on the left and a 360 px panel on the right (panel color with the drafting grid). Standalone, the panel starts with "← Back to the map" (same city and point) and the small logo with "The block in 3D, year by year".

**Area loaded:** blocks within 230 m of the focus (`id=<building>`, else `lon`/`lat`, else the latest risk building), today's buildings within 290 m, and the years that have sheets there.

**Scene** (three.js, x east, y north mapped to (x, height, −y)):
- background #e8ebed (#0f1214 in dark mode); perspective camera FOV 40 at focus + (80, 110, 120); orbit controls with damping and a maximum polar angle of 0.49π; hemisphere light (sky #ffffff, ground #8a7f6e, 1.6) and a directional light (1.6) from (−60, 120, 40);
- ground: OSM tiles at zoom 19 covering the area, placed in local meters;
- **sheets clipped per block:** each sheet is a flat mesh of its block polygon offset 8 m outward, with UVs computed from the crop corners; blocks are stacked by a small height step so overlapping margins draw cleanly;
- each sheet also has its line drawing as a second mesh, for "Lines only";
- **buildings** extruded by floors (3 m per floor, at least 1): brick #e9a3a0, wood #ecd37f, stone #9dbbe0, iron #a3a3a3, roughness 0.85, opacity 0.93, outlines #3b3328 at 55% at the base and top; risk buildings in acid green #c8e62f with emissive #1d2600 and the same outlines; in the flat 2D version risk outlines are ink #13171a and the others #222222; buildings in doubt have dashed outlines and dashed vertical edges;
- risk points: an acid green cylinder 1.2 m in radius and 2.2 m tall;
- a flat version of each building for the 2D view (fill at 50% opacity plus outline);
- today's streets: cyan #35d3e6 ribbons 1.2 m wide, with one name label per street at its point nearest the focus (within 170 m); today's footprints as magenta #c0389a lines; today's buildings as gray #d9d9d9 volumes (levels × 3 m, 1 level when unknown).

**Risk labels:** a CSS label above each risk: "⚠ <risk name>" and in small type "<part of the sheet title after the last "|"> · <year> · «label»" ("<year> · «label»" for a risk point), acid green with an ink border, mono 11 px, at most 190 px wide. **Declutter:** about 6 times a second (every 160 ms), the visible labels are sorted by their bottom edge on screen (closest to the camera first) and any label that overlaps one already placed is hidden.

**Controls in the panel:**
- the block description; a year slider with the years and "Today" as clickable ticks under it and the selected year in Barlow Condensed 34 px;
- "Background and view": a segmented control "Sanborn sheet" | "Sheet over map" | "Today's map" | "Lines only"; "Sheet opacity" (0.15 to 1, default 0.85, used by "Sheet over map"); a segmented control "3D" | "Outlines on the map" (the camera moves to a top-down position 230 m up, or back);
- "Lines only" turns the background to #0e0d0c, shows the line drawing and today's streets, lightens the 2D strokes and shows a note: "White: ink of the Sanborn sheet · Cyan: today's streets (OSM) · Magenta: today's footprints";
- checkboxes "Risk labels" (on), "Street names" (on), "Today's streets", "Today's footprints", "Today's buildings in 3D";
- on Today, the background is today's map (unless "Lines only") and today's buildings show at 92% opacity.

**Panels:**
- "Legend": the four materials, Risk use, In doubt (dashed), Today's building (OSM);
- "Risk uses": a card per risk sorted by year, with a dense-hatching left border: "<year> · <name>" with a block chip, use and address, detail, "Evidence: <evidence>. Read by …. Sheet at the Library of Congress" and a button "See this lot's history" (switches to its year and shows its history);
- "Lot history": "Tap a building to see its history." until a tap. For a building: its name or use, address, id and chips (consistent or in doubt, risk), the block, one line per year ("no sheet for this block", "empty lot", or "<use> of <material>, N floors (next door, at d m)", risk lines in the risk text color), a Today line (OSM name, or "no OSM footprint covers that spot"), then "Sheet: … · label: «…» · floors: N (<source>) · <height>' wall · <roof> roof · read by … · IoU with OSM …" and the doubt reasons. For a today building: its name, "today" and "Current OpenStreetMap footprint (<id>) · <levels> floors" or "floors unknown (drawn with 1)";
- a collapsed "Precision and AI checks": "Measured precision", a table of this area's sheets (Sheet, Loc., IoU, Color, Read., Doubt) with "<n> of <N> processed sheets (the ones in this area)" and a short explanation of each column, the labeled street widths ("<sheet> <street> 45' → 44.6' (−0.9 %)"), and "Reader agreement" from `pipeline_check.json` when present;
- "Verify the readings →" and "Sources" (the sheet source with one Library of Congress link per year, the OSM source, and the tile source).

**Selection:** a tap with less than 5 px of movement picks the visible building, point or today's building under it, highlights it (emissive #2a4a3a) and fills "Lot history".

**Opening from the card:** with an on-site risk, the viewer opens on that building and its year (`id=`), or on the point and its year (`year=`) for a risk point; otherwise on the most recent building at the point. It always carries `lon` and `lat` for the way back.

**Help** at the bottom left: "Drag to rotate · scroll to zoom · tap a building"; on touch screens (`pointer: coarse`) "Drag to rotate · pinch to zoom · tap a building". While loading: "Loading the block…".

### 8.4 Report (`report.html`)

Always on light paper (`data-theme="light"`), printable, a white sheet of 900 px max on the gray grid.
- In the shell, a bar above it: "Print or save as PDF" (primary, prints the embedded report) and "Ready to hand to an environmental professional." Standalone: "Print or save as PDF" and "← Back to the map".
- **Letterhead:** logo with "Historical land-use review" under the wordmark; on the right "Fire insurance maps" and the city name; a 2 px ink rule.
- The stamp, the headline (Barlow Condensed 40 px) and the advice.
- **Meta row:** "Lot" (address, or lat, lon), "Block" (name, or "not processed"), "Date" (today, long US format).
- **Notice** (dashed box): "Reviews one of the historical sources required by ASTM E1527-21: fire insurance maps. A Phase I study and any recognized environmental condition (REC) are for an environmental professional to determine (40 CFR 312.10)."
- **1. Sources reviewed:** Year, Sheet, Read ("Yes", or "No (pending)" for located sheets not yet read), Link.
- **2. Lot record:** Year, Use and construction, Label on the sheet (in «»), Reading (consistent or in doubt), and a 34 px hatching column with an ink border; Today on top. Key: "Risk use on site", "Risk use within 60 m", "Point checked: <lat>, <lon>".
- **3. Risk uses at the point and around it (up to 150 m):** per risk, the 200 px crop and "<year> · <name>: <relation> (<d> m)" (without the distance at 0 m), use and address, the decode chain in mono ("ABBR → Period English → meaning", risk abbreviations on acid), the detail, "Evidence: …. Source: <link>." and who read it; or "No risk uses within 150 m on the processed sheets."
- **4. Data gaps.**
- **5. Suggested next steps:** "Look up the address in the <registry>: <url>. <note>", "Ask the seller for tank removal papers and earlier environmental studies.", "Interview previous owners and neighbors about the uses of the corner.", "Check aerial photos and directories, especially after <last year>.", and, unless green, "Ask an environmental professional about a Phase I study."
- **6. Method and precision:** "The sheets were placed on today's map with control points <from OldInsuranceMaps.net refined with OpenStreetMap street crossings | (OpenStreetMap street crossings)>. Buildings were traced by color with computer vision (OpenCV) and the labels were read by AI (<readers>). <reviewer> reviewed each proposed risk use on the sheet crop: <correct> of <proposed> were right and the rest were corrected before this report." The first wording applies when any block of the city uses `georeference: "oim_control_points"` (New Orleans), the second otherwise (Williams); readers are joined with " and "; the review sentence appears only when `risk_review` has proposals. Then a table for this block: Year, Location error ("<n> m" or "not measurable"), Reader, Readings with an outline, Outlines in doubt.
- **7. Sources and licenses.**
- Footer under a 2 px rule: "Underlot · <date>" and "A review of historical sources for a Phase I, by an environmental professional."
- Document title "Underlot · Report · <address or block or city>". Tables fit a 375 px screen (long loc.gov links wrap). Under 700 px the findings stack and the crop takes the full width. In print the bar hides and the hatching and stamps print with exact colors.

### 8.5 About

- Kicker with a hatching tab: "Historical source review · ASTM E1527-21".
- Headline "A lot's use history, <em>in seconds</em>" (Barlow Condensed 68 px, "in seconds" on acid).
- Lead: "In the United States, whoever buys contaminated land can inherit the cleanup. That is why the pre-purchase environmental review (**ASTM E1527-21**) requires a look at the lot's past uses, and the main source is the **Sanborn insurance maps**: they drew every building in thousands of cities between 1867 and 1970. Today a consultant reads them by hand, sheet by sheet. Underlot reads them for you."
- Beside it, a boring-log illustration: a dotted house, a ground line, and five strata that slide in one after another: Today "Current building" (blank), 1951 "Dry cleaner · solvent" (dense hatching, bold), 1908 "Dwelling" (lines), 1896 "Dwelling" (dots), 1887 "No sheet" (crosses).
- **Four steps** in a bordered grid, numbered 01 to 04 with a hatching tab under each number:
  1. "The sheets": "<located sheets> Library of Congress sheets, placed on the map by OldInsuranceMaps.net volunteers."
  2. "The tracing": "Computer vision crops each block and traces each building by its color: pink brick, yellow wood, blue stone."
  3. "The reading": "An AI reader decodes the abbreviated labels ([FILL'G STA.] [DRY CLEAN'G]) and a second model reviews each risk use on the crop."
  4. "The verdict": "For your lot it crosses each year with the risk uses: on site, adjoining or within 60 m, with the evidence for each."
- **Four figures:** buildings read; risk uses; "typical location error (median of <n> sheets)" (the measurable RMSE values sorted, the value at index ⌊n/2⌋; 1.12 m over 100 sheets in New Orleans); and "<v>/<N> risks verified by a person, after the model review", or, when the city has no verification, "<r>/<N> risks reviewed" (r = risks with a `reviewed_by`, or read by the reviewer itself) plus "(<k> false proposals discarded)". Under them, "Reader agreement" from `pipeline_check.json` (label, use and risk matches of the new reading against the assets).
- **"The Sanborn key Underlot reads again"** with "Sanborn maps are more than drawings with text: they are a language. Every atlas came with its printed code of colors, symbols and abbreviations, and almost nobody can read it today. Underlot decodes it building by building and translates it into today's risks." Then a key panel in three columns:
  - "Colors: the material": four swatches and "Underlot traces each outline by its color and checks it against the written material, when the sheet writes it.";
  - "Abbreviations: the use": the first 9 risk abbreviations plus CONC. FL., D., S. and A., each as chip, period English and meaning, and "Highlighted in green: the ones that reveal a risk use for the soil. Underlot recognizes 27 abbreviations.";
  - "Symbols and numbers": dotted rectangle "Dotted line · open side, no wall", circle "Circle with G.T. · gasoline tank", "2" "Number on the building · floors", "3042" "Number by the street · the lot's address", and "With the numbers on the sheets, Underlot places an address on the right lot even when the search puts it in the roadway."
- **"Who it's for"**: the three audiences of section 1.
- **"Its scope"**: "A quick reference to decide whether a Phase I is worth it; the conclusion on contamination belongs to an environmental professional.", "It covers the sheets up to <last year>; for later years, aerial photos and state records.", "Each risk carries its crop, and a [verification page] lets a person confirm every reading."
- **"Sources"**: "Sanborn sheets from the Library of Congress (public domain), placed by OldInsuranceMaps.net. Today's map and buildings © OpenStreetMap contributors. Address search with Nominatim."

### 8.6 Verification (`verify.html?city=<id>`)

- Small logo with "Human review", title "Verify the readings" and "Look at each image and answer what it asks. No Sanborn knowledge needed: next to each risk is what its abbreviation means. Your answers are saved in this browser. ← Back to the map".
- A sticky summary: "Reviewed: <n>/<N>", "Risks confirmed: <n>/<risks>", the agreement rate of each random-building field ("Material: 90 % (18/20)") and a "Download results" button.
- **"The <n> risk uses"**, sub "Two questions per risk: whether the text can be read in the image, and whether the green box is in place." Per item: the crop, "<i>. Building <id> | No outline · <block> · <year> sheet · read by … · reviewed by …", an info block "Underlot reads it as **<name>**:" with the decode chain (the meaning shown as information), and two questions:
  - "Legible?": "The image reads «<label>» (even with another spelling)" with Yes / No / Can't tell;
  - "In place?": "The green box is on that text, or on what it names: the circle of a tank, the building of a shop" with Yes / No.
- **"<n> random buildings"**, sub "Random among the labeled buildings. The green outline is the traced building." Fields Material, Floors, Use, Risk and Outline ("the green outline covers a single whole building"), each with Right / Wrong.
- Each answer has a text field ("If not, what do you see?" or "Correction (if wrong)"). Yes = true, No = false, Can't tell = null. Answers persist in `localStorage` per city; the download is `verification.json` in the format of `assets/<city>/verification.json` (`date`, `confirmed`, and `risks` with `block`, `year`, `label`, `legible`, `in_place`), plus `seed` and the random-building answers, ready to replace the city's verification data.

### 8.7 Phone layout (820 px and narrower)

- The top bar wraps: logo and lot chip (right, at most 52vw) on the first line; the zone hides; the tabs fill a second line of 42 px that scrolls sideways.
- The page scrolls as a whole: the map takes 56vh with the panel below it (16 px padding); choosing a lot scrolls to the card.
- The year ruler moves to the top right of the map, compact, without its labels; the reveal counter shrinks to 40 px.
- The 3D view shows the scene at 58vh with its panel below; the embedded 3D and report take the screen height minus 100 px.
- Headlines shrink (start 36 px, card 30 px, About 44 px); About grids go to two columns and the key to one; the report and verification stack to one column.
- At 375 px, map, card, report and About fit the width with no sideways scroll.

### 8.8 Dark mode

Follows `prefers-color-scheme` (section 9 tokens), except the report, which stays light. The map tiles invert, the 3D background turns graphite, and the risk text color becomes acid green.

## 9. Visual design ("boring log")

The identity comes from the boring log of an environmental study: cool gray technical paper, black ink, a drafting grid and one single hazard color. Risk level reads by hatching, as in a real log: **dense hatching** of ink and acid green = on site; **loose hatching** = nearby; **empty** = no risk. Material colors (pink, yellow, blue, gray) are reserved for what comes from the Sanborn sheets.

**Color tokens (light):**
- paper `#e8ebed`; panel `#f3f5f6`; card `#fcfdfd`;
- ink `#13171a`; soft text `#58626a`; faint text `#8b949b`; border `#c5cbd0`; hairline `#dde2e5`;
- hazard **acid green `#c8e62f`**, always with ink on top; risk text on paper `#4f6200`; verification yes `#3d6b62`;
- accent (primary buttons, active chips) = ink, with `#f3f5f6` on it;
- materials: brick `#e3a094`, wood `#ebcf73`, stone or concrete `#9cbad9`, iron `#a9a7a0`;
- shadow `0 1px 0 #fff inset, 0 1px 2px #13171a14, 0 8px 24px -12px #13171a33`.

**Dark tokens:** paper (graphite) `#0f1214`, panel `#151a1d`, card `#1a2024`, ink `#e4e9ec`, soft `#9aa4ab`, faint `#6c767d`, border `#2b3338`, hairline `#232a2f`, risk text `#c8e62f`, verification yes `#7fb8aa`, accent `#e4e9ec` with `#0f1214` on it.

**Hatching:**
- dense: `repeating-linear-gradient(-45deg, ink 0 1.6px, #c8e62f 1.6px 5px)` (in dark mode the dark stripes are `#0f1214`);
- loose: `repeating-linear-gradient(-45deg, ink 0 1px, transparent 1px 8px)` (in dark mode the stripes are acid green).

**Type:** Barlow Condensed 700 uppercase for headlines and big figures; IBM Plex Sans for text (15 px / 1.55); IBM Plex Mono for data, labels, section headings (11 px uppercase, 0.14em tracking, with a hairline running to the right) and small caps captions. Text selection is acid green with ink.

**Backgrounds:** a faint drafting grid (1 px lines every 24 px at ink 4% alpha; white 3% in dark) and very soft contour lines (seven concentric irregular rings, ink at 9% stroke opacity; 6% in dark) placed off the corners of the side panel and the About page.

**Logo:** an ink plate (rounded square) showing a soil section: on top a dotted house (the building that was there), a ground line across the middle, and below an acid green capsule (the buried tank). The plate's drawing color is the panel color. In the wordmark UNDERLOT (Barlow Condensed 700, 0.04em tracking), "UNDER" carries a 4 px strip of dense hatching under it.

**Components:**
- **Stamp** (verdict): mono 11.5 px uppercase, 1.5 px ink border, a 22 px square before the text: red = acid background with a dense square; amber = loose-hatching square; green = dashed empty square; gray = dotted, faint text.
- **Distance tags:** mono 10.5 px pills; on site acid with ink border; adjoining and nearby ink outline.
- **Label highlight:** mono 12 px on acid with ink text.
- **Cards:** card color, 1 px border, 6 px radius, shadow, border darkens on hover.
- **Buttons:** 600 14 px, 5 px radius; primary in the accent color. **Inputs:** 16 px, focus ring of acid at 60%. Focus outline: 2 px ink plus a 5 px acid halo.
- **Lot record and report tables:** 1.5 px ink frame, mono year column, 34 px hatching column with a 1.5 px ink left border.

**Motion:** views fade in over 0.28 s; the stamp lands from scale 1.7 and −8° in 0.5 s with `cubic-bezier(.2, 1.5, .4, 1)`; hidden card parts rise 8 px and fade in 0.5 s; the About strata and steps slide in with short staggered delays. With `prefers-reduced-motion`, transitions and animations are off and the reveal goes straight to the result.

## 10. Technical design

- **App:** Vite + TypeScript with plain modules, multi-page (`index.html`, `viewer.html`, `report.html`, `verify.html`). Leaflet 1.9 for the map, three.js (with OrbitControls and CSS2DRenderer) for the 3D viewer. Fonts from Google Fonts.
- **Modules** under `src/`: `geo` (local meters, offset polygon, point in polygon, distances), `sanborn` (`key.ts`, `decode`), `analysis` (`analyzePoint`, history lines, verdict, texts, verified-risk lookup), `map`, `card`, `search` (Nominatim, number placement), `reveal`, `viewer`, `report`, `about`, `verify`. One set of risk names (from the data) and one set of verdict texts serve the card, the report and the viewer.
- **Data loading:** `fetch` with up to 5 attempts (waits of 300 ms × attempt). Vercel serves the data compressed.
- **Pipeline:** Python 3.12 with OpenCV and NumPy, command-line tools in `pipeline/`, one per step of section 4, driven by `city.json`.
- **Dependencies:** use what is already installed (npm package, Python library, Playwright browser) and install what is missing.
- **Publishing:** static site on Vercel (`dist/` with `data/`).

## 11. Quality

Every test drives a public interface: the app in a real browser (Playwright on the built site served by `vite preview`) and the pipeline through its command-line tools and the files they write. Tests check what a user or the next step sees.

- `npm test` and `npm run test:e2e` build the site first; Playwright starts `vite preview` through its `webServer` setting and stops it when the run ends.
- Browser tests answer Nominatim from recorded fixtures through Playwright request routing, and map tiles with a local blank tile, so every search has a known result and every test request stays local.
- Tests live in `tests/` (fast set and property sequences), `e2e/` (full scenarios) and `pipeline/tests/` (pytest).

### 11.1 App behavior (Playwright, `npm test`)

The fast set, at 375 × 812, Chromium:
- **Decoding on screen:** for one risk of each type, the risk card shows the chain sheet label → abbreviation → period English → today's meaning in label order, with each entry once, and the same risk name in the card, the report and the 3D panel.
- **Verdict:** the stamp, the lot chip, the headline and the report agree for each example; the stamp reads "Risk on site" exactly when the record lists a risk on the lot.
- **Distance:** on a line of points walking away from a risk, the relation shown goes on site → adjoining → nearby → in the area → none, each step the same or weaker.
- **House numbers:** a search for a number on the sheet picks a lot on the side of the street with that number's parity.
- **History:** a lot with a risk point in an empty-lot year shows the "Empty lot · <risk> on site" row for that year.

Property tests with fast-check drive the UI with random action sequences (search, map click inside and outside the blocks, year change, view change, Back, Forward, reload) and check after each action:
- one view is visible and the URL hash names it; the query holds the lot shown;
- Back returns to the previous view and lot;
- the stamp, chip, headline and record agree;
- the console stays clean.

### 11.2 Pipeline behavior (pytest, `npm run test:py`)

Each test runs a pipeline tool on a small fixture and checks the files it writes:
- **Tracing:** a synthetic crop with buildings of the four Sanborn colors on a yellowed-paper background, a yard and a red crayon mark gives one outline per building with its material, no outline for the yard, and lists the crayon mark and any thin strip as dropped with their reasons.
- **Georeference:** a crop with known street crossings recovers the transform (similarity and OIM affine) within 0.1 m and reports the RMSE.
- **Trapezoid:** a trapezoid block gets its real polygon from the inset crossings, and outlines and readings of the neighbor's margin are set apart.
- **Assembly:** an outline covering more than 25% of the block is discarded with its reason; labels inside an outline, within 12 px, and next to an outline under 15 m² land on the right building; the risk name and detail match the table of section 6 for every risk label in the data.
- **Street widths:** a measured width within 10% of the labeled one is `consistent`, and one outside it is `in doubt`.
- **Reading import:** a readings file with a point outside the crop, an unknown risk and a material taken from the color comes out with the discard reason, a null risk and no `material_label`.
- **One block end to end:** `c11s` from `assets/` to `data/` gives its buildings, risks and precision figures, and the app data validates against section 5.

### 11.3 Full scenarios (Playwright, `npm run test:e2e`) and data figures

| Case | Expected result |
|---|---|
| Example "3042 St Claude Ave" | Risk on site · 1951 · dry cleaner with solvent tank (label «DRY CLEAN'G» inside it); the map sheet ends on 1951 |
| Example "3201 St Claude Ave" | Risk on site · 1951 · gas station (label starting «FILLG. STA.») |
| Example "2381 St Claude Ave" | No risk on the sheets; St. Roch Market block, `c04n`; Today row "St Roch Market" |
| Point lon −90.048338, lat 29.968885 | Risk on site · 1951 · gas station as a point; 1951 row "Empty lot · Gas station on site («CONC. F.»)" |
| A point outside the blocks | Outside the read area, with the located Library sheets |
| Search "zzqxq" | The not-found message, with the previous card intact |
| Two searches in a row | The box, the URL and the card show the second |
| 3D view, then Back | The map returns |
| Reveal, then a tap on the record | The verdict shows at once |
| 375 px phone | Map, card, report and About fit the screen width |
| Console | Clean |
| New Orleans data | 27 blocks and 104 block-year combinations; about 8,400 buildings (±3%); 27 risk uses (about half as points); 0 m² overlap between blocks; about 89% of readings with an outline; median location error close to 1.1 m; 27 of 27 risks confirmed in `verification.json` |
| Williams data | 2 blocks, 7 block-year combinations, about 140 buildings, 8 risk uses |

### 11.4 Pipeline test blocks

New Orleans blocks `c11s` and `c14n` go end to end, including a new reading of every case. For each case the check measures:
- how many new readings match the `assets/` readings in label, use and risk (a reading matches when it falls on the same outline);
- the location error;
- the risks found against the `assets/` risks with their corrections.

`pipeline/check.py` writes the result to `data/new-orleans/pipeline_check.json`; About and the 3D panel show it as "Reader agreement".

## 12. Work order

1. Specifications from this brief, reviewed by the author before any code.
2. Pipeline on the test blocks (11.4).
3. Pipeline on every block of both cities, with the data tests (11.3).
4. App: map, card and search; then 3D, report, About and verification; last, the reveal and the polish.
5. A QA pass and a layer audit (sheet against traced outlines, outlines against OSM, each risk mark against its building or symbol, 2D against 3D, the year of each layer) at the end of each part.
6. Publishing on Vercel.

## 13. Repository

- Start a git repository in this folder, branch `main`.
- Commit as work progresses, one logical change per commit, in English: a short imperative subject ("Add the year ruler") and, when useful, a body that says what changed and why.
- `.tmp/` and `reports/` stay out of the repository through `.gitignore`.

## 14. Deliverables

- The static app (Vite + TypeScript) ready to publish on Vercel, with `data/` for both cities.
- The pipeline in `pipeline/`, including the crop download tool for new blocks, and `sanborn-key.md`.
- Behavior tests of the app in the browser (fast set, property sequences and the full scenarios) and of the pipeline tools, and `pipeline/check.py` with its report.
- npm scripts: `dev`, `build`, `preview`, `test`, `test:e2e`, `test:py`, `pipeline`, `check:data` (`pipeline` runs every step of section 4 for both cities; `check:data` runs `pipeline/check.py`).
