"""Assembly through the tools and the files they write (BRIEF.md 11.2 and section 5)."""
import json
import sys
from pathlib import Path

from conftest import DEFAULT_BUILDINGS, chain, load, make_city, px_lonlat, run

SMALL = ("wood", 850, 800, 900, 850)          # about 9 m2: under 15 m2


def readings():
    return [
        {"point_px": [525, 525], "label": "S. DRY CLEAN'G SOLVENT TK. (3042)", "use": "Dry cleaner with store", "height_ft": 24,
         "material_label": "Br.", "risk": "dry_cleaner", "sure": True, "address": "3042 Fixture St"},
        {"point_px": [525, 606], "label": "2", "use": "Store", "floors": 2, "sure": True},        # 8 px below the brick outline (it ends at 598)
        {"point_px": [725, 525], "label": "D.", "use": "Dwelling", "material_label": "Br.", "sure": False},
        {"point_px": [725, 780], "label": "S.", "use": "Store", "height_ft": 30, "sure": True},
        {"point_px": [1200, 1050], "label": "LOST", "use": "x", "sure": True},                   # in the street
        {"point_px": [908, 825], "label": "NEAR SMALL", "use": "Shed", "sure": True},            # 10 px from a small outline (it ends at 898)
        {"point_px": [875, 825], "label": "IN SMALL", "use": "Shed", "sure": True},
    ]


def build(root, **kw):
    make_city(root, buildings=DEFAULT_BUILDINGS + [SMALL], readings=kw.pop("readings", readings()), **kw)
    chain(root, images=True)
    return load(root, "lots.json")


def by_label(lots, text):
    return next(b for b in lots["buildings"] if text in b["label"])


def exact(lots, label):
    return next(b for b in lots["buildings"] if b["label"] == label)


def test_labels_land_on_the_right_building(root):
    lots = build(root)
    brick = by_label(lots, "DRY CLEAN'G")
    assert brick["material"] == "brick"
    assert brick["label"] == "S. DRY CLEAN'G SOLVENT TK. (3042) | 2"        # inside the outline, and 8 px from it
    assert brick["use"] == "Dry cleaner with store + Store" and brick["address"] == "3042 Fixture St"
    small = by_label(lots, "IN SMALL")
    assert small["area_m2"] < 15 and "NEAR SMALL" not in small["label"]     # outlines under 15 m2 keep only inner labels
    assert not any("LOST" in b["label"] for b in lots["buildings"])
    prec = lots["precision"]["sheets"]["b1_1900"]
    assert prec["readings"]["used"] == 7 and prec["readings"]["without_outline"] == 2   # LOST and NEAR SMALL


def test_building_fields_floors_doubt_and_unlabeled(root):
    lots = build(root)
    brick = by_label(lots, "DRY CLEAN'G")
    assert (brick["floors"], brick["floors_source"]) == (2, "number of floors on the sheet")     # 2 written beats 24'/12
    iron = exact(lots, "S.")
    assert iron["material"] == "iron" and iron["floors"] == 3 and iron["floors_source"] == "derived from the labeled height (30')"
    stone = next(b for b in lots["buildings"] if b["material"] == "stone")
    assert (stone["use"], stone["label"], stone["floors"], stone["floors_source"]) == ("Unlabeled", "", 1, "assumed (no number on the sheet)")
    wood = by_label(lots, "D.")
    assert wood["status"] == "in doubt"
    assert any("unsure" in r for r in wood["doubt_reasons"])
    assert any("disagrees with the written material" in r for r in wood["doubt_reasons"])   # written Br. on a wood outline
    assert brick["status"] == "consistent" and brick["doubt_reasons"] == []


def test_the_risk_has_its_name_detail_evidence_and_reviewer(root):
    lots = build(root, corrections={"changes": [], "risk_points": [], "risk_review": {"fx_review": {"reader": "Fixture Reader", "proposed": 1, "correct": 1}}})
    r = by_label(lots, "DRY CLEAN'G")["risk"]
    assert r["type"] == "dry_cleaner" and r["name"] == "Dry cleaner with solvent tank"
    assert r["detail"] == "Dry cleaner with a solvent tank: chlorinated solvents such as PCE"
    assert r["label"] == "S. DRY CLEAN'G SOLVENT TK."                      # cut before its first " ("
    assert r["evidence"] == "Sheet 12 of 1900: label «S. DRY CLEAN'G SOLVENT TK.» at 3042 Fixture St"
    assert r["source"] == "https://www.loc.gov/item/sanborn00001_001/"
    assert r["read_by"] == "Fixture Reader" and r["reviewed_by"] == "Claude Opus"
    assert lots["precision"]["risk_review"]["proposed"] == 1


def test_a_risk_read_by_the_reviewer_itself_has_no_reviewed_by(root):
    make_city(root, buildings=DEFAULT_BUILDINGS, readings=readings(),
              corrections={"changes": [], "risk_points": [], "risk_review": {"r": {"reader": "Fixture Reader", "proposed": 1, "correct": 1}}})
    run(root, "trace", "--city", "fx")
    for m in ("readings", "widths", "georef"):
        run(root, m, "--city", "fx")
    run(root, "assemble", "--city", "fx", "--reviewer", "Fixture Reader")
    assert by_label(load(root, "lots.json"), "DRY CLEAN'G")["risk"]["reviewed_by"] is None


def test_today_and_iou_come_from_the_osm_footprint(root):
    ring = [px_lonlat(x, y) for x, y in ((450, 450), (600, 450), (600, 600), (450, 600), (450, 450))]
    osm = [{"osm_id": "way/7", "name": "Corner Cafe", "type": "yes", "levels": 2, "outline_lonlat": ring}]
    lots = build(root, osm_buildings=osm)
    brick = by_label(lots, "DRY CLEAN'G")
    assert brick["today"] == {"osm_id": "way/7", "name": "Corner Cafe"} and brick["osm_id"] == "way/7"
    assert brick["iou_osm"] > 0.85
    other = exact(lots, "S.")
    assert other["today"] is None and other["iou_osm"] == 0.0
    assert lots["precision"]["sheets"]["b1_1900"]["osm"]["footprints_matched"] == 1


def test_a_risk_without_an_outline_becomes_a_point(root):
    rs = readings() + [{"point_px": [1200, 700], "label": "GASO. TK. IN GR'D", "use": "Buried tank", "risk": "gas_station", "sure": True}]
    lots = build(root, readings=rs, corrections={"changes": [], "risk_points": [], "risk_review": {}})
    assert len(lots["risk_points"]) == 1
    p = lots["risk_points"][0]
    assert p["use"] == "Buried tank (no color outline: open area)" and p["label"] == "GASO. TK. IN GR'D"
    assert p["risk"]["name"] == "Underground gasoline tank" and p["risk"]["label"] == "GASO. TK. IN GR'D"   # a point keeps its full label
    assert p["id"] == "b1-1900-pt01" and p["risk"]["crop"] == "crops/b1-1900-pt01.jpg"
    assert (root / "data" / "fx" / "crops" / "b1-1900-pt01.jpg").is_file()


def test_the_risk_points_of_corrections_join_the_same_list(root):
    corr = {"changes": [], "risk_review": {}, "risk_points": [
        {"case": "b1_1900", "point_px": [1250, 700], "label": "G.T.", "risk": "gas_station", "use": "Gasoline tank", "reader": "Claude Opus"}]}
    lots = build(root, corrections=corr)
    p = lots["risk_points"][0]
    assert p["read_by"] == "Claude Opus" and p["risk"]["reviewed_by"] is None and p["risk"]["name"] == "Gasoline tank"


def test_a_correction_changes_the_label_as_read(root):
    corr = {"changes": [{"case": "b1_1900", "label_starts_with": "LOST", "set": {"point_px": [775, 825], "use": "Corrected"}, "reason": "x"}],
            "risk_points": [], "risk_review": {}}
    lots = build(root, corrections=corr)
    iron = next(b for b in lots["buildings"] if b["material"] == "iron")
    assert "LOST" in iron["label"] and "Corrected" in iron["use"]


def test_an_outline_covering_the_block_is_discarded_with_its_reason(root):
    make_city(root, buildings=[("wood", 420, 420, 980, 880)], readings=[
        {"point_px": [700, 650], "label": "D.", "use": "Dwelling", "sure": True}])
    chain(root)
    lots = load(root, "lots.json")
    assert lots["buildings"] == []
    d = lots["precision"]["sheets"]["b1_1900"]["discarded_outlines"]
    assert len(d) == 1 and d[0]["reason"].startswith("covers more than 25% of the block area")
    assert lots["precision"]["sheets"]["b1_1900"]["readings"]["without_outline"] == 1


def test_lots_json_follows_the_contract_and_the_files_exist(root):
    lots = build(root)
    ok = run(root, "common.contract", "--city", "fx")
    assert "0 problem(s)" in ok.stdout
    s = lots["sheets"]["b1_1900"]
    assert s["image"] == "sheets/b1_1900_3d.jpg" and not (root / "data" / "fx" / "sheets" / "b1_1900.jpg").exists()   # the 3D version, not the full crop
    assert s["crop_size"] == [1500, 1300] and len(s["corners_m"]) == 4 and len(s["block_m"]) == 4
    broken = json.loads(json.dumps(lots))
    broken["buildings"][0]["material"] = "glass"
    broken["sheets"]["b1_1900"]["image_web"] = "sheets/missing.jpg"
    bad = root / "broken.json"
    bad.write_text(json.dumps(broken), encoding="utf-8")
    r = run(root, "common.contract", "--city", "fx", "--file", str(bad), check=False)
    assert r.returncode == 1
    assert "material" in r.stdout and "image_web" in r.stdout and "sheets/missing.jpg" in r.stdout


def test_history_lists_every_year_of_the_block(root):
    make_city(root, buildings=DEFAULT_BUILDINGS, readings=readings(), extra_cases=())
    # a second year with the same buildings shifted by 3 px, and one year without a sheet
    import shutil
    a = root / "assets" / "fx"
    cfg = json.loads((a / "city.json").read_text(encoding="utf-8"))
    c2 = dict(cfg["cases"][0], year=1910, image="sheets/b1_1910.jpg", readings="readings/b1_1910.json")
    cfg["cases"].append(c2)
    cfg["years"] = [1900, 1910, 1920]
    (a / "city.json").write_text(json.dumps(cfg), encoding="utf-8")
    shutil.copy(a / "sheets" / "b1_1900.jpg", a / "sheets" / "b1_1910.jpg")
    shutil.copy(a / "readings" / "b1_1900.json", a / "readings" / "b1_1910.json")
    doc = json.loads((a / "readings" / "b1_1910.json").read_text(encoding="utf-8"))
    doc["case"] = "b1_1910"
    (a / "readings" / "b1_1910.json").write_text(json.dumps(doc), encoding="utf-8")
    chain(root)
    lots = load(root, "lots.json")
    b = next(x for x in lots["buildings"] if x["year"] == 1900 and x["material"] == "brick")
    years = {h["year"]: h for h in b["history"]}
    assert set(years) == {1900, 1910, 1920} and years[1920]["sheet"] is False
    assert years[1910]["buildings"][0]["id"].startswith("b1-1910") and years[1910]["buildings"][0]["next_door"] is False
    assert years[1900]["buildings"][0]["id"] == b["id"]
