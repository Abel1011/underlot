"""Crop download tool (BRIEF.md section 4, "Adding blocks").

    python -m pipeline.download --city <id> --block <block> --year <yyyy> [--base-url <iiif base>]

Fits an affine from the sheet's OIM control points, carries the block's 4 crossings to sheet pixels and downloads
only the 512 px IIIF tiles that cover the block plus 75 ft of street. The crop is rotated so the top edge (nw to
ne) is horizontal, saved as JPEG quality 92, and `crop_to_sheet`, `px_per_ft` (from OIM) and `block_corners_px`
are written next to it, under data/<city>/new-blocks/ (assets/ is read-only).

Politeness: User-Agent `underlot/0.1 (research)`, one crop at a time, two tiles in parallel with a 0.25 s pause,
up to 6 attempts with waits of 2 + 3n s, and on HTTP 429 the wait in `Retry-After` (60 s at least).
UNDERLOT_DOWNLOAD_FAST=1 (tests only, with a local server) removes the pauses and the 60 s floor.
"""
from __future__ import annotations

import http.client
import math
import os
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from . import params as P
from .common import city as C
from .common import geo

USER_AGENT = "underlot/0.1 (research)"
TILE = 512
STREET_MARGIN_FT = 75
PARALLEL = 2
PAUSE_S = 0.25
ATTEMPTS = 6
RETRY_AFTER_MIN_S = 60
JPEG_QUALITY = 92


def fast() -> bool:
    return os.environ.get("UNDERLOT_DOWNLOAD_FAST") == "1"


def _sleep(seconds: float):
    time.sleep(seconds * (0.01 if fast() else 1))


def fetch(url: str) -> bytes:
    """GET with up to 6 attempts, waits of 2 + 3n s, and the Retry-After wait (60 s at least) on HTTP 429."""
    last = None
    for n in range(1, ATTEMPTS + 1):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                try:
                    wait = float(e.headers.get("Retry-After", RETRY_AFTER_MIN_S))
                except ValueError:
                    wait = RETRY_AFTER_MIN_S
                wait = wait if fast() else max(wait, RETRY_AFTER_MIN_S)
                time.sleep(wait)
                continue
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError, ConnectionError) as e:
            # HTTPException covers a body cut short by the network (IncompleteRead): retried like any other failure
            last = e
        if n < ATTEMPTS:
            _sleep(2 + 3 * n)
    raise RuntimeError(f"{url}: failed after {ATTEMPTS} attempts ({last})")


def plan(city: C.City, case: dict, sheet_w: int, sheet_h: int) -> dict:
    """Sheet-pixel geometry of the block: crossings, scale, the needed region and the tiles that cover it."""
    oim = case["oim"]
    off = oim.get("offset", [0, 0])
    cps = oim["control_points"]
    meters = [geo.lonlat_to_m(*p["lonlat"], city.origin) for p in cps]
    sheet = [(p["px"][0] + off[0], p["px"][1] + off[1]) for p in cps]
    M, _ = geo.fit_affine(meters, sheet)                          # local meters -> full-sheet pixels
    cross_m = city.block_crossings_m(case["block"])
    cross_px = {k: geo.apply(M, [v])[0] for k, v in cross_m.items()}
    px_per_m = geo.scale_of(M)
    px_per_ft = px_per_m * P.FT_M
    margin = STREET_MARGIN_FT * px_per_ft
    # the crop is the block's frame (top edge nw to ne horizontal) plus 75 ft of street on every side
    nw, ne = np.array(cross_px["nw"]), np.array(cross_px["ne"])
    theta = math.atan2(ne[1] - nw[1], ne[0] - nw[0])
    R = np.array([[math.cos(-theta), -math.sin(-theta)], [math.sin(-theta), math.cos(-theta)]])
    q = (np.array(list(cross_px.values())) - nw) @ R.T          # the crossings in the block's frame
    qx0, qy0 = q.min(axis=0) - margin
    qx1, qy1 = q.max(axis=0) + margin
    corners_sheet = np.array([[qx0, qy0], [qx1, qy0], [qx1, qy1], [qx0, qy1]]) @ R + nw
    bx0, by0 = np.clip(corners_sheet.min(axis=0), 0, [sheet_w, sheet_h]).astype(int)
    bx1, by1 = np.clip(np.ceil(corners_sheet.max(axis=0)), 0, [sheet_w, sheet_h]).astype(int)
    tiles = [(tx * TILE, ty * TILE) for ty in range(by0 // TILE, (by1 - 1) // TILE + 1)
             for tx in range(bx0 // TILE, (bx1 - 1) // TILE + 1)]
    return {"cross_px": cross_px, "px_per_ft": px_per_ft, "rect": (qx0, qy0, qx1, qy1), "R": R, "nw": nw, "theta": theta,
            "tiles": tiles, "sheet_to_meters": M}


def download_tiles(base: str, tiles, sheet_w: int, sheet_h: int) -> dict:
    def one(t):
        x, y = t
        w, h = min(TILE, sheet_w - x), min(TILE, sheet_h - y)
        data = fetch(f"{base}/{x},{y},{w},{h}/full/0/default.jpg")
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            raise RuntimeError(f"tile {t} is not an image")
        _sleep(PAUSE_S)
        return t, img

    out = {}
    with ThreadPoolExecutor(max_workers=PARALLEL) as pool:
        futures = [pool.submit(one, t) for t in tiles]
        try:
            for fut in futures:
                t, img = fut.result()
                out[t] = img
        except Exception:
            # a tile that never works ends the crop: do not keep asking the server for the other tiles
            for fut in futures:
                fut.cancel()
            raise
    return out


def make_crop(plan_: dict, tiles: dict, sheet_w: int, sheet_h: int):
    """Mosaic of the tiles, rotated so the top edge (nw to ne) is horizontal. Returns (crop, crop_to_sheet, corners)."""
    xs = [t[0] for t in tiles]
    ys = [t[1] for t in tiles]
    mx0, my0 = min(xs), min(ys)
    mw = max(x + tiles[(x, y)].shape[1] for (x, y) in tiles) - mx0
    mh = max(y + tiles[(x, y)].shape[0] for (x, y) in tiles) - my0
    mosaic = np.zeros((mh, mw, 3), np.uint8)
    for (x, y), img in tiles.items():
        mosaic[y - my0:y - my0 + img.shape[0], x - mx0:x - mx0 + img.shape[1]] = img
    cp = plan_["cross_px"]
    nw, R = plan_["nw"], plan_["R"]
    qx0, qy0, qx1, qy1 = plan_["rect"]
    qmin = np.array([qx0, qy0])
    cw, ch = int(math.ceil(qx1 - qx0)), int(math.ceil(qy1 - qy0))
    t_sheet = -R @ nw - qmin                                      # sheet px -> crop px: R @ p + t_sheet
    A_sheet_to_crop = np.hstack([R, t_sheet.reshape(2, 1)])
    A_img = np.hstack([R, (R @ np.array([mx0, my0]) + t_sheet).reshape(2, 1)])
    crop = cv2.warpAffine(mosaic, A_img, (cw, ch), flags=cv2.INTER_LINEAR, borderValue=(255, 255, 255))
    crop_to_sheet = geo.invert(A_sheet_to_crop)
    corners_px = {k: [round(float(v), 1) for v in geo.apply(A_sheet_to_crop, [p])[0]] for k, p in cp.items()}
    return crop, crop_to_sheet, corners_px


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="pipeline.download")
    ap.add_argument("--city", required=True)
    ap.add_argument("--block", required=True)
    ap.add_argument("--year", type=int, required=True)
    ap.add_argument("--base-url", help="IIIF image base URL (default: the `iiif` of the case in city.json)")
    args = ap.parse_args(argv)
    city = C.City(args.city)
    case = city.case(f"{args.block}_{args.year}")
    base = (args.base_url or case["iiif"]).rstrip("/")
    info = __import__("json").loads(fetch(f"{base}/info.json"))
    sheet_w, sheet_h = int(info["width"]), int(info["height"])
    pl = plan(city, case, sheet_w, sheet_h)
    print(f"download {city.id} {args.block}_{args.year}: {len(pl['tiles'])} tiles of {TILE} px cover the block plus "
          f"{STREET_MARGIN_FT} ft of street (the sheet has {math.ceil(sheet_w / TILE) * math.ceil(sheet_h / TILE)})", flush=True)
    tiles = download_tiles(base, pl["tiles"], sheet_w, sheet_h)
    crop, crop_to_sheet, corners_px = make_crop(pl, tiles, sheet_w, sheet_h)
    out = city.data / "new-blocks"
    out.mkdir(parents=True, exist_ok=True)
    name = f"{args.block}_{args.year}"
    ok, buf = cv2.imencode(".jpg", crop, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
    (out / f"{name}.jpg").write_bytes(buf.tobytes())
    C.write_json(out / f"{name}.json", {
        "block": args.block, "year": args.year, "source": base, "tiles": len(pl["tiles"]),
        "crop_size": [int(crop.shape[1]), int(crop.shape[0])],
        "crop_to_sheet": [[round(float(v), 6) for v in row] for row in crop_to_sheet],
        "px_per_ft": round(pl["px_per_ft"], 3), "block_corners_px": corners_px,
    })
    print(f"download {city.id} {name}: crop {crop.shape[1]}x{crop.shape[0]} written to data/{city.id}/new-blocks/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
