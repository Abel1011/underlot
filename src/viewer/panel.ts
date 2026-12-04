// The 360 px panel of the 3D viewer (BRIEF.md 8.3).
import { h, clear } from '../dom';
import { isEmbedded } from '../embed';
import { logoSvg } from '../shell/topbar';
import { MATERIAL_NAME } from '../sanborn/key';
import { BLOCK_RADIUS_M, type Area, type Selection } from './area';
import type { RiskObject } from '../data';
import type { Background } from './sheets3d';
import { lotNode } from './history';
import { precisionNode } from './precision';

export interface ViewState {
  year: number | null; // null is Today
  bg: Background;
  opacity: number;
  mode: '3d' | '2d';
  labels: boolean;
  streetNames: boolean;
  streets: boolean;
  footprints: boolean;
  osm3d: boolean;
}

export type ToggleKey = 'labels' | 'streetNames' | 'streets' | 'footprints' | 'osm3d';

export interface PanelHooks {
  onYear(y: number | null): void;
  onBg(b: Background): void;
  onOpacity(v: number): void;
  onMode(m: '3d' | '2d'): void;
  onToggle(k: ToggleKey, on: boolean): void;
  onSeeHistory(r: RiskObject): void;
}

export interface Panel {
  el: HTMLElement;
  syncYear(): void;
  showLot(sel: Selection | null): void;
}

const LEGEND_MATERIALS: [string, string][] = [
  ['brick', '#e9a3a0'], ['wood', '#ecd37f'], ['stone', '#9dbbe0'], ['iron', '#a3a3a3'],
];
export const LINES_NOTE = "White: ink of the Sanborn sheet · Cyan: today's streets (OSM) · Magenta: today's footprints";

function seg<T extends string>(label: string, options: [T, string][], get: () => T, set: (v: T) => void): HTMLElement {
  const wrap = h('div.v-seg', { role: 'group', 'aria-label': label });
  const btns = options.map(([v, text]) => {
    const b = h('button.v-seg-btn', { type: 'button', 'aria-pressed': 'false', onclick: () => { set(v); refresh(); } }, text);
    return [v, b] as const;
  });
  function refresh() { for (const [v, b] of btns) b.setAttribute('aria-pressed', String(get() === v)); }
  btns.forEach(([, b]) => wrap.appendChild(b));
  refresh();
  return wrap;
}

function check(id: string, text: string, get: () => boolean, set: (v: boolean) => void): HTMLElement {
  const input = h<HTMLInputElement>('input', { type: 'checkbox', id, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) });
  input.checked = get();
  return h('label.v-check', { for: id }, input, h('span', null, text));
}

export function createPanel(area: Area, state: ViewState, hooks: PanelHooks): Panel {
  const { data } = area;
  const city = data.info.id;
  const backQuery = new URLSearchParams({ city });
  if (area.lonlat) { backQuery.set('lon', area.lonlat[0].toFixed(6)); backQuery.set('lat', area.lonlat[1].toFixed(6)); }
  const head = !isEmbedded()
    ? h('div.v-head', null,
        h('a.v-back', { href: `./?${backQuery.toString()}` }, '← Back to the map'),
        h('div.v-brand', null, logoSvg(28), h('span.v-brand-text', null, 'The block in 3D, year by year')))
    : null;

  const blockNames = area.blocks.map((b) => data.lots.blocks[b] ?? b);
  // The block names are long; they sit in a collapsed list under the count.
  const desc = h('div.v-desc', null,
    h('p', null, `${data.lots.name}: ${area.blocks.length} ${area.blocks.length === 1 ? 'block' : 'blocks'} within ${BLOCK_RADIUS_M} m of the point.`),
    h('details.v-details.v-desc-blocks', null, h('summary', null, 'Blocks'), h('ul', null, blockNames.map((name) => h('li', null, name)))));

  // Year slider: the years, then Today.
  const n = area.years.length; // index n is Today
  const yearBig = h('div.v-year-big.display', { 'aria-live': 'polite' });
  const slider = h<HTMLInputElement>('input.v-slider', {
    type: 'range', min: 0, max: n, step: 1, 'aria-label': 'Year',
    oninput: (e: Event) => { const i = Number((e.target as HTMLInputElement).value); hooks.onYear(i >= n ? null : area.years[i]); },
  });
  const ticks = h('div.v-ticks');
  const labels = [...area.years.map(String), 'Today'];
  labels.forEach((t, i) => {
    ticks.appendChild(h('button.v-tick', {
      type: 'button', style: `left: calc(${n ? i / n : 0} * (100% - 18px) + 9px)`,
      'aria-label': t === 'Today' ? 'Today' : `Year ${t}`, onclick: () => hooks.onYear(i >= n ? null : area.years[i]),
    }, t));
  });
  function syncYear() {
    const i = state.year == null ? n : area.years.indexOf(state.year);
    slider.value = String(Math.max(0, i));
    yearBig.textContent = state.year == null ? 'Today' : String(state.year);
    [...ticks.children].forEach((c, k) => c.setAttribute('aria-current', String(k === i)));
  }

  const linesNote = h('p.v-note.mono', null, LINES_NOTE);
  const opacityVal = h('span.mono.v-opacity-val', null, state.opacity.toFixed(2));
  const opacity = h<HTMLInputElement>('input', {
    type: 'range', min: 0.15, max: 1, step: 0.01, id: 'v-opacity', 'aria-label': 'Sheet opacity',
    oninput: (e: Event) => { const v = Number((e.target as HTMLInputElement).value); opacityVal.textContent = v.toFixed(2); hooks.onOpacity(v); },
  });
  opacity.value = String(state.opacity);
  const bgSeg = seg<Background>('Background', [['sanborn', 'Sanborn sheet'], ['over', 'Sheet over map'], ['today', "Today's map"], ['lines', 'Lines only']],
    () => state.bg, (v) => { hooks.onBg(v); linesNote.hidden = v !== 'lines'; });
  linesNote.hidden = state.bg !== 'lines';
  const modeSeg = seg<'3d' | '2d'>('View', [['3d', '3D'], ['2d', 'Outlines on the map']], () => state.mode, (v) => hooks.onMode(v));

  const controls = h('section.v-sec', null,
    h('h3.section-h', null, 'Year'),
    yearBig, h('div.v-slider-wrap', null, slider, ticks),
    h('h3.section-h', null, 'Background and view'),
    bgSeg,
    h('label.v-opacity', { for: 'v-opacity' }, h('span', null, 'Sheet opacity'), opacity, opacityVal),
    linesNote,
    modeSeg,
    h('div.v-checks', null,
      check('v-c-labels', 'Risk labels', () => state.labels, (v) => hooks.onToggle('labels', v)),
      check('v-c-names', 'Street names', () => state.streetNames, (v) => hooks.onToggle('streetNames', v)),
      check('v-c-streets', "Today's streets", () => state.streets, (v) => hooks.onToggle('streets', v)),
      check('v-c-foot', "Today's footprints", () => state.footprints, (v) => hooks.onToggle('footprints', v)),
      check('v-c-osm', "Today's buildings in 3D", () => state.osm3d, (v) => hooks.onToggle('osm3d', v)),
    ),
  );

  const legend = h('section.v-sec', null,
    h('h3.section-h', null, 'Legend'),
    h('ul.v-legend', null,
      LEGEND_MATERIALS.map(([m, c]) => h('li', null, h('span.v-sw', { style: `background:${c}` }), MATERIAL_NAME[m])),
      h('li', null, h('span.v-sw.hatch-dense'), 'Risk use'),
      h('li', null, h('span.v-sw.v-sw-doubt'), 'In doubt (dashed)'),
      h('li', null, h('span.v-sw', { style: 'background:#d9d9d9' }), "Today's building (OSM)"),
    ),
  );

  const riskList = h('section.v-sec', null, h('h3.section-h', null, 'Risk uses'));
  if (!area.risks.length) riskList.appendChild(h('p.v-muted', null, 'No risk uses on the sheets of this area.'));
  for (const r of area.risks) {
    const evidenceBy = `Read by ${r.risk.read_by}` + (r.risk.reviewed_by ? ` · reviewed by ${r.risk.reviewed_by}` : '') + '.';
    riskList.appendChild(h('article.v-risk.card', { 'data-risk-id': r.id },
      h('h4.v-risk-title', null, `${r.year} · ${r.risk.name}`, ' ', h('span.tag.plain', null, data.lots.blocks[r.block] ?? r.block)),
      h('p.v-risk-use', null, r.use, r.address ? ` · ${r.address}` : ''),
      h('p.v-risk-detail', null, r.risk.detail),
      h('p.v-risk-evidence', null, `Evidence: ${r.risk.evidence}. ${evidenceBy} `,
        h('a', { href: r.risk.source, target: '_blank', rel: 'noopener' }, 'Sheet at the Library of Congress')),
      h('button.btn.v-see', { type: 'button', onclick: () => hooks.onSeeHistory(r) }, "See this lot's history"),
    ));
  }

  const lotBox = h('div.v-lot-box', { 'aria-live': 'polite' });
  const lot = h('section.v-sec#v-lot', null, h('h3.section-h', null, 'Lot history'), lotBox);
  function showLot(sel: Selection | null) {
    clear(lotBox);
    lotBox.appendChild(lotNode(data, sel));
  }
  showLot(null);

  const precision = h('details.v-details', null,
    h('summary', null, 'Precision and AI checks'),
    precisionNode(area));

  const perYear = new Map<number, string>();
  for (const s of area.sheets) if (!perYear.has(s.year)) perYear.set(s.year, s.loc_url);
  const sources = h('section.v-sec', null,
    h('h3.section-h', null, 'Sources'),
    h('p', null, data.lots.sources.sheets),
    h('p.v-loc', null, 'Library of Congress: ',
      [...perYear.entries()].sort((a, b) => a[0] - b[0]).map(([y, u], i) => [i ? ' · ' : '', h('a', { href: u, target: '_blank', rel: 'noopener' }, String(y))])),
    h('p', null, data.lots.sources.osm),
    h('p', null, 'Map tiles: © OpenStreetMap contributors.'),
  );

  const el = h('aside.v-panel', { 'aria-label': 'Controls and history' },
    head, desc, controls, legend, riskList, lot, precision,
    h('p.v-verify', null, h('a.btn', { href: `verify.html?city=${encodeURIComponent(city)}` }, 'Verify the readings →')),
    sources,
  );
  syncYear();
  return { el, syncYear, showLot };
}
