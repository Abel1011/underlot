"""The driver of `npm run pipeline`: every step of BRIEF.md section 4, in the order of execution.

    python -m pipeline.run [--city new-orleans] [--only c11s,c14n] [--reviewer "Claude Opus"] [--jobs 4]

Order per case: trace (2) -> readings import (3) -> widths (5) -> georef (6); then per city: assemble (7), images (8),
coverage (9) and the verification sample (10); at the end cities.json. When a city has new readings in
data/<city>/readings/ (the test blocks) the comparison of the reader agreement is refreshed too; it never changes
the published data. The driver never calls the agents. Exit code 1 when any step failed; the other cases still run.
"""
from __future__ import annotations

import sys

from . import assemble, cities, compare, coverage, georef, images, readings, sample, trace, widths
from .common import city as C


def new_reading_blocks(city_id: str, only: str | None) -> list[str]:
    city = C.City(city_id)
    folder = city.data / "readings"
    if not folder.exists():
        return []
    blocks = sorted({c["block"] for c in city.cases if (folder / f"{city.case_key(c)}.json").exists()})
    return [b for b in blocks if not only or b in only.split(",")]


def run_city(city_id: str, only: str | None, reviewer: str, jobs: int = 1) -> int:
    base = ["--city", city_id] + (["--only", only] if only else [])
    code = 0
    code |= trace.main(base + ["--jobs", str(jobs)])
    code |= readings.main(base)
    code |= widths.main(base)
    code |= georef.main(base)
    # assembly needs every case of a block, so it stops here when an earlier step failed
    if code:
        print(f"run {city_id}: stopped before assemble because an earlier step failed", file=sys.stderr)
        return 1
    code |= assemble.main(base + ["--reviewer", reviewer])
    code |= images.main(base + ["--jobs", str(jobs)])
    if not only:                       # coverage, verification and the sample describe the whole city
        code |= coverage.main(["--city", city_id])
        code |= sample.main(["--city", city_id])
    blocks = new_reading_blocks(city_id, only)
    if blocks:
        code |= compare.main(["--city", city_id, "--only", ",".join(blocks), "--reviewer", reviewer])
    return code


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.run")
    ap.add_argument("--city", action="append", help="city id (repeatable); default: every city in assets/")
    ap.add_argument("--only", help="comma-separated block ids")
    ap.add_argument("--reviewer", default="Claude Opus")
    ap.add_argument("--jobs", type=int, default=1, help="trace and write images with this many processes")
    args = ap.parse_args(argv)
    ids = args.city or sorted(p.name for p in (C.root() / "assets").iterdir() if (p / "city.json").exists())
    code = 0
    for cid in ids:
        code |= run_city(cid, args.only, args.reviewer, args.jobs)
    if not args.only:
        code |= cities.main([])
        if len(ids) > 1:
            from . import contractdoc
            code |= contractdoc.main([])
    return 1 if code else 0


if __name__ == "__main__":
    sys.exit(main())
