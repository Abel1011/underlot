"""data/cities.json (BRIEF.md section 5) and the empty pipeline_check.json of a city without a comparison.

    python -m pipeline.cities
"""
from __future__ import annotations

from .common import city as C


def main(argv=None) -> int:
    root = C.root()
    out = []
    for assets in sorted((root / "assets").iterdir()):
        if not (assets / "city.json").exists():
            continue
        city = C.City(assets.name)
        if not (city.data / "lots.json").exists():
            continue
        lots = C.read_json(city.data / "lots.json")
        cov = C.read_json(city.data / "coverage.json")
        cfg = city.cfg
        out.append({
            "id": cfg["id"], "name": cfg["name"], "short_name": cfg["short_name"], "description": cfg["description"],
            "center": cfg["center"], "tank_registry": cfg["tank_registry"], "located_sheets": len(cov["sheets"]),
            "blocks_processed": len(lots["blocks"]), "years": lots["years"],
        })
        if not (city.data / "pipeline_check.json").exists():
            C.write_json(city.data / "pipeline_check.json", {"date": None, "cases": {}, "totals": {"compared": 0}})
    C.write_json(root / "data" / "cities.json", out)
    print(f"cities: {len(out)} cities: " + ", ".join(f"{c['id']} ({c['blocks_processed']} blocks, {c['located_sheets']} located sheets)" for c in out))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
