"""Local meters, transforms and polygon helpers (BRIEF.md section 4, opening paragraph, steps 6 and 7).

Local meters: x east, y north of the city origin. Crop pixels: origin top left, y down.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Polygon, Point
from shapely.validation import make_valid

from .. import params as P


# ---------------------------------------------------------------- projection
def lonlat_to_m(lon: float, lat: float, origin) -> tuple[float, float]:
    lon0, lat0 = origin
    x = (lon - lon0) * math.cos(math.radians(lat0)) * P.M_PER_DEG_LON_AT_EQUATOR
    y = (lat - lat0) * P.M_PER_DEG_LAT
    return x, y


def m_to_lonlat(x: float, y: float, origin) -> tuple[float, float]:
    lon0, lat0 = origin
    lon = lon0 + x / (math.cos(math.radians(lat0)) * P.M_PER_DEG_LON_AT_EQUATOR)
    lat = lat0 + y / P.M_PER_DEG_LAT
    return lon, lat


# ---------------------------------------------------------------- transforms
# A transform is a 2x3 matrix M acting on (x, y, 1).
def apply(M, pts):
    a = np.asarray(M, dtype=float)
    p = np.asarray(pts, dtype=float).reshape(-1, 2)
    out = p @ a[:, :2].T + a[:, 2]
    return out


def invert(M):
    a = np.asarray(M, dtype=float)
    full = np.vstack([a, [0, 0, 1]])
    inv = np.linalg.inv(full)
    return inv[:2]


def compose(M2, M1):
    """M2 after M1."""
    a = np.vstack([np.asarray(M1, float), [0, 0, 1]])
    b = np.vstack([np.asarray(M2, float), [0, 0, 1]])
    return (b @ a)[:2]


def scale_of(M) -> float:
    """Length scale of a transform: sqrt(|det|)."""
    a = np.asarray(M, dtype=float)
    return math.sqrt(abs(a[0, 0] * a[1, 1] - a[0, 1] * a[1, 0]))


def fit_similarity_flipped(crop_pts, meter_pts):
    """Least-squares similarity from crop pixels (y down) to meters (y up).

    The crop y is flipped (x, -y) before fitting a rotation, a uniform scale and a translation.
    Returns (M, rmse) with M a 2x3 matrix on (x_px, y_px, 1); rmse in meters.
    """
    src = np.asarray(crop_pts, dtype=float)
    dst = np.asarray(meter_pts, dtype=float)
    n = len(src)
    xs, ys = src[:, 0], -src[:, 1]
    # unknowns A, B, tx, ty:  X = A x' - B y' + tx ; Y = B x' + A y' + ty
    rows = []
    rhs = []
    for i in range(n):
        rows.append([xs[i], -ys[i], 1, 0])
        rhs.append(dst[i, 0])
        rows.append([ys[i], xs[i], 0, 1])
        rhs.append(dst[i, 1])
    sol, *_ = np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)
    A, B, tx, ty = sol
    # in terms of (x, y): X = A x + B y + tx ; Y = B x - A y + ty
    M = np.array([[A, B, tx], [B, -A, ty]])
    resid = apply(M, src) - dst
    rmse = float(np.sqrt((resid ** 2).sum(axis=1).mean()))
    return M, rmse


def fit_affine(src_pts, dst_pts):
    """Least-squares affine from src to dst. Returns (M, rmse)."""
    src = np.asarray(src_pts, dtype=float)
    dst = np.asarray(dst_pts, dtype=float)
    X = np.hstack([src, np.ones((len(src), 1))])
    sol, *_ = np.linalg.lstsq(X, dst, rcond=None)
    M = sol.T
    resid = apply(M, src) - dst
    rmse = float(np.sqrt((resid ** 2).sum(axis=1).mean()))
    return M, rmse


# ---------------------------------------------------------------- polygons
def poly(points) -> Polygon:
    """A valid shapely polygon from a ring of points."""
    p = Polygon(points)
    if not p.is_valid:
        p = make_valid(p)
        if p.geom_type != "Polygon":
            parts = [g for g in getattr(p, "geoms", []) if g.geom_type == "Polygon"]
            p = max(parts, key=lambda g: g.area) if parts else Polygon()
    return p


def solidity(p: Polygon) -> float:
    hull = p.convex_hull.area
    return p.area / hull if hull > 0 else 0.0


def iou(a: Polygon, b: Polygon) -> float:
    if a.is_empty or b.is_empty:
        return 0.0
    inter = a.intersection(b).area
    union = a.area + b.area - inter
    return inter / union if union > 0 else 0.0


def ring(p: Polygon, nd: int = 2):
    """Exterior ring as a list of [x, y] without the repeated last point."""
    return [[round(x, nd), round(y, nd)] for x, y in list(p.exterior.coords)[:-1]]


def point_in(p: Polygon, x: float, y: float) -> bool:
    return p.buffer(1e-9).contains(Point(x, y))


def offset_polygon(points, distance):
    """Move each side of a convex-ish polygon along its outward normal by `distance`.

    Each new corner is where the neighboring moved sides meet (BRIEF.md section 8.2).
    Positive distance moves outward. The polygon must be given in a consistent winding.
    """
    pts = [tuple(map(float, p)) for p in points]
    n = len(pts)
    area2 = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    sign = 1.0 if area2 > 0 else -1.0     # counter-clockwise (y up) is positive
    lines = []
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        nx, ny = sign * dy / length, -sign * dx / length    # outward normal
        lines.append(((x1 + nx * distance, y1 + ny * distance), (dx, dy)))
    out = []
    for i in range(n):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        den = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(den) < 1e-12:
            out.append(p2)
            continue
        t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
        out.append((p1[0] + t * d1[0], p1[1] + t * d1[1]))
    return out


def inset_polygon(points, dists):
    """Move each side of a polygon inward by its own distance; each new corner is the intersection of the two
    neighboring moved sides. Side i runs from points[i] to points[i + 1]; corner i joins sides i - 1 and i."""
    pts = [tuple(map(float, p)) for p in points]
    n = len(pts)
    cx = sum(p[0] for p in pts) / n
    cy = sum(p[1] for p in pts) / n
    lines = []
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        nx, ny = -dy / length, dx / length
        if (cx - (x1 + x2) / 2) * nx + (cy - (y1 + y2) / 2) * ny < 0:
            nx, ny = -nx, -ny
        lines.append(((x1 + nx * dists[i], y1 + ny * dists[i]), (dx, dy)))
    out = []
    for i in range(n):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        out.append(line_intersection(p1, d1, p2, d2))
    return out


def line_intersection(p1, d1, p2, d2):
    den = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(den) < 1e-12:
        return None
    t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
    return (p1[0] + t * d1[0], p1[1] + t * d1[1])
