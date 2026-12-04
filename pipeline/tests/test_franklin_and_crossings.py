"""Franklin Ave (128 ft, divided) and crossings that are one node in osm.json (approved deviation 16), plus the neighbor
risk that another block claims (BRIEF.md 11.2, trapezoids). The first tests run on the real city file."""
import json

from conftest import PROJECT, load, lonlat, make_city, oim_points, patch_city, run, true_transform


def inspect(block):
    return json.loads(run(PROJECT, "blocks", "inspect", "--city", "new-orleans", "--block", block).stdout)


def test_franklin_ave_is_128_ft_and_a_divided_avenue_on_the_four_blocks_that_touch_it():
    for block, side in (("c07s", "x0"), ("c07n", "x0"), ("m395", "x1"), ("m368", "x1")):
        d = inspect(block)
        assert d["streets"][side] == "Franklin Ave"
        assert d["widths_ft"][side] == 128.0 and "Franklin Ave" in d["median_avenues"], block
    assert inspect("m395")["widths_ft"]["y1"] == 128.0                      # St Claude Ave stays as it was
    assert inspect("c11s")["widths_ft"] == {"x0": 50.0, "x1": 50.0, "y0": 128.0, "y1": 50.0}     # other blocks are unchanged


def test_a_crossing_that_is_one_node_is_the_mean_of_every_node_where_the_street_lines_meet():
    d = inspect("c07s")
    ref = d["refined_crossings"]
    assert list(ref) == ["Franklin Ave x N Rampart St"]
    r = ref["Franklin Ave x N Rampart St"]
    assert r["nodes"] == 2 and 10 < r["shift_m"] < 12                            # osm.json holds one of the two nodes, 22 m apart
    mean = [(a + b) / 2 for a, b in zip(r["stored_m"], r["mean_m"])]
    assert max(abs(a - b) for a, b in zip(r["mean_m"], d["crossings_m"]["sw"])) < 0.01   # the polygon uses the mean
    assert list(inspect("m395")["refined_crossings"]) == ["Franklin Ave x Marais St"]
    assert inspect("c11s")["refined_crossings"] == {}                           # a crossing that already agrees is not touched


def test_the_real_polygon_is_inset_by_half_the_new_width():
    d = inspect("m368")
    # Franklin Ave (x1 of m368) is 128 ft: its half width, 19.5 m, is taken off the east side
    poly = d["polygon_m"]
    assert len(poly) == 4 and d["area_m2"] > 1000 and d["declared_trapezoid"] is True
    ne, se = d["crossings_m"]["ne"], d["crossings_m"]["se"]
    assert abs(((ne[0] - poly[1][0]) ** 2 + (ne[1] - poly[1][1]) ** 2) ** 0.5) > 19.0      # the corner moved inward by at least 19 m


def test_a_street_line_crossing_at_two_nodes_in_a_fixture_gives_the_mean(root):
    # the divided "West St" is drawn as two lines; osm.json stores one of its two crossings with "North St"
    make_city(root)
    a = root / "assets" / "fx" / "osm.json"
    osm = json.loads(a.read_text(encoding="utf-8"))
    T = true_transform()
    # the south crossing: "North" would become "N" in the short form, "South" and "West" keep their names
    n1 = osm["crossings"]["West St x South St"]
    n2 = [float(v) for v in lonlat(*(T[:, :2] @ [300 + 100, 1000] + T[:, 2]))]   # a second node 100 px east
    osm["streets"] = [{"name": "West Street", "type": "x", "line_lonlat": [n1, n2]},
                      {"name": "South Street", "type": "x", "line_lonlat": [n1, [n1[0] + 0.001, n1[1]]]},
                      {"name": "South Street", "type": "x", "line_lonlat": [n2, [n2[0] + 0.001, n2[1]]]}]
    a.write_text(json.dumps(osm), encoding="utf-8")
    patch_city(root, lambda cfg: cfg["blocks"]["b1"].update(trapezoid=True, georeference="oim_control_points"))
    patch_city(root, lambda cfg: cfg["cases"][0].update(oim={"slug": "s", "offset": [0, 0], "control_points": oim_points(5)}))
    d = json.loads(run(root, "blocks", "inspect", "--city", "fx", "--block", "b1").stdout)
    r = d["refined_crossings"]["West St x South St"]
    assert r["nodes"] == 2 and 2.5 < r["shift_m"] < 3.5                          # 100 px at 0.061 m/px: the mean is 3.05 m away
