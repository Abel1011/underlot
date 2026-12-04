"""Export the risk labels of the assets (after their corrections) to risk_labels.json.

Run by hand when the assets change:  python pipeline/tests/fixtures/export_risks.py
The result is a test fixture for the key vectors. It reads assets/ and writes only next to this file.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent / "risk_labels.json"

out = []
for city in ("new-orleans", "williams"):
    base = ROOT / "assets" / city
    cfg = json.loads((base / "city.json").read_text(encoding="utf-8"))
    corr = json.loads((base / "corrections.json").read_text(encoding="utf-8"))
    for case in cfg["cases"]:
        key = f'{case["block"]}_{case["year"]}'
        doc = json.loads((base / case["readings"]).read_text(encoding="utf-8"))
        for r in doc["readings"]:
            rr = dict(r)
            for ch in corr["changes"]:
                if ch["case"] == key and (r.get("label") or "").startswith(ch["label_starts_with"]):
                    rr.update(ch["set"])
            if rr.get("risk"):
                out.append({"city": city, "case": key, "label": rr["label"], "use": rr.get("use", ""), "risk": rr["risk"]})
    for p in corr["risk_points"]:
        out.append({"city": city, "case": p["case"], "label": p["label"], "use": p["use"], "risk": p["risk"]})
OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"risk_labels.json: {len(out)} risk labels")
