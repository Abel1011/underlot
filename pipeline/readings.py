"""Step 3: reading import check (BRIEF.md section 4, step 3).

    python -m pipeline.readings --city new-orleans [--block c11s] [--year 1951] [--variant published|compare]

Reads a case's readings file, checks it and writes the checked version, with `discarded` reasons, to
data/<city>/work/imported/<case>.json (published: the file in assets/) or work/compare/imported/<case>.json
(compare: the new reading in data/<city>/readings/ where one exists, else the one in assets/).
The raw reader files are never rewritten.
"""
from __future__ import annotations

import re

import cv2

from . import params as P
from .common import city as C

# Spanish found in the input data, mapped to US English at import and reported.
SPANISH = ((re.compile(r"\(fondo\)", re.I), "(rear)"),)


def reading_path(city: C.City, case: dict, variant: str):
    """The readings file of a case: the new one only for the comparison variant."""
    if variant == "compare":
        new = city.data / "readings" / f'{city.case_key(case)}.json'
        if new.exists():
            return new, "data"
    return city.case_dir(case) / case["readings"], "assets"


def keep_material_label(label):
    if not isinstance(label, str):
        return None
    t = label.strip().lower()
    return label if t.startswith(P.MATERIAL_LABEL_PREFIXES) else None


def import_readings(city: C.City, case: dict, variant: str = "published") -> dict:
    path, source = reading_path(city, case, variant)
    doc = C.read_json(path)
    key = city.case_key(case)
    w, h = _crop_size(city, case)
    mapped, out = [], []
    for i, r in enumerate(doc["readings"]):
        r = dict(r)
        item = {"index": i, "source": source, **r}
        if ("block" in r and r["block"] != case["block"]) or ("year" in r and r["year"] != case["year"]):
            item["skipped"] = f'belongs to {r.get("block", case["block"])}_{r.get("year", case["year"])}'
        px = r.get("point_px")
        if not (isinstance(px, list) and len(px) == 2 and all(isinstance(v, (int, float)) for v in px)):
            item["discarded"] = "point is not [x, y]"
        elif not (0 <= px[0] < w and 0 <= px[1] < h):
            item["discarded"] = f"point {px} is outside the {w}x{h} crop"
        if r.get("risk") is not None and r["risk"] not in P.ALLOWED_RISKS:
            item["risk_was"] = r["risk"]
            item["risk"] = None
        if "material_label" in r:
            kept = keep_material_label(r["material_label"])
            if kept is None:
                item["material_label_dropped"] = r["material_label"]
                item.pop("material_label", None)
            else:
                item["material_label"] = kept
        for field in ("address", "use", "label"):
            v = item.get(field)
            if isinstance(v, str):
                for pat, repl in SPANISH:
                    nv = pat.sub(repl, v)
                    if nv != v:
                        mapped.append({"index": i, "field": field, "from": v, "to": nv})
                        item[field] = nv
                        v = nv
        out.append(item)
    return {
        "case": key, "reader": doc.get("reader"), "source": source, "path": str(path.relative_to(C.root())).replace("\\", "/"),
        "readings": out, "street_width_labels": doc.get("street_width_labels", []), "mapped": mapped,
    }


def _crop_size(city: C.City, case: dict):
    img = cv2.imread(str(city.crop_path(case)), cv2.IMREAD_UNCHANGED)
    return img.shape[1], img.shape[0]


def main(argv=None) -> int:
    ap = C.tool_parser("readings", "Check and import the readings of each case (step 3).")
    ap.add_argument("--variant", choices=C.VARIANTS, default="published")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cases = C.selected_cases(city, args)

    def one(case):
        res = import_readings(city, case, args.variant)
        C.write_json(C.variant_dir(args.city, args.variant, "imported") / f'{res["case"]}.json', res)
        rs = res["readings"]
        n_dis = sum(1 for r in rs if "discarded" in r)
        n_skip = sum(1 for r in rs if "skipped" in r)
        n_risk = sum(1 for r in rs if r.get("risk"))
        return (f'{len(rs)} readings from {res["source"]}, {n_dis} discarded, {n_skip} skipped, '
                f'{n_risk} with a risk, {len(res["mapped"])} mapped to US English')

    return C.run_cases("readings", city, cases, one)


if __name__ == "__main__":
    raise SystemExit(main())
