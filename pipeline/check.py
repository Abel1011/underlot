"""Step 11: check (BRIEF.md section 4, step 11) -> reports/data-check.md

    python -m pipeline.check --city new-orleans [--only c11s,c14n] [--compare]

Measures the built data of a city: overlap between blocks, building size and solidity, risk names against
`describe_risk`, risk count against the risks of assets/ with their corrections, readings with an outline,
median location error, verified risks, and the example buildings. With --compare it also runs the reader
agreement of the test blocks and writes data/<city>/pipeline_check.json. Exit 1 when a check with a fixed
expectation fails. "About" figures are printed beside the brief's value and never fail.
"""
from __future__ import annotations

import statistics
import sys
from itertools import combinations
from pathlib import Path

from . import params as P
from . import assemble as A
from . import review as R
from .common import city as C
from .common import geo
from .common.contract import validate_lots
from .common.key import describe_risk

# Examples of the app, defined by address and label (approved deviation 2).
# (city, text, block, year, label test, address prefix or None, expected risk name)
EXAMPLES = (
    ("new-orleans", "3042 St Claude Ave · dry cleaner", "c11s", 1951, ("contains", "DRY CLEAN'G"), None, "Dry cleaner with solvent tank"),
    ("new-orleans", "3201 St Claude Ave · gas station", "c14n", 1951, ("startswith", "FILLG. STA."), None, "Gas station"),
    ("williams", "101 N 1st St · gas station", "m6", 1948, ("equals", "GAS & OIL"), "101 N 1st St", "Gas station"),
    ("williams", "Bill Williams Ave (Route 66) · dry cleaner", "m5", 1948, ("contains", "DRY CLEAN"), None, "Dry cleaner with solvent tank"),
)


# BRIEF.md 11.3 says about 8,400 buildings in New Orleans and about 140 in Williams, each within 3%. The author accepted
# about 7,900 for the 27 delivered New Orleans blocks (approved deviation 17), about 8,500 with the 16 added blocks
# (approved deviation 19); Williams keeps the brief's about 140.
BRIEF_BUILDINGS = {"new-orleans": 8500, "williams": 140}
BRIEF_FIGURE_TEXT = {"new-orleans": "BRIEF.md 11.3 says about 8,400; about 8,500 with the added blocks is approved deviation 19",
                     "williams": "BRIEF.md 11.3"}


def label_test(kind, text, label):
    label = label or ""
    return {"contains": text in label, "startswith": label.startswith(text), "equals": label == text}[kind]


class Report:
    def __init__(self):
        self.rows = []          # (check, measured, expected, result)
        self.notes = []

    def add(self, check, measured, expected, ok):
        self.rows.append((check, str(measured), str(expected), "PASS" if ok else "FAIL"))

    def info(self, check, measured, expected=""):
        self.rows.append((check, str(measured), str(expected), "REPORTED"))

    def tolerance(self, check, measured, center, tol=0.03):
        """A figure of the brief with a stated tolerance. Outside it the result is MISS: an open finding for the
        author, listed in the report, that does not fail the run (parameters are never tuned to reach a figure)."""
        lo, hi = center * (1 - tol), center * (1 + tol)
        ok = lo <= measured <= hi
        self.rows.append((check, f"{measured} ({(measured - center) / center:+.1%})", f"{center} ±{tol:.0%} ({lo:.0f} to {hi:.0f})",
                          "PASS" if ok else "MISS"))

    @property
    def failed(self):
        return sum(1 for r in self.rows if r[3] == "FAIL")

    @property
    def missed(self):
        return sum(1 for r in self.rows if r[3] == "MISS")


def expected_risks(city: C.City, blocks: list[str]):
    """Risk readings of assets/ after the corrections of assets/ (plus risk points), for the given blocks."""
    from . import readings as RD
    corr = R.load_corrections(city, "published")
    out = []
    for case in city.select(only=blocks):
        key = city.case_key(case)
        imp = RD.import_readings(city, case, "published")
        usable = [r for r in imp["readings"] if "discarded" not in r and "skipped" not in r]
        for r in R.apply_changes(usable, key, corr):
            if r.get("risk"):
                out.append((case["block"], case["year"], A.cut_label(r["label"])))
        for p in R.case_risk_points(key, corr):
            out.append((case["block"], case["year"], A.cut_label(p["label"])))
    return sorted(out)


def check_city(city: C.City, blocks: list[str] | None, rep: Report, expect_risks: int | None = None):
    lots = C.read_json(city.data / "lots.json")
    blocks = blocks or list(lots["blocks"])
    full = set(lots["blocks"]) == set(city.blocks)          # every block of city.json is built
    if not full:
        expect_risks = None
    # --- contract
    problems = validate_lots(lots, city.data, city.assets)
    rep.add(f"{city.id}: data contract (BRIEF.md section 5)", f"{len(problems)} problem(s)", "0", not problems)
    rep.notes += [f"contract: {m}" for m in problems[:20]]
    # --- counts
    n_sheets = len(lots["sheets"])
    expected_sheets = len(city.select(only=blocks))
    rep.add(f"{city.id}: blocks and sheets built", f"{len(lots['blocks'])} blocks, {n_sheets} sheets",
            f"{len(blocks)} blocks, {expected_sheets} sheets", len(lots["blocks"]) == len(blocks) and n_sheets == expected_sheets)
    if full and city.id in BRIEF_BUILDINGS:
        rep.tolerance(f"{city.id}: buildings ({BRIEF_FIGURE_TEXT[city.id]})", len(lots["buildings"]), BRIEF_BUILDINGS[city.id])
    else:
        rep.info(f"{city.id}: buildings", len(lots["buildings"]))
    # --- overlap between blocks, per year
    worst, pair = 0.0, None
    for year in lots["years"]:
        polys = {s["block"]: geo.poly(s["block_m"]) for s in lots["sheets"].values() if s["year"] == year}
        for a, b in combinations(sorted(polys), 2):
            ov = polys[a].intersection(polys[b]).area
            if ov > worst:
                worst, pair = ov, (a, b, year)
    rep.add(f"{city.id}: overlap between blocks", f"{worst:.2f} m² {pair or ''}", "0 m²", worst <= 0.01)
    # --- building size and solidity
    sheet_area = {k: geo.poly(s["block_m"]).area for k, s in lots["sheets"].items()}
    too_big, thin = [], []
    for b in lots["buildings"]:
        ratio = b["area_m2"] / sheet_area[f'{b["block"]}_{b["year"]}']
        if ratio > P.CHECK_MAX_BUILDING_FRAC:
            too_big.append((b["id"], round(ratio, 2)))
        poly = geo.poly(b["outline_m"])
        if b["area_m2"] >= P.CHECK_MIN_SOLIDITY_AREA_M2 and geo.solidity(poly) < P.CHECK_MIN_SOLIDITY:
            thin.append((b["id"], round(geo.solidity(poly), 2)))
    rep.add(f"{city.id}: every building at 25% or less of its block", f"{len(too_big)} over {too_big[:3]}", "0", not too_big)
    rep.add(f"{city.id}: every building of 10 m² or more has solidity 0.5 or more", f"{len(thin)} below {thin[:3]}", "0", not thin)
    # --- risk names
    wrong = []
    for b in lots["buildings"]:
        if b["risk"]:
            nm, dt_ = describe_risk(b["risk"]["type"], b["risk"]["label"], b["use"])
            if (nm, dt_) != (b["risk"]["name"], b["risk"]["detail"]):
                wrong.append(b["id"])
    for p in lots["risk_points"]:
        nm, dt_ = describe_risk(p["risk"]["type"], p["risk"]["label"], p["use"])
        if (nm, dt_) != (p["risk"]["name"], p["risk"]["detail"]):
            wrong.append(p["id"])
    n_risks = sum(1 for b in lots["buildings"] if b["risk"]) + len(lots["risk_points"])
    rep.add(f"{city.id}: every risk's name and detail equal describeRisk", f"{len(wrong)} differ {wrong[:3]}", "0", not wrong)
    # --- risk count against assets
    exp = expected_risks(city, blocks)
    got = sorted([(b["block"], b["year"], A.cut_label(b["risk"]["label"])) for b in lots["buildings"] if b["risk"]]
                 + [(p["block"], p["year"], A.cut_label(p["risk"]["label"])) for p in lots["risk_points"]])
    rep.add(f"{city.id}: risks (against the risks of assets/ with their corrections)", f"{n_risks} ({len(lots['risk_points'])} as points)",
            f"{len(exp)}", got == exp)
    if expect_risks is not None:
        rep.add(f"{city.id}: risk uses, figure of BRIEF.md 11.3" + (" (approved deviations 11 and 19: 26 in the delivered blocks, 12 in the added ones)" if city.id == "new-orleans" else ""),
                n_risks, expect_risks, n_risks == expect_risks)
    for x in sorted(set(got) - set(exp)) + sorted(set(exp) - set(got)):
        rep.notes.append(f"risk differs: {x} {'built but not expected' if x in got and x not in exp else 'expected but not built'}")
    # --- readings with an outline, location error
    prec = lots["precision"]["sheets"]
    used = sum(p["readings"]["used"] for p in prec.values())
    withp = sum(p["readings"]["with_outline"] for p in prec.values())
    rep.info(f"{city.id}: readings with an outline", f"{withp}/{used} = {withp / max(1, used):.1%}", "about 89% (New Orleans, all blocks)")
    rm = sorted(p["location_error_m"] for p in prec.values() if p["location_error_m"] is not None)
    if rm:
        rep.info(f"{city.id}: median location error (sorted measurable values, index n//2)", f"{rm[len(rm) // 2]:.2f} m over {len(rm)} sheets",
                 "close to 1.1 m (100 sheets, all blocks)")
    unmeasurable = sorted(k for k, p in prec.items() if p["location_error_m"] is None)
    rep.info(f"{city.id}: sheets whose location error is not measurable (3 or fewer control points)", f"{len(unmeasurable)} {unmeasurable}")
    worst = sorted(((p["location_error_m"], k) for k, p in prec.items() if p["location_error_m"] and p["location_error_m"] > 3), reverse=True)
    rep.info(f"{city.id}: sheets with a location error above 3 m (the layer audit's threshold)",
             f"{len(worst)}: " + ", ".join(f"{k} {v:.1f} m (scale ratio {prec[k]['scale_ratio']})" for v, k in worst))
    off_scale = sorted(k for k, p in prec.items() if not 0.95 <= p["scale_ratio"] <= 1.05)
    rep.info(f"{city.id}: sheets whose georeference scale differs from the scale bar by more than 5%", f"{len(off_scale)} {off_scale}")
    neighbor = [(k, r) for k, p in prec.items() for r in p.get("neighbor_readings", {}).get("risks", [])]
    for k, r in neighbor:
        rep.notes.append(f"risk in the neighbor margin of {k}: «{r['label']}» ({r['risk']}); the block that owns it must carry it")
    shared = [(k, r) for k, p in prec.items() for r in p.get("risks_sharing_an_outline", [])]
    for k, r in shared:
        rep.notes.append(f"risk sharing an outline in {k}: «{r['label']}» is kept as a risk point next to {r['id']}")
    # --- sizes (what the app reads and publishes)
    import gzip
    raw = (city.data / "lots.json").read_bytes()
    imgs = [p for sub in ("sheets", "crops") for p in (city.data / sub).glob("*") if p.is_file()] if (city.data / "sheets").exists() else []
    full = [city.data / s["image"] for s in lots["sheets"].values()]
    rep.info(f"{city.id}: lots.json", f"{len(raw) / 1e6:.1f} MB raw, {len(gzip.compress(raw, 6)) / 1e6:.1f} MB gzip")
    rep.info(f"{city.id}: images in data/ (web, 3D, lines, evidence crops)", f"{len(imgs)} files, {sum(p.stat().st_size for p in imgs) / 1e6:.0f} MB")
    rep.info(f"{city.id}: 3D versions of the crops (1,600 px)", f"{len(full)} files, {sum(p.stat().st_size for p in full if p.exists()) / 1e6:.0f} MB")
    # --- verification
    vpath = city.data / "verification.json"
    if vpath.exists():
        ver = C.read_json(vpath)
        have = {(b["block"], b["year"], b["risk"]["label"]) for b in lots["buildings"] if b["risk"]}
        have |= {(p["block"], p["year"], p["risk"]["label"]) for p in lots["risk_points"]}
        mine = [v for v in ver["risks"] if v["block"] in blocks]
        keys = {(v["block"], v["year"], v["label"]) for v in mine}
        verified = [k for k in have if k in keys]
        unmatched = [v for v in mine if (v["block"], v["year"], v["label"]) not in have]
        for v in unmatched:
            rep.notes.append(f"verified risk without a match: {v['block']} {v['year']} «{v['label']}»")
        # the verification covers the delivered blocks; the added blocks are reviewed by the model (approved deviation 19)
        added = {c["block"] for c in city.cases if c.get("extension")}
        delivered = {k for k in have if k[0] not in added}
        if ver.get("date") is not None and full:
            rep.add(f"{city.id}: risks of the delivered blocks confirmed by a person", f"{len(verified)} of {len(delivered)}",
                    f"{len(delivered)} of {len(delivered)}", len(verified) == len(delivered) and not unmatched)
            if added:
                rep.info(f"{city.id}: risks of the added blocks, reviewed on the crops", f"{len(have) - len(delivered)}")
        elif ver.get("date") is not None:
            rep.info(f"{city.id}: risks confirmed by a person in these blocks", f"{len(verified)} of {len(have)}")
    return lots


def check_examples(city: C.City, lots: dict, rep: Report):
    for cid, text, block, year, (kind, lab), addr, expected in EXAMPLES:
        if cid != city.id or f"{block}_{year}" not in lots["sheets"]:
            continue
        hits = [b for b in lots["buildings"] if b["block"] == block and b["year"] == year
                and label_test(kind, lab, b["label"]) and (addr is None or (b["address"] or "").startswith(addr))]
        risky = [b for b in hits if b["risk"]]
        rep.add(f"example «{text}» resolves to exactly one building", f"{len(hits)} found: {[b['id'] for b in hits]}", "1", len(hits) == 1)
        if len(hits) == 1:
            rep.add(f"example «{text}» carries the risk it names", hits[0]["risk"]["name"] if hits[0]["risk"] else "no risk",
                    expected, bool(risky) and hits[0]["risk"]["name"] == expected)


def write_report(rep: Report, title: str):
    out = C.root() / "reports" / "data-check.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"# {title}", "", "| Check | Measured | Expected | Result |", "|---|---|---|---|"]
    lines += [f"| {a} | {b} | {c} | {d} |" for a, b, c, d in rep.rows]
    if rep.notes:
        lines += ["", "## Notes", ""] + [f"- {n}" for n in rep.notes]
    out.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return out


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.check")
    ap.add_argument("--city", action="append", help="city id (repeatable); default: every city with a lots.json")
    ap.add_argument("--only", help="comma-separated block ids")
    ap.add_argument("--compare", action="store_true", help="also run the reader agreement of the test blocks")
    args = ap.parse_args(argv)
    cities = args.city or [d.name for d in sorted((C.root() / "data").iterdir()) if (d / "lots.json").exists()]
    blocks = args.only.split(",") if args.only else None
    rep = Report()
    brief_risks = {"new-orleans": 38, "williams": 8}       # 26 in the delivered blocks (deviation 11) and 12 in the added ones (deviation 19)
    for cid in cities:
        city = C.City(cid)
        lots = check_city(city, blocks, rep, brief_risks.get(cid) if not blocks else None)
        check_examples(city, lots, rep)
        if args.compare:
            from . import compare
            res = compare.measure(city, blocks or list(lots["blocks"]), R.REVIEWER)
            C.write_json(city.data / "pipeline_check.json", res)
            t = res["totals"]
            rep.info(f"{cid}: reader agreement, readings compared on the same outline", t["compared"])
            rep.info(f"{cid}: label matches, pairs where both readings have a label (house numbers removed, repeats collapsed)",
                     f"{t['label_match']} of {t['label_pairs']}")
            rep.info(f"{cid}: label matches over every compared pair", f"{t['label_match_all']} of {t['compared']}")
            rep.info(f"{cid}: label matches (exact text)", f"{t['label_exact']} of {t['compared']}")
            rep.info(f"{cid}: use matches", t["use_match"])
            rep.info(f"{cid}: risk matches", t["risk_match"])
            rep.info(f"{cid}: risks only in the new readings / only in assets",
                     f"{len(res['risks']['only_in_new'])} / {len(res['risks']['only_in_assets'])}")
    out = write_report(rep, "Data check")
    for a, b, c, d in rep.rows:
        print(f"[{d}] {a}: {b} (expected {c})")
    print(f"check: {rep.failed} failed, {rep.missed} outside a stated tolerance (MISS); report in {out.relative_to(C.root())}")
    return 1 if rep.failed else 0


if __name__ == "__main__":
    sys.exit(main())
