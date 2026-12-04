"""Step 8 and the evidence crops of step 7 (BRIEF.md section 4).

    python -m pipeline.images --city new-orleans [--only c11s,c14n]

For each sheet of data/<city>/lots.json: the web version (1,400 px, JPEG 74), the 3D viewer's version (1,600 px,
JPEG 72) and the line drawing (PNG).
For each risk: a crop of the sheet with its outline (an 80 px box for a point), 90 px margin, a 6 px ink line
with a 3 px acid line inside, at most 520 px per side, JPEG 88. The full crop stays in assets/ (approved deviation 4).
"""
from __future__ import annotations

import cv2
import numpy as np

from . import params as P
from . import trace as T
from .common import city as C


def web_version(img: np.ndarray, long_side: int = P.WEB_LONG_SIDE_PX) -> np.ndarray:
    h, w = img.shape[:2]
    s = long_side / max(h, w)
    if s >= 1:
        return img
    return cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)


def line_drawing(img: np.ndarray) -> np.ndarray:
    """The ink mask of step 2 dilated 3x3 once more, halved with area averaging, as a BGRA image:
    stroke #e8e1d3, alpha = ink x 1.3, transparent background."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = T.ink_mask(gray)
    ink = cv2.dilate(ink, np.ones((3, 3), np.uint8))
    half = cv2.resize(ink, (ink.shape[1] // 2, ink.shape[0] // 2), interpolation=cv2.INTER_AREA)
    alpha = np.clip(half.astype(np.float32) * P.LINES_ALPHA_GAIN, 0, 255).astype(np.uint8)
    out = np.zeros((*alpha.shape, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = P.LINES_STROKE_BGR
    out[..., 3] = alpha
    return out


def evidence_crop(img: np.ndarray, polygon=None, point=None, margin=P.EVIDENCE_MARGIN_PX, box=P.EVIDENCE_POINT_BOX_PX,
                  ink_px=P.EVIDENCE_INK_PX, acid_px=P.EVIDENCE_ACID_PX, max_px=P.EVIDENCE_MAX_PX) -> np.ndarray:
    """Crop around an outline (or an 80 px box around a point), with the ink and acid lines drawn on it."""
    h, w = img.shape[:2]
    if polygon is not None:
        pts = np.asarray(polygon, float)
    else:
        x, y = point
        pts = np.array([[x - box / 2, y - box / 2], [x + box / 2, y - box / 2], [x + box / 2, y + box / 2], [x - box / 2, y + box / 2]])
    x0 = int(max(0, np.floor(pts[:, 0].min() - margin)))
    y0 = int(max(0, np.floor(pts[:, 1].min() - margin)))
    x1 = int(min(w, np.ceil(pts[:, 0].max() + margin)))
    y1 = int(min(h, np.ceil(pts[:, 1].max() + margin)))
    crop = img[y0:y1, x0:x1]
    s = min(1.0, max_px / max(crop.shape[:2]))
    if s < 1:
        crop = cv2.resize(crop, (max(1, round(crop.shape[1] * s)), max(1, round(crop.shape[0] * s))), interpolation=cv2.INTER_AREA)
    crop = np.ascontiguousarray(crop)
    ring = np.round((pts - [x0, y0]) * s).astype(np.int32).reshape(-1, 1, 2)
    cv2.polylines(crop, [ring], True, P.INK_BGR, ink_px, cv2.LINE_AA)
    cv2.polylines(crop, [ring], True, P.ACID_BGR, acid_px, cv2.LINE_AA)
    return crop


def write_jpeg(path, img, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise RuntimeError(f"could not encode {path}")
    path.write_bytes(buf.tobytes())


def _images_worker(city_id: str, key: str) -> str:
    city = C.City(city_id)
    case = city.case(key)
    lots = C.read_json(city.data / "lots.json")
    extra = C.read_json(C.work_dir(city_id) / "assembled.extra.json")
    img = cv2.imread(str(city.crop_path(case)), cv2.IMREAD_COLOR)
    sh = lots["sheets"][key]
    write_jpeg(city.data / sh["image_web"], web_version(img), P.WEB_QUALITY)
    write_jpeg(city.data / sh["image"], web_version(img, P.VIEWER_LONG_SIDE_PX), P.VIEWER_QUALITY)
    lines = line_drawing(img)
    (city.data / sh["image_lines"]).parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(city.data / sh["image_lines"]), lines, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    tr = C.read_json(C.work_dir(city_id, "trace") / f"{key}.json")
    polys = {o["id"]: o["polygon"] for o in tr["outlines"]}
    n = 0
    for b in lots["buildings"]:
        if b["block"] == case["block"] and b["year"] == case["year"] and b["risk"]:
            write_jpeg(city.data / b["risk"]["crop"], evidence_crop(img, polygon=polys[b["id"]]), P.EVIDENCE_QUALITY)
            n += 1
    for p in lots["risk_points"]:
        if p["block"] == case["block"] and p["year"] == case["year"]:
            write_jpeg(city.data / p["risk"]["crop"], evidence_crop(img, point=extra["_point_px"][p["id"]]), P.EVIDENCE_QUALITY)
            n += 1
    return f"web, lines and {n} evidence crops"


def main(argv=None) -> int:
    ap = C.tool_parser("images", "Write the web images, line drawings and evidence crops (step 8).")
    ap.add_argument("--jobs", type=int, default=1, help="process this many cases in parallel")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    lots = C.read_json(city.data / "lots.json")
    cases = [c for c in C.selected_cases(city, args) if city.case_key(c) in lots["sheets"]]
    code = C.run_cases_parallel("images", city, cases, _images_worker, args.jobs)
    # remove evidence crops that no risk of lots.json refers to any more
    wanted = {b["risk"]["crop"] for b in lots["buildings"] if b["risk"]} | {p["risk"]["crop"] for p in lots["risk_points"]}
    for f in sorted((city.data / "crops").glob("*.jpg")):
        if f"crops/{f.name}" not in wanted:
            f.unlink()
            print(f"images {city.id}: removed the stale crop {f.name}")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
