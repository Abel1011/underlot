"""Step 1: blocks (BRIEF.md section 4, step 1).

    python -m pipeline.blocks generate --city new-orleans     # corridor rule, compared with city.json
    python -m pipeline.blocks check    --city new-orleans     # trapezoid flag of every block (5 degree rule)

`polygon_from_edges` gives the rectangle of the block edges traced on the crop, carried to meters by the
georeference. The real polygon of trapezoid blocks (inset crossings) belongs to spec 03.
"""
from __future__ import annotations

import math
import re
import sys

from . import params as P
from .common import city as C
from .common import geo


# ---------------------------------------------------------------- names
short_name = C.short_name          # Saint -> St, North -> N, Avenue -> Ave, Street -> St, Place -> Pl


# ---------------------------------------------------------------- corridor generator
def generate(city: C.City) -> dict:
    """Blocks of a corridor: consecutive cross streets that cross both the main street and the side street,
    when their distance along the main street is `max_block_m` or less. Returns id -> block dict."""
    cor = city.cfg.get("corridor")
    if not cor:
        raise SystemExit(f"{city.id} has no corridor in city.json")
    main = short_name(cor["main_street"])
    cross_all = cor["cross_streets"]
    crossings = city.osm["crossings"]
    out = {}
    for side, side_full in cor["sides"].items():
        side_s = short_name(side_full)
        usable = [(i + 1, short_name(c)) for i, c in enumerate(cross_all)
                  if f"{short_name(c)} x {main}" in crossings and f"{short_name(c)} x {side_s}" in crossings]
        for (n1, c1), (_n2, c2) in zip(usable, usable[1:]):
            a = geo.lonlat_to_m(*crossings[f"{c1} x {main}"], city.origin)
            b = geo.lonlat_to_m(*crossings[f"{c2} x {main}"], city.origin)
            length = math.dist(a, b)
            if length > cor["max_block_m"]:
                continue
            top, bottom = (side_s, main) if side == "n" else (main, side_s)
            out[f"c{n1:02d}{side}"] = {"streets": {"x0": c1, "x1": c2, "y0": top, "y1": bottom},
                                       "length_m": round(length, 1)}
    return out


def compare_generated(city: C.City):
    gen = generate(city)
    mine = {k: v for k, v in city.blocks.items() if re.fullmatch(r"c\d\d[ns]", k)}
    missing = [k for k in mine if k not in gen]
    different = [k for k in mine if k in gen and gen[k]["streets"] != mine[k]["streets"]]
    extra = sorted(k for k in gen if k not in mine)
    return gen, missing, different, extra


# ---------------------------------------------------------------- trapezoid flag
def corner_angles(city: C.City, block_id: str):
    """Interior angles (degrees) at the four corners, from the crossings in osm.json."""
    c = city.block_crossings_m(block_id)
    ring = [c["nw"], c["ne"], c["se"], c["sw"]]
    angles = []
    for i in range(4):
        p, q, r = ring[i - 1], ring[i], ring[(i + 1) % 4]
        v1 = (p[0] - q[0], p[1] - q[1])
        v2 = (r[0] - q[0], r[1] - q[1])
        cosang = (v1[0] * v2[0] + v1[1] * v2[1]) / (math.hypot(*v1) * math.hypot(*v2))
        angles.append(math.degrees(math.acos(max(-1, min(1, cosang)))))
    return angles


def is_trapezoid(city: C.City, block_id: str) -> bool:
    return any(abs(a - 90) > P.TRAPEZOID_DEVIATION_DEG for a in corner_angles(city, block_id))


# ---------------------------------------------------------------- real polygon of a trapezoid block
def real_polygon(city: C.City, block_id: str) -> list[list[float]]:
    """The 4 crossings of the block's streets in osm.json, each side moved inward by half that street's width
    (the block's `street_width_overrides_ft`, else `street_widths_ft`, else 50 ft); each corner is the
    intersection of two neighboring moved sides. Local meters."""
    s = city.blocks[block_id]["streets"]
    c = city.block_crossings_m(block_id)
    ring = [c["nw"], c["ne"], c["se"], c["sw"]]
    half = lambda key: city.street_width_ft(block_id, s[key]) * P.FT_M / 2          # noqa: E731
    dists = [half("y0"), half("x1"), half("y1"), half("x0")]                         # top, right, bottom, left
    return [[round(x, 2), round(y, 2)] for x, y in geo.inset_polygon(ring, dists)]


def is_declared_trapezoid(city: C.City, block_id: str) -> bool:
    """`trapezoid` in city.json is the authority (approved deviation 13)."""
    return bool(city.blocks[block_id].get("trapezoid"))


# ---------------------------------------------------------------- polygon of a rectangular block
def polygon_from_edges(edges: dict, M) -> list[list[float]]:
    """The rectangle of the traced block edges (crop px) carried to meters by the georeference M."""
    x0, x1, y0, y1 = edges["x0"], edges["x1"], edges["y0"], edges["y1"]
    ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return [[round(float(x), 2), round(float(y), 2)] for x, y in geo.apply(M, ring)]


# ---------------------------------------------------------------- command line
def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.blocks")
    ap.add_argument("action", choices=["generate", "check", "inspect"])
    ap.add_argument("--city", required=True)
    ap.add_argument("--block", help="inspect: the block to show")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    if args.action == "inspect":
        import json
        bid = args.block
        s = city.blocks[bid]["streets"]
        crossings = city.block_crossings_m(bid)           # fills city.refined_crossings
        poly = real_polygon(city, bid)
        print(json.dumps({
            "block": bid, "streets": s,
            "widths_ft": {k: city.street_width_ft(bid, name) for k, name in s.items()},
            "median_avenues": sorted(name for name in s.values() if name in city.median_avenues),
            "crossings_m": {k: [round(v, 2) for v in xy] for k, xy in crossings.items()},
            "refined_crossings": city.refined_crossings, "polygon_m": poly,
            "area_m2": round(geo.poly(poly).area, 1), "declared_trapezoid": is_declared_trapezoid(city, bid)}, ensure_ascii=False))
        return 0
    if args.action == "generate":
        gen, missing, different, extra = compare_generated(city)
        print(f"blocks generate {city.id}: {len(gen)} generated, {len(city.blocks)} in city.json")
        print(f"  c blocks of city.json not generated: {missing or 'none'}")
        print(f"  c blocks with other streets: {different or 'none'}")
        print(f"  generated but not in city.json: {extra or 'none'}")
        return 1 if (missing or different) else 0
    # `city.json` states which blocks are trapezoids and is the authority. The 5 degree rule of the brief is
    # computed two ways for information: on the crossings of osm.json and on the corners traced on the crops.
    print("blocks check: the flag declared in city.json is the authority; the computed flags are informational")
    for bid in city.blocks:
        declared = bool(city.blocks[bid].get("trapezoid"))
        osm_flag = is_trapezoid(city, bid)
        crop_dev = max((max(abs(a - 90) for a in _crop_angles(c["block_corners_px"]))
                        for c in city.cases if c["block"] == bid and "block_corners_px" in c), default=None)
        crop_flag = crop_dev is not None and crop_dev > P.TRAPEZOID_DEVIATION_DEG
        note = "" if osm_flag == crop_flag == declared else "  <-- computed flags differ from city.json"
        dev = "n/a" if crop_dev is None else f"{crop_dev:.1f}"
        print(f"blocks check {city.id} {bid}: declared={declared} osm_rule={osm_flag} crop_rule={crop_flag} "
              f"(max crop deviation {dev} deg){note}")
    return 0


def _crop_angles(cn: dict):
    ring = [cn["nw"], cn["ne"], cn["se"], cn["sw"]]
    out = []
    for i in range(4):
        p, q, r = ring[i - 1], ring[i], ring[(i + 1) % 4]
        v1 = (p[0] - q[0], p[1] - q[1])
        v2 = (r[0] - q[0], r[1] - q[1])
        cosang = (v1[0] * v2[0] + v1[1] * v2[1]) / (math.hypot(*v1) * math.hypot(*v2))
        out.append(math.degrees(math.acos(max(-1, min(1, cosang)))))
    return out


if __name__ == "__main__":
    sys.exit(main())
