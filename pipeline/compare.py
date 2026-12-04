"""Reader agreement of the test blocks (BRIEF.md section 11.4) -> data/<city>/pipeline_check.json.

    python -m pipeline.compare --city new-orleans --only c11s,c14n

The published data is built from the readings of assets/. This tool builds the same blocks again from the new
readings (data/<city>/readings/) and the reviewer's corrections, in work/compare/, and measures how the new
readings agree with the delivered ones. It never changes lots.json.
"""
from __future__ import annotations

import datetime as dt
import difflib
import re

from . import assemble as A
from . import georef as G
from . import readings as R
from . import widths as W
from .common import city as C

RULE = ("A new reading and a reading of assets/ are compared when they fall on the same traced outline. Within an "
        "outline the readings are paired one to one, best label similarity first (on the label key below). `label_pairs` "
        "counts the pairs where both readings have a label (not empty); `label_match` counts, among those pairs, the "
        "ones whose label keys are equal; `label_match_all` is the same count over every compared pair (the figure "
        "before labels were required). The label key is the label in uppercase with house numbers "
        "and address ranges removed (3 to 5 digits, with a range such as -02, a fraction such as 1/3 or a half sign), "
        "parentheses left empty removed, punctuation and spaces removed, and repeated abbreviations collapsed "
        "(\"D D\" and \"D\" give the same key). `label_exact` also counts the pairs whose labels are equal as text, "
        "after uppercasing and keeping only letters and digits. A pair matches in `use` when the texts are equal in "
        "that same way, and in `risk` when the risk types are equal (null counts as a value). Readings that find no "
        "partner are counted as only_new or only_assets, and readings outside every outline are counted apart. Risks "
        "are matched by the building (outline) or point they land on.")

_HOUSE_NO = re.compile(r"\b\d{3,5}(?!\d)(?:\s*[-–]\s*\d{1,5}(?!\d))?(?:\s*\d/\d|\s*½)?")
_EMPTY_PARENS = re.compile(r"\(\s*[,;]?\s*\)")


def norm(s) -> str:
    """Exact text, case and punctuation aside: uppercase letters and digits only."""
    return re.sub(r"[^A-Z0-9]", "", (s or "").upper())


def label_key(label) -> str:
    """The label without house numbers and address ranges, with repeated abbreviations collapsed."""
    t = _HOUSE_NO.sub(" ", (label or "").upper())
    t = _EMPTY_PARENS.sub(" ", t)
    out = []
    for word in t.split():
        w = re.sub(r"[^A-Z0-9]", "", word)
        if w and (not out or out[-1] != w):
            out.append(w)
    return "".join(out)


def similarity(a, b) -> float:
    return difflib.SequenceMatcher(None, label_key(a), label_key(b)).ratio()


def pair_on_outline(new: list[dict], old: list[dict]):
    """Pair readings one to one by label similarity (best first). Returns (pairs, only_new, only_old)."""
    cands = []
    for i, a in enumerate(new):
        for j, b in enumerate(old):
            cands.append((similarity(a["label"], b["label"]), -i, -j, i, j))
    cands.sort(reverse=True)
    used_n, used_o, pairs = set(), set(), []
    for _r, _a, _b, i, j in cands:
        if i in used_n or j in used_o:
            continue
        used_n.add(i)
        used_o.add(j)
        pairs.append((new[i], old[j]))
    return pairs, [a for i, a in enumerate(new) if i not in used_n], [b for j, b in enumerate(old) if j not in used_o]


def build_variant(city: C.City, blocks: list[str], variant: str, reviewer: str) -> dict:
    """Import, widths, georef and assemble for the given blocks and variant (trace is shared)."""
    for case in city.select(only=blocks):
        key = city.case_key(case)
        imp = R.import_readings(city, case, variant)
        C.write_json(C.variant_dir(city.id, variant, "imported") / f"{key}.json", imp)
        trace = C.read_json(C.work_dir(city.id, "trace") / f"{key}.json")
        sides = W.side_widths(city, case, trace, imp.get("street_width_labels", []))
        widths = {"case": key, "sides": sides}
        C.write_json(C.variant_dir(city.id, variant, "widths") / f"{key}.json", widths)
        C.write_json(C.variant_dir(city.id, variant, "georef") / f"{key}.json", G.similarity_case(city, case, widths))
    return A.build(city, blocks, variant, reviewer)


def risk_list(lots: dict) -> list[dict]:
    out = []
    for b in lots["buildings"]:
        if b["risk"]:
            out.append({"block": b["block"], "year": b["year"], "label": b["risk"]["label"], "type": b["risk"]["type"],
                        "name": b["risk"]["name"], "where": b["id"]})
    for p in lots["risk_points"]:
        out.append({"block": p["block"], "year": p["year"], "label": p["risk"]["label"], "type": p["risk"]["type"],
                    "name": p["risk"]["name"], "where": p["id"]})
    return sorted(out, key=lambda r: (r["block"], r["year"], r["label"]))


def measure(city: C.City, blocks: list[str], reviewer: str) -> dict:
    new_cases = [c for c in city.select(only=blocks) if (city.data / "readings" / f"{city.case_key(c)}.json").exists()]
    if not new_cases:
        raise SystemExit("no new readings in data/<city>/readings/ for these blocks")
    new_blocks = sorted({c["block"] for c in new_cases})
    cmp_lots = build_variant(city, new_blocks, "compare", reviewer)
    owners_new = cmp_lots.pop("_owners")
    for k in ("_point_px", "_mapped"):
        cmp_lots.pop(k)
    C.write_json(C.variant_dir(city.id, "compare") / "lots.json", cmp_lots, compact=True)
    pub = C.read_json(city.data / "lots.json")
    owners_old = C.read_json(C.work_dir(city.id) / "assembled.extra.json")["_owners"]

    cases, tot = {}, dict(compared=0, label_pairs=0, label_match=0, label_match_all=0, label_exact=0, use_match=0,
                          risk_match=0, only_new=0, only_assets=0,
                          outside_new=0, outside_assets=0, readings_new=0, readings_assets=0)
    for case in new_cases:
        key = city.case_key(case)
        on, oo = owners_new[key], owners_old[key]
        by_o_new, by_o_old, out_new, out_old = {}, {}, 0, 0
        for r in on:
            (by_o_new.setdefault(r["outline"], []) if r["outline"] else None)
            if r["outline"]:
                by_o_new[r["outline"]].append(r)
            else:
                out_new += 1
        for r in oo:
            if r["outline"]:
                by_o_old.setdefault(r["outline"], []).append(r)
            else:
                out_old += 1
        c = dict(compared=0, label_pairs=0, label_match=0, label_match_all=0, label_exact=0, use_match=0, risk_match=0,
                 only_new=0, only_assets=0)
        for oid in set(by_o_new) | set(by_o_old):
            pairs, only_n, only_o = pair_on_outline(by_o_new.get(oid, []), by_o_old.get(oid, []))
            for a, b in pairs:
                c["compared"] += 1
                same_key = label_key(a["label"]) == label_key(b["label"])
                c["label_match_all"] += same_key
                if (a["label"] or "").strip() and (b["label"] or "").strip():
                    c["label_pairs"] += 1
                    c["label_match"] += same_key
                c["label_exact"] += norm(a["label"]) == norm(b["label"])
                c["use_match"] += norm(a["use"]) == norm(b["use"])
                c["risk_match"] += a["risk"] == b["risk"]
            c["only_new"] += len(only_n)
            c["only_assets"] += len(only_o)
        c.update(readings_new=len(on), readings_assets=len(oo), outside_new=out_new, outside_assets=out_old,
                 location_error_m_assets=pub["precision"]["sheets"][key]["location_error_m"],
                 location_error_m_new=cmp_lots["precision"]["sheets"][key]["location_error_m"])
        cases[key] = c
        for k in tot:
            tot[k] += c[k]

    rn, ro = risk_list(cmp_lots), [r for r in risk_list(pub) if r["block"] in new_blocks]
    where = lambda r: (r["block"], r["year"], r["where"])                          # noqa: E731
    only_new = [r for r in rn if where(r) not in {where(x) for x in ro}]
    only_old = [r for r in ro if where(r) not in {where(x) for x in rn}]
    newest = max((city.data / "readings" / f"{city.case_key(c)}.json").stat().st_mtime for c in new_cases)
    return {
        "date": dt.date.fromtimestamp(newest).isoformat(), "city": city.id, "rule": RULE, "reviewer": reviewer,
        "cases": cases, "totals": tot,
        "risks": {"assets": ro, "new": rn, "only_in_new": only_new, "only_in_assets": only_old},
    }


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.compare")
    ap.add_argument("--city", required=True)
    ap.add_argument("--only", required=True, help="comma-separated block ids")
    ap.add_argument("--reviewer", default="Claude Opus")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    res = measure(city, args.only.split(","), args.reviewer)
    C.write_json(city.data / "pipeline_check.json", res)
    t = res["totals"]
    print(f"compare {city.id}: {t['compared']} readings compared on the same outline; label {t['label_match']} of {t['label_pairs']} labeled pairs "
          f"(all pairs {t['label_match_all']}, exact text {t['label_exact']}), "
          f"use {t['use_match']}, risk {t['risk_match']}; only new {t['only_new']}, only assets {t['only_assets']}")
    print(f"  risks: {len(res['risks']['new'])} new, {len(res['risks']['assets'])} in assets; "
          f"only in new {len(res['risks']['only_in_new'])}, only in assets {len(res['risks']['only_in_assets'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
