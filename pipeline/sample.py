"""Step 10: verification (BRIEF.md section 4, step 10) -> verification.json and verification/sample.json

    python -m pipeline.sample --city new-orleans

verification.json holds the risks confirmed by a person (both answers yes) that match a risk of the built data;
a city without verification gets {"date": null, "confirmed": 0, "risks": []} so the app never asks for a missing
file. The sample is every risk use plus 20 random labeled buildings without risk (seed 20261203), each with a crop
(70 px margin, 5 px ink and 2 px acid line, at most 460 px, JPEG quality 90).
"""
from __future__ import annotations

import random

import cv2

from . import params as P
from .common import city as C
from .images import evidence_crop, write_jpeg


def build_verification(city: C.City, lots: dict) -> tuple[dict, list[dict]]:
    """The confirmed risks that match a built risk, and the entries left out (with the reason)."""
    src = city.assets / "verification.json"
    if not src.exists():
        return {"date": None, "confirmed": 0, "risks": []}, []
    doc = C.read_json(src)
    have = {(b["block"], b["year"], b["risk"]["label"]) for b in lots["buildings"] if b["risk"]}
    have |= {(p["block"], p["year"], p["risk"]["label"]) for p in lots["risk_points"]}
    kept, left_out = [], []
    for v in doc["risks"]:
        key = (v["block"], v["year"], v["label"])
        if not (v.get("legible") is True and v.get("in_place") is True):
            left_out.append({**v, "reason": "not confirmed by both answers"})
        elif key not in have:
            left_out.append({**v, "reason": "no risk with this block, year and label in the built data"})
        else:
            kept.append(v)
    return {"date": doc["date"], "confirmed": len(kept), "risks": kept}, left_out


def build_sample(city: C.City, lots: dict) -> dict:
    risks = []
    for b in lots["buildings"]:
        if b["risk"]:
            risks.append({"kind": "building", "id": b["id"], "block": b["block"], "year": b["year"], "label": b["risk"]["label"],
                          "use": b["use"], "crop": f"verification/crops/{b['id']}.jpg", "risk": {"type": b["risk"]["type"], "name": b["risk"]["name"],
                          "detail": b["risk"]["detail"]}, "read_by": b["risk"]["read_by"], "reviewed_by": b["risk"]["reviewed_by"]})
    for p in lots["risk_points"]:
        risks.append({"kind": "point", "id": p["id"], "block": p["block"], "year": p["year"], "label": p["risk"]["label"],
                      "use": p["use"], "crop": f"verification/crops/{p['id']}.jpg", "risk": {"type": p["risk"]["type"], "name": p["risk"]["name"],
                      "detail": p["risk"]["detail"]}, "read_by": p["read_by"], "reviewed_by": p["risk"]["reviewed_by"]})
    risks.sort(key=lambda r: (r["block"], r["year"], r["id"]))
    pool = sorted((b for b in lots["buildings"] if b["label"] and not b["risk"]), key=lambda b: b["id"])
    rng = random.Random(P.SAMPLE_SEED)
    chosen = rng.sample(pool, min(P.SAMPLE_RANDOM_COUNT, len(pool)))
    rand = [{"kind": "building", "id": b["id"], "block": b["block"], "year": b["year"], "label": b["label"], "use": b["use"],
             "material": b["material"], "floors": b["floors"], "floors_source": b["floors_source"], "risk": None,
             "crop": f"verification/crops/{b['id']}.jpg"} for b in chosen]
    rand.sort(key=lambda r: r["id"])
    return {"seed": P.SAMPLE_SEED, "city": city.id, "risks": risks, "random": rand}


def write_crops(city: C.City, lots: dict, sample: dict):
    extra = C.read_json(C.work_dir(city.id) / "assembled.extra.json")
    imgs, polys = {}, {}
    for item in sample["risks"] + sample["random"]:
        key = f'{item["block"]}_{item["year"]}'
        if key not in imgs:
            imgs[key] = cv2.imread(str(city.crop_path(city.case(key))), cv2.IMREAD_COLOR)
            tr = C.read_json(C.work_dir(city.id, "trace") / f"{key}.json")
            polys[key] = {o["id"]: o["polygon"] for o in tr["outlines"]}
        kw = dict(margin=P.SAMPLE_MARGIN_PX, ink_px=P.SAMPLE_INK_PX, acid_px=P.SAMPLE_ACID_PX, max_px=P.SAMPLE_MAX_PX)
        if item["kind"] == "point":
            crop = evidence_crop(imgs[key], point=extra["_point_px"][item["id"]], **kw)
        else:
            crop = evidence_crop(imgs[key], polygon=polys[key][item["id"]], **kw)
        write_jpeg(city.data / item["crop"], crop, P.SAMPLE_QUALITY)


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.sample")
    ap.add_argument("--city", required=True)
    args = ap.parse_args(argv)
    city = C.City(args.city)
    lots = C.read_json(city.data / "lots.json")
    ver, left_out = build_verification(city, lots)
    C.write_json(city.data / "verification.json", ver)
    C.write_json(C.work_dir(city.id) / "verification.left_out.json", left_out)
    sample = build_sample(city, lots)
    folder = city.data / "verification" / "crops"
    if folder.exists():
        for f in folder.glob("*.jpg"):
            f.unlink()
    write_crops(city, lots, sample)
    C.write_json(city.data / "verification" / "sample.json", sample)
    print(f"sample {city.id}: {ver['confirmed']} confirmed risks kept, {len(left_out)} left out; "
          f"{len(sample['risks'])} risk items and {len(sample['random'])} random buildings")
    for v in left_out:
        print(f"  left out: {v['block']} {v['year']} «{v['label']}»: {v['reason']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
