"""The corridor generator on the real city file, one block end to end, determinism and bad inputs (BRIEF.md 11.2)."""
import hashlib
import json
import shutil
from pathlib import Path

import pytest

from conftest import PROJECT, chain, load, make_city, run


def digest(folder: Path):
    return {str(p.relative_to(folder)): hashlib.sha1(p.read_bytes()).hexdigest() for p in sorted(folder.rglob("*")) if p.is_file()}


def test_every_c_block_of_new_orleans_is_generated_by_the_corridor_rule():
    r = run(PROJECT, "blocks", "generate", "--city", "new-orleans")           # reads the real city.json and osm.json
    assert "43 generated, 43 in city.json" in r.stdout          # 27 delivered and 16 added (approved deviation 19)
    assert "c blocks of city.json not generated: none" in r.stdout
    assert "c blocks with other streets: none" in r.stdout
    assert "generated but not in city.json: ['c05n', 'c05s', 'c06n', 'c06s']" in r.stdout    # the m394..m369 positions


def test_the_trapezoid_flag_of_city_json_is_the_authority_and_the_computed_ones_are_reported():
    r = run(PROJECT, "blocks", "check", "--city", "new-orleans")
    assert "declared=True osm_rule=True crop_rule=True" in r.stdout            # m395, m368, c07s agree on all three
    assert "c04n: declared=False osm_rule=False crop_rule=True" in r.stdout    # a finding, not a failure
    assert r.returncode == 0


@pytest.mark.slow
def test_c11s_goes_from_assets_to_data_and_validates(tmp_path):
    base = tmp_path
    src = PROJECT / "assets" / "new-orleans"
    dst = base / "assets" / "new-orleans"
    (dst / "readings").mkdir(parents=True)
    (dst / "sheets").mkdir()
    for name in ("city.json", "osm.json", "corrections.json"):
        shutil.copy(src / name, dst / name)
    (base / "data" / "new-orleans").mkdir(parents=True)                       # the approved corrections of the author
    shutil.copy(PROJECT / "data" / "new-orleans" / "corrections.json", base / "data" / "new-orleans" / "corrections.json")
    for year in (1893, 1896, 1908, 1951):
        shutil.copy(src / "readings" / f"c11s_{year}.json", dst / "readings")
        shutil.copy(src / "sheets" / f"c11s_{year}.jpg", dst / "sheets")
    run(base, "run", "--city", "new-orleans", "--only", "c11s")
    lots = load(base, "lots.json", "new-orleans")
    assert list(lots["blocks"]) == ["c11s"] and sorted(lots["sheets"]) == ["c11s_1893", "c11s_1896", "c11s_1908", "c11s_1951"]
    assert 400 <= len(lots["buildings"]) <= 800
    risks = [b for b in lots["buildings"] if b["risk"]]
    # the second reading of the station at 3060 (on the concrete-block building) loses its risk: one station, one risk
    assert sorted((b["year"], b["risk"]["name"]) for b in risks) == [
        (1908, "Machine shop"), (1951, "Dry cleaner with solvent tank"), (1951, "Gas station")]
    assert next(b for b in risks if b["risk"]["name"] == "Gas station")["label"].startswith("1  FILLG STA.")
    dry = next(b for b in risks if "DRY CLEAN" in b["label"])
    assert dry["year"] == 1951 and dry["risk"]["reviewed_by"] == "Claude Opus" and dry["risk"]["read_by"] == "Claude Sonnet"
    assert (base / "data" / "new-orleans" / dry["risk"]["crop"]).is_file()
    for key, p in lots["precision"]["sheets"].items():
        assert p["location_error_m"] is not None and p["location_error_m"] < 3, (key, p["location_error_m"])
        assert 0.97 <= p["scale_ratio"] <= 1.03
    assert lots["precision"]["risk_review"]["proposed"] == 41          # 25 delivered and 16 of the added blocks (deviation 19)
    ok = run(base, "common.contract", "--city", "new-orleans")
    assert "0 problem(s)" in ok.stdout
    chk = run(base, "check", "--city", "new-orleans", "--only", "c11s")
    assert "0 failed" in chk.stdout
    assert "[PASS] example «3042 St Claude Ave · dry cleaner» resolves to exactly one building" in chk.stdout
    # a second run on the same inputs writes byte-identical files
    first = digest(base / "data")
    run(base, "run", "--city", "new-orleans", "--only", "c11s")
    assert digest(base / "data") == first


def test_a_failing_case_is_reported_and_the_other_cases_still_run(root):
    make_city(root, extra_cases=(1901,))                    # the 1901 crop does not exist
    r = run(root, "trace", "--city", "fx", check=False)
    assert r.returncode == 1
    assert "b1_1901" in r.stderr and "FAILED" in r.stderr
    assert (root / "data" / "fx" / "work" / "trace" / "b1_1900.json").is_file()      # the good case was still traced
    r = run(root, "run", "--city", "fx", check=False)
    assert r.returncode == 1 and not (root / "data" / "fx" / "lots.json").exists()  # run stops before assemble


def test_an_unknown_block_is_an_error(root):
    make_city(root)
    r = run(root, "trace", "--city", "fx", "--block", "nope", check=False)
    assert r.returncode != 0 and "no case matches" in (r.stderr + r.stdout)


def test_the_tools_never_write_in_assets(root):
    make_city(root)
    before = digest(root / "assets")
    chain(root, images=True)
    assert digest(root / "assets") == before
    assert not any((root / "data" / "fx" / "sheets").glob("b1_1900.jpg"))          # the full crop is not copied
