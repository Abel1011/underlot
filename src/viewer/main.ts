import '../fonts';
import '../styles/viewer.css';
import * as THREE from 'three';
import { applyEmbed } from '../embed';
import { h } from '../dom';
import { loadCity } from '../data/load';
import { getIndex } from '../data';
import { vertexMean } from '../geo';
import { buildArea, parseParams, type Area, type Selection } from './area';
import { BG_DARK, BG_LIGHT, BG_LINES, createGround, createScene, type SceneCtx } from './scene';
import { createSheetLayer, type SheetLayer } from './sheets3d';
import { buildYear, type YearObjects } from './buildings';
import { buildToday, type TodayLayers } from './today';
import { startDecluttering } from './labels';
import { createPanel, type Panel, type ViewState } from './panel';
import type { RiskObject } from '../data';

applyEmbed();
const root = document.getElementById('app')!;
const isTouch = window.matchMedia('(pointer: coarse)').matches;
const HELP = `Drag to rotate · ${isTouch ? 'pinch' : 'scroll'} to zoom · tap a building`;
const loading = h('div.v-loading', { role: 'status' }, 'Loading the block…');
const stage = h('main.v-stage', { 'aria-label': '3D view' });
stage.appendChild(loading);
root.appendChild(stage);
document.documentElement.dataset.viewer = 'loading';

async function start() {
  const params = parseParams(location.search);
  const data = await loadCity(params.city);
  const area = buildArea(data, params);
  document.title = `Underlot · The block in 3D · ${data.info.name}`;
  run(area);
}

function run(area: Area) {
  const { data } = area;
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const state: ViewState = {
    year: area.years.length ? area.initialYear : null,
    bg: 'sanborn', opacity: 0.85, mode: '3d',
    labels: true, streetNames: true, streets: false, footprints: false, osm3d: false,
  };
  let selection: Selection | null = area.initialSelection;

  const sc: SceneCtx = createScene(stage, area.focus);
  const ground = createGround(area.focus, data.lots.local_origin, 300, dark.matches ? '#0f1214' : '#e8ebed', () => sc.requestRender());
  sc.scene.add(ground.mesh);
  const today: TodayLayers = buildToday(area.osm, area.streets, area.focus);
  sc.scene.add(today.streets, today.footprints, today.buildings, ...today.names);

  let yearObjs: YearObjects | null = null;
  let sheetLayer: SheetLayer | null = null;

  const decl = startDecluttering(() => {
    const els: HTMLElement[] = yearObjs ? yearObjs.labels.map((l) => l.element) : [];
    return els;
  });

  function effectiveBg() {
    return state.year == null && state.bg !== 'lines' ? 'today' : state.bg;
  }

  function highlightSelection() {
    yearObjs?.highlight(null);
    today.highlight(null);
    if (!selection) return;
    if (selection.kind === 'osm') today.highlight(selection.o.osm_id);
    else yearObjs?.highlight(selection.kind === 'building' ? selection.b.id : selection.p.id);
  }

  function apply() {
    const bg = effectiveBg();
    const lines = bg === 'lines';
    sc.setBackground(lines ? BG_LINES : dark.matches ? BG_DARK : BG_LIGHT);
    ground.mesh.visible = bg === 'over' || bg === 'today';
    sheetLayer?.apply(bg, state.opacity);
    yearObjs?.setMode(state.mode);
    yearObjs?.setLightStrokes(lines);
    today.streets.visible = state.streets || lines;
    today.footprints.visible = state.footprints || lines;
    today.buildings.visible = state.osm3d || state.year == null;
    for (const n of today.names) n.visible = state.streetNames;
    for (const l of yearObjs?.labels ?? []) l.visible = state.labels;
    document.documentElement.dataset.year = state.year == null ? 'today' : String(state.year);
    sc.requestRender();
  }

  function showYear(y: number | null) {
    if (yearObjs) { sc.scene.remove(yearObjs.group); yearObjs.dispose(); yearObjs = null; }
    if (sheetLayer) { sc.scene.remove(sheetLayer.group); sheetLayer.dispose(); sheetLayer = null; }
    state.year = y;
    if (y != null) {
      const sheets = area.sheets.filter((s) => s.year === y);
      sheetLayer = createSheetLayer(data.info.id, sheets, area.blockIndex, () => sc.requestRender());
      sc.scene.add(sheetLayer.group);
      yearObjs = buildYear(
        area.buildings.filter((b) => b.year === y),
        area.points.filter((p) => p.year === y),
        { onChange: () => sc.requestRender() },
      );
      sc.scene.add(yearObjs.group);
    }
    apply();
    highlightSelection();
    panel.syncYear();
  }

  const panel: Panel = createPanel(area, state, {
    onYear: (y) => showYear(y),
    onBg: (b) => { state.bg = b; apply(); },
    onOpacity: (v) => { state.opacity = v; apply(); },
    onMode: (m) => { state.mode = m; sc.setTopDown(m === '2d'); apply(); },
    onToggle: (k, on) => { state[k] = on; apply(); },
    onSeeHistory: (r: RiskObject) => {
      selection = r.kind === 'building' ? { kind: 'building', b: r.building! } : { kind: 'point', p: r.point! };
      if (state.year !== r.year) showYear(r.year); else highlightSelection();
      panel.showLot(selection);
      const at = r.outline ? vertexMean(r.outline) : r.at;
      sc.shiftTo(at[0], -at[1]);
      document.getElementById('v-lot')?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      sc.requestRender();
    },
  });
  const shell = h('div.v-shell');
  root.replaceChildren(shell);
  shell.append(stage, panel.el);
  stage.appendChild(h('p.v-help', null, HELP));
  loading.remove();
  sc.requestRender();

  // Picking: pointer down and up less than 5 px apart.
  const idx = getIndex(data);
  const pointsById = new Map(data.lots.risk_points.map((p) => [p.id, p]));
  const osmById = new Map(data.lots.osm.map((o) => [o.osm_id, o]));
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number } | null = null;
  const dom = sc.renderer.domElement;
  dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  dom.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved >= 5) return;
    const r = dom.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), sc.camera);
    const targets: THREE.Object3D[] = [];
    if (yearObjs) targets.push(...(state.mode === '3d' ? yearObjs.pick3d : yearObjs.pickFlat));
    if (today.buildings.visible) targets.push(...today.pick);
    const hit = ray.intersectObjects(targets, false)[0];
    const ud = hit?.object.userData as { kind: string; id: string } | undefined;
    let next: Selection | null = null;
    if (ud?.kind === 'building') { const b = idx.buildingById.get(ud.id); if (b) next = { kind: 'building', b }; }
    else if (ud?.kind === 'point') { const p = pointsById.get(ud.id); if (p) next = { kind: 'point', p }; }
    else if (ud?.kind === 'osm') { const o = osmById.get(ud.id); if (o) next = { kind: 'osm', o }; }
    selection = next;
    highlightSelection();
    panel.showLot(selection);
    sc.requestRender();
    if (next && narrow.matches) showHistoryHint();
  });

  // On a phone the panel sits under the 3D view: a tap fills "Lot history" out of sight, so point to it.
  const narrow = window.matchMedia('(max-width: 820px)');
  const hint = h<HTMLButtonElement>('button.v-history-hint', { type: 'button', hidden: true,
    onclick: () => { hint.hidden = true; document.getElementById('v-lot')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
    'See its history below ↓');
  stage.appendChild(hint);
  let hintTimer = 0;
  function showHistoryHint() {
    hint.hidden = false;
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => { hint.hidden = true; }, 6000);
  }

  dark.addEventListener('change', () => apply());
  document.addEventListener('visibilitychange', () => (document.hidden ? decl.stop() : decl.start()));

  showYear(state.year);
  panel.showLot(selection);
  document.documentElement.dataset.viewer = 'ready';
  void BG_LINES;
}

start().catch((e: unknown) => {
  loading.textContent = `Couldn't load the data: ${e instanceof Error ? e.message : String(e)}`;
  loading.classList.add('error');
});
