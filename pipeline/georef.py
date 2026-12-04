"""Step 6: georeference (BRIEF.md section 4, step 6). Similarity on the 4 street crossings.

    python -m pipeline.georef --city new-orleans [--block c11s] [--year 1951] [--variant published|compare]

Needs work/widths. Writes work/georef/<case>.json with the 2x3 matrix from crop pixels (y down) to local
meters, the points used with their residuals, the RMSE (reported with more than 3 points) and the scale
check against the scale bar (`px_per_ft` of the case). The OIM affine of trapezoid blocks is spec 03.
"""
from __future__ import annotations

import numpy as np

from . import params as P
from .common import city as C
from .common import geo


def similarity_case(city: C.City, case: dict, widths: dict) -> dict:
    block = case["block"]
    s = city.blocks[block]["streets"]
    w = widths["sides"]
    cx = {"x0": w["x0"]["center_px"], "x1": w["x1"]["center_px"]}
    cy = {"y0": w["y0"]["center_px"], "y1": w["y1"]["center_px"]}
    names = {"nw": ("x0", "y0"), "ne": ("x1", "y0"), "se": ("x1", "y1"), "sw": ("x0", "y1")}
    cross_m = city.block_crossings_m(block)
    src, dst, labels = [], [], []
    for corner, (xk, yk) in names.items():
        src.append((cx[xk], cy[yk]))
        dst.append(cross_m[corner])
        labels.append(corner)
    M, rmse = geo.fit_similarity_flipped(src, dst)
    resid = geo.apply(M, src) - np.array(dst)
    m_per_px = geo.scale_of(M)
    px_per_ft_geo = P.FT_M / m_per_px
    return {
        "case": city.case_key(case), "kind": "similarity",
        "matrix": [[round(float(v), 9) for v in row] for row in M],
        "rmse_m": round(rmse, 3) if len(src) > 3 else None,
        "points": [{"corner": c, "crop_px": [round(a, 1), round(b, 1)], "meters": [round(x, 2), round(y, 2)],
                    "residual_m": round(float(np.hypot(*r)), 3)} for c, (a, b), (x, y), r in zip(labels, src, dst, resid)],
        "scale": {"px_per_ft_georef": round(px_per_ft_geo, 3), "px_per_ft_scale_bar": case["px_per_ft"],
                  "ratio": round(px_per_ft_geo / case["px_per_ft"], 4)},
    }


def oim_case(city: C.City, case: dict) -> dict:
    """OIM affine: the control points of the case (plus the offset) carried to crop pixels through the inverse of
    `crop_to_sheet`, fitted to local meters by least squares. The RMSE is reported with more than 3 points; a
    3-point affine fits exactly, so its RMSE is not measurable (None)."""
    oim = case["oim"]
    off = oim.get("offset", [0, 0])
    cps = oim["control_points"]
    inv = geo.invert(case["crop_to_sheet"])
    sheet = [(p["px"][0] + off[0], p["px"][1] + off[1]) for p in cps]
    src = geo.apply(inv, sheet)
    dst = np.array([geo.lonlat_to_m(*p["lonlat"], city.origin) for p in cps])
    M, rmse = geo.fit_affine(src, dst)
    resid = geo.apply(M, src) - dst
    px_per_ft_geo = P.FT_M / geo.scale_of(M)
    return {
        "case": city.case_key(case), "kind": "oim_affine",
        "matrix": [[round(float(v), 9) for v in row] for row in M],
        "rmse_m": round(rmse, 3) if len(cps) > 3 else None,
        "points": [{"corner": f"cp{i + 1}", "crop_px": [round(float(a), 1), round(float(b), 1)],
                    "meters": [round(float(x), 2), round(float(y), 2)], "residual_m": round(float(np.hypot(*r)), 3)}
                   for i, ((a, b), (x, y), r) in enumerate(zip(src, dst, resid))],
        "scale": {"px_per_ft_georef": round(px_per_ft_geo, 3), "px_per_ft_scale_bar": case["px_per_ft"],
                  "ratio": round(px_per_ft_geo / case["px_per_ft"], 4)},
    }


def main(argv=None) -> int:
    ap = C.tool_parser("georef", "Place each sheet on today's map (step 6).")
    ap.add_argument("--variant", choices=C.VARIANTS, default="published")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    cases = C.selected_cases(city, args)

    def one(case):
        key = city.case_key(case)
        if city.blocks[case["block"]].get("georeference") == "oim_control_points":
            res = oim_case(city, case)
        else:
            widths = C.read_json(C.variant_dir(args.city, args.variant, "widths") / f"{key}.json")
            res = similarity_case(city, case, widths)
        C.write_json(C.variant_dir(args.city, args.variant, "georef") / f"{key}.json", res)
        return f'{res["kind"]}, RMSE {res["rmse_m"]} m, scale ratio {res["scale"]["ratio"]}'

    return C.run_cases("georef", city, cases, one)


if __name__ == "__main__":
    raise SystemExit(main())
