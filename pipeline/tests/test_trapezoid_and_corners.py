"""Trapezoid blocks (OIM affine, real polygon, neighbor margin) and tracing without corners (BRIEF.md 11.2)."""
import numpy as np

from conftest import DEFAULT_BUILDINGS, EDGES, FACING, chain, load, make_city, oim_points, patch_city, run, true_transform


def as_trapezoid(cfg, n_points=5, west_ft=None):
    cfg["blocks"]["b1"]["trapezoid"] = True
    cfg["blocks"]["b1"]["georeference"] = "oim_control_points"
    if west_ft:
        cfg["blocks"]["b1"]["street_width_overrides_ft"] = {"West St": west_ft}
    cfg["cases"][0]["oim"] = {"slug": "fx_1900", "offset": [0, 0], "control_points": oim_points(n_points)}


def trapezoid_city(root, n_points=5, west_ft=None, **kw):
    make_city(root, **kw)
    patch_city(root, lambda cfg: as_trapezoid(cfg, n_points, west_ft))


def test_the_oim_affine_recovers_the_transform_and_reports_the_rmse(root):
    trapezoid_city(root)
    chain(root)
    g = load(root, "work/georef/b1_1900.json")
    assert g["kind"] == "oim_affine" and g["rmse_m"] is not None and g["rmse_m"] < 0.05
    M, T = np.array(g["matrix"]), true_transform()
    pts = np.array([[0, 0], [1500, 0], [1500, 1300], [0, 1300], [700, 650]], float)
    assert np.abs(pts @ M[:, :2].T + M[:, 2] - (pts @ T[:, :2].T + T[:, 2])).max() < 0.1


def test_three_control_points_fit_exactly_so_the_rmse_is_not_measurable(root):
    trapezoid_city(root, n_points=3)
    chain(root)
    g = load(root, "work/georef/b1_1900.json")
    assert g["kind"] == "oim_affine" and g["rmse_m"] is None
    assert load(root, "lots.json")["precision"]["sheets"]["b1_1900"]["location_error_m"] is None


def test_the_trapezoid_polygon_is_the_inset_crossings(root):
    trapezoid_city(root)
    chain(root)
    s = load(root, "lots.json")["sheets"]["b1_1900"]
    T = true_transform()
    want = np.array([(400, 400), (1000, 400), (1000, 900), (400, 900)], float) @ T[:, :2].T + T[:, 2]
    assert np.abs(np.array(s["block_m"]) - want).max() < 0.1       # 40 ft streets: half a street is the traced edge


def test_street_width_overrides_move_the_polygon_and_neighbor_outlines_and_readings_are_set_apart(root):
    # the west street is declared 72 ft wide: the real polygon starts at x = 480 px while the traced edge stays on the line at 400
    neighbor = ("wood", 405, 450, 445, 600)                       # its center is 4.6 m outside the real polygon
    rs = [
        {"point_px": [525, 525], "label": "S.", "use": "Store", "sure": True},
        {"point_px": [425, 525], "label": "GAS & OIL", "use": "Filling station", "risk": "gas_station", "sure": True},
    ]
    trapezoid_city(root, west_ft=72, buildings=DEFAULT_BUILDINGS + [neighbor], readings=rs)
    chain(root)
    lots = load(root, "lots.json")
    prec = lots["precision"]["sheets"]["b1_1900"]
    assert any(d["reason"].startswith("neighbor margin") for d in prec["discarded_outlines"])
    assert prec["neighbor_readings"] == {"count": 1, "risks": [{"label": "GAS & OIL", "risk": "gas_station", "point_px": [425, 525]}]}
    assert prec["readings"]["used"] == 1                           # the neighbor's reading is counted apart
    assert lots["risk_points"] == [] and not any(b["risk"] for b in lots["buildings"])
    assert not any("GAS" in b["label"] for b in lots["buildings"])
    T = true_transform()
    assert abs(np.array(lots["sheets"]["b1_1900"]["block_m"])[0] - (np.array([480, 400]) @ T[:, :2].T + T[:, 2])).max() < 0.1


def test_tracing_without_corners_finds_the_streets_between_long_lines(root):
    make_city(root, corners=False)
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    for k in ("x0", "x1", "y0", "y1"):
        assert abs(t["edges"][k] - EDGES[k]) <= 3 and t["snapped"][k] is True, (k, t["edges"], t["snapped"])
        assert abs(t["facing"][k] - FACING[k]) <= 3
    assert sorted(o["material"] for o in t["outlines"]) == ["brick", "iron", "stone", "wood"]


def test_a_street_with_color_in_it_is_not_a_gap_so_the_outermost_line_is_the_edge(root):
    # the west street is filled with wood color: no street is found on that side
    make_city(root, corners=False, buildings=DEFAULT_BUILDINGS + [("strip", 210, 0, 390, 1299)])
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    assert t["snapped"]["x0"] is False and t["facing"]["x0"] is None
    assert abs(t["edges"]["x0"] - FACING["x0"]) <= 3               # the outermost long line (x = 200)
    assert t["snapped"]["x1"] is True and abs(t["edges"]["x1"] - EDGES["x1"]) <= 3
