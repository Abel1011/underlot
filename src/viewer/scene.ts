// Renderer, camera, lights, controls, on-demand rendering and the OSM ground (BRIEF.md 8.3).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { type Pt, lonlatToM, mToLonlat, type Origin } from '../geo';

export const BG_LIGHT = 0xe8ebed;
export const BG_DARK = 0x0f1214;
export const BG_LINES = 0x0e0d0c;

export interface SceneCtx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  labelRenderer: CSS2DRenderer;
  controls: OrbitControls;
  focus3: THREE.Vector3;
  requestRender(): void;
  setBackground(c: number): void;
  /** moves target and camera together */
  shiftTo(x: number, z: number): void;
  setTopDown(on: boolean): void;
  dispose(): void;
}

export function createScene(container: HTMLElement, focus: Pt, onVisibleChange?: (visible: boolean) => void): SceneCtx {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.classList.add('v-canvas');
  container.appendChild(renderer.domElement);
  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.classList.add('v-labels');
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_LIGHT);
  const camera = new THREE.PerspectiveCamera(40, 1, 5, 4000);
  const focus3 = new THREE.Vector3(focus[0], 0, -focus[1]);
  const home = focus3.clone().add(new THREE.Vector3(80, 110, 120));
  camera.position.copy(home);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f6e, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-60, 120, 40);
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(focus3);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 15;
  controls.maxDistance = 900;
  controls.update();

  let raf = 0;
  let dirty = true;
  let hidden = document.hidden;
  function frame() {
    raf = 0;
    if (hidden) return;
    const changed = controls.update();
    if (changed || dirty) {
      dirty = false;
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    }
    if (changed) schedule();
  }
  function schedule() {
    if (!raf && !hidden) raf = requestAnimationFrame(frame);
  }
  function requestRender() {
    dirty = true;
    schedule();
  }
  controls.addEventListener('change', schedule);

  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const onVis = () => {
    hidden = document.hidden;
    if (hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
    onVisibleChange?.(!hidden);
    if (!hidden) requestRender();
  };
  document.addEventListener('visibilitychange', onVis);

  let saved: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  return {
    scene, camera, renderer, labelRenderer, controls, focus3, requestRender,
    setBackground(c) { (scene.background as THREE.Color).setHex(c); requestRender(); },
    shiftTo(x, z) {
      const d = new THREE.Vector3(x, 0, z).sub(new THREE.Vector3(controls.target.x, 0, controls.target.z));
      controls.target.add(d);
      camera.position.add(d);
      controls.update();
      requestRender();
    },
    setTopDown(on) {
      if (on) {
        saved = { pos: camera.position.clone(), target: controls.target.clone() };
        controls.target.set(controls.target.x, 0, controls.target.z);
        camera.position.set(controls.target.x, 230, controls.target.z + 0.01);
        controls.maxDistance = 900;
      } else {
        if (saved) { camera.position.copy(saved.pos); controls.target.copy(saved.target); }
        else { camera.position.copy(home); controls.target.copy(focus3); }
      }
      controls.update();
      requestRender();
    },
    dispose() {
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      if (raf) cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
    },
  };
}

// ---- Ground: OSM tiles at zoom 19 on one canvas texture ---------------------------------------------------------
const Z = 19;
const TILE = 256;
const tileX = (lon: number) => ((lon + 180) / 360) * 2 ** Z;
const tileY = (lat: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z;
};
const lonOf = (x: number) => (x / 2 ** Z) * 360 - 180;
const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** Z))) * 180) / Math.PI;

export interface Ground {
  mesh: THREE.Mesh;
  dispose(): void;
}

export function createGround(focus: Pt, origin: Origin, radius_m: number, fill: string, onChange: () => void): Ground {
  const [lonA, latA] = mToLonlat(focus[0] - radius_m, focus[1] + radius_m, origin); // north-west
  const [lonB, latB] = mToLonlat(focus[0] + radius_m, focus[1] - radius_m, origin); // south-east
  const x0 = Math.floor(tileX(lonA)), x1 = Math.floor(tileX(lonB));
  const y0 = Math.floor(tileY(latA)), y1 = Math.floor(tileY(latB));
  const cols = x1 - x0 + 1, rows = y1 - y0 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = cols * TILE;
  canvas.height = rows * TILE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const nw = lonlatToM(lonOf(x0), latOf(y0), origin);
  const se = lonlatToM(lonOf(x1 + 1), latOf(y1 + 1), origin);
  const geo = new THREE.PlaneGeometry(se[0] - nw[0], nw[1] - se[1]);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((nw[0] + se[0]) / 2, 0, -(nw[1] + se[1]) / 2);
  let alive = true;
  const imgs: HTMLImageElement[] = [];
  let pending = false;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!alive) return;
        ctx.drawImage(img, (tx - x0) * TILE, (ty - y0) * TILE, TILE, TILE);
        tex.needsUpdate = true;
        if (!pending) {
          pending = true;
          setTimeout(() => { pending = false; if (alive) onChange(); }, 120);
        }
      };
      img.onerror = () => { /* one tile failing breaks nothing */ };
      img.src = `https://tile.openstreetmap.org/${Z}/${tx}/${ty}.png`;
      imgs.push(img);
    }
  }
  return {
    mesh,
    dispose() {
      alive = false;
      for (const i of imgs) { i.onload = null; i.onerror = null; }
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}
