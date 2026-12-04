# Tasks: Williams street gap fix

- [x] 1. Reproduce the defect
  - The layer audit of spec 03 measured `m5_1948` 13.4 m off at all four corners, with scale ratio 0.754, and traced the "AUTO PARKING" lot as N 3rd St (`reports/layers-03.md`).
  - **Property 1: The defect reproduces before the fix**
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Write the tests first
  - [x] 2.1 `test_the_gap_that_gives_the_expected_block_length_is_chosen_not_the_first_that_passes`: a synthetic crop with an empty lot between two long lines south of the buildings and the real street further out.
    - **Property 2: The expected street is chosen**
    - **Validates: Requirements 2.1, 2.2**
  - [x] 2.2 `test_when_no_gap_matches_the_expected_length_the_first_gap_is_used_and_the_result_says_so`.
    - **Property 3: The fallback says so**
    - **Validates: Requirement 2.3**
  - Both in `pipeline/tests/test_trapezoid_and_corners.py`.

- [x] 3. Fix the tracing
  - `expected_lengths_px`, `_gap_candidates` and `_choose_pair` in `pipeline/trace.py`; `STREET_LENGTH_TOLERANCE` in `pipeline/params.py`; approved deviation 15 in `.kiro/steering/product.md`. Commit `e2aa183`.
  - _Requirements: 2.1, 2.3_

- [x] 4. Rebuild and check
  - `npm run pipeline` for both cities, then `npm run check:data`: `m5_1948` under 1 m, the six risks on their buildings, Williams 8 risks. Data committed in `2fe15bc`.
  - The full suite (`npm run test:py:all`) passes, 53 tests, and a second run is byte-identical.
  - **Property 4: Other cases keep their result**
  - _Requirements: 2.2, 3.1, 3.2, 3.3, 3.4_

- [x] 5. Settle the Williams building figure
  - The check expected about 130 (set before this fix) and measured 143. The user chose the brief's about 140: 143 is inside 136 to 144, and the data check reports 0 failed and 0 MISS.
