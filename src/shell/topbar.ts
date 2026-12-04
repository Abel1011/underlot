import { h, svg } from '../dom';
import type { View } from './store';
import type { Verdict } from '../analysis/texts';

export const logoSvg = (size = 30) => svg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <rect width="32" height="32" rx="6" fill="var(--ink)"/>
  <g fill="none" stroke="var(--panel)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M7 15 V9.5 L16 4 L25 9.5 V15" stroke-dasharray="1.2 2.6"/>
    <path d="M4 16.5 H28"/>
  </g>
  <rect x="9" y="21" width="14" height="6" rx="3" fill="#c8e62f"/>
</svg>`);

const ICONS: Record<View, string> = {
  map: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  '3d': '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>',
  report: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
  about: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
};

const TAB_LABEL: Record<View, string> = { map: 'Map', '3d': '3D', report: 'Report', about: 'About' };

export interface Topbar {
  el: HTMLElement;
  setZone(short: string, desc: string): void;
  setChip(label: string | null, verdict: Verdict | null): void;
  setView(v: View): void;
  setReportEnabled(on: boolean): void;
}

export function createTopbar(hd: { onView: (v: View) => void; onChip: () => void; onHome: () => void }): Topbar {
  const zone = h('div.zone', { 'aria-label': 'Zone' });
  const chipSwatch = h('span.chip-sw');
  const chipText = h('span.chip-text');
  const chip = h('button.lot-chip', { type: 'button', title: 'Back to the lot card on the map', hidden: true, onclick: hd.onChip }, chipSwatch, chipText);
  const tabs = (['map', '3d', 'report', 'about'] as View[]).map((v) => {
    const b = h<HTMLButtonElement>('button.tab', { type: 'button', 'data-view': v, onclick: () => hd.onView(v) }, svg(ICONS[v]) as unknown as Node, h('span', null, TAB_LABEL[v]));
    return b;
  });
  const reportTab = tabs[2];
  reportTab.disabled = true;
  reportTab.title = 'Pick a lot first';
  const el = h('header.topbar', { role: 'banner' },
    h('a.brand', { href: './', 'aria-label': 'Underlot, start', onclick: (e: Event) => { e.preventDefault(); hd.onHome(); } },
      logoSvg(30) as unknown as Node,
      h('span.wordmark.display', null, h('span.under', null, 'Under'), 'lot'),
    ),
    zone,
    chip,
    h('nav.tabs', { 'aria-label': 'Views' }, tabs),
  );
  return {
    el,
    setZone(short, desc) {
      zone.replaceChildren(h('b', null, short.toUpperCase()), document.createTextNode(' / ' + desc.split(/ \(|:/)[0]));
    },
    setChip(label, verdict) {
      chip.hidden = label == null;
      chipText.textContent = label ?? '';
      chipSwatch.className = 'chip-sw ' + (verdict === 'red' ? 'hatch-dense' : verdict === 'amber' ? 'hatch-loose' : verdict === 'gray' ? 'gray' : 'empty');
    },
    setView(v) {
      for (const t of tabs) {
        const on = t.dataset.view === v;
        t.classList.toggle('active', on);
        if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
      }
    },
    setReportEnabled(on) {
      reportTab.disabled = !on;
      reportTab.title = on ? '' : 'Pick a lot first';
    },
  };
}
