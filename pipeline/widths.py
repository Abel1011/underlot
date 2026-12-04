"""Step 5: street widths (BRIEF.md section 4, step 5).

    python -m pipeline.widths --city new-orleans [--block c11s] [--year 1951] [--variant published|compare]

Needs the tracing (work/trace) and the imported readings (work/imported). Writes work/widths/<case>.json:
for each side of the block the street center, the measured width, the labeled width and the status.
"""
from __future__ import annotations

import re

from . import params as P
from .common import city as C

SIDES = ("x0", "x1", "y0", "y1")
LABEL_RE = re.compile(r"^\s*(\d{1,3})\s*'\s*$")          # a street width label such as 45'


def side_widths(city: C.City, case: dict, trace: dict, labels: list[dict]) -> dict:
    block = case["block"]
    ppf = case["px_per_ft"]
    s = city.blocks[block]["streets"]
    median = set(city.cfg.get("median_avenues", []))
    overrides = set(city.blocks[block].get("street_width_overrides_ft", {}))
    verified = city.cfg.get("verified_street_widths_ft", {}).get(city.case_key(case), {})
    e, fa = trace["edges"], trace["facing"]
    out = {}
    for key in SIDES:
        street = s[key]
        typical = city.street_width_ft(block, street)
        outward = -1 if key in ("x0", "y0") else 1
        edge = e[key]
        facing = fa[key]
        excluded = street in median or street in overrides
        if facing is not None and not excluded:
            center = (edge + facing) / 2
            measured = abs(edge - facing) / ppf
            band = sorted((edge, facing))
        else:
            center = edge + outward * typical / 2 * ppf
            measured = None
            band = sorted((edge, edge + outward * P.LABEL_OUTWARD_FT * ppf))
        # extent of the block along the street, widened by 200 px on both ends
        if key[0] == "x":
            lo, hi = e["y0"] - P.LABEL_ALONG_PX, e["y1"] + P.LABEL_ALONG_PX
        else:
            lo, hi = e["x0"] - P.LABEL_ALONG_PX, e["x1"] + P.LABEL_ALONG_PX
        labeled, source = None, None
        if street in verified:
            labeled, source = float(verified[street]), "verified by hand"
        else:
            for lab in labels:
                m = LABEL_RE.match(lab.get("text", ""))
                if not m:
                    continue
                px, py = lab["point_px"]
                across, along = (px, py) if key[0] == "x" else (py, px)
                if band[0] <= across <= band[1] and lo <= along <= hi:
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
            "labeled_ft": labeled, "labeled_from": source,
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
