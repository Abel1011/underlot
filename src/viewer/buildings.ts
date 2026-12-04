// Buildings of one year: extruded volumes, flat 2D versions, risk points, and their risk labels (BRIEF.md 8.3).
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Building, RiskPoint } from '../data/types';
import { type Pt, vertexMean } from '../geo';
import { titlePart } from './area';

export const FLOOR_M = 3;
export const COLORS: Record<string, number> = { brick: 0xe9a3a0, wood: 0xecd37f, stone: 0x9dbbe0, iron: 0xa3a3a3 };
export const ACID = 0xc8e62f;
const ACID_EMISSIVE = 0x1d2600;
const HIGHLIGHT = 0x2a4a3a;
const EDGE = 0x3b3328;

export interface Pickable {
  kind: 'building' | 'point';
  id: string;
}

export interface YearObjects {
  group: THREE.Group;
  volumes: THREE.Group; // 3D
  flat: THREE.Group; // 2D
  labels: CSS2DObject[];
  /** meshes for picking, by mode */
  pick3d: THREE.Mesh[];
  pickFlat: THREE.Mesh[];
  setMode(mode: '3d' | '2d'): void;
  /** lighter strokes for the flat version on the dark "Lines only" background */
  setLightStrokes(on: boolean): void;
  highlight(id: string | null): void;
  dispose(): void;
}

export function openRing(r: Pt[]): Pt[] {
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) return r.slice(0, -1);
  return r;
}

function shapeOf(ring: Pt[]): THREE.Shape {
  return new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0], p[1])));
}

/** Extruded volume: shape in XY, depth along z, then rotated so (x, y, z) becomes (x, z, -y). */
export function volume(ring: Pt[], height: number): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shapeOf(ring), { depth: height, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Line segment pairs for a ring at height y. */
export function ringSegments(ring: Pt[], y: number, out: number[]) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    out.push(a[0], y, -a[1], b[0], y, -b[1]);
  }
}

function lineObject(seg: number[], mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial, dashed: boolean): THREE.LineSegments | null {
  if (!seg.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const l = new THREE.LineSegments(g, mat);
  if (dashed) l.computeLineDistances();
  return l;
}

export function buildYear(buildings: Building[], points: RiskPoint[], opts: { onChange(): void }): YearObjects {
  void opts;
  const group = new THREE.Group();
  const volumes = new THREE.Group();
  const flat = new THREE.Group();
  group.add(volumes, flat);
  const labels: CSS2DObject[] = [];
  const pick3d: THREE.Mesh[] = [];
  const pickFlat: THREE.Mesh[] = [];
  const mesh3d = new Map<string, THREE.Mesh>();
  const meshFlat = new Map<string, THREE.Mesh>();

  const edgeSolid = new THREE.LineBasicMaterial({ color: EDGE, transparent: true, opacity: 0.55 });
  const edgeDash = new THREE.LineDashedMaterial({ color: EDGE, transparent: true, opacity: 0.55, dashSize: 1.2, gapSize: 0.8 });
  const segSolid: number[] = [], segDash: number[] = [];
  // flat strokes: risk ink and other #222222, solid and dashed for each
  const strokeMats = {
    riskSolid: new THREE.LineBasicMaterial({ color: 0x13171a }),
    riskDash: new THREE.LineDashedMaterial({ color: 0x13171a, dashSize: 1.2, gapSize: 0.8 }),
    otherSolid: new THREE.LineBasicMaterial({ color: 0x222222 }),
    otherDash: new THREE.LineDashedMaterial({ color: 0x222222, dashSize: 1.2, gapSize: 0.8 }),
  };
  const fseg = { riskSolid: [] as number[], riskDash: [] as number[], otherSolid: [] as number[], otherDash: [] as number[] };

  for (const b of buildings) {
    const ring = openRing(b.outline_m);
    if (ring.length < 3) continue;
    const h = Math.max(1, b.floors) * FLOOR_M;
    const risk = !!b.risk;
    const mat = new THREE.MeshStandardMaterial({
      color: risk ? ACID : COLORS[b.material] ?? 0xcccccc,
      emissive: risk ? ACID_EMISSIVE : 0x000000,
      roughness: 0.85, transparent: true, opacity: 0.93,
    });
    const m = new THREE.Mesh(volume(ring, h), mat);
    m.position.y = 0.2;
    m.userData = { kind: 'building', id: b.id, baseEmissive: risk ? ACID_EMISSIVE : 0 };
    volumes.add(m);
    pick3d.push(m);
    mesh3d.set(b.id, m);
    const doubt = b.status === 'in doubt';
    const target = doubt ? segDash : segSolid;
    ringSegments(ring, 0.25, target);
    ringSegments(ring, h + 0.2, target);
    if (doubt) {
      for (const p of ring) segDash.push(p[0], 0.25, -p[1], p[0], h + 0.2, -p[1]);
    }

    // flat version
    const fm = new THREE.MeshBasicMaterial({ color: risk ? ACID : COLORS[b.material] ?? 0xcccccc, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const fg = new THREE.ShapeGeometry(shapeOf(ring));
    fg.rotateX(-Math.PI / 2);
    const f = new THREE.Mesh(fg, fm);
    f.position.y = 0.8;
    f.userData = { kind: 'building', id: b.id, baseColor: fm.color.getHex() };
    flat.add(f);
    pickFlat.push(f);
    meshFlat.set(b.id, f);
    const key = (risk ? 'risk' : 'other') + (doubt ? 'Dash' : 'Solid') as keyof typeof fseg;
    ringSegments(ring, 0.85, fseg[key]);

    if (b.risk) {
      const at = vertexMean(ring);
      labels.push(riskLabel(b.risk.name, titlePart(b.sheet), b.year, b.risk.label, [at[0], h + 0.8, -at[1]]));
    }
  }
  const solid = lineObject(segSolid, edgeSolid, false);
  if (solid) volumes.add(solid);
  const dash = lineObject(segDash, edgeDash, true);
  if (dash) volumes.add(dash);
  for (const [k, seg] of Object.entries(fseg)) {
    const l = lineObject(seg, (strokeMats as Record<string, THREE.LineBasicMaterial>)[k], k.endsWith('Dash'));
    if (l) flat.add(l);
  }

  // risk points: acid cylinder 1.2 m radius, 2.2 m tall (kept in both views)
  const points3d = new THREE.Group();
  group.add(points3d);
  for (const p of points) {
    const mat = new THREE.MeshStandardMaterial({ color: ACID, emissive: ACID_EMISSIVE, roughness: 0.85 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 24), mat);
    m.position.set(p.point_m[0], 1.3, -p.point_m[1]);
    m.userData = { kind: 'point', id: p.id, baseEmissive: ACID_EMISSIVE };
    points3d.add(m);
    pick3d.push(m);
    pickFlat.push(m);
    mesh3d.set(p.id, m);
    labels.push(riskLabel(p.risk.name, '', p.year, p.label, [p.point_m[0], 3.4, -p.point_m[1]]));
  }
  for (const l of labels) group.add(l);

  let lastHl: string | null = null;
  function setMode(mode: '3d' | '2d') {
    volumes.visible = mode === '3d';
    flat.visible = mode === '2d';
  }
  setMode('3d');
  return {
    group, volumes, flat, labels, pick3d, pickFlat, setMode,
    setLightStrokes(on) {
      strokeMats.otherSolid.color.setHex(on ? 0xf1efe8 : 0x222222);
      strokeMats.otherDash.color.setHex(on ? 0xf1efe8 : 0x222222);
      strokeMats.riskSolid.color.setHex(on ? ACID : 0x13171a);
      strokeMats.riskDash.color.setHex(on ? ACID : 0x13171a);
    },
    highlight(id) {
      if (lastHl) {
        const m = mesh3d.get(lastHl);
        if (m) (m.material as THREE.MeshStandardMaterial).emissive.setHex(m.userData.baseEmissive);
        const f = meshFlat.get(lastHl);
        if (f) { const fm = f.material as THREE.MeshBasicMaterial; fm.color.setHex(f.userData.baseColor); fm.opacity = 0.5; }
      }
      lastHl = id;
      if (id) {
        const m = mesh3d.get(id);
        if (m) (m.material as THREE.MeshStandardMaterial).emissive.setHex(HIGHLIGHT);
        const f = meshFlat.get(id);
        if (f) { const fm = f.material as THREE.MeshBasicMaterial; fm.color.setHex(HIGHLIGHT); fm.opacity = 0.85; }
      }
    },
    dispose() {
      group.traverse((o) => {
        const x = o as THREE.Mesh;
        if (x.geometry) x.geometry.dispose();
        const mat = x.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((q) => q.dispose());
        else mat?.dispose();
      });
      for (const l of labels) l.element.remove();
    },
  };
}

function riskLabel(name: string, sheetPart: string, year: number, label: string, at: [number, number, number]): CSS2DObject {
  const el = document.createElement('div');
  el.className = 'v-risk-label';
  const t = document.createElement('div');
  t.className = 'v-risk-name';
  t.textContent = `⚠ ${name}`;
  const s = document.createElement('div');
  s.className = 'v-risk-sub';
  s.textContent = (sheetPart ? `${sheetPart} · ` : '') + `${year} · «${label}»`;
  el.append(t, s);
  const o = new CSS2DObject(el);
  o.position.set(at[0], at[1], at[2]);
  o.center.set(0.5, 1);
  return o;
}
