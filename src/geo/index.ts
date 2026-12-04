// Local meters, transforms and polygon helpers (BRIEF.md sections 4 and 10). Same formulas as pipeline/common/geo.py.
// x east, y north of the city origin. Crop pixels: origin top left, y down.

export type Pt = [number, number];
export type Origin = { lon: number; lat: number };

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON_EQ = 111320;

export function lonlatToM(lon: number, lat: number, o: Origin): Pt {
  return [(lon - o.lon) * Math.cos((o.lat * Math.PI) / 180) * M_PER_DEG_LON_EQ, (lat - o.lat) * M_PER_DEG_LAT];
}

export function mToLonlat(x: number, y: number, o: Origin): [number, number] {
  return [o.lon + x / (Math.cos((o.lat * Math.PI) / 180) * M_PER_DEG_LON_EQ), o.lat + y / M_PER_DEG_LAT];
}

/** Coordinates rounded to 6 decimals (about 10 cm), as in the URL. */
export const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Mean of the vertices (not the area centroid). */
export function vertexMean(ring: Pt[]): Pt {
  let x = 0, y = 0;
  for (const p of ring) { x += p[0]; y += p[1]; }
  return [x / ring.length, y / ring.length];
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function onBoundary(p: Pt, ring: Pt[], eps = 1e-9): boolean {
  for (let i = 0; i < ring.length; i++) {
    if (distToSegment(p, ring[i], ring[(i + 1) % ring.length]) <= eps) return true;
  }
  return false;
}

/** Point in polygon, boundary included. */
export function contains(ring: Pt[], p: Pt): boolean {
  if (onBoundary(p, ring)) return true;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance to a polygon: 0 inside. */
export function distToPolygon(ring: Pt[], p: Pt): number {
  if (contains(ring, p)) return 0;
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, distToSegment(p, ring[i], ring[(i + 1) % ring.length]));
  return d;
}

export function bbox(ring: Pt[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

export function polygonArea(ring: Pt[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** Moves each side along its outward normal; each new corner is where neighboring moved sides meet. */
export function offsetPolygon(points: Pt[], distance: number): Pt[] {
  const n = points.length;
  const sign = polygonArea(points) > 0 ? 1 : -1;
  const lines: { p: Pt; d: Pt }[] = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % n];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const nx = (sign * dy) / len, ny = (-sign * dx) / len;
    lines.push({ p: [x1 + nx * distance, y1 + ny * distance], d: [dx, dy] });
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i + n - 1) % n], b = lines[i];
    const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    if (Math.abs(den) < 1e-12) { out.push(b.p); continue; }
    const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
    out.push([a.p[0] + t * a.d[0], a.p[1] + t * a.d[1]]);
  }
  return out;
}

// ---- Transform from the unit square (crop corners) to meters -------------------------------------------------
/** corners: top-left, top-right, bottom-right, bottom-left of the crop, in meters. size: crop W, H in pixels.
 * Returns the affine map from crop pixels (x right, y down) to meters. The corners of a crop are a parallelogram
 * (similarity or affine), so three corners fix the map. */
export type Affine = [number, number, number, number, number, number]; // x' = a x + c y + e ; y' = b x + d y + f

export function cropToMeters(corners: Pt[], size: [number, number]): Affine {
  const [tl, tr, , bl] = corners;
  const [w, h] = size;
  const a = (tr[0] - tl[0]) / w, b = (tr[1] - tl[1]) / w;
  const c = (bl[0] - tl[0]) / h, d = (bl[1] - tl[1]) / h;
  return [a, b, c, d, tl[0], tl[1]];
}

export function applyAffine(m: Affine, p: Pt): Pt {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
}

export function invertAffine(m: Affine): Affine {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
  return [ia, ib, ic, id, -(ia * e + ic * f), -(ib * e + id * f)];
}

/** True when the point lies inside the 4 crop corners (a sheet covers the point). */
export function insideCorners(corners: Pt[], p: Pt): boolean {
  return contains(corners, p);
}
