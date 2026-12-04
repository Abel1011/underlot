// Per-block sheet meshes (BRIEF.md 8.3): the block polygon offset 8 m outward, UVs from the inverse of the crop
// corner transform, stacked by a small height step; a second mesh per sheet holds the line drawing.
import * as THREE from 'three';
import type { Sheet } from '../data/types';
import { assetUrl } from '../data/load';
import { type Pt, applyAffine, cropToMeters, invertAffine, offsetPolygon } from '../geo';

export const SHEET_OFFSET_M = 8;
const BASE_Y = 0.05;
const STEP_Y = 0.01;

export type Background = 'sanborn' | 'over' | 'today' | 'lines';

interface Item {
  sheet: Sheet;
  sheetMesh: THREE.Mesh;
  linesMesh: THREE.Mesh;
  sheetState: 'none' | 'loading' | 'ready';
  linesState: 'none' | 'loading' | 'ready';
}

export interface SheetLayer {
  group: THREE.Group;
  /** shows the right meshes for the background, loading textures only when needed */
  apply(bg: Background, opacity: number): void;
  dispose(): void;
}

export function sheetGeometry(sheet: Sheet, y: number): THREE.BufferGeometry {
  const ring = offsetPolygon(sheet.block_m, SHEET_OFFSET_M);
  const tri = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  const inv = invertAffine(cropToMeters(sheet.corners_m as Pt[], sheet.crop_size));
  const pos: number[] = [];
  const uv: number[] = [];
  for (const p of ring) {
    const [px, py] = applyAffine(inv, p);
    pos.push(p[0], y, -p[1]);
    uv.push(px / sheet.crop_size[0], 1 - py / sheet.crop_size[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(tri.flat());
  return g;
}

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      resolve(t);
    }, undefined, () => reject(new Error(`could not load ${url}`)));
  });
}

export function createSheetLayer(city: string, sheets: Sheet[], blockIndex: Map<string, number>, onChange: () => void): SheetLayer {
  const group = new THREE.Group();
  const items: Item[] = [];
  let disposed = false;
  for (const sheet of sheets) {
    const k = blockIndex.get(sheet.block) ?? 0;
    const y = BASE_Y + k * STEP_Y;
    const geo = sheetGeometry(sheet, y);
    const mk = (extra: number, order: number) => {
      const m = new THREE.Mesh(
        extra ? geo.clone().translate(0, extra, 0) : geo,
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }),
      );
      m.renderOrder = order;
      m.visible = false;
      group.add(m);
      return m;
    };
    items.push({ sheet, sheetMesh: mk(0, 1 + k), linesMesh: mk(0.004, 100 + k), sheetState: 'none', linesState: 'none' });
  }

  function ensure(item: Item, which: 'sheet' | 'lines') {
    const stateKey = which === 'sheet' ? 'sheetState' : 'linesState';
    if (item[stateKey] !== 'none') return;
    item[stateKey] = 'loading';
    const mesh = which === 'sheet' ? item.sheetMesh : item.linesMesh;
    const rel = which === 'sheet' ? item.sheet.image : item.sheet.image_lines;
    loadTexture(assetUrl(city, rel)).then(
      (tex) => {
        if (disposed) { tex.dispose(); return; }
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.map = tex;
        mat.needsUpdate = true;
        item[stateKey] = 'ready';
        want(); // show it if still wanted
        onChange();
      },
      () => { item[stateKey] = 'none'; failed.add(`${item.sheet.block}_${item.sheet.year}_${which}`); },
    );
  }
  const failed = new Set<string>();
  let current: { bg: Background; opacity: number } = { bg: 'sanborn', opacity: 1 };
  function want() {
    const { bg, opacity } = current;
    for (const it of items) {
      const showSheet = bg === 'sanborn' || bg === 'over';
      const showLines = bg === 'lines';
      if (showSheet && it.sheetState === 'none' && !failed.has(`${it.sheet.block}_${it.sheet.year}_sheet`)) ensure(it, 'sheet');
      if (showLines && it.linesState === 'none' && !failed.has(`${it.sheet.block}_${it.sheet.year}_lines`)) ensure(it, 'lines');
      const sm = it.sheetMesh.material as THREE.MeshBasicMaterial;
      const lm = it.linesMesh.material as THREE.MeshBasicMaterial;
      it.sheetMesh.visible = showSheet && it.sheetState === 'ready';
      it.linesMesh.visible = showLines && it.linesState === 'ready';
      sm.opacity = bg === 'over' ? opacity : 1;
      lm.opacity = 1;
    }
  }
  return {
    group,
    apply(bg, opacity) {
      current = { bg, opacity };
      want();
      onChange();
    },
    dispose() {
      disposed = true;
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
      });
    },
  };
}
