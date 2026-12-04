"""Access to a city's inputs and outputs, and the command-line conventions shared by the tools.

Inputs: assets/<city>/ (read-only). Outputs: data/<city>/. The root can be moved with the
UNDERLOT_ROOT environment variable so tests can run the tools on a small fixture folder.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from . import geo
from .. import params as P

_SHORT = (("Saint", "St"), ("North", "N"), ("Avenue", "Ave"), ("Street", "St"), ("Place", "Pl"))


def short_name(name: str) -> str:
    """Saint -> St, North -> N, Avenue -> Ave, Street -> St, Place -> Pl (whole words)."""
    import re
    out = name
    for long, short in _SHORT:
        out = re.sub(rf"\b{long}\b", short, out)
    return out


def root() -> Path:
    env = os.environ.get("UNDERLOT_ROOT")
    return Path(env) if env else Path(__file__).resolve().parents[2]


def assets_dir(city: str) -> Path:
    return root() / "assets" / city


def data_dir(city: str) -> Path:
    return root() / "data" / city


def work_dir(city: str, *sub: str) -> Path:
    p = data_dir(city) / "work"
    for s in sub:
        p = p / s
    return p


# The published build uses the readings and corrections of assets/. The comparison variant uses the new
# readings (data/<city>/readings/) and the reviewer's corrections, and never touches lots.json.
VARIANTS = ("published", "compare")


def variant_dir(city: str, variant: str, *sub: str) -> Path:
    base = work_dir(city) if variant == "published" else work_dir(city, "compare")
    for s in sub:
        base = base / s
    return base


# ---------------------------------------------------------------- json io
def read_json(path: Path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path: Path, obj, compact: bool = False) -> None:
    """Deterministic JSON: sorted keys are not used (insertion order is stable); fixed separators."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(obj, ensure_ascii=False, indent=2)
    path.write_text(text + "\n", encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- city file
class City:
    def __init__(self, city_id: str):
        self.id = city_id
        self.assets = assets_dir(city_id)
        self.data = data_dir(city_id)
        self.cfg = read_json(self.assets / "city.json")
        self.osm = read_json(self.assets / "osm.json")
        self.extension = self.data / "extension"
        self._extend()
        self.origin = tuple(self.cfg["local_origin"])
        self.blocks: dict = self.cfg["blocks"]
        self.cases: list = self.cfg["cases"]
        self._by_key = {f'{c["block"]}_{c["year"]}': c for c in self.cases}
        # widths and median avenues: city.json plus the approved parameters (deviation 16)
        self.street_widths: dict = {**self.cfg["street_widths_ft"], **P.STREET_WIDTHS_FT.get(city_id, {})}
        self.median_avenues: set = set(self.cfg.get("median_avenues", [])) | set(P.MEDIAN_AVENUES.get(city_id, []))
        self._streets_by_short: dict | None = None
        self.refined_crossings: dict = {}

    def _extend(self) -> None:
        """Blocks added after the delivery (BRIEF.md section 4, "Adding blocks").

        assets/ stays as delivered, so new blocks live in data/<city>/extension/: a city.json with `blocks`,
        `crossings`, `cases`, `street_widths_ft` and, optionally, `description`, `years` and `corridor_cross_streets`, plus an osm.json with
        the `buildings`, `streets` and `crossings` of the new area, and the crops and readings of the new cases.
        Each extension case is marked so its crop and readings are read from the extension folder.
        """
        cfg_path, osm_path = self.extension / "city.json", self.extension / "osm.json"
        if not cfg_path.exists():
            return
        ext = read_json(cfg_path)
        self.cfg = dict(self.cfg)
        self.cfg["blocks"] = {**self.cfg["blocks"], **ext.get("blocks", {})}
        self.cfg["crossings"] = list(self.cfg["crossings"]) + list(ext.get("crossings", []))
        self.cfg["cases"] = list(self.cfg["cases"]) + [{**c, "extension": True} for c in ext.get("cases", [])]
        self.cfg["street_widths_ft"] = {**self.cfg["street_widths_ft"], **ext.get("street_widths_ft", {})}
        for k in ("description", "years"):
            if k in ext:
                self.cfg[k] = ext[k]
        if ext.get("corridor_cross_streets") and self.cfg.get("corridor"):
            cor = dict(self.cfg["corridor"])
            cor["cross_streets"] = list(cor["cross_streets"]) + [s for s in ext["corridor_cross_streets"] if s not in cor["cross_streets"]]
            self.cfg["corridor"] = cor
        if osm_path.exists():
            eo = read_json(osm_path)
            self.osm = dict(self.osm)
            seen = {b["osm_id"] for b in self.osm["buildings"]}
            self.osm["buildings"] = list(self.osm["buildings"]) + [b for b in eo.get("buildings", []) if b["osm_id"] not in seen]
            self.osm["streets"] = list(self.osm["streets"]) + list(eo.get("streets", []))
            self.osm["crossings"] = {**self.osm["crossings"], **eo.get("crossings", {})}

    def case_dir(self, case) -> Path:
        """The folder that holds a case's crop and readings: assets/ for delivered cases, the extension otherwise."""
        return self.extension if case.get("extension") else self.assets

    # --- cases
    def case_key(self, case) -> str:
        return f'{case["block"]}_{case["year"]}'

    def case(self, key: str) -> dict:
        return self._by_key[key]

    def select(self, block: str | None = None, year: int | None = None, only: list[str] | None = None):
        out = []
        for c in self.cases:
            if block and c["block"] != block:
                continue
            if year and c["year"] != year:
                continue
            if only and c["block"] not in only:
                continue
            out.append(c)
        return out

    def crop_path(self, case) -> Path:
        return self.case_dir(case) / case["image"]

    # --- streets and crossings
    def street_width_ft(self, block_id: str, street: str) -> float:
        b = self.blocks[block_id]
        ov = b.get("street_width_overrides_ft", {})
        if street in ov:
            return float(ov[street])
        return float(self.street_widths.get(street, P.TYPICAL_WIDTH_DEFAULT_FT))

    def _meeting_nodes(self, v_street: str, h_street: str) -> list[tuple[float, float]]:
        """Every node (lon, lat) shared by the lines of the two streets in the `streets` of osm.json."""
        if self._streets_by_short is None:
            self._streets_by_short = {}
            for s in self.osm["streets"]:
                self._streets_by_short.setdefault(short_name(s["name"]), []).append({tuple(p) for p in s["line_lonlat"]})
        a = set().union(*self._streets_by_short.get(v_street, [set()]))
        b = set().union(*self._streets_by_short.get(h_street, [set()]))
        return sorted(a & b)

    def crossing_m(self, v_street: str, h_street: str):
        """Crossing of a vertical and a horizontal street in local meters.

        From osm.json `crossings`; but when the two street lines meet at 2 or more nodes the crossing is the mean of
        every one of them (approved deviation 16: osm.json holds one of the two nodes of Franklin Ave).
        """
        for v, h, cid in self.cfg["crossings"]:
            if v == v_street and h == h_street:
                lon, lat = self.osm["crossings"][cid]
                stored = geo.lonlat_to_m(lon, lat, self.origin)
                nodes = self._meeting_nodes(v, h)
                if len(nodes) >= 2:
                    pts = [geo.lonlat_to_m(*p, self.origin) for p in nodes]
                    mean = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
                    shift = ((mean[0] - stored[0]) ** 2 + (mean[1] - stored[1]) ** 2) ** 0.5
                    if shift > 0.5:
                        self.refined_crossings[cid] = {"nodes": len(nodes), "stored_m": [round(c, 2) for c in stored],
                                                       "mean_m": [round(c, 2) for c in mean], "shift_m": round(shift, 1)}
                        return mean
                return stored
        raise KeyError(f"no crossing for {v_street} x {h_street}")

    def block_crossings_m(self, block_id: str):
        s = self.blocks[block_id]["streets"]
        return {
            "nw": self.crossing_m(s["x0"], s["y0"]),
            "ne": self.crossing_m(s["x1"], s["y0"]),
            "se": self.crossing_m(s["x1"], s["y1"]),
            "sw": self.crossing_m(s["x0"], s["y1"]),
        }

    def block_name(self, block_id: str) -> str:
        return self.blocks[block_id]["name"]


# ---------------------------------------------------------------- command line
def tool_parser(name: str, description: str) -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog=f"pipeline.{name}", description=description)
    ap.add_argument("--city", required=True)
    ap.add_argument("--block", help="only this block")
    ap.add_argument("--year", type=int, help="only this year")
    ap.add_argument("--only", help="comma-separated block ids")
    return ap


def selected_cases(city: City, args):
    only = args.only.split(",") if getattr(args, "only", None) else None
    cases = city.select(args.block, args.year, only)
    if not cases:
        raise SystemExit(f"no case matches block={args.block} year={args.year} only={getattr(args, 'only', None)}")
    return cases


def run_cases_parallel(tool: str, city: City, cases, worker, jobs: int, *extra) -> int:
    """Like run_cases, with a module-level worker(city_id, case_key, *extra) -> message run in `jobs` processes.
    Results are printed in case order, so the output does not depend on which process finishes first."""
    if jobs <= 1:
        return run_cases(tool, city, cases, lambda case: worker(city.id, city.case_key(case), *extra))
    from concurrent.futures import ProcessPoolExecutor
    failed = 0
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        futures = [(case, pool.submit(worker, city.id, city.case_key(case), *extra)) for case in cases]
        for case, fut in futures:
            key = city.case_key(case)
            try:
                print(f"{tool} {city.id} {key}: {fut.result()}", flush=True)
            except Exception as e:  # noqa: BLE001
                failed += 1
                print(f"{tool} {city.id} {key}: FAILED {type(e).__name__}: {e}", file=sys.stderr, flush=True)
    return 1 if failed else 0


def run_cases(tool: str, city: City, cases, fn) -> int:
    """Run fn(case) for each case, print one line per case, keep going after a failure. Returns the exit code."""
    failed = 0
    for case in cases:
        key = city.case_key(case)
        try:
            msg = fn(case)
            print(f"{tool} {city.id} {key}: {msg}", flush=True)
        except Exception as e:  # noqa: BLE001 - report the case and the cause, then go on
            failed += 1
            print(f"{tool} {city.id} {key}: FAILED {type(e).__name__}: {e}", file=sys.stderr, flush=True)
    return 1 if failed else 0
