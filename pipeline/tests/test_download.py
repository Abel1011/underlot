"""The crop download tool against a local fake IIIF server. It never contacts the Library of Congress."""
import json
import math
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import cv2
import numpy as np

from conftest import ORIGIN, lonlat, run

SHEET_W, SHEET_H = 4096, 3584
K = 6.0                                    # sheet px per meter
THETA = math.radians(8)
T0 = (900.0, 700.0)
BLOCK_M = {"nw": (0.0, 80.0), "ne": (100.0, 80.0), "se": (100.0, 0.0), "sw": (0.0, 0.0)}      # a 100 x 80 m block


def to_sheet(x, y):
    """Meters to sheet px: a similarity with the y flip."""
    c, s = math.cos(THETA), math.sin(THETA)
    return (K * (c * x + s * y) + T0[0], K * (s * x - c * y) + T0[1] + SHEET_H * 0.4)


def make_sheet():
    img = np.full((SHEET_H, SHEET_W, 3), 235, np.uint8)
    for gx in range(0, SHEET_W, 128):
        cv2.line(img, (gx, 0), (gx, SHEET_H), (120, 120, 120), 1)
    for gy in range(0, SHEET_H, 128):
        cv2.line(img, (0, gy), (SHEET_W, gy), (120, 120, 120), 1)
    return img


class Fake(BaseHTTPRequestHandler):
    lock = threading.Lock()
    sheet = make_sheet()
    log = []
    script = []            # answers for the first tiles asked, in order of arrival: "500" or "429"
    assigned = {}          # tile -> its scripted answer, given once

    def log_message(self, *a):
        pass

    def do_GET(self):
        Fake.log.append((self.path, self.headers.get("User-Agent")))
        if self.path.endswith("/info.json"):
            body = json.dumps({"width": SHEET_W, "height": SHEET_H}).encode()
            return self.reply(200, body, "application/json")
        try:
            x, y, w, h = (int(v) for v in self.path.split("/")[-4].split(","))
        except Exception:
            return self.reply(404, b"")
        key = (x, y)
        with Fake.lock:
            if key not in Fake.assigned and Fake.script:
                Fake.assigned[key] = Fake.script.pop(0)
            answer = Fake.assigned.pop(key, None)
        if answer == "429":
            self.send_response(429)
            self.send_header("Retry-After", "0")
            self.end_headers()
            return
        if answer == "500":
            return self.reply(500, b"")
        ok, buf = cv2.imencode(".jpg", Fake.sheet[y:y + h, x:x + w])
        return self.reply(200, buf.tobytes(), "image/jpeg")

    def reply(self, code, body, ctype="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def build_city(root, base):
    a = root / "assets" / "fx"
    a.mkdir(parents=True)
    xs = [(-60, -60), (160, -60), (160, 140), (-60, 140), (50, 40), (30, 100)]
    cps = [{"px": [round(to_sheet(x, y)[0], 1), round(to_sheet(x, y)[1], 1)], "lonlat": lonlat(x, y)} for x, y in xs]
    cfg = {
        "id": "fx", "name": "Fixture", "short_name": "Fixture", "state": "LA", "description": "x", "local_origin": list(ORIGIN),
        "center": list(ORIGIN), "years": [1900], "tank_registry": {"name": "r", "url": "u", "note": ""}, "sources": {"sheets": "s", "georeference": "g"},
        "street_widths_ft": {}, "median_avenues": [],
        "crossings": [["W", "N", "W x N"], ["E", "N", "E x N"], ["E", "S", "E x S"], ["W", "S", "W x S"]],
        "blocks": {"b1": {"name": "B", "streets": {"x0": "W", "x1": "E", "y0": "N", "y1": "S"}}},
        "cases": [{"block": "b1", "year": 1900, "sheet_number": "1", "volume": "v", "title": "t", "iiif": base, "loc_url": "u",
                   "image": "sheets/b1_1900.jpg", "readings": "readings/b1_1900.json", "crop_to_sheet": [[1, 0, 0], [0, 1, 0]], "px_per_ft": 1,
                   "oim": {"slug": "s", "offset": [0, 0], "control_points": cps}}],
    }
    (a / "city.json").write_text(json.dumps(cfg), encoding="utf-8")
    cross = {"W x N": lonlat(*BLOCK_M["nw"]), "E x N": lonlat(*BLOCK_M["ne"]), "E x S": lonlat(*BLOCK_M["se"]), "W x S": lonlat(*BLOCK_M["sw"])}
    (a / "osm.json").write_text(json.dumps({"source": "x", "buildings": [], "streets": [], "crossings": cross}), encoding="utf-8")


def serve():
    Fake.log, Fake.script, Fake.assigned = [], [], {}
    server = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/iiif/fixture"


def tiles_requested():
    return {tuple(int(v) for v in p.split("/")[-4].split(",")[:2]) for p, _ in Fake.log if not p.endswith("info.json")}


def test_only_the_tiles_that_cover_the_block_are_downloaded_and_the_crop_is_rotated_level(root):
    server, base = serve()
    try:
        build_city(root, base)
        r = run(root, "download", "--city", "fx", "--block", "b1", "--year", "1900", env={"UNDERLOT_DOWNLOAD_FAST": "1"})
    finally:
        server.shutdown()
    got = tiles_requested()
    total = math.ceil(SHEET_W / 512) * math.ceil(SHEET_H / 512)
    assert 4 <= len(got) < total / 2, (len(got), total)                    # not the whole sheet
    assert all(x % 512 == 0 and y % 512 == 0 for x, y in got)
    assert {ua for _, ua in Fake.log} == {"underlot/0.1 (research)"}
    out = root / "data" / "fx" / "new-blocks"
    meta = json.loads((out / "b1_1900.json").read_text(encoding="utf-8"))
    crop = cv2.imread(str(out / "b1_1900.jpg"))
    assert crop is not None and list(crop.shape[1::-1]) == meta["crop_size"]
    cn = meta["block_corners_px"]
    assert abs(cn["nw"][1] - cn["ne"][1]) < 1.0                           # the top edge is horizontal
    assert abs(meta["px_per_ft"] - K * 0.3048) < 0.02
    M = np.array(meta["crop_to_sheet"])
    for k, (x, y) in BLOCK_M.items():                                      # crop px carried to the sheet land on the crossing
        sx, sy = M @ np.array([*cn[k], 1.0])
        assert math.dist((sx, sy), to_sheet(x, y)) < 1.5, (k, sx, sy, to_sheet(x, y))
    assert not (root / "assets" / "fx" / "sheets").exists()                # nothing is written in assets/


def test_a_failed_tile_is_retried_and_a_429_waits_for_retry_after(root):
    server, base = serve()
    try:
        build_city(root, base)
        Fake.script = ["500", "429"]                  # the first tile asked fails once, the second is throttled once
        run(root, "download", "--city", "fx", "--block", "b1", "--year", "1900", env={"UNDERLOT_DOWNLOAD_FAST": "1"})
    finally:
        server.shutdown()
    hits = [p.split("/")[-4] for p, _ in Fake.log if not p.endswith("info.json")]
    per_tile = {t: hits.count(t) for t in set(hits)}
    assert sorted(per_tile.values()).count(2) == 2 and max(per_tile.values()) == 2      # two tiles asked twice, the rest once
    assert (root / "data" / "fx" / "new-blocks" / "b1_1900.jpg").is_file()              # and the crop was still made


def test_a_tile_that_never_works_fails_after_six_attempts_and_names_the_url(root):
    server, base = serve()
    try:
        build_city(root, base)
        Fake.sheet = make_sheet()
        orig = Fake.reply

        def always_500(self, code, body, ctype="text/plain"):
            tile = "default.jpg" in self.path
            return orig(self, 500 if tile else code, b"" if tile else body, ctype)
        Fake.reply = always_500
        r = run(root, "download", "--city", "fx", "--block", "b1", "--year", "1900", check=False, env={"UNDERLOT_DOWNLOAD_FAST": "1"})
    finally:
        Fake.reply = orig
        server.shutdown()
    assert r.returncode != 0 and "failed after 6 attempts" in r.stderr
    first = next(p for p, _ in Fake.log if "default.jpg" in p)
    assert sum(1 for p, _ in Fake.log if p == first) == 6
    # once a tile never works the tool stops asking: far fewer requests than the tiles of the crop
    tiles = {p for p, _ in Fake.log if "default.jpg" in p}
    assert len(tiles) < 10, len(tiles)
