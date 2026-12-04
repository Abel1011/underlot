"""Reader agreement (BRIEF.md 11.4) through the compare tool and the file it writes."""
import json

from conftest import chain, load, make_city, run

# delivered readings, one per building: brick, wood, stone, iron
ASSETS = [
    {"point_px": [525, 525], "label": "3000-02 D D", "use": "Dwelling", "sure": True},
    {"point_px": [725, 525], "label": "1029 1/3 A.", "use": "Dwelling", "sure": True},
    {"point_px": [525, 775], "label": "S. 21'", "use": "Dwelling", "sure": True},
    {"point_px": [725, 775], "label": "S.", "use": "Dwelling", "sure": True},
]
# new readings of the same sheet: house numbers written apart, repeats not written, one different label
NEW = [
    {"point_px": [525, 525], "label": "D", "use": "Dwelling", "sure": True},
    {"point_px": [725, 525], "label": "A.", "use": "Dwelling", "sure": True},
    {"point_px": [525, 775], "label": "S. 21'", "use": "Dwelling", "sure": True},
    {"point_px": [725, 775], "label": "D.", "use": "Dwelling", "sure": True},
]


def compare(root):
    make_city(root, readings=ASSETS)
    chain(root)
    new_dir = root / "data" / "fx" / "readings"
    new_dir.mkdir(parents=True)
    (new_dir / "b1_1900.json").write_text(json.dumps({"case": "b1_1900", "reader": "New Reader", "readings": NEW,
                                                      "street_width_labels": []}), encoding="utf-8")
    run(root, "compare", "--city", "fx", "--only", "b1")
    return load(root, "pipeline_check.json")


def test_labels_match_without_house_numbers_and_repeats_and_exact_text_is_the_second_number(root):
    res = compare(root)
    t = res["totals"]
    assert t["compared"] == 4
    assert t["label_match"] == 3        # "3000-02 D D" ~ "D", "1029 1/3 A." ~ "A.", "S. 21'" = "S. 21'"; "S." vs "D." differ
    assert t["label_exact"] == 1        # only "S. 21'" is the same text
    assert t["use_match"] == 4 and t["risk_match"] == 4
    assert t["only_new"] == 0 and t["only_assets"] == 0
    assert "label_close" not in t
    c = res["cases"]["b1_1900"]
    assert (c["label_match"], c["label_exact"], c["compared"]) == (3, 1, 4)


def test_the_rule_is_written_in_the_output(root):
    res = compare(root)
    assert "house numbers" in res["rule"] and "collapsed" in res["rule"] and "label_exact" in res["rule"]
    assert res["reviewer"] == "Claude Opus" and res["city"] == "fx"


def test_the_comparison_never_changes_the_published_data(root):
    make_city(root, readings=ASSETS)
    chain(root)
    before = (root / "data" / "fx" / "lots.json").read_bytes()
    (root / "data" / "fx" / "readings").mkdir(parents=True)
    (root / "data" / "fx" / "readings" / "b1_1900.json").write_text(json.dumps(
        {"case": "b1_1900", "reader": "New Reader", "readings": NEW, "street_width_labels": []}), encoding="utf-8")
    run(root, "compare", "--city", "fx", "--only", "b1")
    assert (root / "data" / "fx" / "lots.json").read_bytes() == before
    assert (root / "data" / "fx" / "work" / "compare" / "lots.json").is_file()
