# Design: Franklin Ave crossings fix

## Root cause

Two inputs combined. `osm.json` stores each crossing as one coordinate, already averaged when the streets met at several nodes, but two Franklin Ave crossings were stored from a single node on one carriageway of the divided avenue. And `city.json` gives Franklin Ave 60 ft, while the sheets label it 128 ft. The inset polygon therefore started from a corner on one side of the median and moved in by half of a width that was half the real one, so the sides along Franklin Ave and N Rampart St missed the drawn fronts by 10 to 24 m.

## Fix

- `pipeline/params.py` adds `STREET_WIDTHS_FT = {"new-orleans": {"Franklin Ave": 128}}` and `MEDIAN_AVENUES = {"new-orleans": ["Franklin Ave"]}`. A block's own `street_width_overrides_ft` still wins over both.
- `pipeline/common/city.py` recomputes a crossing from the street lines of `osm.json` when they meet at 2 or more nodes, as the mean of every meeting node. Two crossings move, by 10.6 m and 11.2 m.
- `pipeline/assemble.py` keeps a risk that falls outside its trapezoid polygon, when no other block claims it, as a risk point of its own block with the use note " (outside the block polygon, and no neighbor block claims it)". The rebuilt `c07n` polygon left its verified 1951 auto-repair mark 3.0 m outside, with no other block within 36 m; without this rule New Orleans would have 25 risk uses.

Recorded as approved deviations 16 and 18 in `.kiro/steering/product.md`.

## Properties

### Property 1: The defect reproduces before the fix
*For any* crossing stored as one node while its street lines meet at two nodes, the old polygon corner lies on one carriageway, off the mean of the meeting nodes.
**Validates: Requirements 1.1, 1.2**

### Property 2: Crossings are the mean of their nodes
*For any* pair of street lines that meet at 2 or more nodes, the crossing used for the polygon is the mean of every meeting node.
**Validates: Requirement 2.1**

### Property 3: The polygon is inset by half the real width
*For any* block side on Franklin Ave, the side is moved inward by half of 128 ft (19.5 m), unless the block's own override says otherwise.
**Validates: Requirements 2.2, 3.4**

### Property 4: Verified risks are kept
*For any* risk outside its trapezoid polygon that no other block claims, the risk stays in its block as a risk point, and the city's risk count and verification count do not drop.
**Validates: Requirements 2.4, 3.3**

### Property 5: Other blocks keep their polygon
*For any* block without a Franklin Ave side whose crossings were already the mean of their nodes, the polygon is unchanged, and blocks do not overlap.
**Validates: Requirements 3.1, 3.2**
