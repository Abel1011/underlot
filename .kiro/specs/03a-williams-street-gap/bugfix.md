# Bugfix: Williams blocks traced to the wrong street

## Introduction

The Williams sheets have no block corners, so tracing finds each street as a gap between two long ink lines (BRIEF.md section 4, step 2). On block 5 of 1948 an empty lot labeled "AUTO PARKING", bounded by two long lines, passed the color and ink test and came first from the crop center, so it was taken for N 3rd St. The traced block came out 144 × 177 ft instead of 144 × 303 ft, the georeference stretched the sheet to fit it, and the sheet landed 13 to 27 m off. Six of the 8 Williams risks sit on that sheet, including the dry-cleaner example. Found by the layer audit of spec 03 (`reports/layers-03.md`). Fixed in commit `e2aa183`, data rebuilt in `2fe15bc`.

## Current Behavior (Defect)

1.1 WHEN a case has no block corners and an empty lot bounded by two long lines lies between the block and the real street THEN the system takes the first gap that passes the color and ink test as the street, even when the resulting block length is far from the block's real length.

1.2 WHEN `m5_1948` is traced THEN the system produces a block of 144 × 177 ft, a location error of 13.4 m at all four corners and a scale ratio of 0.754, and places the six risks of the sheet 14.7 to 27.4 m from their buildings.

1.3 WHEN the stretched sheet is assembled THEN the system discards the "AUTO SALES & SERVICE" building as more than 25% of the block, turns its two risks into risk points labeled "open area", and leaves the south third of block 5 without outlines.

## Expected Behavior (Correct)

2.1 WHEN a case has no block corners THEN the system SHALL choose, among the gaps that pass the color and ink test, the pair whose block length matches the length expected from the OSM crossings (distance between the two crossings minus half of each street width, in px through `px_per_ft`) within 10%, the closest to it.

2.2 WHEN `m5_1948` is traced THEN the system SHALL produce a block of about 144 × 303 ft, a location error under 1 m, and the six risks on their buildings.

2.3 WHEN no gap pair matches the expected length within 10% THEN the system SHALL use the first gap that passes the test, as before, and SHALL record in the tracing output that the length did not match.

## Unchanged Behavior (Regression Prevention)

3.1 WHEN a case has block corners (every New Orleans case) THEN the system SHALL CONTINUE TO trace the block edges from the corners, with no change to its output.

3.2 WHEN a Williams case already traced the right streets (`m5_1910`, `m6_1892`, `m6_1948`) THEN the system SHALL CONTINUE TO give the same block and a location error within the brief's figures.

3.3 WHEN the pipeline runs twice THEN the system SHALL CONTINUE TO write byte-identical files.

3.4 WHEN `m6_1898` and `m6_1901` find no matching gap (no south street in 1898, no east street in 1901) THEN the system SHALL CONTINUE TO keep their traced result and list them in the report; they carry no risk.
