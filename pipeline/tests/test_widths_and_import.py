"""Street widths and reading import through their command line (BRIEF.md 11.2)."""
import json

from conftest import make_city, run, load


def widths(root, label_ft):
    make_city(root, label_ft=label_ft)
    run(root, "trace", "--city", "fx")
    run(root, "readings", "--city", "fx")
    run(root, "widths", "--city", "fx")
    return load(root, "work/widths/b1_1900.json")["sides"]


def test_a_width_within_10_percent_of_the_label_is_consistent(root):
    sides = widths(root, 40)
    for k, s in sides.items():
        assert abs(s["measured_ft"] - 40) < 1, (k, s)
        assert s["labeled_ft"] == 40 and s["status"] == "consistent", (k, s)
    # a label 4 ft off (10%) is still consistent
    sides = widths(root / "b", 43)
    assert all(s["status"] == "consistent" for s in sides.values())


def test_a_width_outside_10_percent_of_the_label_is_in_doubt(root):
    sides = widths(root, 50)
    assert all(s["status"] == "in doubt" and s["delta_pct"] < -15 for s in sides.values())


def test_a_label_inside_the_crossing_square_of_two_streets_is_skipped(root):
    make_city(root)
    p = root / "assets" / "fx" / "readings" / "b1_1900.json"
    doc = json.loads(p.read_text(encoding="utf-8"))
    # an avenue-width label sits where the west street meets the north street; it comes first in the file
    doc["street_width_labels"].insert(0, {"text": "128'", "point_px": [300, 300]})
    p.write_text(json.dumps(doc), encoding="utf-8")
    run(root, "trace", "--city", "fx")
    run(root, "readings", "--city", "fx")
    run(root, "widths", "--city", "fx")
    sides = load(root, "work/widths/b1_1900.json")["sides"]
    for k in ("x0", "y0"):                                  # both streets own that corner
        assert sides[k]["labeled_ft"] == 40, (k, sides[k])
        assert sides[k]["status"] == "consistent"
        assert sides[k]["labels_skipped"] == [{"text": "128'", "point_px": [300, 300], "reason": "inside the crossing square of two streets"}]
    assert sides["x1"]["labels_skipped"] == [] and sides["y1"]["labels_skipped"] == []


def test_no_label_and_hidden_far_side_statuses(root):
    make_city(root)
    # remove the labels and the facing edge of the west side from the fixture
    p = root / "assets" / "fx" / "readings" / "b1_1900.json"
    doc = json.loads(p.read_text(encoding="utf-8"))
    doc["street_width_labels"] = []
    p.write_text(json.dumps(doc), encoding="utf-8")
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    t["facing"]["x0"] = None
    (root / "data" / "fx" / "work" / "trace" / "b1_1900.json").write_text(json.dumps(t), encoding="utf-8")
    run(root, "readings", "--city", "fx")
    run(root, "widths", "--city", "fx")
    sides = load(root, "work/widths/b1_1900.json")["sides"]
    assert sides["x0"]["status"] == "far side not visible" and sides["x0"]["measured_ft"] is None
    assert sides["x0"]["center_px"] == 400 - 40 / 2 * 5            # block edge plus half the typical width, outward
    assert {sides[k]["status"] for k in ("x1", "y0", "y1")} == {"no label"}


def test_import_discards_a_point_outside_the_crop_nulls_an_unknown_risk_and_drops_a_color_material(root):
    rs = [
        {"point_px": [5000, 100], "label": "OUTSIDE", "use": "x", "risk": None, "sure": True},
        {"point_px": [525, 525], "label": "S.", "use": "Store", "risk": "unknown_risk", "material_label": "pink", "material": "brick", "sure": True},
        {"point_px": [725, 525], "label": "D.", "use": "Dwelling", "risk": "gas_station", "material_label": "Br.", "sure": True,
         "address": "12 Back St (fondo)"},
        {"point_px": [725, 725], "label": "OTHER", "use": "x", "block": "zz", "year": 1900, "sure": True},
        {"point_px": [725, 725], "label": "OTHER YEAR", "use": "x", "block": "b1", "year": 1888, "sure": True},
        {"point_px": [725, 725], "label": "C.B. WALL", "use": "Wall", "material_label": "C.B.", "sure": True},
    ]
    make_city(root, readings=rs)
    run(root, "readings", "--city", "fx")
    imp = load(root, "work/imported/b1_1900.json")
    by = {r["label"]: r for r in imp["readings"]}
    assert "outside the" in by["OUTSIDE"]["discarded"] and "5000" in by["OUTSIDE"]["discarded"]
    assert by["S."]["risk"] is None and by["S."]["risk_was"] == "unknown_risk"
    assert "material_label" not in by["S."] and by["S."]["material_label_dropped"] == "pink"
    assert by["D."]["material_label"] == "Br." and by["D."]["risk"] == "gas_station"
    assert by["OTHER"]["skipped"].startswith("belongs to zz_1900")
    assert by["OTHER YEAR"]["skipped"].startswith("belongs to b1_1888")
    assert by["C.B. WALL"]["material_label"] == "C.B."
    # the Spanish in an address is mapped to US English and reported
    assert by["D."]["address"] == "12 Back St (rear)"
    assert imp["mapped"] == [{"index": 2, "field": "address", "from": "12 Back St (fondo)", "to": "12 Back St (rear)"}]
    # the raw reader file is not rewritten
    raw = json.loads((root / "assets" / "fx" / "readings" / "b1_1900.json").read_text(encoding="utf-8"))
    assert raw["readings"][1]["risk"] == "unknown_risk"
