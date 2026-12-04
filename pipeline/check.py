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

    @property
    def failed(self):
        return sum(1 for r in self.rows if r[3] == "FAIL")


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
    # --- contract
    problems = validate_lots(lots, city.data, city.assets)
    rep.add(f"{city.id}: data contract (BRIEF.md section 5)", f"{len(problems)} problem(s)", "0", not problems)
    rep.notes += [f"contract: {m}" for m in problems[:20]]
    # --- counts
    n_sheets = len(lots["sheets"])
    expected_sheets = len(city.select(only=blocks))
    rep.add(f"{city.id}: blocks and sheets built", f"{len(lots['blocks'])} blocks, {n_sheets} sheets",
            f"{len(blocks)} blocks, {expected_sheets} sheets", len(lots["blocks"]) == len(blocks) and n_sheets == expected_sheets)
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
            f"{len(exp)}" + (f" (brief: {expect_risks})" if expect_risks else ""), got == exp)
    for x in sorted(set(got) - set(exp)) + sorted(set(exp) - set(got)):
        rep.notes.append(f"risk differs: {x} {'built but not expected' if x in got and x not in exp else 'expected but not built'}")
    # --- readings with an outline, location error
    prec = lots["precision"]["sheets"]
    used = sum(p["readings"]["used"] for p in prec.values())
    withp = sum(p["readings"]["with_outline"] for p in prec.values())
    rep.info(f"{city.id}: readings with an outline", f"{withp}/{used} = {withp / max(1, used):.1%}", "about 89% (New Orleans, all blocks)")
    rm = sorted(p["location_error_m"] for p in prec.values() if p["location_error_m"] is not None)
    if rm:
        rep.info(f"{city.id}: median location error", f"{rm[len(rm) // 2]:.2f} m over {len(rm)} sheets", "close to 1.1 m (100 sheets, all blocks)")
    # --- verification
    vpath = city.data / "verification.json"
    if vpath.exists():
        ver = C.read_json(vpath)
        have = {(b["block"], b["year"], b["risk"]["label"]) for b in lots["buildings"] if b["risk"]}
        have |= {(p["block"], p["year"], p["risk"]["label"]) for p in lots["risk_points"]}
        mine = [v for v in ver["risks"] if v["block"] in blocks]
        hit = [v for v in mine if (v["block"], v["year"], v["label"]) in have]
        rep.info(f"{city.id}: verified risks matched in these blocks", f"{len(hit)} of {len(mine)} confirmed entries",
                 "27 of 27 for all blocks (New Orleans)")
        for v in mine:
            if (v["block"], v["year"], v["label"]) not in have:
                rep.notes.append(f"verified risk without a match: {v['block']} {v['year']} «{v['label']}»")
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
    brief_risks = {"new-orleans": 27, "williams": 8}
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
            rep.info(f"{cid}: label matches (house numbers removed, repeats collapsed)", t["label_match"])
            rep.info(f"{cid}: label matches (exact text)", t["label_exact"])
            rep.info(f"{cid}: use matches", t["use_match"])
            rep.info(f"{cid}: risk matches", t["risk_match"])
            rep.info(f"{cid}: risks only in the new readings / only in assets",
                     f"{len(res['risks']['only_in_new'])} / {len(res['risks']['only_in_assets'])}")
    out = write_report(rep, "Data check")
    for a, b, c, d in rep.rows:
        print(f"[{d}] {a}: {b} (expected {c})")
    print(f"check: {rep.failed} failed; report in {out.relative_to(C.root())}")
    return 1 if rep.failed else 0


if __name__ == "__main__":
    sys.exit(main())
