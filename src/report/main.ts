import '../fonts';
import '../styles/tokens.css';
import '../styles/hatching.css';
import '../styles/base.css';
import '../styles/app.css';
import '../styles/report.css';
import '../styles/print.css';
import { applyEmbed, isEmbedded } from '../embed';
import { h, clear } from '../dom';
import { loadCity } from '../data/load';
import { analyzePoint } from '../analysis/analyze';
import { reportBody } from './report';
import * as S from './strings';

applyEmbed();
const q = new URLSearchParams(location.search);
const cityId = q.get('city') ?? '';
const lon = Number(q.get('lon'));
const lat = Number(q.get('lat'));
const address = (q.get('address') ?? '').trim();
const hasLot = q.get('lon') != null && q.get('lat') != null && Number.isFinite(lon) && Number.isFinite(lat);
const app = document.getElementById('app')!;

function backHref(): string {
  const p = new URLSearchParams();
  if (cityId) p.set('city', cityId);
  if (hasLot) { p.set('lon', q.get('lon')!); p.set('lat', q.get('lat')!); }
  if (address) p.set('address', address);
  const s = p.toString().replace(/\+/g, '%20');
  return './' + (s ? '?' + s : '');
}

function bar(): HTMLElement {
  const embedded = isEmbedded();
  return h('div.r-bar.no-print', null,
    h('button.btn.primary', { type: 'button', onclick: () => window.print() }, S.BAR_PRINT),
    embedded ? h('span.r-bar-note', null, S.BAR_READY) : h('a.btn', { href: backHref() }, S.BAR_BACK));
}

function page(...kids: (HTMLElement | null)[]) {
  clear(app);
  app.append(bar(), h('main.r-page', null, ...kids));
}

function message(title: string, text: string) {
  page(h('article.sheet.r-msg', null, h('h1.headline.display', null, title), h('p', null, text),
    isEmbedded() ? null : h('p', null, h('a', { href: backHref() }, S.BAR_BACK))));
}

async function main() {
  document.documentElement.dataset.theme = 'light';
  if (!cityId || !hasLot) {
    document.title = 'Underlot · Report';
    message(S.NO_LOT_HEAD, S.NO_LOT_TEXT);
    return;
  }
  page(h('article.sheet.r-msg', null, h('p', null, 'Loading the report…')));
  try {
    const data = await loadCity(cityId);
    const a = analyzePoint(data, data.coverage, lon, lat);
    document.title = `Underlot · Report · ${address || a.blockName || data.info.name}`;
    page(reportBody(data, a, address));
  } catch (e) {
    document.title = 'Underlot · Report';
    message(`Couldn't load the data for ${cityId}`, e instanceof Error ? e.message : String(e));
  }
}
void main();
