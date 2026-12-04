"""Step 5: street widths (BRIEF.md section 4, step 5).

    python -m pipeline.widths --city new-orleans [--block c11s] [--year 1951] [--variant published|compare]

Needs the tracing (work/trace) and the imported readings (work/imported). Writes work/widths/<case>.json:
for each side of the block the street center, the measured width, the labeled width and the status.

A width label that falls inside the crossing square of two streets is skipped (approved decision): such a label
belongs to the cross street, usually the avenue, so a street never takes the avenue's own label.
"""
from __future__ import annotations

import re

from . import params as P
from .common import city as C

SIDES = ("x0", "x1", "y0", "y1")
LABEL_RE = re.compile(r"^\s*(\d{1,3})\s*'\s*$")          # a street width label such as 45'


def street_bands(city: C.City, case: dict, trace: dict) -> dict:
    """Across-the-street range of each side's street: between both edges, or 70 ft outward from the block edge."""
    block = case["block"]
    ppf = case["px_per_ft"]
    s = city.blocks[block]["streets"]
    median = set(city.cfg.get("median_avenues", []))
    overrides = set(city.blocks[block].get("street_width_overrides_ft", {}))
    e, fa = trace["edges"], trace["facing"]
    out = {}
    for key in SIDES:
        street = s[key]
        outward = -1 if key in ("x0", "y0") else 1
        facing = fa[key]
        measurable = facing is not None and street not in median and street not in overrides
        if measurable:
            band = sorted((e[key], facing))
        else:
            band = sorted((e[key], e[key] + outward * P.LABEL_OUTWARD_FT * ppf))
        out[key] = {"band": band, "measurable": measurable, "outward": outward}
    return out


def in_crossing_square(point, bands: dict) -> bool:
    """True when the point lies in the band of a vertical street and in the band of a horizontal street."""
    px, py = point
    in_x = any(bands[k]["band"][0] <= px <= bands[k]["band"][1] for k in ("x0", "x1"))
    in_y = any(bands[k]["band"][0] <= py <= bands[k]["band"][1] for k in ("y0", "y1"))
    return in_x and in_y


def side_widths(city: C.City, case: dict, trace: dict, labels: list[dict]) -> dict:
    block = case["block"]
    ppf = case["px_per_ft"]
    s = city.blocks[block]["streets"]
    verified = city.cfg.get("verified_street_widths_ft", {}).get(city.case_key(case), {})
    e, fa = trace["edges"], trace["facing"]
    bands = street_bands(city, case, trace)
    out = {}
    for key in SIDES:
        street = s[key]
        typical = city.street_width_ft(block, street)
        outward = bands[key]["outward"]
        edge = e[key]
        facing = fa[key]
        band = bands[key]["band"]
        if bands[key]["measurable"]:
            center = (edge + facing) / 2
            measured = abs(edge - facing) / ppf
        else:
            center = edge + outward * typical / 2 * ppf
            measured = None
        # extent of the block along the street, widened by 200 px on both ends
        if key[0] == "x":
            lo, hi = e["y0"] - P.LABEL_ALONG_PX, e["y1"] + P.LABEL_ALONG_PX
        else:
            lo, hi = e["x0"] - P.LABEL_ALONG_PX, e["x1"] + P.LABEL_ALONG_PX
        labeled, source, skipped = None, None, []
        if street in verified:
            labeled, source = float(verified[street]), "verified by hand"
        else:
            for lab in labels:
                m = LABEL_RE.match(lab.get("text", ""))
                if not m:
                    continue
                px, py = lab["point_px"]
                across, along = (px, py) if key[0] == "x" else (py, px)
                if not (band[0] <= across <= band[1] and lo <= along <= hi):
                    continue
                if in_crossing_square((px, py), bands):
                    skipped.append({"text": lab["text"], "point_px": lab["point_px"], "reason": "inside the crossing square of two streets"})
                    continue
                labeled, source = float(m.group(1)), "label on the sheet"
                break
        if measured is None:
            status = "far side not visible"
        elif labeled is None:
            status = "no label"
        elif abs(measured - labeled) <= P.WIDTH_CONSISTENT_FRAC * labeled:
            status = "consistent"
        else:
            status = "in doubt"
        out[key] = {
            "street": street, "typical_ft": typical, "edge_px": round(edge, 1),
            "facing_px": None if facing is None else round(facing, 1), "center_px": round(center, 1),
            "measured_ft": None if measured is None else round(measured, 1),
            "labeled_ft": labeled, "labeled_from": source, "labels_skipped": skipped,
            "delta_pct": None if (measured is None or labeled is None) else round((measured - labeled) / labeled * 100, 1),
            "status": status,
            "center_rule": "midpoint of both edges" if measured is not None else "block edge plus half the typical width",
        }
    return out


def main(argv=None) -> int:
    ap = C.tool_parser("widths", "Measure street widths and compare them with the labels (step 5).")
    ap.add_argument("--variant", choices=C.VARIANTS, default="published")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cases = C.selected_cases(city, args)

    def one(case):
        key = city.case_key(case)
        trace = C.read_json(C.work_dir(args.city, "trace") / f"{key}.json")
        imported = C.read_json(C.variant_dir(args.city, args.variant, "imported") / f"{key}.json")
        sides = side_widths(city, case, trace, imported.get("street_width_labels", []))
        C.write_json(C.variant_dir(args.city, args.variant, "widths") / f"{key}.json", {"case": key, "sides": sides})
        parts = []
        for k, v in sides.items():
            m = "-" if v["measured_ft"] is None else f'{v["measured_ft"]:.0f}'
            l = "-" if v["labeled_ft"] is None else f'{v["labeled_ft"]:.0f}'
            parts.append(f'{k}:{m}/{l} {v["status"]}')
        return "; ".join(parts)

    return C.run_cases("widths", city, cases, one)


if __name__ == "__main__":
    raise SystemExit(main())
