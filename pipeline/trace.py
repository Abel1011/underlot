"""Step 2: tracing (BRIEF.md section 4, step 2). OpenCV, on each crop.

    python -m pipeline.trace --city new-orleans [--block c11s] [--year 1951] [--overlay]

Writes data/<city>/work/trace/<case>.json with the ink parameters, the long lines, the block edges,
the outlines (polygons in crop pixels, with material) and the dropped parts with their reasons.
Blocks without `block_corners_px` (Williams) are handled by `edges_without_corners` (spec 03).
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import cv2
import numpy as np

from . import params as P
from .common import city as C


# ====================================================================== ink and lines
def ink_mask(gray: np.ndarray) -> np.ndarray:
    """Ink: gray below 100, or below 170 and 28 below the local 41x41 mean; dilated 3x3. uint8 0/255."""
    k = P.INK_LOCAL_MEAN_WINDOW
    local = cv2.blur(gray, (k, k)).astype(np.int16)
    g = gray.astype(np.int16)
    ink = (g < P.INK_GRAY_DARK) | ((g < P.INK_GRAY_MEDIUM) & (g < local - P.INK_LOCAL_MEAN_DELTA))
    ink = ink.astype(np.uint8) * 255
    return cv2.dilate(ink, np.ones((P.INK_DILATE, P.INK_DILATE), np.uint8))


@dataclass
class Line:
    pos: float        # x for a vertical line, y for a horizontal one
    start: int        # extent along the line (inclusive)
    end: int
    length: int

    def as_json(self):
        return {"pos": round(self.pos, 1), "start": int(self.start), "end": int(self.end), "length": int(self.length)}


def _longest_runs(mask_bool: np.ndarray):
    """Per column: length and end row of the longest continuous run of True."""
    h, w = mask_bool.shape
    run = np.zeros(w, np.int32)
    best = np.zeros(w, np.int32)
    best_end = np.zeros(w, np.int32)
    for i in range(h):
        row = mask_bool[i]
        run = np.where(row, run + 1, 0)
        better = run > best
        best = np.where(better, run, best)
        best_end = np.where(better, i, best_end)
    return best, best_end


def long_lines(ink: np.ndarray, vertical: bool, min_len: int) -> list[Line]:
    """Long lines of one direction.

    Gaps of up to 16 px are closed along each column (or row). Columns with a continuous ink run of at
    least `min_len` are candidates. Columns 3 px or closer form one line at their mean position, and lines
    closer than 20 px are one line, the longest kept.
    """
    src = ink if vertical else ink.T
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, P.LINE_GAP_CLOSE_PX + 1))
    closed = cv2.morphologyEx(np.ascontiguousarray(src), cv2.MORPH_CLOSE, kernel)
    best, best_end = _longest_runs(closed > 0)
    cols = np.nonzero(best >= min_len)[0]
    if len(cols) == 0:
        return []
    groups, cur = [], [cols[0]]
    for c in cols[1:]:
        if c - cur[-1] <= P.LINE_MERGE_COLUMNS_PX:
            cur.append(c)
        else:
            groups.append(cur)
            cur = [c]
    groups.append(cur)
    lines = []
    for g in groups:
        g = np.array(g)
        j = g[np.argmax(best[g])]
        lines.append(Line(float(g.mean()), int(best_end[j] - best[j] + 1), int(best_end[j]), int(best[j])))
    merged: list[Line] = []
    for ln in lines:
        if merged and ln.pos - merged[-1].pos < P.LINE_MERGE_LINES_PX:
            if ln.length > merged[-1].length:
                merged[-1] = ln
        else:
            merged.append(ln)
    return merged


# ====================================================================== colors
def color_masks(bgr: np.ndarray):
    """Material color masks (OpenCV HSV, H 0 to 179) and the parameters actually used."""
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]

    def hue_in(lo, hi):
        return (H >= lo) & (H <= hi)

    b = P.BRICK
    brick = ((H >= b["h_lo"]) | (H <= b["h_hi"])) & (S >= b["s_min"]) & (V >= b["v_min"])
    w = P.WOOD
    st = P.STONE
    stone = hue_in(st["h_lo"], st["h_hi"]) & (S >= st["s_min"]) & (V >= st["v_min"])
    ir = P.IRON
    iron = (S <= ir["s_max"]) & (V >= ir["v_lo"]) & (V <= ir["v_hi"])

    yellow = hue_in(*P.YELLOW_PAPER_H) & (V >= P.YELLOW_PAPER_V_MIN)
    n_yellow = int(yellow.sum())
    params = {"yellow_pixels": n_yellow, "yellowed_paper": False, "wood_s_min": w["s_min"], "wood_v_min": w["v_min"]}
    if n_yellow > P.YELLOW_PAPER_MIN_PIXELS:
        sat = np.ascontiguousarray(S[yellow])
        thr, _ = cv2.threshold(sat.reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        thr = int(min(max(thr, P.YELLOW_OTSU_CLAMP[0]), P.YELLOW_OTSU_CLAMP[1]))
        wood = hue_in(w["h_lo"], w["h_hi"]) & (S >= thr) & (V >= P.WOOD_YELLOWED_V_MIN)
        params.update(yellowed_paper=True, wood_s_min=thr, wood_v_min=P.WOOD_YELLOWED_V_MIN)
    else:
        wood = hue_in(w["h_lo"], w["h_hi"]) & (S >= w["s_min"]) & (V >= w["v_min"])
    masks = {"brick": brick, "wood": wood, "stone": stone, "iron": iron}
    return masks, V, params


# ====================================================================== block edges
def _nearest(lines: list[Line], target: float, lo: float | None = None, hi: float | None = None):
    best = None
    for ln in lines:
        d = abs(ln.pos - target)
        if lo is not None and not (lo <= ln.pos <= hi):
            continue
        if best is None or d < best[0]:
            best = (d, ln)
    return best


def edges_with_corners(city: C.City, case: dict, shape, v_lines, h_lines):
    """Approximate edges from the block corners, snapped to long lines, with the facing edges (step 2)."""
    s = city.blocks[case["block"]]["streets"]
    ppf = case["px_per_ft"]
    cn = case["block_corners_px"]
    half = {k: city.street_width_ft(case["block"], s[k]) / 2 * ppf for k in ("x0", "x1", "y0", "y1")}
    approx = {
        "x0": (cn["nw"][0] + cn["sw"][0]) / 2 + half["x0"],
        "x1": (cn["ne"][0] + cn["se"][0]) / 2 - half["x1"],
        "y0": (cn["nw"][1] + cn["ne"][1]) / 2 + half["y0"],
        "y1": (cn["sw"][1] + cn["se"][1]) / 2 - half["y1"],
    }
    lo_ft, hi_ft = P.FACING_MIN_FT * ppf, P.FACING_MAX_FT * ppf
    edges, snapped, facing = {}, {}, {}
    for key in ("x0", "x1", "y0", "y1"):
        lines = v_lines if key[0] == "x" else h_lines
        hit = _nearest(lines, approx[key])
        if hit and hit[0] <= P.EDGE_SNAP_PX:
            edges[key], snapped[key] = hit[1].pos, True
        else:
            edges[key], snapped[key] = approx[key], False
        outward = -1 if key in ("x0", "y0") else 1      # x0, y0 are the left and top sides
        t_lo, t_hi = sorted((edges[key] + outward * lo_ft, edges[key] + outward * hi_ft))
        fhit = _nearest(lines, edges[key] + outward * (lo_ft + hi_ft) / 2, t_lo, t_hi)
        # "the nearest long line 35 to 95 ft outward": nearest to the block edge within that range
        cand = [ln for ln in lines if t_lo <= ln.pos <= t_hi]
        if cand:
            facing[key] = min(cand, key=lambda ln: abs(ln.pos - edges[key])).pos
        else:
            facing[key] = None
    return edges, snapped, facing, approx


def _gap_candidates(lines: list[Line], center: float, direction: int, ppf: float, is_empty):
    """From the crop center outward on one side: every gap between two consecutive long lines that, after trimming
    8 px from each line, is at least 38 ft minus 16 px wide and has under 3% Sanborn color and under 12% ink
    (`is_empty(lo, hi)` tests the strip between the trimmed lines). Each candidate is (edge line, facing line, found):
    the line nearer the center is the block edge. With no such gap the only candidate is the outermost long line as
    the block edge with the facing edge unknown."""
    side = sorted((ln for ln in lines if (ln.pos < center if direction < 0 else ln.pos > center)),
                  key=lambda ln: abs(ln.pos - center))
    min_gap = P.STREET_MIN_FT * ppf - P.STREET_MIN_PX_SLACK
    out = []
    for near, far in zip(side, side[1:]):
        lo, hi = sorted((near.pos, far.pos))
        lo, hi = lo + P.STREET_TRIM_PX, hi - P.STREET_TRIM_PX
        if hi - lo >= min_gap and is_empty(int(lo), int(hi)):
            out.append((near, far, True))
    if not out and side:
        out.append((side[-1], None, False))
    return out


def expected_lengths_px(city: C.City, case: dict) -> dict:
    """Block length expected from the OSM crossings (approved deviation 15): the distance between the two crossings
    minus half of each street width, in feet, times px_per_ft. `x` is the length along the east-west direction (the
    block width), `y` along the north-south direction."""
    block = case["block"]
    s = city.blocks[block]["streets"]
    c = city.block_crossings_m(block)
    half = lambda key: city.street_width_ft(block, s[key]) / 2          # noqa: E731
    ft = lambda a, b: ((c[a][0] - c[b][0]) ** 2 + (c[a][1] - c[b][1]) ** 2) ** 0.5 / P.FT_M      # noqa: E731
    ppf = case["px_per_ft"]
    return {"x": (ft("nw", "ne") - half("x0") - half("x1")) * ppf, "y": (ft("nw", "sw") - half("y0") - half("y1")) * ppf}


def _choose_pair(first: list, second: list, expected: float):
    """The pair of gaps (one on each side) whose block length is within 10% of the expected one, the closest to it.
    When no pair is within the tolerance the first gap of each side is used (the rule of the brief) and the result
    says so. Returns (first gap, second gap, chosen length, within tolerance)."""
    best = None
    for f in first:
        for g in second:
            length = g[0].pos - f[0].pos
            if length <= 0:
                continue
            err = abs(length - expected) / expected
            if err <= P.STREET_LENGTH_TOLERANCE and (best is None or err < best[0]):
                best = (err, f, g, length)
    if best:
        return best[1], best[2], best[3], True
    return first[0], second[0], second[0][0].pos - first[0][0].pos, False


def edges_without_corners(city: C.City, case: dict, ink, masks, v_lines):
    """Block edges when the case has no `block_corners_px` (Williams). Vertical streets are tested between 30% and
    70% of the crop height; horizontal streets from the left block edge + 10 px to the right block edge - 10 px,
    with horizontal lines of at least 50% of the traced block width. Among the gaps that pass the color and ink test
    the pair whose block length matches the length expected from the crossings (within 10%) is chosen, not the first
    gap that passes (approved deviation 15). Returns (edges, snapped, facing, approx, h_lines, length_rule)."""
    h, w = ink.shape
    ppf = case["px_per_ft"]
    expected = expected_lengths_px(city, case)
    color_any = np.zeros((h, w), bool)
    for m in masks.values():
        color_any |= m
    ink_b = ink > 0

    def empty_vertical(lo, hi):
        y0, y1 = int(P.STREET_VERT_BAND[0] * h), int(P.STREET_VERT_BAND[1] * h)
        return _quiet(color_any[y0:y1, lo:hi], ink_b[y0:y1, lo:hi])

    cx, cy = w / 2, h / 2
    left = _gap_candidates(v_lines, cx, -1, ppf, empty_vertical)
    right = _gap_candidates(v_lines, cx, +1, ppf, empty_vertical)
    if not left or not right:
        raise RuntimeError("no long vertical line on one side of the crop center")
    lg, rg, x_len, x_ok = _choose_pair(left, right, expected["x"])
    x0, x1 = lg[0].pos, rg[0].pos
    h_lines = long_lines(ink, False, int(P.LINE_HORIZONTAL_MIN_FRAC_TRACED * (x1 - x0)))
    xa, xb = int(x0 + P.STREET_HORIZ_MARGIN_PX), int(x1 - P.STREET_HORIZ_MARGIN_PX)

    def empty_horizontal(lo, hi):
        return _quiet(color_any[lo:hi, xa:xb], ink_b[lo:hi, xa:xb])

    top = _gap_candidates(h_lines, cy, -1, ppf, empty_horizontal)
    bottom = _gap_candidates(h_lines, cy, +1, ppf, empty_horizontal)
    if not top or not bottom:
        raise RuntimeError("no long horizontal line on one side of the crop center")
    tg, bg, y_len, y_ok = _choose_pair(top, bottom, expected["y"])
    edges = {"x0": x0, "x1": x1, "y0": tg[0].pos, "y1": bg[0].pos}
    snapped = {"x0": lg[2], "x1": rg[2], "y0": tg[2], "y1": bg[2]}
    facing = {"x0": lg[1].pos if lg[1] else None, "x1": rg[1].pos if rg[1] else None,
              "y0": tg[1].pos if tg[1] else None, "y1": bg[1].pos if bg[1] else None}
    rule = {"tolerance": P.STREET_LENGTH_TOLERANCE,
            "x": {"expected_px": round(expected["x"], 1), "chosen_px": round(x_len, 1), "within_tolerance": x_ok,
                  "gaps_found": [len(left), len(right)]},
            "y": {"expected_px": round(expected["y"], 1), "chosen_px": round(y_len, 1), "within_tolerance": y_ok,
                  "gaps_found": [len(top), len(bottom)]}}
    return edges, snapped, facing, dict(edges), h_lines, rule


def _quiet(color_region: np.ndarray, ink_region: np.ndarray) -> bool:
    """Under 3% Sanborn color and under 12% ink."""
    if color_region.size == 0:
        return False
    return color_region.mean() < P.STREET_MAX_COLOR_FRAC and ink_region.mean() < P.STREET_MAX_INK_FRAC


# ====================================================================== cells and parts
def _bbox_of(mask: np.ndarray):
    ys, xs = np.nonzero(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def cells(ink: np.ndarray, edges: dict, min_area_px: float):
    """4-connected free regions inside the block of at least 40 ft2, with straight walls sealed."""
    h, w = ink.shape
    k = P.WALL_OPEN_PX
    horiz = cv2.morphologyEx(ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k, 1)))
    vert = cv2.morphologyEx(ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, k)))
    walls = cv2.bitwise_or(horiz, vert)
    c = P.WALL_CLOSE_PX
    walls = cv2.bitwise_or(
        cv2.morphologyEx(walls, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (c, 1))),
        cv2.morphologyEx(walls, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, c))),
    )
    x0, x1, y0, y1 = (int(round(edges[k_])) for k_ in ("x0", "x1", "y0", "y1"))
    inside = np.zeros((h, w), np.uint8)
    cv2.rectangle(inside, (x0, y0), (x1, y1), 255, -1)
    cv2.rectangle(walls, (x0, y0), (x1, y1), 255, P.BLOCK_BORDER_PX)      # the block rectangle as a 5 px border
    free = cv2.bitwise_and(inside, cv2.bitwise_not(walls))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(free, connectivity=4)
    out = []
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= min_area_px:
            out.append((i, stats[i]))
    return labels, out, walls


def _polygon_from_mask(m: np.ndarray, off_x: int, off_y: int):
    contours, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    cnt = max(contours, key=cv2.contourArea)
    ap = cv2.approxPolyDP(cnt, P.PART_APPROX_PX, True).reshape(-1, 2).astype(float)
    if len(ap) < 3:
        return None
    ap[:, 0] += off_x
    ap[:, 1] += off_y
    return ap


def parts(labels, cell_stats, masks, V, ppf: float):
    """Color parts of each cell. Returns (kept parts, dropped parts). Brick parts are judged for crayon later."""
    min_px = P.PART_MIN_FT2 * ppf * ppf
    pad = P.PART_CLOSE_PX
    h, w = labels.shape
    kept, dropped = [], []
    for cell_no, (lab, st) in enumerate(cell_stats, start=1):
        x, y, bw, bh, _ = st
        X0, Y0 = max(0, x - pad), max(0, y - pad)
        X1, Y1 = min(w, x + bw + pad), min(h, y + bh + pad)
        cell_m = (labels[Y0:Y1, X0:X1] == lab)
        for material, full in masks.items():
            m = (full[Y0:Y1, X0:X1] & cell_m).astype(np.uint8) * 255
            if m.sum() == 0:
                continue
            m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((P.PART_CLOSE_PX, P.PART_CLOSE_PX), np.uint8))
            m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((P.PART_OPEN_PX, P.PART_OPEN_PX), np.uint8))
            n, lab2, st2, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
            for j in range(1, n):
                if st2[j, cv2.CC_STAT_AREA] < min_px:
                    continue
                comp = (lab2 == j).astype(np.uint8) * 255
                # fill holes
                cnts, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                filled = np.zeros_like(comp)
                cv2.drawContours(filled, cnts, -1, 255, -1)
                filled = cv2.morphologyEx(filled, cv2.MORPH_CLOSE, np.ones((P.PART_CLOSE_PX, P.PART_CLOSE_PX), np.uint8))
                area = int((filled > 0).sum())
                has_color = int(((filled > 0) & (full[Y0:Y1, X0:X1])).sum())
                if area == 0 or has_color / area < P.PART_MIN_COLOR_FRAC:
                    continue
                filled = cv2.dilate(filled, np.ones((P.PART_DILATE_PX, P.PART_DILATE_PX), np.uint8))
                poly = _polygon_from_mask(filled, X0, Y0)
                if poly is None:
                    continue
                (_, _), (rw, rh), _ = cv2.minAreaRect(poly.astype(np.float32))
                part = {
                    "material": material, "cell": cell_no, "polygon": poly,
                    "area_px": float(cv2.contourArea(poly.astype(np.float32))),
                    "median_v": float(np.median(V[Y0:Y1, X0:X1][(filled > 0) & (full[Y0:Y1, X0:X1])])) if has_color else 0.0,
                }
                if min(rw, rh) < P.STRIP_MAX_WIDTH_FT * ppf:
                    part["reason"] = "strip"
                    dropped.append(part)
                else:
                    kept.append(part)
    return kept, dropped


def drop_crayon(kept, dropped, masks, V, edges):
    """Brick parts whose median brightness is more than 18 below the brick median are crayon marks."""
    x0, x1, y0, y1 = (int(round(edges[k])) for k in ("x0", "x1", "y0", "y1"))
    region = masks["brick"][y0:y1, x0:x1]
    if not region.any():
        return kept, dropped
    brick_median = float(np.median(V[y0:y1, x0:x1][region]))
    out = []
    for p in kept:
        if p["material"] == "brick" and p["median_v"] < brick_median - P.CRAYON_BRIGHTNESS_DROP:
            p["reason"] = "crayon mark"
            dropped.append(p)
        else:
            out.append(p)
    return out, dropped


def number_outlines(block: str, year: int, parts_):
    """Ids <block>-<year>-NN, by rows of 40 px from the top (by centroid), then left to right."""
    def key(p):
        c = p["polygon"].mean(axis=0)
        return (int(c[1] // P.ROW_PX), float(c[0]))
    ordered = sorted(parts_, key=key)
    for i, p in enumerate(ordered, start=1):
        p["id"] = f"{block}-{year}-{i:02d}"
    return ordered


# ====================================================================== one case
def trace_case(city: C.City, case: dict, overlay_dir=None) -> dict:
    img = cv2.imread(str(city.crop_path(case)), cv2.IMREAD_COLOR)
    if img is None:
        raise FileNotFoundError(city.crop_path(case))
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = ink_mask(gray)
    masks, V, cparams = color_masks(img)

    ppf = case["px_per_ft"]
    if "block_corners_px" in case:
        cn = case["block_corners_px"]
        block_w = (cn["ne"][0] + cn["se"][0]) / 2 - (cn["nw"][0] + cn["sw"][0]) / 2
        v_lines = long_lines(ink, True, int(P.LINE_VERTICAL_MIN_FRAC_HEIGHT * h))
        h_lines = long_lines(ink, False, int(P.LINE_HORIZONTAL_MIN_FRAC_BLOCK * block_w))
        edges, snapped, facing, approx = edges_with_corners(city, case, (h, w), v_lines, h_lines)
    else:
        v_lines = long_lines(ink, True, int(P.LINE_VERTICAL_MIN_FRAC_HEIGHT * h))
        edges, snapped, facing, approx, h_lines, length_rule = edges_without_corners(city, case, ink, masks, v_lines)

    labels, cell_list, _walls = cells(ink, edges, P.CELL_MIN_FT2 * ppf * ppf)
    kept, dropped = parts(labels, cell_list, masks, V, ppf)
    kept, dropped = drop_crayon(kept, dropped, masks, V, edges)
    kept = number_outlines(case["block"], case["year"], kept)

    def pj(p, with_id=True):
        d = {"material": p["material"], "cell": p["cell"], "area_px": round(p["area_px"], 1),
             "polygon": [[round(float(x), 1), round(float(y), 1)] for x, y in p["polygon"]]}
        if with_id:
            d = {"id": p["id"], **d}
        else:
            d["reason"] = p["reason"]
        return d

    result = {
        "case": city.case_key(case), "crop_size": [w, h], "px_per_ft": ppf,
        "params": {"ink": {"gray_dark": P.INK_GRAY_DARK, "gray_medium": P.INK_GRAY_MEDIUM,
                           "local_window": P.INK_LOCAL_MEAN_WINDOW, "local_delta": P.INK_LOCAL_MEAN_DELTA,
                           "dilate": P.INK_DILATE}, "color": cparams},
        "lines": {"vertical": [ln.as_json() for ln in v_lines], "horizontal": [ln.as_json() for ln in h_lines]},
        "edges": {k: round(float(v), 1) for k, v in edges.items()},
        "approx_edges": {k: round(float(v), 1) for k, v in approx.items()},
        "snapped": snapped,
        "facing": {k: (None if v is None else round(float(v), 1)) for k, v in facing.items()},
        **({"length_rule": length_rule} if "block_corners_px" not in case else {}),
        "cells": len(cell_list),
        "outlines": [pj(p) for p in kept],
        "dropped": [pj(p, with_id=False) for p in sorted(dropped, key=lambda q: (q["reason"], q["cell"]))],
    }
    if overlay_dir is not None:
        draw_overlay(img, result, overlay_dir / f'{result["case"]}.jpg')
    return result


COLORS_BGR = {"brick": (60, 60, 230), "wood": (0, 170, 230), "stone": (230, 120, 30), "iron": (120, 120, 120)}


def draw_overlay(img, result, path):
    """A small review picture: outlines by material, dropped parts in magenta, edges in green."""
    vis = img.copy()
    for o in result["outlines"]:
        pts = np.array(o["polygon"], np.int32)
        cv2.polylines(vis, [pts], True, COLORS_BGR[o["material"]], 4)
        c = pts.mean(axis=0).astype(int)
        cv2.putText(vis, o["id"].split("-")[-1], tuple(c), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (255, 0, 255), 3)
    for d in result["dropped"]:
        cv2.polylines(vis, [np.array(d["polygon"], np.int32)], True, (255, 0, 255), 3)
    e = result["edges"]
    cv2.rectangle(vis, (int(e["x0"]), int(e["y0"])), (int(e["x1"]), int(e["y1"])), (0, 200, 0), 5)
    f = result["facing"]
    for k, v in f.items():
        if v is None:
            continue
        if k[0] == "x":
            cv2.line(vis, (int(v), int(e["y0"])), (int(v), int(e["y1"])), (0, 200, 200), 3)
        else:
            cv2.line(vis, (int(e["x0"]), int(v)), (int(e["x1"]), int(v)), (0, 200, 200), 3)
    scale = 1600 / max(vis.shape[:2])
    vis = cv2.resize(vis, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(path), vis, [cv2.IMWRITE_JPEG_QUALITY, 82])


def _trace_worker(city_id: str, key: str, overlay: bool) -> str:
    city = C.City(city_id)
    case = city.case(key)
    overlay_dir = (C.root() / ".tmp" / "overlays" / city_id) if overlay else None
    res = trace_case(city, case, overlay_dir)
    C.write_json(C.work_dir(city_id, "trace") / f'{res["case"]}.json', res)
    return (f'{len(res["outlines"])} outlines, {len(res["dropped"])} dropped, {res["cells"]} cells, '
            f'snapped {sum(res["snapped"].values())}/4')


def main(argv=None) -> int:
    ap = C.tool_parser("trace", "Trace the outlines of each crop (step 2).")
    ap.add_argument("--overlay", action="store_true", help="also write review overlays to .tmp/overlays/")
    ap.add_argument("--jobs", type=int, default=1, help="trace this many cases in parallel")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cases = C.selected_cases(city, args)
    return C.run_cases_parallel("trace", city, cases, _trace_worker, args.jobs, args.overlay)


if __name__ == "__main__":
    raise SystemExit(main())
