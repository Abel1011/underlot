// Today's layers from OpenStreetMap: street ribbons, footprints, gray volumes and street names (BRIEF.md 8.3).
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { OsmBuilding, OsmStreet } from '../data/types';
import { type Pt, dist } from '../geo';
import { FLOOR_M, openRing, ringSegments, volume } from './buildings';
import { STREET_LABEL_M } from './area';

const HIGHLIGHT = 0x2a4a3a;

export interface TodayLayers {
  streets: THREE.Mesh;
  footprints: THREE.LineSegments;
  buildings: THREE.Group;
  names: CSS2DObject[];
  pick: THREE.Mesh[];
  highlight(id: string | null): void;
  dispose(): void;
}

export function buildToday(osm: OsmBuilding[], streets: OsmStreet[], focus: Pt): TodayLayers {
  // Street ribbons: 1.2 m wide quads along every segment.
  const pos: number[] = [];
  const idx: number[] = [];
  const HALF = 0.6;
  const Y = 0.6;
  for (const s of streets) {
    for (let i = 0; i + 1 < s.line_m.length; i++) {
      const a = s.line_m[i], b = s.line_m[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = (-dy / len) * HALF, ny = (dx / len) * HALF;
      const o = pos.length / 3;
      pos.push(a[0] + nx, Y, -(a[1] + ny), a[0] - nx, Y, -(a[1] - ny), b[0] - nx, Y, -(b[1] - ny), b[0] + nx, Y, -(b[1] + ny));
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setIndex(idx);
  const streetMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x35d3e6, side: THREE.DoubleSide }));
  streetMesh.visible = false;

  const seg: number[] = [];
  const buildings = new THREE.Group();
  const pick: THREE.Mesh[] = [];
  const byId = new Map<string, THREE.Mesh>();
  for (const o of osm) {
    const ring = openRing(o.outline_m);
    if (ring.length < 3) continue;
    ringSegments(ring, 0.55, seg);
    const h = (o.levels && o.levels > 0 ? o.levels : 1) * FLOOR_M;
    const m = new THREE.Mesh(volume(ring, h), new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: 0.85, transparent: true, opacity: 0.92 }));
    m.position.y = 0.2;
    m.userData = { kind: 'osm', id: o.osm_id };
    buildings.add(m);
    pick.push(m);
    byId.set(o.osm_id, m);
  }
  buildings.visible = false;
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const footprints = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: 0xc0389a }));
  footprints.visible = false;

  // One name per street, at its point nearest the focus (within 170 m). Streets of the same name are one street.
  const best = new Map<string, { d: number; p: Pt }>();
  for (const s of streets) {
    for (const p of s.line_m) {
      const d = dist(p, focus);
      const cur = best.get(s.name);
      if (!cur || d < cur.d) best.set(s.name, { d, p });
    }
  }
  const names: CSS2DObject[] = [];
  for (const [name, { d, p }] of best) {
    if (!name || d > STREET_LABEL_M) continue;
    const el = document.createElement('div');
    el.className = 'v-street-name';
    el.textContent = name;
    const o = new CSS2DObject(el);
    o.position.set(p[0], 1.5, -p[1]);
    names.push(o);
  }
  let last: string | null = null;
  return {
    streets: streetMesh, footprints, buildings, names, pick,
    highlight(id) {
      if (last) (byId.get(last)?.material as THREE.MeshStandardMaterial | undefined)?.emissive.setHex(0);
      last = id;
      if (id) (byId.get(id)?.material as THREE.MeshStandardMaterial | undefined)?.emissive.setHex(HIGHLIGHT);
    },
    dispose() {
      for (const o of [streetMesh, footprints, ...buildings.children] as THREE.Mesh[]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      for (const n of names) n.element.remove();
    },
  };
}
