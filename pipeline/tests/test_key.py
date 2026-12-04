"""The Python Sanborn key reproduces the JavaScript reference on every vector (BRIEF.md section 6)."""
import json
import subprocess
import sys
from pathlib import Path

FIX = Path(__file__).parent / "fixtures"
ROOT = Path(__file__).resolve().parents[2]


def run_key(vectors, tmp_path):
    src = tmp_path / "in.json"
    out = tmp_path / "out.json"
    src.write_text(json.dumps(vectors), encoding="utf-8")
    r = subprocess.run([sys.executable, "-m", "pipeline.common.key", "--vectors", str(src), "--out", str(out)],
                       cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stderr
    return json.loads(out.read_text(encoding="utf-8"))


def test_vectors_match_the_javascript_reference(tmp_path):
    vectors = json.loads((FIX / "key_vectors.json").read_text(encoding="utf-8"))
    assert len(vectors) >= 35 + 20
    got = run_key(vectors, tmp_path)
    assert len(got) == len(vectors)
    bad = []
    for v, g in zip(vectors, got):
        if g["entries"] != v["entries"] or (v.get("type") and (g["name"], g["detail"]) != (v["name"], v["detail"])):
            bad.append((v["label"], v["entries"], g["entries"], v.get("name"), g.get("name")))
    assert not bad, bad[:5]


def test_every_asset_risk_gets_a_name_from_the_table(tmp_path):
    risks = json.loads((FIX / "risk_labels.json").read_text(encoding="utf-8"))
    assert len(risks) == 35                      # 27 New Orleans + 8 Williams (BRIEF.md 11.3)
    got = run_key([{"type": r["risk"], "label": r["label"], "use": r["use"]} for r in risks], tmp_path)
    names = {g["name"] for g in got}
    allowed = {"Underground gasoline tank", "Fuel tank", "Dry cleaner with solvent tank", "Solvent tank", "Dye room",
               "Blacksmith", "Machine shop", "Gasoline tank", "Auto repair with painting", "Gas station",
               "Auto repair", "Dry cleaner", "Foundry"}
    assert names <= allowed


def test_known_label_examples(tmp_path):
    got = run_key([
        {"type": "gas_station", "label": "FUEL TANK · GASOLINE ENG.", "use": ""},
        {"type": "dry_cleaner", "label": "S  DRY CLEAN'G. CONC. SOLVENT TK FL. 1ST.", "use": "Dry cleaner with store"},
        {"type": "gas_station", "label": "CONC. F.", "use": "Filling station booth"},
        {"type": None, "label": "S  DRY CLEAN'G. CONC. SOLVENT TK FL. 1ST."},
    ], tmp_path)
    assert got[0]["name"] == "Fuel tank"
    assert got[1]["name"] == "Dry cleaner with solvent tank"
    assert got[2]["name"] == "Gas station" and got[2]["entries"] == []       # no risk abbreviation in the label
    # "S" has no period in this label, so the S. entry does not match; the others come in label order, once each
    assert got[3]["entries"] == ["DRY CLEAN'G", "SOLVENT TK."]
