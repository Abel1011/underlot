"""Tracing and georeference through their command line (BRIEF.md 11.2)."""
import numpy as np

from conftest import EDGES, FACING, PPF, chain, load, make_city, run, true_transform


def test_each_building_becomes_one_outline_with_its_material(root):
    make_city(root)
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    mats = sorted(o["material"] for o in t["outlines"])
    assert mats == ["brick", "iron", "stone", "wood"]          # one per building, none for the yard or the paper
    # ids are <block>-<year>-NN by rows of 40 px from the top, then left to right
    ids = [o["id"] for o in t["outlines"]]
    assert sorted(ids) == ids and ids[0] == "b1-1900-01" and len(set(ids)) == 4
    by_pos = sorted(t["outlines"], key=lambda o: (int(np.mean([p[1] for p in o["polygon"]]) // 40), np.mean([p[0] for p in o["polygon"]])))
    assert [o["id"] for o in by_pos] == ids
    brick = next(o for o in t["outlines"] if o["material"] == "brick")
    xs = [p[0] for p in brick["polygon"]]
    ys = [p[1] for p in brick["polygon"]]
    assert 440 <= min(xs) <= 455 and 595 <= max(xs) <= 610 and 440 <= min(ys) <= 455 and 595 <= max(ys) <= 610
    # nothing covers the block, so no yard outline
    block_px = (EDGES["x1"] - EDGES["x0"]) * (EDGES["y1"] - EDGES["y0"])
    assert all(o["area_px"] < 0.25 * block_px for o in t["outlines"])


def test_crayon_mark_and_thin_strip_are_dropped_with_their_reasons(root):
    make_city(root)
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    reasons = sorted(d["reason"] for d in t["dropped"])
    assert reasons == ["crayon mark", "strip"]
    crayon = next(d for d in t["dropped"] if d["reason"] == "crayon mark")
    strip = next(d for d in t["dropped"] if d["reason"] == "strip")
    assert crayon["material"] == "brick" and strip["material"] == "wood"
    cx = np.mean([p[0] for p in crayon["polygon"]])
    assert 850 < cx < 950                                       # the crayon mark, not a building


def test_block_edges_and_facing_edges_snap_to_the_long_lines(root):
    make_city(root)
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    for k in ("x0", "x1", "y0", "y1"):
        assert abs(t["edges"][k] - EDGES[k]) <= 3, (k, t["edges"][k])
        assert t["snapped"][k] is True
        assert abs(t["facing"][k] - FACING[k]) <= 3, (k, t["facing"][k])


def test_yellowed_paper_does_not_turn_into_wood(root):
    make_city(root)
    run(root, "trace", "--city", "fx")
    t = load(root, "work/trace/b1_1900.json")
    assert t["params"]["color"]["yellowed_paper"] is True
    assert 46 <= t["params"]["color"]["wood_s_min"] <= 120
    assert sum(1 for o in t["outlines"] if o["material"] == "wood") == 1


def test_georeference_recovers_the_similarity_and_reports_the_rmse(root):
    make_city(root)
    chain(root)                                                 # trace, readings, widths, georef, assemble
    g = load(root, "work/georef/b1_1900.json")
    assert g["kind"] == "similarity" and g["rmse_m"] is not None and g["rmse_m"] < 0.1
    M, T = np.array(g["matrix"]), true_transform()
    pts = np.array([[0, 0], [1500, 0], [1500, 1300], [0, 1300], [700, 650], [123, 987]], float)
    got = pts @ M[:, :2].T + M[:, 2]
    want = pts @ T[:, :2].T + T[:, 2]
    assert np.abs(got - want).max() < 0.1                       # within 0.1 m everywhere on the crop
    assert abs(g["scale"]["px_per_ft_georef"] - PPF) < 0.05 and abs(g["scale"]["ratio"] - 1) < 0.01
