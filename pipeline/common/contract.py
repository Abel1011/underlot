"""Validators for the app data contract (BRIEF.md section 5). Hand-written, no schema library.

`validate_lots(doc, city_dir, assets_dir)` returns a list of problems, each as "path: message".
Paths inside lots.json are relative to the city folder (data/<city>/). The full crop (`image`) is the exception:
the build supplies it from assets/<city>/sheets/, so it is checked there.
"""
from __future__ import annotations

from pathlib import Path

RISK_TYPES = {"gas_station", "auto_repair", "dry_cleaner", "foundry"}
MATERIALS = {"brick", "wood", "stone", "iron"}
STATUS = {"consistent", "in doubt"}


class _Problems(list):
    def add(self, path, msg):
        self.append(f"{path}: {msg}")


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _pt(v):
    return isinstance(v, list) and len(v) == 2 and all(_num(x) for x in v)


def _ring(v, minimum=3):
    return isinstance(v, list) and len(v) >= minimum and all(_pt(p) for p in v)


def _risk(r, path, p: _Problems, city_dir: Path | None):
    if not isinstance(r, dict):
        p.add(path, "must be an object")
        return
    for k in ("type", "name", "detail", "label", "evidence", "source", "crop", "read_by", "reviewed_by"):
        if k not in r:
            p.add(path, f"missing {k}")
    if r.get("type") not in RISK_TYPES:
        p.add(path, f"type {r.get('type')!r} is not one of {sorted(RISK_TYPES)}")
    for k in ("name", "detail", "label", "evidence", "source", "crop"):
        if k in r and not (isinstance(r[k], str) and r[k]):
            p.add(f"{path}.{k}", "must be a non-empty string")
    if r.get("reviewed_by") is not None and not isinstance(r["reviewed_by"], str):
        p.add(f"{path}.reviewed_by", "must be text or null")
    if city_dir is not None and isinstance(r.get("crop"), str) and not (city_dir / r["crop"]).is_file():
        p.add(f"{path}.crop", f"file {r['crop']} does not exist")


def validate_lots(doc: dict, city_dir: Path | None = None, assets_dir: Path | None = None) -> list[str]:
    p = _Problems()
    for k in ("city", "name", "description", "local_origin", "years", "blocks", "sheets", "buildings",
              "risk_points", "osm", "streets", "precision", "sources"):
        if k not in doc:
            p.add(k, "missing")
    if p:
        return list(p)
    lo = doc["local_origin"]
    if not (isinstance(lo, dict) and _num(lo.get("lon")) and _num(lo.get("lat"))):
        p.add("local_origin", "must be {lon, lat}")
    if not (isinstance(doc["years"], list) and all(isinstance(y, int) for y in doc["years"])):
        p.add("years", "must be a list of years")
    if not (isinstance(doc["blocks"], dict) and all(isinstance(v, str) for v in doc["blocks"].values())):
        p.add("blocks", "must map block id to name")

    sheets = doc["sheets"]
    for key, s in sheets.items():
        at = f"sheets.{key}"
        for k in ("block", "year", "title", "loc_url", "iiif", "image", "image_web", "image_lines", "crop_to_sheet",
                  "crop_size", "corners_m", "block_m"):
            if k not in s:
                p.add(at, f"missing {k}")
        if p and any(m.startswith(at) for m in p):
            continue
        if key != f'{s["block"]}_{s["year"]}':
            p.add(at, f'key does not match block and year ({s["block"]}_{s["year"]})')
        if s["block"] not in doc["blocks"]:
            p.add(at, f'block {s["block"]} is not in blocks')
        if s["year"] not in doc["years"]:
            p.add(at, f'year {s["year"]} is not in years')
        if not (isinstance(s["crop_to_sheet"], list) and len(s["crop_to_sheet"]) == 2
                and all(isinstance(r, list) and len(r) == 3 and all(_num(x) for x in r) for r in s["crop_to_sheet"])):
            p.add(f"{at}.crop_to_sheet", "must be a 2x3 matrix")
        if not (isinstance(s["crop_size"], list) and len(s["crop_size"]) == 2 and all(isinstance(x, int) for x in s["crop_size"])):
            p.add(f"{at}.crop_size", "must be [W, H]")
        if not (_ring(s["corners_m"], 4) and len(s["corners_m"]) == 4):
            p.add(f"{at}.corners_m", "must be 4 points")
        if not _ring(s["block_m"], 3):
            p.add(f"{at}.block_m", "must be a polygon")
        if city_dir is not None:
            for k in ("image_web", "image_lines"):
                if not (city_dir / s[k]).is_file():
                    p.add(f"{at}.{k}", f"file {s[k]} does not exist")
        if assets_dir is not None:
            full = assets_dir / "sheets" / Path(s["image"]).name
            if not full.is_file():
                p.add(f"{at}.image", f"full crop {full.name} does not exist in assets")

    ids = set()
    for i, b in enumerate(doc["buildings"]):
        at = f"buildings[{i}]"
        for k in ("id", "block", "year", "sheet", "reader", "material", "area_m2", "use", "label", "address", "floors",
                  "floors_source", "height_ft", "roof", "status", "doubt_reasons", "outline_m", "history", "today",
                  "iou_osm", "osm_id", "risk"):
            if k not in b:
                p.add(at, f"missing {k}")
        if any(m.startswith(at + ":") for m in p):
            continue
        at = f'buildings[{b["id"]}]'
        if b["id"] in ids:
            p.add(at, "duplicate id")
        ids.add(b["id"])
        if f'{b["block"]}_{b["year"]}' not in sheets:
            p.add(at, "no sheet for its block and year")
        if b["material"] not in MATERIALS:
            p.add(at, f'material {b["material"]!r} is not one of {sorted(MATERIALS)}')
        if b["status"] not in STATUS:
            p.add(at, f'status {b["status"]!r}')
        if (b["status"] == "in doubt") != bool(b["doubt_reasons"]):
            p.add(at, "status and doubt_reasons disagree")
        if not (_num(b["area_m2"]) and b["area_m2"] > 0):
            p.add(at, "area_m2 must be positive")
        if not (isinstance(b["floors"], int) and b["floors"] >= 1):
            p.add(at, "floors must be an integer of at least 1")
        if not _ring(b["outline_m"]):
            p.add(at, "outline_m must be a polygon")
        if not (isinstance(b["history"], list) and all("year" in h and "buildings" in h for h in b["history"])):
            p.add(at, "history must list years with buildings")
        if b["risk"] is not None:
            _risk(b["risk"], f"{at}.risk", p, city_dir)

    for i, pt in enumerate(doc["risk_points"]):
        at = f"risk_points[{i}]"
        for k in ("id", "block", "year", "label", "use", "read_by", "point_m", "risk"):
            if k not in pt:
                p.add(at, f"missing {k}")
        if any(m.startswith(at + ":") for m in p):
            continue
        if not _pt(pt["point_m"]):
            p.add(at, "point_m must be [x, y]")
        if not (pt["use"].endswith(" (no color outline: open area)")
                or pt["use"].endswith(" (outside the block polygon, and no neighbor block claims it)")
                or (" (shares the outline of " in pt["use"] and pt["use"].endswith(" with another risk use)"))):
            p.add(at, 'use must end with " (no color outline: open area)", " (shares the outline of <id> with another risk use)" '
                      'or " (outside the block polygon, and no neighbor block claims it)"')
        _risk(pt["risk"], f"{at}.risk", p, city_dir)

    for i, o in enumerate(doc["osm"]):
        if not all(k in o for k in ("osm_id", "name", "type", "levels", "outline_m")):
            p.add(f"osm[{i}]", "missing fields")
    for i, s in enumerate(doc["streets"]):
        if not all(k in s for k in ("name", "line_m")):
            p.add(f"streets[{i}]", "missing fields")
    prec = doc["precision"]
    if not (isinstance(prec, dict) and "sheets" in prec and "risk_review" in prec):
        p.add("precision", "must hold sheets and risk_review")
    else:
        for key in sheets:
            if key not in prec["sheets"]:
                p.add(f"precision.sheets.{key}", "missing")
    if not (isinstance(doc["sources"], dict) and all(k in doc["sources"] for k in ("sheets", "osm", "georeference"))):
        p.add("sources", "must hold sheets, osm and georeference")
    return list(p)


def _main(argv=None) -> int:
    """python -m pipeline.common.contract --city new-orleans [--file path/to/lots.json]"""
    import argparse
    import json

    from . import city as C

    ap = argparse.ArgumentParser(prog="pipeline.common.contract")
    ap.add_argument("--city", required=True)
    ap.add_argument("--file", help="a lots.json to validate (default: data/<city>/lots.json)")
    args = ap.parse_args(argv)
    path = Path(args.file) if args.file else C.data_dir(args.city) / "lots.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    problems = validate_lots(doc, C.data_dir(args.city), C.assets_dir(args.city))
    for m in problems:
        print(f"{path.name}: {m}")
    print(f"contract {args.city}: {len(problems)} problem(s) in {path.name}")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(_main())
