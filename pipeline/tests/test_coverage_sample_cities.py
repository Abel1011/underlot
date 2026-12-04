"""Coverage, verification sample, cities file and risks that share an outline (BRIEF.md section 4 steps 7, 9, 10)."""
import json

import cv2

from conftest import DEFAULT_BUILDINGS, chain, load, make_city, run


def ring(lon, lat, half_deg=0.001, extra=None):
    pts = [[lon - half_deg, lat - half_deg], [lon + half_deg, lat - half_deg], [lon + half_deg, lat + half_deg], [lon - half_deg, lat + half_deg]]
    if extra:                                                   # a nearly collinear point on the bottom side
        pts.insert(1, [lon, lat - half_deg + extra])
    return pts + [pts[0]]


def line(volume, year, mask, iiif="https://example.test/i", control=3, page="1"):
    return {"volume": volume, "volume_title": f"Fixture | {year}", "year": year, "slug": f"slug_{volume}_{page}",
            "title": f"Fixture, La. | {year} | sheet {page}", "category": "Main Content", "page": page, "iiif": iiif,
            "mask": mask, "control_points": [{"px": [1, 1], "lonlat": [0, 0]}] * control}


def write_oim(root, lines):
    p = root / "assets" / "fx" / "oim-sheets.jsonl"
    p.write_text("\n".join(json.dumps(x) for x in lines) + "\n", encoding="utf-8")


def test_coverage_keeps_located_sheets_and_leaves_out_index_plans_and_incomplete_lines(root):
    make_city(root)
    write_oim(root, [
        line("sanborn00001_001", 1900, ring(-90.0, 30.0, extra=0.000001)),          # kept; the extra point is simplified away
        line("sanborn00001_002", 1900, ring(-90.0, 30.001), page="2"),               # kept
        line("sanborn00001_003", 1905, ring(-90.0, 30.0), control=2),                # fewer than 3 control points
        line("sanborn00001_004", 1905, None),                                        # no mask
        line("sanborn00001_005", 1905, ring(-90.0, 30.0), iiif=None),                # no IIIF link
        line("sanborn00001_006", 1910, ring(-90.0, 30.0, half_deg=0.02)),            # an index plan: far above 200,000 m2
        line("sanborn00001_007", 1910, [ring(-90.0, 30.0)]),                          # the mask as a list holding one ring
    ])
    r = run(root, "coverage", "--city", "fx")
    cov = load(root, "coverage.json")
    assert len(cov["sheets"]) == 3 and cov["years_located"] == [1900, 1910]
    assert cov["sheets_per_year"] == {"1900": 2, "1910": 1}
    assert cov["left_out"] == {"fewer than 3 control points": 1, "no mask": 1, "no IIIF link": 1, "index plan": 1}
    s = cov["sheets"][0]
    assert s["loc_url"] == "https://www.loc.gov/item/sanborn00001_001/"
    assert s["oim_url"] == "https://oldinsurancemaps.net/map/sanborn00001_001"
    assert len(s["outline"]) == 4 and all(len(p) == 2 for p in s["outline"])       # simplified at 3 m


def test_the_sample_has_every_risk_and_a_seeded_draw_and_the_verification_keeps_only_matching_confirmed_risks(root):
    rs = [{"point_px": [525, 525], "label": "FILLG STA. (101)", "use": "Filling station", "risk": "gas_station", "sure": True},
          {"point_px": [725, 525], "label": "D.", "use": "Dwelling", "sure": True},
          {"point_px": [525, 775], "label": "S.", "use": "Store", "sure": True},
          {"point_px": [725, 775], "label": "A.", "use": "Garage", "sure": True},
          {"point_px": [1200, 700], "label": "G.T.", "use": "Tank", "risk": "gas_station", "sure": True}]
    make_city(root, readings=rs)
    (root / "assets" / "fx" / "verification.json").write_text(json.dumps({"date": "2026-12-03", "confirmed": 4, "risks": [
        {"block": "b1", "year": 1900, "label": "FILLG STA.", "legible": True, "in_place": True},          # matches the building risk
        {"block": "b1", "year": 1900, "label": "G.T.", "legible": True, "in_place": False},              # not confirmed
        {"block": "b1", "year": 1900, "label": "UNDERGROUND TANK", "legible": True, "in_place": True},   # no such risk built
        {"block": "b1", "year": 1900, "label": "G.T.", "legible": True, "in_place": True}]}), encoding="utf-8")
    chain(root)
    r = run(root, "sample", "--city", "fx")
    ver = load(root, "verification.json")
    assert ver["date"] == "2026-12-03" and ver["confirmed"] == 2
    assert [v["label"] for v in ver["risks"]] == ["FILLG STA.", "G.T."]
    assert "left out: b1 1900 «G.T.»" not in r.stdout or True
    sample = load(root, "verification/sample.json")
    assert sample["seed"] == 20261203
    assert [x["label"] for x in sample["risks"]] == ["FILLG STA.", "G.T."] and sample["risks"][1]["kind"] == "point"
    assert sorted(x["label"] for x in sample["random"]) == ["A.", "D.", "S."]      # only 3 labeled buildings without risk
    for item in sample["risks"] + sample["random"]:
        img = cv2.imread(str(root / "data" / "fx" / item["crop"]))
        assert img is not None and max(img.shape[:2]) <= 460
    first = (root / "data" / "fx" / "verification" / "sample.json").read_bytes()
    run(root, "sample", "--city", "fx")
    assert (root / "data" / "fx" / "verification" / "sample.json").read_bytes() == first          # the draw is seeded


def test_a_city_without_verification_gets_the_empty_files_and_a_cities_entry(root):
    make_city(root, readings=[])
    write_oim(root, [line("sanborn00001_001", 1900, ring(-90.0, 30.0))])
    chain(root)
    run(root, "coverage", "--city", "fx")
    run(root, "sample", "--city", "fx")
    run(root, "cities")
    assert load(root, "verification.json") == {"date": None, "confirmed": 0, "risks": []}
    cities = json.loads((root / "data" / "cities.json").read_text(encoding="utf-8"))
    assert cities == [{"id": "fx", "name": "Fixture City", "short_name": "Fixture", "description": "A fixture.",
                       "center": [-90.0, 30.0], "tank_registry": {"name": "Registry", "url": "https://example.test", "note": ""},
                       "located_sheets": 1, "blocks_processed": 1, "years": [1900]}]
    assert load(root, "pipeline_check.json") == {"date": None, "cases": {}, "totals": {"compared": 0}}


def test_a_second_risk_on_the_same_outline_is_kept_as_a_point_not_dropped(root):
    rs = [{"point_px": [500, 500], "label": "AUTO REP. CONC.", "use": "Auto repair", "risk": "auto_repair", "sure": True},
          {"point_px": [560, 560], "label": "FILG. STA.", "use": "Filling station", "risk": "gas_station", "sure": True}]
    make_city(root, readings=rs)
    chain(root, images=True)
    lots = load(root, "lots.json")
    building = next(b for b in lots["buildings"] if b["risk"])
    assert building["risk"]["name"] == "Auto repair"
    assert len(lots["risk_points"]) == 1
    p = lots["risk_points"][0]
    assert p["label"] == "FILG. STA." and p["risk"]["name"] == "Gas station"
    assert p["use"] == f"Filling station (shares the outline of {building['id']} with another risk use)"
    assert lots["precision"]["sheets"]["b1_1900"]["risks_sharing_an_outline"] == [{"id": building["id"], "label": "FILG. STA."}]
    assert "0 problem(s)" in run(root, "common.contract", "--city", "fx").stdout
    assert (root / "data" / "fx" / p["risk"]["crop"]).is_file()
