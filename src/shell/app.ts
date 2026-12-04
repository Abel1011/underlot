// The shell: top bar, city switch, search, map view, card, and the embedded views. One page, four views.
import { h } from '../dom';
import { analyzePoint, type Analysis } from '../analysis/analyze';
import { loadCities, loadCity } from '../data/load';
import type { CityData, CityInfo } from '../data/types';
import { createMap, type MapController } from '../map/map';
import { lotCard, outsideCard, type CardHandlers } from '../card/lotcard';
import { startCard } from '../card/start';
import { resolveExamples, type Example } from '../search/examples';
import { cityNear, geocode, statusFromDisplay } from '../search/nominatim';
import { placeByNumber } from '../search/number';
import { round6 } from '../geo';
import { store, type Lot, type View } from './store';
import { pushView, readUrl, replaceQuery, replaceView } from './url';
import { createTopbar, type Topbar } from './topbar';
import { createReveal, type Reveal } from '../reveal/reveal';
import { renderAbout } from '../about/about';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isPhone = () => window.matchMedia('(max-width: 820px)').matches;

export async function startApp(root: HTMLElement) {
  let cities: CityInfo[] = [];
  let data: CityData | null = null;
  let examples: Example[] = [];
  let analysis: Analysis | null = null;
  let mc: MapController;
  let reveal: Reveal;
  let searchNo = 0;
  let opacity = 0.92;

  // ---- DOM
  const topbar: Topbar = createTopbar({
    onView: (v) => setView(v, true),
    onChip: () => { setView('map', true); },
    onHome: () => goHome(),
  });
  const cityButtons = h('div.city-switch', { role: 'group', 'aria-label': 'City' });
  const input = h<HTMLInputElement>('input#q', { type: 'search', name: 'q', placeholder: 'Lot address', autocomplete: 'off', enterkeyhint: 'search' });
  const status = h('p.status', { id: 'search-status', role: 'status', 'aria-live': 'polite' });
  const form = h<HTMLFormElement>('form.search', { role: 'search', onsubmit: (e: Event) => { e.preventDefault(); void submitSearch(input.value); } },
    h('label.sr-only', { for: 'q' }, 'Search address'),
    h('span.mag', { 'aria-hidden': 'true' }, '⌕'),
    input,
    h('button.btn.primary', { type: 'submit' }, 'Check'),
  );
  const cardHost = h('div#card.card-host');
  const panel = h('aside.panel', { 'aria-label': 'Lot' }, cityButtons, form, status, cardHost);
  const mapEl = h('div#map', { role: 'application', 'aria-label': 'Map with the Sanborn sheets' });
  const ruler = h('div.ruler', { role: 'group', 'aria-label': 'Sheet year' });
  const counter = h('div.reveal-counter', { hidden: true, 'aria-hidden': 'true' }, h('b.display'), h('small', null, 'SANBORN SHEET'));
  const mapWrap = h('div.map-wrap', null, mapEl, ruler, counter);
  const viewMap = h('section#view-map.view.view-map', { 'aria-label': 'Map' }, mapWrap, panel);
  const view3d = h('section#view-3d.view.view-frame', { hidden: true, 'aria-label': '3D view' });
  const viewReport = h('section#view-report.view.view-frame', { hidden: true, 'aria-label': 'Report' });
  const viewAbout = h('section#view-about.view', { hidden: true, 'aria-label': 'About' });
  const main = h('main.views', null, viewMap, view3d, viewReport, viewAbout);
  root.append(topbar.el, main);
  const frames = { '3d': null as HTMLIFrameElement | null, report: null as HTMLIFrameElement | null };

  mc = createMap(mapEl);
  reveal = createReveal({ counter, card: cardHost, map: () => mc, store, reduced: reducedMotion });

  // ---- helpers
  const cityName = () => data?.info.short_name ?? '';

  function setStatus(text: string) { status.textContent = text; }

  function lotLabel(lot: Lot, a: Analysis): string {
    const base = lot.address || (a.blockName ? a.blockName.replace(/ \(.*$/, '') : `${lot.lat.toFixed(5)}, ${lot.lon.toFixed(5)}`);
    return `${base} · ${a.stamp}`;
  }

  function cardHandlers(): CardHandlers {
    return {
      activeYear: store.state.year,
      onYear: (y) => { reveal.skip(); setYear(y); },
      onReport: () => setView('report', true),
      on3D: () => setView('3d', true),
      onAbout: () => setView('about', true),
    };
  }

  function renderCard() {
    cardHost.replaceChildren();
    if (!data) return;
    if (!analysis || !store.state.lot) {
      cardHost.append(startCard(data, examples, (e) => void openExample(e), () => setView('about', true)));
    } else if (analysis.verdict === 'gray') {
      cardHost.append(outsideCard(data, analysis, cardHandlers()));
    } else {
      cardHost.append(lotCard(data, analysis, store.state.lot.address, cardHandlers()));
    }
  }

  function renderRuler() {
    ruler.replaceChildren();
    if (!data) return;
    const y = store.state.year;
    const tick = (label: string, val: number | 'today') =>
      h('button.tick' + (y === val ? '.active' : ''), {
        type: 'button', 'data-year': String(val), 'aria-pressed': String(y === val), title: val === 'today' ? "Today's map" : `${val} sheet`,
        onclick: () => { reveal.skip(); setYear(val); },
      }, h('i.dot'), h('span', null, label));
    const op = h<HTMLInputElement>('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(opacity), 'aria-label': 'Sheet opacity',
      onInput: (e: Event) => { opacity = parseFloat((e.target as HTMLInputElement).value); mc.setOpacity(opacity); } });
    ruler.append(
      h('span.ruler-label', null, 'Sheet'),
      h('div.ticks', null, data.lots.years.map((yr) => tick(String(yr), yr)), tick('Today', 'today')),
      h('label.opacity', null, h('span.ruler-label', null, 'Opacity'), op),
    );
    mc.setOpacity(parseFloat(op.value));
  }

  function setYear(y: number | 'today') {
    store.set({ year: y });
    mc.setYear(y);
    renderRuler();
    // refresh the active row of the record without re-rendering the card
    cardHost.querySelectorAll<HTMLElement>('.rec-row').forEach((r) => r.classList.toggle('active', r.dataset.year === String(y)));
  }

  // ---- views
  function frameUrl(kind: '3d' | 'report'): string {
    const s = store.state;
    const q = new URLSearchParams({ embed: '1', city: s.city });
    if (s.lot) {
      q.set('lon', round6(s.lot.lon).toFixed(6));
      q.set('lat', round6(s.lot.lat).toFixed(6));
      if (s.lot.address) q.set('address', s.lot.address);
    }
    if (kind === '3d' && analysis?.lead && analysis.verdict === 'red') {
      if (analysis.lead.kind === 'building') q.set('id', analysis.lead.id);
      else q.set('year', String(analysis.lead.year));
    }
    return `${kind === '3d' ? 'viewer.html' : 'report.html'}?${q.toString().replace(/\+/g, '%20')}`;
  }

  function ensureFrame(kind: '3d' | 'report') {
    const host = kind === '3d' ? view3d : viewReport;
    const url = frameUrl(kind);
    let f = frames[kind];
    if (!f) {
      f = h<HTMLIFrameElement>('iframe.embed', { title: kind === '3d' ? 'The block in 3D' : 'Printable report', loading: 'eager' });
      frames[kind] = f;
      host.append(f);
    }
    if (f.dataset.url !== url) { f.dataset.url = url; f.src = url; }
  }

  function showView(v: View) {
    viewMap.hidden = v !== 'map';
    view3d.hidden = v !== '3d';
    viewReport.hidden = v !== 'report';
    viewAbout.hidden = v !== 'about';
    topbar.setView(v);
    document.body.dataset.view = v;
    if (v === 'map') requestAnimationFrame(() => { mc.map.invalidateSize(); mc.sheets.replaceAll(); });
    if (v === '3d') ensureFrame('3d');
    if (v === 'report') ensureFrame('report');
    if (v === 'about' && data && !viewAbout.firstChild) renderAbout(viewAbout, data);
  }

  function setView(v: View, push: boolean) {
    if (v === 'report' && !store.state.lot) v = 'map';
    reveal.skip();
    store.set({ view: v });
    showView(v);
    if (push) pushView(v, store.state.city, store.state.lot);
  }

  // ---- city and lot
  async function setCity(id: string, opts: { fit: boolean; clearLot: boolean }) {
    const my = store.bump();
    let d: CityData;
    try {
      d = await loadCity(id);
    } catch (e) {
      if (my !== store.epoch) return;
      cardHost.replaceChildren(h('div.error-card.card', { role: 'alert' },
        h('h2.display', null, `Couldn't load the data for ${cities.find((c) => c.id === id)?.short_name ?? id}`),
        h('p', null, `Reload the page. (${(e as Error).message})`)));
      return;
    }
    data = d;
    examples = resolveExamples(d).examples;
    store.set({ city: id, year: d.lots.years[d.lots.years.length - 1] });
    topbar.setZone(d.info.short_name, d.info.description);
    for (const b of cityButtons.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.city === id));
    mc.setCity(d);
    mc.setYear(store.state.year as number);
    renderRuler();
    if (opts.clearLot) {
      analysis = null;
      store.set({ lot: null });
      input.value = '';
      setStatus('');
      mc.clearMarker();
      topbar.setChip(null, null);
      topbar.setReportEnabled(false);
      replaceQuery(id, null);
      renderCard();
    }
    if (opts.fit) mc.fitCity();
    viewAbout.replaceChildren();
    if (store.state.view === 'about') renderAbout(viewAbout, d);
    frames['3d'] && delete frames['3d'].dataset.url;
    frames.report && delete frames.report.dataset.url;
  }

  interface OpenOpts { reveal: boolean; zoom: 'address' | 'keep' | 'fixed'; fromUrl?: boolean }

  function openLot(lot: Lot, o: OpenOpts) {
    if (!data) return;
    const my = store.bump();
    reveal.skip();
    const lotR: Lot = { lon: round6(lot.lon), lat: round6(lot.lat), address: lot.address };
    analysis = analyzePoint(data, data.coverage, lotR.lon, lotR.lat);
    store.set({ lot: lotR });
    replaceQuery(store.state.city, lotR);
    input.value = lotR.address;
    mc.setMarker(lotR.lon, lotR.lat);
    topbar.setChip(lotLabel(lotR, analysis), analysis.verdict);
    topbar.setReportEnabled(true);
    const lead = analysis.verdict === 'red' && analysis.lead ? analysis.lead.year : null;
    const startYear = store.state.year;
    if (lead != null && data.lots.years.includes(lead)) setYear(lead);
    const zoom = o.zoom === 'fixed' ? 18 : o.zoom === 'address' ? Math.max(18, mc.map.getZoom()) : mc.map.getZoom();
    const willReveal = o.reveal && analysis.verdict !== 'gray' && !reducedMotion();
    if (willReveal) {
      renderCard();
      void reveal.run({
        epoch: my, lot: lotR, zoom: 18, years: analysis.history.filter((r) => r.sheet).map((r) => r.year).sort((a, b) => a - b),
        finalYear: lead ?? (typeof startYear === 'number' ? startYear : data.lots.years[data.lots.years.length - 1]),
        data, setYear,
      });
    } else {
      mc.map.setView([lotR.lat, lotR.lon], zoom, { animate: !o.fromUrl && !reducedMotion() });
      renderCard();
      if (isPhone() && !o.fromUrl) cardHost.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
    if (store.state.view === 'map') return;
    if (store.state.view === '3d') ensureFrame('3d');
    if (store.state.view === 'report') ensureFrame('report');
  }

  async function openExample(e: Example) {
    searchNo++;
    setStatus('');
    if (store.state.view !== 'map') setView('map', true);
    openLot({ lon: e.lon, lat: e.lat, address: e.address }, { reveal: true, zoom: 'fixed' });
  }

  async function submitSearch(raw: string) {
    const query = raw.trim();
    if (!query || !data) return;
    const mine = ++searchNo;
    const my = store.bump();
    reveal.skip();
    setStatus('Searching…');
    const stale = () => mine !== searchNo || my !== store.epoch;
    let res;
    try {
      res = await geocode(query, data.info);
    } catch {
      if (stale()) return;
      setStatus("The search didn't respond; tap the map directly.");
      return;
    }
    if (stale()) return;
    if (!res) {
      setStatus(`Couldn't find «${query}». Try number and street, or tap the map.` + (store.state.lot ? ' (The card is still for the previous spot.)' : ''));
      return;
    }
    const other = cityNear(cities, store.state.city, res.lon, res.lat);
    if (other) {
      await setCity(other.id, { fit: false, clearLot: false });
      if (stale() && mine !== searchNo) return;
    }
    if (mine !== searchNo) return;
    let lon = res.lon, lat = res.lat;
    let text = statusFromDisplay(res.display);
    const placed = placeByNumber(data!, query, res.lon, res.lat);
    if (placed) {
      lon = placed.lon; lat = placed.lat;
      text += ` · placed by the number written on the ${placed.building.year} sheet`;
    }
    setStatus(text);
    if (store.state.view !== 'map') setView('map', true);
    openLot({ lon, lat, address: query }, { reveal: true, zoom: 'address' });
  }

  function onMapClick(lon: number, lat: number) {
    searchNo++;
    store.bump();
    reveal.skip();
    setStatus('');
    openLot({ lon, lat, address: '' }, { reveal: false, zoom: 'keep' });
  }

  function goHome() {
    if (!data) return;
    searchNo++;
    store.bump();
    reveal.skip();
    analysis = null;
    store.set({ lot: null, view: 'map' });
    input.value = '';
    setStatus('');
    mc.clearMarker();
    topbar.setChip(null, null);
    topbar.setReportEnabled(false);
    replaceQuery(store.state.city, null);
    showView('map');
    pushView('map', store.state.city, null);
    renderCard();
    mc.fitCity();
  }

  /** popstate and hashchange: restore the view, and the lot when the query names another one. */
  async function restore() {
    const u = readUrl();
    searchNo++;
    reveal.skip();
    const id = u.city && cities.some((c) => c.id === u.city) ? u.city : store.state.city;
    if (id !== store.state.city || !data) await setCity(id, { fit: !u.lot, clearLot: !u.lot });
    const cur = store.state.lot;
    if (u.lot) {
      if (!cur || round6(cur.lon) !== round6(u.lot.lon) || round6(cur.lat) !== round6(u.lot.lat) || cur.address !== u.lot.address) {
        openLot(u.lot, { reveal: false, zoom: 'fixed', fromUrl: true });
      }
    } else if (cur) {
      analysis = null;
      store.set({ lot: null });
      input.value = '';
      mc.clearMarker();
      topbar.setChip(null, null);
      topbar.setReportEnabled(false);
      renderCard();
    }
    const v = store.state.lot || u.view !== 'report' ? u.view : 'map';
    if (v !== u.view) replaceView(v, store.state.city, store.state.lot);
    store.set({ view: v });
    showView(v);
  }

  // ---- boot
  try {
    cities = await loadCities();
  } catch (e) {
    cardHost.replaceChildren(h('div.error-card.card', { role: 'alert' },
      h('h2.display', null, "Couldn't load the data"), h('p', null, `Reload the page. (${(e as Error).message})`)));
    return;
  }
  for (const c of cities) {
    cityButtons.append(h('button.seg', { type: 'button', 'data-city': c.id, 'aria-pressed': 'false', onclick: () => {
      if (c.id === store.state.city && data) return;
      searchNo++;
      reveal.skip();
      void setCity(c.id, { fit: true, clearLot: true });
    } }, c.short_name));
  }
  mc.onClick(onMapClick);
  window.addEventListener('popstate', () => void restore());
  window.addEventListener('hashchange', () => void restore());

  const u = readUrl();
  const first = u.city && cities.some((c) => c.id === u.city) ? u.city : 'new-orleans';
  await setCity(first, { fit: !u.lot, clearLot: !u.lot });
  if (u.lot && data) openLot(u.lot, { reveal: false, zoom: 'fixed', fromUrl: true });
  else replaceQuery(first, null);
  const v: View = u.view === 'report' && !u.lot ? 'map' : u.view;
  if (v !== u.view) replaceView(v, first, null);
  store.set({ view: v });
  showView(v);
  void cityName;
}
