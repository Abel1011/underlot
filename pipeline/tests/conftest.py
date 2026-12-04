"""Fixtures for the pipeline tests: a small synthetic city that the tools run on through their command line.

Every test builds its own folder (UNDERLOT_ROOT) so nothing touches data/ or assets/ of the project.
The synthetic crop has yellowed paper, buildings of the four Sanborn colors with ink outlines, long street lines,
a yard, a red crayon mark and a thin strip.
"""
from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

PROJECT = Path(__file__).resolve().parents[2]

# local frame of the synthetic city
ORIGIN = (-90.0, 30.0)
PPF = 5.0                       # px per ft (the scale bar)
M_PER_PX = 0.3048 / PPF
THETA = math.radians(10)        # rotation of the sheet on the map
OFFSET_M = (100.0, 50.0)        # where the crop's (0, 0) falls, in meters
CROP = (1500, 1300)             # width, height in px
# block edges and facing edges (px): streets are 40 ft = 200 px wide
EDGES = {"x0": 400, "x1": 1000, "y0": 400, "y1": 900}
FACING = {"x0": 200, "x1": 1200, "y0": 200, "y1": 1100}


def hsv(h, s, v):
    return tuple(int(x) for x in cv2.cvtColor(np.uint8([[[h, s, v]]]), cv2.COLOR_HSV2BGR)[0, 0])


PAPER = hsv(22, 40, 225)           # yellowed paper
COLORS = {
    "brick": hsv(175, 90, 235), "wood": hsv(26, 120, 230), "stone": hsv(100, 60, 200),
    "iron": (150, 150, 150),
    "crayon": hsv(175, 140, 210),      # a bright red crayon stroke, 25 below the brick brightness
    "strip": hsv(26, 120, 230),        # wood color 4 ft wide, without an outline
}
NO_OUTLINE = ("crayon", "strip")       # color laid on the paper, not a drawn building
INK = (20, 20, 20)

DEFAULT_BUILDINGS = [
    ("brick", 450, 450, 600, 600), ("wood", 650, 450, 800, 600),
    ("stone", 450, 700, 600, 850), ("iron", 650, 700, 800, 850),
    ("crayon", 850, 450, 950, 550),         # a red crayon mark on the yard
    ("strip", 850, 600, 870, 800),          # a 4 ft strip of wood color on the yard
]


def true_transform():
    """Crop px (y down) to meters: the transform the georeference must recover."""
    c, s = math.cos(THETA), math.sin(THETA)
    a, b = M_PER_PX * c, M_PER_PX * s
    # X = a x + b y + tx ; Y = b x - a y + ty  (y flipped), with the crop (0, 0) at OFFSET_M
    return np.array([[a, b, OFFSET_M[0]], [b, -a, OFFSET_M[1]]])


def draw_sheet(path: Path, buildings=None, size=CROP, extra_lines=()):
    w, h = size
    img = np.full((h, w, 3), PAPER, np.uint8)
    for orient, pos in extra_lines:                  # full-length decoy lines, e.g. the sides of an empty lot
        if orient == "h":
            cv2.line(img, (0, pos), (w - 1, pos), INK, 3)
        else:
            cv2.line(img, (pos, 0), (pos, h - 1), INK, 3)
    for kind, x0, y0, x1, y1 in (buildings if buildings is not None else DEFAULT_BUILDINGS):
        cv2.rectangle(img, (x0, y0), (x1, y1), COLORS[kind], -1)
        if kind not in NO_OUTLINE:
            cv2.rectangle(img, (x0, y0), (x1, y1), INK, 3)
    for key in ("x0", "x1"):
        for x in (EDGES[key], FACING[key]):
            cv2.line(img, (x, 0), (x, h - 1), INK, 3)
    for key in ("y0", "y1"):
        for y in (EDGES[key], FACING[key]):
            cv2.line(img, (0, y), (w - 1, y), INK, 3)
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(path), img, [cv2.IMWRITE_JPEG_QUALITY, 95])


def px_lonlat(x, y):
    """Longitude and latitude of a crop pixel under the true transform."""
    T = true_transform()
    X, Y = T[:, :2] @ np.array([x, y], float) + T[:, 2]
    return lonlat(X, Y)


def lonlat(x_m, y_m):
    lon0, lat0 = ORIGIN
    return [lon0 + x_m / (math.cos(math.radians(lat0)) * 111_320.0), lat0 + y_m / 110_574.0]


def make_city(root: Path, buildings=None, readings=None, label_ft=40, extra_cases=(), corrections=None,
              osm_buildings=None, city_id="fx", corners=True, extra_lines=()) -> Path:
    """Write assets/<city_id>/ for a one-block city with one case (b1_1900), and return that folder."""
    a = root / "assets" / city_id
    (a / "sheets").mkdir(parents=True, exist_ok=True)
    (a / "readings").mkdir(parents=True, exist_ok=True)
    draw_sheet(a / "sheets" / "b1_1900.jpg", buildings, extra_lines=extra_lines)
    T = true_transform()
    centers = {"nw": (300, 300), "ne": (1100, 300), "se": (1100, 1000), "sw": (300, 1000)}
    pts_m = {k: (T[:, :2] @ np.array(v) + T[:, 2]).tolist() for k, v in centers.items()}
    cases = [{
        "block": "b1", "year": 1900, "sheet_number": "12", "volume": "sanborn00001_001", "title": "Fixture, La. | 1900 | sheet 12",
        "iiif": "https://example.test/iiif/1", "loc_url": "https://www.loc.gov/item/sanborn00001_001/",
        "image": "sheets/b1_1900.jpg", "readings": "readings/b1_1900.json",
        "crop_to_sheet": [[1, 0, 100], [0, 1, 100]], "px_per_ft": PPF,
        "block_corners_px": {k: list(v) for k, v in centers.items()},
    }]
    for yr in extra_cases:                       # a case whose crop does not exist
        c = dict(cases[0], year=yr, image=f"sheets/b1_{yr}.jpg", readings=f"readings/b1_{yr}.json")
        cases.append(c)
    if not corners:
        for c in cases:
            c.pop("block_corners_px")
    cfg = {
        "id": city_id, "name": "Fixture City", "short_name": "Fixture", "state": "LA", "description": "A fixture.",
        "local_origin": list(ORIGIN), "center": list(ORIGIN), "years": [1900] + list(extra_cases),
        "tank_registry": {"name": "Registry", "url": "https://example.test", "note": ""},
        "sources": {"sheets": "Fixture sheets", "georeference": "Fixture control points"},
        "street_widths_ft": {"West St": 40, "East St": 40, "North St": 40, "South St": 40},
        "median_avenues": [],
        "crossings": [["West St", "North St", "West St x North St"], ["East St", "North St", "East St x North St"],
                      ["East St", "South St", "East St x South St"], ["West St", "South St", "West St x South St"]],
        "blocks": {"b1": {"name": "Fixture block", "streets": {"x0": "West St", "x1": "East St", "y0": "North St", "y1": "South St"}}},
        "cases": cases,
    }
    (a / "city.json").write_text(json.dumps(cfg), encoding="utf-8")
    crossings = {"West St x North St": lonlat(*pts_m["nw"]), "East St x North St": lonlat(*pts_m["ne"]),
                 "East St x South St": lonlat(*pts_m["se"]), "West St x South St": lonlat(*pts_m["sw"])}
    osm = {"source": "Fixture OSM", "buildings": osm_buildings or [], "streets": [], "crossings": crossings}
    (a / "osm.json").write_text(json.dumps(osm), encoding="utf-8")
    rd = readings if readings is not None else []
    (a / "readings" / "b1_1900.json").write_text(json.dumps({
        "case": "b1_1900", "reader": "Fixture Reader", "readings": rd,
        "street_width_labels": [{"text": f"{label_ft}'", "point_px": [300, 600]}, {"text": f"{label_ft}'", "point_px": [1100, 600]},
                                {"text": f"{label_ft}'", "point_px": [700, 300]}, {"text": f"{label_ft}'", "point_px": [700, 1000]}]}),
        encoding="utf-8")
    (a / "corrections.json").write_text(json.dumps(corrections or {"changes": [], "risk_points": [], "risk_review": {}}), encoding="utf-8")
    return a


def patch_city(root: Path, fn, city_id="fx"):
    """Edit the fixture's city.json in place: fn(cfg) changes the dict."""
    p = root / "assets" / city_id / "city.json"
    cfg = json.loads(p.read_text(encoding="utf-8"))
    fn(cfg)
    p.write_text(json.dumps(cfg), encoding="utf-8")


def oim_points(n=5):
    """OIM control points of the fixture case: crop px carried to sheet px by crop_to_sheet (+100, +100)."""
    crop_pts = [(300, 300), (1100, 300), (1100, 1000), (300, 1000), (700, 650)][:n]
    return [{"px": [x + 100, y + 100], "lonlat": px_lonlat(x, y)} for x, y in crop_pts]


def run(root: Path, module: str, *args: str, check=True, env=None):
    """Run `python -m pipeline.<module> ...` with the fixture root. Returns the CompletedProcess."""
    env = dict(os.environ, UNDERLOT_ROOT=str(root), PYTHONIOENCODING="utf-8", **(env or {}))
    r = subprocess.run([sys.executable, "-m", f"pipeline.{module}", *args], cwd=PROJECT, env=env,
                       capture_output=True, text=True, encoding="utf-8")
    if check:
        assert r.returncode == 0, f"{module} failed:\n{r.stdout}\n{r.stderr}"
    return r


def chain(root: Path, city="fx", images=False):
    """Run every step in the order of execution, in one process (the driver of `npm run pipeline` for block b1).
    The images step always runs with it, so `images` is kept only for readability at the call site."""
    run(root, "run", "--city", city, "--only", "b1")


def load(root: Path, rel: str, city="fx"):
    return json.loads((root / "data" / city / rel).read_text(encoding="utf-8"))


@pytest.fixture
def root(tmp_path):
    return tmp_path
