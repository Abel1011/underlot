"""Step 4: review (BRIEF.md section 4, step 4).

    python -m pipeline.review list  --city new-orleans --only c11s,c14n     # risks for the reviewer
    python -m pipeline.review merge --city new-orleans [--variant ...]      # merged corrections

The risk-reviewer agent writes data/<city>/corrections.json. This module merges those corrections with
the ones in assets/ for the comparison variant, applies them to readings, and tells which cases are
covered by a risk review. The published variant uses only the corrections of assets/.
"""
from __future__ import annotations

from .common import city as C

REVIEWER = "Claude Opus"       # approved deviation 8; the build also takes --reviewer


def load_corrections(city: C.City, variant: str) -> dict:
    """Merged corrections. Each entry is tagged with its source file."""
    merged = {"changes": [], "risk_points": [], "risk_review": []}
    files = [("assets", city.assets / "corrections.json"), ("data", city.data / "corrections.json")]
    for source, path in files:
        if not path.exists():
            continue
        doc = C.read_json(path)
        # data/<city>/corrections.json: entries with "published": true correct the delivered readings and apply to
        # both variants; the others (the reviewer's decisions on new readings) apply only to the comparison.
        keep = lambda e: source == "assets" or variant == "compare" or e.get("published") is True   # noqa: E731
        for ch in doc.get("changes", []):
            if keep(ch):
                merged["changes"].append({**ch, "source": source})
        for pt in doc.get("risk_points", []):
            if keep(pt):
                merged["risk_points"].append({**pt, "source": source})
        for key, rv in (doc.get("risk_review") or {}).items():
            if source == "assets" or variant == "compare" or rv.get("published") is True:
                merged["risk_review"].append({"key": key, **rv, "source": source})
    return merged


def apply_changes(readings: list[dict], case_key: str, corrections: dict) -> list[dict]:
    """Apply `changes` to the readings of a case: `label_starts_with` is tested on the label as read."""
    out = []
    for r in readings:
        r = dict(r)
        original = r.get("label") or ""
        for ch in corrections["changes"]:
            if ch["case"] == case_key and original.startswith(ch["label_starts_with"]):
                r.update(ch["set"])
                r.setdefault("corrections", []).append(
                    {"source": ch["source"], "set": ch["set"], "reason": ch.get("reason")})
        out.append(r)
    return out


def case_risk_points(case_key: str, corrections: dict) -> list[dict]:
    return [p for p in corrections["risk_points"] if p["case"] == case_key]


def reviewed_by(case_key: str, reader: str | None, corrections: dict, reviewer: str) -> str | None:
    """The reviewer's name for a risk of this case, or None.

    A risk read by the reviewer itself carries no reviewed_by. A risk from a case covered by risk_review
    (by case key or by its reader) carries the reviewer's name.
    """
    if reader == reviewer:
        return None
    for rv in corrections["risk_review"]:
        if rv["key"] == case_key or rv.get("reader") == reader:
            return reviewer
    return None


def review_totals(corrections: dict) -> dict:
    proposed = sum(int(rv.get("proposed", 0)) for rv in corrections["risk_review"])
    correct = sum(int(rv.get("correct", 0)) for rv in corrections["risk_review"])
    return {"reviews": [{"key": rv["key"], "reader": rv.get("reader"), "proposed": rv.get("proposed"),
                         "correct": rv.get("correct"), "source": rv["source"]} for rv in corrections["risk_review"]],
            "proposed": proposed, "correct": correct}


# ---------------------------------------------------------------- command line
def main(argv=None) -> int:
    ap = C.tool_parser("review", "Merge corrections and list the risks for the reviewer (step 4).")
    ap.add_argument("action", choices=["list", "merge"])
    ap.add_argument("--variant", choices=C.VARIANTS, default="published")
    args = ap.parse_args(argv)
    city = C.City(args.city)

    if args.action == "merge":
        merged = load_corrections(city, args.variant)
        C.write_json(C.variant_dir(args.city, args.variant) / "corrections.merged.json", merged)
        print(f"review merge {city.id} {args.variant}: {len(merged['changes'])} changes, "
              f"{len(merged['risk_points'])} risk points, {len(merged['risk_review'])} reviews")
        return 0

    # list: every reading with a risk (after the corrections of assets/), new reading and assets reading side by side
    from . import readings as R
    cases = C.selected_cases(city, args)
    assets_corr = load_corrections(city, "published")
    lines = ["# Risks proposed for review", "",
             f"City: {city.id}. Cases: {', '.join(city.case_key(c) for c in cases)}.", "",
             "| Case | Source | Label | Use | Risk | Point | Sure |", "|---|---|---|---|---|---|---|"]
    n = 0
    for case in cases:
        key = city.case_key(case)
        for variant in ("compare", "published"):
            imp = R.import_readings(city, case, variant)
            for r in apply_changes([x for x in imp["readings"] if "discarded" not in x and "skipped" not in x],
                                   key, assets_corr):
                if r.get("risk"):
                    n += 1
                    lines.append(f"| {key} | {imp['source']} ({imp['reader']}) | {r['label']} | {r.get('use','')} | "
                                 f"{r['risk']} | {r['point_px']} | {r.get('sure')} |")
            if variant == "compare" and imp["source"] == "assets":
                break          # no new reading: the assets rows are already listed
    out = C.root() / "reports" / f"risk-candidates-{city.id}.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"review list {city.id}: {n} proposed risks written to reports/{out.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
