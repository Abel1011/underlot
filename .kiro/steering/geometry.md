---
inclusion: fileMatch
fileMatchPattern: ["pipeline/**/*.py", "src/geo/**", "src/analysis/**", "src/map/**", "src/viewer/**", "src/reveal/**"]
---
# Geometry conventions

Source: BRIEF.md section 4 (opening paragraph), step 6, step 7, and section 7.

## Coordinates

- Local meters: x east, y north of the city's `local_origin` [lon0, lat0]. `x = (lon - lon0) * cos(lat0) * 111320`, `y = (lat - lat0) * 110574`. One foot is 0.3048 m. The same two formulas exist in Python (`pipeline/common/geo.py`) and TypeScript (`src/geo`), with shared test vectors.
- Crop pixels: origin at the top left, x right, y down (image y grows downward). The street-crossing and similarity fits flip y.
- Full-sheet pixels: `crop_to_sheet` is a 2×3 matrix from crop pixels to full-sheet pixels. Its inverse is used for the OIM control points.
- `corners_m` order: top-left, top-right, bottom-right, bottom-left of the crop. `block_m` is the real block polygon.
- Longitude and latitude appear only in input files and in `coverage.json` outlines. Everything else in `lots.json` is local meters.
- URL coordinates are rounded to 6 decimals (about 10 cm), and `analyzePoint` rounds first.

## Rules

- Point in polygon includes the boundary. Distance to a polygon is 0 inside.
- Polygon offset: move each side along its outward normal, each new corner is where neighboring sides meet. Used for the 6 m (map) and 8 m (3D) clip, and for the half-street inset of trapezoid blocks.
- Solidity is area divided by convex hull area. IoU is intersection area over union area. Use shapely (`make_valid` before any operation on a traced outline) so results are exact, not rasterized.
- Centroid of a building for the map marker and the example lots is the mean of its outline vertices, not the area centroid.
- Never mix units in a name: suffix variables `_px`, `_ft`, `_m`, `_m2` when a function takes more than one kind.
- Check any transform by a round trip (point through the transform and back) in a test before using it on data.

## Tolerances used in checks

Georeference recovery in tests: within 0.1 m. Block overlap: 0 m² (a tolerance of 0.01 m² is allowed for floating point only). Everything else follows the brief's own thresholds.
