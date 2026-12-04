"""The driver of `npm run pipeline`: every step of BRIEF.md section 4, in the order of execution.

    python -m pipeline.run [--city new-orleans] [--only c11s,c14n] [--reviewer "Claude Opus"] [--compare]

Order per case: trace (2) -> readings import (3) -> widths (5) -> georef (6) -> assemble (7) -> images (8).
The published data uses the readings and corrections of assets/. --compare also refreshes the reader agreement
of the test blocks (the new readings, never part of the published data). The driver never calls the agents.
Exit code 1 when any step failed; the other cases still run.
"""
from __future__ import annotations

import sys

from . import assemble, georef, images, readings, trace, widths
from .common import city as C


def run_city(city_id: str, only: str | None, reviewer: str, compare: bool) -> int:
    base = ["--city", city_id] + (["--only", only] if only else [])
    code = 0
    code |= trace.main(base)
    code |= readings.main(base)
    code |= widths.main(base)
    code |= georef.main(base)
    # assembly and images need every case of a block, so they stop here when an earlier step failed
    if code:
        print(f"run {city_id}: stopped before assemble because an earlier step failed", file=sys.stderr)
        return 1
    code |= assemble.main(base + ["--reviewer", reviewer])
    code |= images.main(base)
    if compare:
        from . import compare as cmp
        code |= cmp.main(["--city", city_id, "--only", only or ",".join(C.City(city_id).blocks), "--reviewer", reviewer])
    return code


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.run")
    ap.add_argument("--city", action="append", help="city id (repeatable); default: every city in assets/")
    ap.add_argument("--only", help="comma-separated block ids")
    ap.add_argument("--reviewer", default="Claude Opus")
    ap.add_argument("--compare", action="store_true")
    args = ap.parse_args(argv)
    cities = args.city or sorted(p.name for p in (C.root() / "assets").iterdir() if (p / "city.json").exists())
    code = 0
    for cid in cities:
        code |= run_city(cid, args.only, args.reviewer, args.compare)
    return 1 if code else 0


if __name__ == "__main__":
    sys.exit(main())
