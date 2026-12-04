# Bugfix: Franklin Ave blocks placed off their drawn fronts

## Introduction

The real polygon of a trapezoid block comes from its four street crossings in `osm.json`, each side moved inward by half the street's width (BRIEF.md section 4, step 1). Franklin Ave is a divided avenue labeled 128 ft on the sheets, but `city.json` gives it 60 ft, and two of its crossings ("Franklin Ave x N Rampart St" and "Franklin Ave x Marais St") are stored as a single node while OSM draws the avenue as two lines that meet each street at two nodes, 21 to 22 m apart. The polygons of `c07s`, `m395` and `m368` landed 10 to 24 m off their drawn blocks. Found by the layer audit of spec 03 (`reports/layers-03.md`). Fixed in commit `e2aa183`, data rebuilt in `2fe15bc`.

## Current Behavior (Defect)

1.1 WHEN a crossing of a divided avenue is stored as one node in `osm.json` THEN the system uses that node, which lies on one carriageway, instead of the mean of the nodes where the two streets meet.

1.2 WHEN the real polygon is inset from Franklin Ave THEN the system uses 60 ft, so the side lies about 10 m inside the avenue's roadway and neutral ground.

1.3 WHEN `c07s` is assembled THEN the system leaves the N Rampart St row (2601 to 2633) outside the polygon and counts 7 to 13 of its readings per year as neighbor readings, and on `m368` buildings along Franklin Ave hang up to 8.1 m outside the polygon.

## Expected Behavior (Correct)

2.1 WHEN the two street lines of a crossing meet at 2 or more nodes THEN the system SHALL compute the crossing as the mean of every node where they meet, as the brief defines `crossings`.

2.2 WHEN Franklin Ave borders a block THEN the system SHALL use 128 ft, the width labeled on the sheet, and treat it as a divided avenue (`median_avenues`), with both values set in `pipeline/params.py` because `assets/` stays as delivered.

2.3 WHEN the real polygons of `c07n`, `c07s`, `m395` and `m368` are rebuilt THEN the system SHALL keep each block's own front rows inside its polygon.

2.4 WHEN a risk falls outside its trapezoid polygon and no other block claims it THEN the system SHALL keep it in its own block as a risk point whose `use` says so, so a verified risk is never dropped.

## Unchanged Behavior (Regression Prevention)

3.1 WHEN a block has no Franklin Ave side and its crossings are already the mean of their nodes THEN the system SHALL CONTINUE TO build the same polygon.

3.2 WHEN the polygons change THEN the system SHALL CONTINUE TO give 0 m² of overlap between blocks.

3.3 WHEN the data check runs THEN the system SHALL CONTINUE TO find 26 risk uses in New Orleans, all 26 confirmed by a person, and the median location error of 1.12 m over 100 sheets.

3.4 WHEN a block's own `street_width_overrides_ft` names Franklin Ave THEN the system SHALL CONTINUE TO let that override win.
