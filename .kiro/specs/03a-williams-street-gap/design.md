# Design: Williams street gap fix

## Root cause

`pipeline/trace.py` walked outward from the crop center and stopped at the first gap between two long lines with under 3% Sanborn color and under 12% ink. The rule checks that a gap looks like a street, but nothing checked that it sits where a street should be. An empty lot drawn with two long boundary lines looks the same as a street, and on `m5_1948` it comes before N 3rd St. The georeference then fitted the four street crossings to a block 58% of its real length, which moved and scaled the whole sheet.

## Fix

- `expected_lengths_px(city, case)` computes the block length expected on each axis from `osm.json`: the distance between the two crossings of the block's streets, minus half of each street width, converted to crop pixels with `px_per_ft`.
- `_gap_candidates` lists every gap on each side that passes the color and ink test, instead of returning the first one.
- `_choose_pair` takes one gap per side and keeps the pair whose block length is within `STREET_LENGTH_TOLERANCE` (10%, in `pipeline/params.py`) of the expected length, the closest to it. With no pair within tolerance it falls back to the first gaps and writes `within_tolerance: false`.
- The tracing output records `expected_px`, `chosen_px` and `within_tolerance` per axis, so the report shows why each street was chosen.

Recorded as approved deviation 15 in `.kiro/steering/product.md`.

## Properties

### Property 1: The defect reproduces before the fix
*For any* crop without corners with an empty lot bounded by two long lines between the block and the street, the old rule picks the lot boundary and the block length differs from the expected length by more than 10%.
**Validates: Requirement 1.1**

### Property 2: The expected street is chosen
*For any* crop without corners where a gap pair matches the expected length within 10%, the chosen pair is that one, even when another gap that passes the color and ink test comes first from the center.
**Validates: Requirements 2.1, 2.2**

### Property 3: The fallback says so
*For any* crop without corners where no gap pair matches, the first gaps are used and the output marks the axis `within_tolerance: false`.
**Validates: Requirement 2.3**

### Property 4: Other cases keep their result
*For any* case with corners, and for the Williams cases that already matched, the traced block and the data stay the same, and a second run is byte-identical.
**Validates: Requirements 3.1, 3.2, 3.3**

## Results

| Sheet | Before | After |
|---|---|---|
| `m5_1948` block | 144 × 177 ft | 144 × 303 ft |
| `m5_1948` location error | 13.4 m | under 1 m |
| Six risks of `m5_1948` | 14.7 to 27.4 m off | on their buildings |
| Williams buildings | 132 | 143 (the south third of block 5 is back) |
| `m6_1898`, `m6_1901` | 10 to 11.6 m and 2.5 to 3.8 m off | 5.9 m and 8.8 m off, no matching gap found, no risks |
