# Tasks: Franklin Ave crossings fix

- [x] 1. Reproduce the defect
  - The layer audit of spec 03 measured the `c07s` corner 24.1 m from the drawn corner at Franklin Ave, the `m395` east side about 10 m into the avenue, and buildings of `m368` up to 8.1 m outside the polygon (`reports/layers-03.md`).
  - **Property 1: The defect reproduces before the fix**
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Write the tests first, in `pipeline/tests/test_franklin_and_crossings.py`
  - [x] 2.1 `test_a_crossing_that_is_one_node_is_the_mean_of_every_node_where_the_street_lines_meet`, and `test_a_street_line_crossing_at_two_nodes_in_a_fixture_gives_the_mean` on a fixture city with a divided street drawn as two lines.
    - **Property 2: Crossings are the mean of their nodes**
    - **Validates: Requirement 2.1**
  - [x] 2.2 `test_franklin_ave_is_128_ft_and_a_divided_avenue_on_the_four_blocks_that_touch_it` and `test_the_real_polygon_is_inset_by_half_the_new_width`.
    - **Property 3: The polygon is inset by half the real width**
    - **Validates: Requirements 2.2, 3.4**
  - [x] 2.3 The fixture city also checks that a risk outside the polygon that no block claims becomes a risk point of its own block.
    - **Property 4: Verified risks are kept**
    - **Validates: Requirement 2.4**

- [x] 3. Fix the crossings, the width and the unclaimed risks
  - `pipeline/params.py`, `pipeline/common/city.py`, `pipeline/assemble.py`; approved deviations 16 and 18 in `.kiro/steering/product.md`. Commit `e2aa183`.
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 4. Rebuild and check
  - `npm run pipeline` and `npm run check:data`: 0 m² overlap between blocks, 26 risk uses in New Orleans with 26 of 26 confirmed, median location error 1.12 m over 100 sheets. Data committed in `2fe15bc`.
  - The full suite passes, 53 tests, and a second run is byte-identical.
  - **Property 5: Other blocks keep their polygon**
  - _Requirements: 2.3, 3.1, 3.2, 3.3_

- [x] 5. Rerun the layer audit on `c07n`, `c07s`, `m395` and `m368`
  - Done in the closing audit of spec 04, on the running app at 1951: the sheets and block outlines sit on their blocks and on Franklin Ave, and a point in the crossing reads "Outside the read area".
