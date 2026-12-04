"""Step 9: coverage (BRIEF.md section 4, step 9) -> data/<city>/coverage.json

    python -m pipeline.coverage --city new-orleans

Every sheet of oim-sheets.jsonl with a mask, an IIIF link and at least 3 control points, leaving out index plans
(mask area above 200,000 m2), with its outline simplified at 3 m. New Orleans has 1,711 located sheets, Williams 31.
"""
from __future__ import annotations

import collections

from shapely.geometry import Polygon

from .common import city as C
from .common import geo

INDEX_PLAN_AREA_M2 = 200_000        # BRIEF.md step 9
SIMPLIFY_M = 3
MIN_CONTROL_POINTS = 3
LOC_URL = "https://www.loc.gov/item/{volume}/"
OIM_URL = "https://oldinsurancemaps.net/map/{volume}"      # approved deviation 5


def read_lines(city: C.City) -> list[dict]:
    import json
    path = city.assets / "oim-sheets.jsonl"
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def mask_ring(mask) -> list:
    """The mask is a ring of [lon, lat] points, or a list holding one ring."""
    return mask[0] if mask and isinstance(mask[0][0], list) else mask


def build(city: C.City) -> dict:
    sheets, left_out = [], collections.Counter()
    for line in read_lines(city):
        ring = mask_ring(line["mask"]) if line.get("mask") else None
        if not ring:
            left_out["no mask"] += 1
            continue
        if not line.get("iiif"):
            left_out["no IIIF link"] += 1
            continue
        if len(line.get("control_points") or []) < MIN_CONTROL_POINTS:
            left_out["fewer than 3 control points"] += 1
            continue
        pts_m = [geo.lonlat_to_m(lon, lat, city.origin) for lon, lat in ring]
        poly = geo.poly(pts_m)
        if poly.area > INDEX_PLAN_AREA_M2:
            left_out["index plan"] += 1
            continue
        simple = poly.simplify(SIMPLIFY_M)
        if simple.is_empty or simple.geom_type != "Polygon":
            simple = poly
        outline = [[round(lon, 6), round(lat, 6)] for lon, lat in
                   (geo.m_to_lonlat(x, y, city.origin) for x, y in list(simple.exterior.coords)[:-1])]
        sheets.append({
            "year": line["year"], "title": line["title"], "volume": line["volume"], "page": line["page"],
            "iiif": line["iiif"], "loc_url": LOC_URL.format(volume=line["volume"]),
            "oim_url": OIM_URL.format(volume=line["volume"]), "outline": outline,
        })
    sheets.sort(key=lambda s: (s["year"], s["volume"], str(s["page"]), s["title"]))
    per_year = collections.Counter(s["year"] for s in sheets)
    return {"city": city.id, "years_located": sorted(per_year), "sheets_per_year": {str(y): per_year[y] for y in sorted(per_year)},
            "sheets": sheets, "left_out": dict(left_out)}


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.coverage")
    ap.add_argument("--city", required=True)
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cov = build(city)
    C.write_json(city.data / "coverage.json", cov, compact=True)
    print(f"coverage {city.id}: {len(cov['sheets'])} located sheets, years {cov['years_located']}, "
          f"left out {cov['left_out']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
