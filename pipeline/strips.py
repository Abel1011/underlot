"""Step 3: strips for the vision reader (BRIEF.md section 4, step 3).

    python -m pipeline.strips --city new-orleans --block c11s --year 1951

The approximate block plus 260 px left and right and 220 px top and bottom is cut into at least 2 columns and
3 rows of at most 1,800 x 1,300 px, with 60 px and 40 px overlaps. Each strip has green tick marks every 100 px
labeled with the full-crop coordinate (x along the top, y along the left). Output: .tmp/strips/<city>/<case>/
strip_r<row>_c<col>.jpg and index.json (file, offset of the top left corner in the crop, size).
"""
from __future__ import annotations

import math

import cv2

from . import params as P
from .common import city as C


def region(case: dict, size) -> tuple[int, int, int, int]:
    """x0, y0, x1, y1 of the approximate block plus the margins, clipped to the crop."""
    w, h = size
    cn = case["block_corners_px"]
    xs = [p[0] for p in cn.values()]
    ys = [p[1] for p in cn.values()]
    x0 = max(0, int(min(xs) - P.STRIP_MARGIN_X))
    x1 = min(w, int(math.ceil(max(xs) + P.STRIP_MARGIN_X)))
    y0 = max(0, int(min(ys) - P.STRIP_MARGIN_Y))
    y1 = min(h, int(math.ceil(max(ys) + P.STRIP_MARGIN_Y)))
    return x0, y0, x1, y1


def split(length: int, max_len: int, overlap: int, min_n: int) -> list[tuple[int, int]]:
    """Cut [0, length) into n >= min_n overlapping spans of at most max_len."""
    n = max(min_n, math.ceil((length - overlap) / (max_len - overlap)))
    span = math.ceil((length + (n - 1) * overlap) / n)
    step = span - overlap
    spans = []
    for i in range(n):
        a = min(i * step, max(0, length - span))
        spans.append((a, min(length, a + span)))
    return spans


def ruler(strip, ox: int, oy: int):
    """Green tick marks every 100 px with the full-crop coordinate."""
    h, w = strip.shape[:2]
    green, dark = P.STRIP_TICK_COLOR_BGR, (0, 0, 0)
    font = cv2.FONT_HERSHEY_SIMPLEX

    def label(text, org):
        cv2.putText(strip, text, org, font, 0.6, dark, 4, cv2.LINE_AA)
        cv2.putText(strip, text, org, font, 0.6, green, 1, cv2.LINE_AA)

    t = P.STRIP_TICK_PX
    x = (ox + t - 1) // t * t
    while x < ox + w:
        cx = x - ox
        cv2.line(strip, (cx, 0), (cx, 22), dark, 5)
        cv2.line(strip, (cx, 0), (cx, 22), green, 2)
        label(str(x), (min(cx + 4, w - 60), 40))
        x += t
    y = (oy + t - 1) // t * t
    while y < oy + h:
        cy = y - oy
        cv2.line(strip, (0, cy), (22, cy), dark, 5)
        cv2.line(strip, (0, cy), (22, cy), green, 2)
        label(str(y), (26, cy + 6))
        y += t


def cut(city: C.City, case: dict, out_root) -> dict:
    img = cv2.imread(str(city.crop_path(case)), cv2.IMREAD_COLOR)
    h, w = img.shape[:2]
    x0, y0, x1, y1 = region(case, (w, h))
    cols = split(x1 - x0, P.STRIP_MAX_W, P.STRIP_OVERLAP_X, P.STRIP_MIN_COLS)
    rows = split(y1 - y0, P.STRIP_MAX_H, P.STRIP_OVERLAP_Y, P.STRIP_MIN_ROWS)
    key = city.case_key(case)
    out = out_root / key
    out.mkdir(parents=True, exist_ok=True)
    index = {"case": key, "crop_size": [w, h], "region": [x0, y0, x1, y1], "strips": []}
    for r, (ya, yb) in enumerate(rows, start=1):
        for c, (xa, xb) in enumerate(cols, start=1):
            ox, oy = x0 + xa, y0 + ya
            strip = img[oy:y0 + yb, ox:x0 + xb].copy()
            ruler(strip, ox, oy)
            name = f"strip_r{r}_c{c}.jpg"
            cv2.imwrite(str(out / name), strip, [cv2.IMWRITE_JPEG_QUALITY, 90])
            index["strips"].append({"file": name, "x": ox, "y": oy, "width": strip.shape[1], "height": strip.shape[0]})
    C.write_json(out / "index.json", index)
    return index


def main(argv=None) -> int:
    ap = C.tool_parser("strips", "Cut the strips the reader looks at (step 3).")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cases = C.selected_cases(city, args)
    root = C.root() / ".tmp" / "strips" / args.city

    def one(case):
        idx = cut(city, case, root)
        return f'{len(idx["strips"])} strips of the region {idx["region"]}'

    return C.run_cases("strips", city, cases, one)


if __name__ == "__main__":
    raise SystemExit(main())
