"""Step 7: assembly (BRIEF.md section 4, step 7) and the data contract of section 5.

    python -m pipeline.assemble --city new-orleans [--only c11s,c14n] [--variant published|compare] [--reviewer "Claude Opus"]

Combines, per block and year, the traced outlines, the imported readings (with corrections), the street
widths and the georeference into buildings, risks and precision figures, then adds each building's history
and today's OSM footprint. Writes data/<city>/lots.json (published) or work/compare/lots.json (compare).
"""
from __future__ import annotations

import re
import statistics
from collections import OrderedDict

import numpy as np
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from . import params as P
from . import blocks as B
from . import review as R
from .common import city as C
from .common import geo
from .common.key import describe_risk

NO_OUTLINE_SUFFIX = " (no color outline: open area)"
SHEET_IMAGE = "sheets/{key}_3d.jpg"       # the 3D viewer's version of the crop, 1,600 px on the long side (step 8)


# ====================================================================== helpers
def _r2(v):
    return round(float(v), 2)


def cut_label(label: str) -> str:
    """The risk reading's label cut before its first ' (' when it has one."""
    i = label.find(" (")
    return label[:i] if i >= 0 else label


_HOUSE = re.compile(r"\b(\d{3,5})(?:-\d{1,5})?\b")
_WRITTEN = (("br", "brick"), ("conc", "stone"), ("c.b", "stone"), ("cb", "stone"), ("fr", "wood"), ("ir", "iron"))
_ALLOWS = {"brick": {"brick"}, "stone": {"stone"}, "iron": {"iron", "wood"}, "wood": {"wood"}}


def written_material(material_label: str | None):
    t = (material_label or "").strip().lower()
    for prefix, mat in _WRITTEN:
        if t.startswith(prefix):
            return mat
    return None


def house_number(reading: dict):
    """The first house number of a reading (from its address, else its label), or None."""
    addr = reading.get("address") or ""
    m = re.match(r"\s*(\d{2,5})\b", addr)
    if m:
        return int(m.group(1))
    m = _HOUSE.search(reading.get("label") or "")
    return int(m.group(1)) if m else None


ORPHAN_SUFFIX = " (outside the block polygon, and no neighbor block claims it)"


def block_polygon_of(city: C.City, variant: str, block: str, year: int):
    """The block polygon of a case in meters: the real polygon of a trapezoid block, else the traced rectangle.
    None when the case has not been traced and georeferenced."""
    if not city.select(block=block, year=year):
        return None
    if B.is_declared_trapezoid(city, block):
        return geo.poly(B.real_polygon(city, block))
    key = f"{block}_{year}"
    t = C.work_dir(city.id, "trace") / f"{key}.json"
    g = C.variant_dir(city.id, variant, "georef") / f"{key}.json"
    if not (t.exists() and g.exists()):
        return None
    return geo.poly(B.polygon_from_edges(C.read_json(t)["edges"], np.array(C.read_json(g)["matrix"])))


def claimed_by_another_block(city: C.City, variant: str, block: str, year: int, xy) -> bool:
    """True when the polygon of another block of the same year lies within the neighbor margin of the point
    (approved deviation 18: a risk in the margin that nobody claims is kept as a risk point, not dropped)."""
    pt = Point(*xy)
    for other in city.blocks:
        if other == block:
            continue
        poly = block_polygon_of(city, variant, other, year)
        if poly is not None and poly.distance(pt) <= P.NEIGHBOR_MARGIN_M:
            return True
    return False


def osm_polygons(city: C.City):
    polys = []
    for b in city.osm["buildings"]:
        pts = [geo.lonlat_to_m(lon, lat, city.origin) for lon, lat in b["outline_lonlat"]]
        if len(pts) >= 4:
            p = geo.poly(pts)
            if not p.is_empty and p.area > 0:
                polys.append((b, p))
    tree = STRtree([p for _, p in polys])
    return polys, tree


# ====================================================================== one case
def assemble_case(city: C.City, case: dict, variant: str, corrections: dict, reviewer: str, osm) -> dict:
    key = city.case_key(case)
    block = case["block"]
    year = case["year"]
    trace = C.read_json(C.work_dir(city.id, "trace") / f"{key}.json")
    imported = C.read_json(C.variant_dir(city.id, variant, "imported") / f"{key}.json")
    georef = C.read_json(C.variant_dir(city.id, variant, "georef") / f"{key}.json")
    widths = C.read_json(C.variant_dir(city.id, variant, "widths") / f"{key}.json")
    M = np.array(georef["matrix"])
    m_per_px = geo.scale_of(M)
    reader = imported.get("reader")
    osm_polys, osm_tree = osm

    trapezoid = B.is_declared_trapezoid(city, block)
    block_m = B.real_polygon(city, block) if trapezoid else B.polygon_from_edges(trace["edges"], M)
    block_poly = geo.poly(block_m)
    w_px, h_px = trace["crop_size"]
    corners_m = [[_r2(x), _r2(y)] for x, y in geo.apply(M, [(0, 0), (w_px, 0), (w_px, h_px), (0, h_px)])]

    # ---- outlines: carry to meters, discard with a reason
    outlines, discarded = [], []
    for o in trace["outlines"]:
        px = geo.poly(o["polygon"])
        m = geo.poly(geo.apply(M, o["polygon"]))
        # simplified at 1.5 px before use (BRIEF.md step 2)
        px = px.simplify(P.OUTLINE_SIMPLIFY_PX)
        m = geo.poly(geo.apply(M, list(px.exterior.coords)[:-1])) if not px.is_empty else m
        if m.is_empty or m.area == 0:
            discarded.append({"id": o["id"], "reason": "empty after simplification"})
            continue
        item = {"id": o["id"], "material": o["material"], "px": px, "m": m, "area": m.area}
        if trapezoid and block_poly.distance(m.centroid) > P.NEIGHBOR_MARGIN_M:
            discarded.append({"id": o["id"], "reason": "neighbor margin (its center is more than 2 m outside the real block polygon)",
                              "area_m2": _r2(m.area)})
        elif m.area > P.OUTLINE_MAX_BLOCK_FRAC * block_poly.area:
            discarded.append({"id": o["id"], "reason": "covers more than 25% of the block area (the block itself or a yard)",
                              "area_m2": _r2(m.area)})
        elif m.area >= P.OUTLINE_SOLIDITY_MIN_AREA_M2 and geo.solidity(m) < P.OUTLINE_MIN_SOLIDITY:
            discarded.append({"id": o["id"], "reason": "solidity below 0.5 (a strip, a frame or a yard)",
                              "area_m2": _r2(m.area), "solidity": round(geo.solidity(m), 2)})
        else:
            outlines.append(item)

    # ---- readings: usable ones, with the corrections applied
    usable = [r for r in imported["readings"] if "discarded" not in r and "skipped" not in r]
    usable = R.apply_changes(usable, key, corrections)
    owned = {o["id"]: [] for o in outlines}
    unowned = []
    owners = []              # which outline owns each usable reading (used by the reader-agreement check)
    neighbor = []            # trapezoid blocks: readings more than 2 m outside the real polygon belong to the neighbor
    orphans = []             # ... except a risk that no other block claims: it stays here as a risk point
    for r in usable:
        if trapezoid:
            X, Y = geo.apply(M, [r["point_px"]])[0]
            if block_poly.distance(Point(X, Y)) > P.NEIGHBOR_MARGIN_M:
                if r.get("risk") and not claimed_by_another_block(city, variant, block, year, (X, Y)):
                    orphans.append(r)
                    owners.append({"index": r["index"], "outline": None, "neighbor": False, "label": r.get("label"),
                                   "use": r.get("use"), "risk": r.get("risk")})
                    continue
                neighbor.append(r)
                owners.append({"index": r["index"], "outline": None, "neighbor": True, "label": r.get("label"),
                               "use": r.get("use"), "risk": r.get("risk")})
                continue
        pt = Point(*r["point_px"])
        inside = [o for o in outlines if o["px"].buffer(1e-6).contains(pt)]
        near = [(o["px"].distance(pt), o) for o in outlines if o["area"] >= P.LABEL_NEAR_MIN_AREA_M2]
        near = [t for t in near if t[0] <= P.LABEL_NEAR_PX]
        if inside:
            oid = min(inside, key=lambda o: o["px"].area)["id"]
        elif near:
            oid = min(near, key=lambda t: t[0])[1]["id"]
        else:
            oid = None
        if oid:
            owned[oid].append(r)
        else:
            unowned.append(r)
        owners.append({"index": r["index"], "outline": oid, "label": r.get("label"), "use": r.get("use"),
                       "risk": r.get("risk")})

    # ---- buildings
    buildings, risk_points = [], []
    sheet_n = case["sheet_number"]
    covered = lambda: R.reviewed_by(key, reader, corrections, reviewer)         # noqa: E731
    extra_risks = []        # a second risk reading on an outline that already carries a risk
    extra_readings = []     # the same readings, to become risk points (a building holds one risk)
    doubt_color = 0
    written_total = 0
    for o in sorted(outlines, key=lambda x: x["id"]):
        rs = owned[o["id"]]
        reasons = []
        uses = list(OrderedDict.fromkeys(r["use"] for r in rs if r.get("use")))
        labels = [r["label"] for r in rs if r.get("label")]
        addresses = [r["address"] for r in rs if r.get("address")]
        floors_w = [r["floors"] for r in rs if isinstance(r.get("floors"), (int, float))]
        heights = [r["height_ft"] for r in rs if isinstance(r.get("height_ft"), (int, float))]
        roofs = [r["roof"] for r in rs if r.get("roof")]
        if floors_w:
            floors, fsrc = int(max(floors_w)), "number of floors on the sheet"
        elif heights:
            floors = max(1, int(max(heights) / P.FLOOR_HEIGHT_FT + 0.5))
            fsrc = f"derived from the labeled height ({int(max(heights))}')"
        else:
            floors, fsrc = 1, "assumed (no number on the sheet)"
        nums = {n for n in (house_number(r) for r in rs) if n is not None}
        if len(nums) >= 2:
            reasons.append(f"the tracing merged several separately labeled buildings (house numbers {', '.join(map(str, sorted(nums)))})")
        if any(r.get("sure") is False for r in rs):
            reasons.append("the reader marked its reading unsure")
        for r in rs:
            wm = written_material(r.get("material_label"))
            if wm:
                written_total += 1
                if o["material"] not in _ALLOWS[wm]:
                    doubt_color += 1
                    reasons.append(f"the traced color ({o['material']}) disagrees with the written material ({r['material_label']})")
                    break
        b = {
            "id": o["id"], "block": block, "year": year, "sheet": case["title"], "reader": reader,
            "material": o["material"], "area_m2": _r2(o["area"]),
            "use": " + ".join(uses) if uses else "Unlabeled", "label": " | ".join(labels),
            "address": addresses[0] if addresses else "", "floors": floors, "floors_source": fsrc,
            "height_ft": max(heights) if heights else None, "roof": roofs[0] if roofs else None,
            "status": "in doubt" if reasons else "consistent", "doubt_reasons": reasons,
            "outline_m": geo.ring(o["m"]), "history": [], "today": None, "iou_osm": 0.0, "osm_id": None, "risk": None,
        }
        # today: the OSM footprint covering at least 30% of the old building; best IoU with any footprint
        best_iou, best_cover = 0.0, (0.0, None)
        for idx in osm_tree.query(o["m"]):
            ob, op = osm_polys[idx]
            inter = o["m"].intersection(op).area
            if inter <= 0:
                continue
            best_iou = max(best_iou, inter / (o["m"].area + op.area - inter))
            cover = inter / o["m"].area
            if cover > best_cover[0]:
                best_cover = (cover, ob)
        b["iou_osm"] = round(best_iou, 3)
        if best_cover[1] is not None and best_cover[0] >= P.TODAY_MIN_COVER:
            b["today"] = {"osm_id": best_cover[1]["osm_id"], "name": best_cover[1].get("name") or ""}
            b["osm_id"] = best_cover[1]["osm_id"]
        risky = [r for r in rs if r.get("risk")]
        if risky:
            r = risky[0]
            lab = cut_label(r["label"])
            name, detail = describe_risk(r["risk"], lab, b["use"])
            addr = r.get("address") or b["address"]
            b["risk"] = {
                "type": r["risk"], "name": name, "detail": detail, "label": lab,
                "evidence": f"Sheet {sheet_n} of {year}: label «{lab}»" + (f" at {addr}" if addr else ""),
                "source": case["loc_url"], "crop": f'crops/{o["id"]}.jpg', "read_by": reader, "reviewed_by": covered(),
            }
            for x in risky[1:]:
                extra_risks.append({"id": o["id"], "label": x["label"]})
                extra_readings.append((x, o["id"]))
        buildings.append(b)

    # ---- risks without an outline: risk points
    pt_no = 0
    point_sources = [(r, reader, "reading", NO_OUTLINE_SUFFIX) for r in unowned if r.get("risk")]
    point_sources += [(r, reader, "reading", ORPHAN_SUFFIX) for r in orphans]
    point_sources += [(x, reader, "reading", f" (shares the outline of {bid} with another risk use)") for x, bid in extra_readings]
    for pt in R.case_risk_points(key, corrections):
        point_sources.append(({"label": pt["label"], "use": pt["use"], "risk": pt["risk"], "point_px": pt["point_px"],
                               "address": ""}, pt.get("reader") or reader, "correction", NO_OUTLINE_SUFFIX))
    for r, read_by, origin, suffix in sorted(point_sources, key=lambda t: (t[0]["point_px"][1], t[0]["point_px"][0])):
        pt_no += 1
        pid = f"{block}-{year}-pt{pt_no:02d}"
        use = f'{r.get("use", "")}{suffix}'
        name, detail = describe_risk(r["risk"], r["label"], use)
        px, py = r["point_px"]
        mx, my = geo.apply(M, [(px, py)])[0]
        rv = R.reviewed_by(key, read_by, corrections, reviewer)
        risk_points.append({
            "id": pid, "block": block, "year": year, "label": r["label"], "use": use, "read_by": read_by,
            "point_m": [_r2(mx), _r2(my)],
            "risk": {"type": r["risk"], "name": name, "detail": detail, "label": r["label"],
                     "evidence": f"Sheet {sheet_n} of {year}: label «{r['label']}»" + (f" at {r['address']}" if r.get("address") else ""),
                     "source": case["loc_url"], "crop": f"crops/{pid}.jpg", "read_by": read_by, "reviewed_by": rv},
            "_point_px": [px, py],
        })

    # ---- precision of the sheet
    in_doubt = sum(1 for b in buildings if b["status"] == "in doubt")
    with_outline = sum(len(v) for v in owned.values())
    osm_fig = osm_agreement(osm, block_poly, [o["m"] for o in outlines])
    sides = {k: {kk: v[kk] for kk in ("street", "measured_ft", "labeled_ft", "delta_pct", "status")}
             for k, v in widths["sides"].items()}
    precision = {
        "location_error_m": georef["rmse_m"], "georeference": georef["kind"], "scale_ratio": georef["scale"]["ratio"],
        "street_widths": sides,
        "color_vs_material": {"written": written_total, "disagree": doubt_color},
        "neighbor_readings": {"count": len(neighbor),
                              "risks": [{"label": r["label"], "risk": r["risk"], "point_px": r["point_px"]} for r in neighbor if r.get("risk")],
                              "unclaimed_risks_kept_as_points": [{"label": r["label"], "risk": r["risk"], "point_px": r["point_px"]} for r in orphans]},
        "readings": {"used": len(usable) - len(neighbor), "with_outline": with_outline, "without_outline": len(unowned) + len(orphans),
                     "discarded": sum(1 for r in imported["readings"] if "discarded" in r),
                     "skipped": sum(1 for r in imported["readings"] if "skipped" in r)},
        "outlines": {"traced": len(trace["outlines"]), "kept": len(outlines), "in_doubt": in_doubt,
                     "dropped_parts": len(trace["dropped"])},
        "discarded_outlines": discarded,
        "risks_sharing_an_outline": extra_risks,
        "osm": osm_fig,
    }
    sheet = {
        "block": block, "year": year, "title": case["title"], "sheet_number": sheet_n, "loc_url": case["loc_url"],
        "iiif": case["iiif"], "image": SHEET_IMAGE.format(key=key), "image_web": f"sheets/{key}_web.jpg",
        "image_lines": f"sheets/{key}_lines.png", "crop_to_sheet": case["crop_to_sheet"], "crop_size": [w_px, h_px],
        "corners_m": corners_m, "block_m": block_m,
    }
    return {"key": key, "sheet": sheet, "buildings": buildings, "risk_points": risk_points, "precision": precision,
            "readings_mapped": imported["mapped"], "owners": owners}


def osm_agreement(osm, block_poly: Polygon, parts: list[Polygon]) -> dict:
    """Agreement of the outlines with OpenStreetMap (BRIEF.md step 7, precision per sheet)."""
    polys, tree = osm
    foot = []
    for idx in tree.query(block_poly):
        ob, op = polys[idx]
        if block_poly.contains(op.representative_point()):
            foot.append(op)
    ious = []
    for f in foot:
        inside = [p for p in parts if p.area > 0 and p.intersection(f).area >= P.OSM_PART_MIN_INSIDE * p.area]
        if inside:
            ious.append(geo.iou(unary_union(inside), f))
    ious.sort()
    block_iou = geo.iou(unary_union(parts), unary_union([f.intersection(block_poly) for f in foot])) if parts and foot else 0.0
    return {
        "footprints_in_block": len(foot), "footprints_matched": len(ious),
        "median_iou": round(statistics.median(ious), 3) if ious else None,
        "footprints_iou_0_5": sum(1 for v in ious if v >= P.IOU_LEVELS[0]),
        "footprints_iou_0_7": sum(1 for v in ious if v >= P.IOU_LEVELS[1]),
        "block_iou": round(block_iou, 3),
    }


# ====================================================================== history (needs every year of a block)
def add_history(items: list[dict], city_years: list[int]):
    """For each building and each year of the block: the buildings overlapping it by 15% or more, else the
    nearest one within 12 m (next door, with its distance)."""
    by_year = {}
    for it in items:
        by_year[it["sheet"]["year"]] = it
    polys = {}
    for yr, it in by_year.items():
        for b in it["buildings"]:
            polys[b["id"]] = geo.poly(b["outline_m"])
    brief = lambda b: {"id": b["id"], "use": b["use"], "material": b["material"], "floors": b["floors"],  # noqa: E731
                       "risk": b["risk"]["name"] if b["risk"] else None}
    for yr, it in by_year.items():
        for b in it["buildings"]:
            me = polys[b["id"]]
            history = []
            for y2 in city_years:
                if y2 not in by_year:
                    history.append({"year": y2, "sheet": False, "buildings": []})
                    continue
                if y2 == yr:
                    history.append({"year": y2, "sheet": True, "buildings": [{**brief(b), "next_door": False, "distance_m": 0.0}]})
                    continue
                others = by_year[y2]["buildings"]
                hits = []
                for o in others:
                    op = polys[o["id"]]
                    inter = me.intersection(op).area
                    if me.area > 0 and inter / me.area >= P.HISTORY_OVERLAP_FRAC:
                        hits.append({**brief(o), "next_door": False, "distance_m": 0.0})
                if not hits and others:
                    d, near = min(((me.distance(polys[o["id"]]), o) for o in others), key=lambda t: t[0])
                    if d <= P.HISTORY_NEARBY_M:
                        hits.append({**brief(near), "next_door": True, "distance_m": _r2(d)})
                history.append({"year": y2, "sheet": True, "buildings": hits})
            b["history"] = history


# ====================================================================== the city file
def build(city: C.City, blocks: list[str], variant: str, reviewer: str) -> dict:
    corrections = R.load_corrections(city, variant)
    osm = osm_polygons(city)
    years = city.cfg["years"]
    out_sheets, out_buildings, out_points, out_precision = OrderedDict(), [], [], OrderedDict()
    mapped, owners = [], {}
    for bid in blocks:
        items = [assemble_case(city, case, variant, corrections, reviewer, osm)
                 for case in sorted(city.select(block=bid), key=lambda c: c["year"])]
        add_history(items, years)
        for it in items:
            out_sheets[it["key"]] = it["sheet"]
            out_precision[it["key"]] = it["precision"]
            out_buildings.extend(it["buildings"])
            out_points.extend(it["risk_points"])
            mapped.extend({"case": it["key"], **m} for m in it["readings_mapped"])
            owners[it["key"]] = it["owners"]
    out_osm = [{"osm_id": b["osm_id"], "name": b.get("name") or "", "type": b.get("type"), "levels": b.get("levels"),
                "outline_m": [[_r2(x), _r2(y)] for x, y in (geo.lonlat_to_m(lon, lat, city.origin) for lon, lat in b["outline_lonlat"])]}
               for b in city.osm["buildings"]]
    out_streets = [{"name": s["name"], "line_m": [[_r2(x), _r2(y)] for x, y in (geo.lonlat_to_m(lon, lat, city.origin) for lon, lat in s["line_lonlat"])]}
                   for s in city.osm["streets"]]
    return {
        "city": city.id, "name": city.cfg["name"], "description": city.cfg["description"],
        "local_origin": {"lon": city.origin[0], "lat": city.origin[1]},
        "years": years, "blocks": {b: city.block_name(b) for b in blocks},
        "sheets": out_sheets, "buildings": out_buildings,
        "risk_points": [{k: v for k, v in p.items() if k != "_point_px"} for p in out_points],
        "osm": out_osm, "streets": out_streets,
        "precision": {"sheets": out_precision, "risk_review": R.review_totals(corrections)},
        "sources": {"sheets": city.cfg["sources"]["sheets"], "osm": city.osm["source"], "georeference": city.cfg["sources"]["georeference"]},
        "_point_px": {p["id"]: p["_point_px"] for p in out_points},
        "_mapped": mapped,
        "_owners": owners,
    }


def main(argv=None) -> int:
    ap = C.tool_parser("assemble", "Assemble buildings, risks and precision (step 7).")
    ap.add_argument("--variant", choices=C.VARIANTS, default="published")
    ap.add_argument("--reviewer", default=R.REVIEWER)
    args = ap.parse_args(argv)
    city = C.City(args.city)
    only = args.only.split(",") if args.only else None
    block_ids = [b for b in city.blocks if (not only or b in only) and (not args.block or b == args.block)]
    block_ids = [b for b in block_ids if city.select(block=b)]
    if not block_ids:
        raise SystemExit("no block matches")
    try:
        lots = build(city, block_ids, args.variant, args.reviewer)
    except Exception as e:  # noqa: BLE001
        print(f"assemble {city.id}: FAILED {type(e).__name__}: {e}")
        raise
    private = {k: lots.pop(k) for k in ("_point_px", "_mapped", "_owners")}
    path = (C.data_dir(city.id) / "lots.json") if args.variant == "published" else C.variant_dir(city.id, "compare") / "lots.json"
    C.write_json(path, lots, compact=True)
    C.write_json(C.variant_dir(city.id, args.variant) / "assembled.extra.json", private)
    nb = len(lots["buildings"])
    nr = sum(1 for b in lots["buildings"] if b["risk"]) + len(lots["risk_points"])
    print(f"assemble {city.id} {args.variant}: {len(lots['blocks'])} blocks, {len(lots['sheets'])} sheets, "
          f"{nb} buildings, {nr} risks ({len(lots['risk_points'])} as points)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
