import { h } from '../dom';
import { withGlossary } from '../card/glossary';
import type { Analysis, RiskHit } from '../analysis/analyze';
import { NOTICE } from '../analysis/texts';
import type { CityData } from '../data/types';
import { getIndex } from '../data';
import { assetUrl } from '../data/load';
import { decodeChain } from '../card/decode';
import { distanceTag, readByLine } from '../card/riskcard';
import { stampEl } from '../card/lotcard';
import { logoSvg } from '../shell/topbar';
import * as S from './strings';

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const sheetName = (title: string) => (title.split('|').pop() ?? title).trim();
const unique = <T,>(xs: T[]) => [...new Set(xs)];
const dateText = () => new Date().toLocaleDateString('en-US', { dateStyle: 'long' });
const sec = (n: number, title: string, ...body: unknown[]) =>
  h('section.r-sec', null, h('h2.section-h', null, `${n}. ${title}`), ...(body as never[]));
const table = (cls: string, head: string[], rows: (HTMLElement | string | false)[][]) =>
  h('table.r-table.' + cls, null,
    h('thead', null, h('tr', null, head.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => h('td', { 'data-label': head[i] }, c))))));

export function letterhead(cityName: string): HTMLElement {
  return h('header.letterhead', null,
    h('div.lh-left', null, logoSvg(34),
      h('div', null, h('div.wordmark.display', null, h('span.under', null, 'Under'), 'lot'), h('div.lh-sub', null, S.LETTERHEAD_SUB))),
    h('div.lh-right', null, h('div', null, S.LETTERHEAD_RIGHT), h('div.lh-city', null, cityName)));
}

function sourcesTable(a: Analysis, data: CityData): HTMLElement {
  const read = new Set(data.lots.years);
  const list = a.librarySheets;
  if (!list.length) return h('p.none', null, S.NO_LIBRARY);
  const rows = list.map((s) => {
    const isRead = !!a.block && read.has(s.year) && a.history.some((r) => r.year === s.year && r.sheet);
    return [String(s.year), sheetName(s.title), isRead ? 'Yes' : 'No (pending)', link(s.loc_url, s.loc_url)];
  });
  return table('sources', ['Year', 'Sheet', 'Read', 'Link'], rows);
}

function labelsFor(a: Analysis, data: CityData, year: number, ids: string[]): string[] {
  const idx = getIndex(data);
  const out: string[] = [];
  for (const id of ids) {
    const b = idx.buildingById.get(id);
    if (b && b.label && b.label !== '(unlabeled)') out.push(b.label);
  }
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  for (const r of a.risks) {
    if (r.year !== year || r.relation !== 'on site') continue;
    if (!out.some((l) => norm(l).includes(norm(r.label)))) out.push(r.label);
  }
  return unique(out);
}

function recordTable(a: Analysis, data: CityData): HTMLElement {
  const idx = getIndex(data);
  const dash = h('span.faint', null, '—');
  const rows: HTMLElement[] = [
    h('tr.today', null,
      h('td.yr', { 'data-label': 'Year' }, 'Today'),
      h('td', { 'data-label': 'Use and construction' }, a.today.text),
      h('td', { 'data-label': 'Label on the sheet' }, dash.cloneNode(true) as HTMLElement),
      h('td', { 'data-label': 'Reading' }, dash.cloneNode(true) as HTMLElement),
      h('td.hcol.hatch-none'))];
  for (const r of a.history) {
    const labels = r.sheet ? labelsFor(a, data, r.year, r.buildingIds) : [];
    const blds = r.buildingIds.map((id) => idx.buildingById.get(id)).filter(Boolean);
    const reading = !r.sheet || !blds.length ? '—' : r.doubt > 0 ? 'In doubt' : 'Consistent';
    rows.push(h('tr' + (r.bold ? '.bold' : '') + (!r.sheet ? '.nosheet' : ''), null,
      h('td.yr', { 'data-label': 'Year' }, String(r.year)),
      h('td', { 'data-label': 'Use and construction' }, r.text),
      h('td', { 'data-label': 'Label on the sheet' }, labels.length ? labels.map((l) => `«${l}»`).join(' ') : '—'),
      h('td', { 'data-label': 'Reading' }, reading),
      h('td.hcol.hatch-' + r.hatch, { 'aria-label': r.hatch === 'dense' ? 'Risk use on site' : r.hatch === 'loose' ? 'Risk use within 60 m' : null })));
  }
  return h('div', null,
    h('table.r-table.record', null,
      h('thead', null, h('tr', null,
        ['Year', 'Use and construction', 'Label on the sheet', 'Reading'].map((t) => h('th', { scope: 'col' }, t)),
        h('th.hcol', { scope: 'col' }, h('span.sr-only', null, 'Risk marking')))),
      h('tbody', null, rows)),
    h('div.rec-key', null,
      h('span', null, h('i.hatch-dense.key-sw'), ' Risk use on site'),
      h('span', null, h('i.hatch-loose.key-sw'), ' Risk use within 60 m'),
      h('span', null, `Point checked: ${a.lat}, ${a.lon}`)));
}

function finding(city: string, x: RiskHit): HTMLElement {
  const r = x.obj.risk;
  const rel = x.distance < 0.05 ? x.relation : `${x.relation} (${Math.round(x.distance * 10) / 10} m)`;
  const alt = `${r.name}, ${x.year} sheet crop`;
  const place = [x.use, x.address].filter(Boolean).join(' · ');
  const ev = r.evidence.trim().replace(/[.\s]+$/, '');
  return h('article.finding', { 'data-risk-id': x.id },
    h('img.crop', { src: assetUrl(city, r.crop), alt, width: 200 }),
    h('div.f-body', null,
      h('h3.f-title', null, `${x.year} · ${r.name}: ${rel}`, ' ', distanceTag(x), x.inDoubt && h('span.tag.plain', null, 'reading in doubt')),
      h('p.f-use', null, place),
      h('p.sheet-reads', null, h('span.k', null, 'The sheet reads'), ' ', h('span.hl', null, r.label)),
      decodeChain(x.decodeLabel),
      h('p.detail', null, ...withGlossary(r.detail)),
      h('p.evidence', null, `Evidence: ${ev}. Source: `, link(r.source, r.source), '.'),
      h('p.readby', null, readByLine(x))));
}

function nextSteps(data: CityData, a: Analysis): HTMLElement {
  const reg = data.info.tank_registry;
  const last = Math.max(...data.lots.years);
  return h('ul.steps', null,
    h('li', null, `Look up the address in the ${reg.name}: `, link(reg.url, reg.url), `. ${reg.note}`),
    h('li', null, S.SELLER),
    h('li', null, S.INTERVIEW),
    h('li', null, S.aerial(last)),
    a.verdict !== 'green' && h('li', null, S.phaseOne));
}

function method(data: CityData, a: Analysis): HTMLElement {
  const p = data.lots.precision;
  const oim = Object.values(p.sheets).some((s) => s.georeference.startsWith('oim'));
  const readers = unique(data.lots.buildings.map((b) => b.reader).filter(Boolean)).sort().join(' and ');
  const rr = p.risk_review;
  const byRisk = unique([...data.lots.buildings.map((b) => b.risk?.reviewed_by), ...data.lots.risk_points.map((x) => x.risk.reviewed_by)].filter((x): x is string => !!x)).sort();
  const reviewer = (byRisk.length ? byRisk : rr ? unique(rr.reviews.map((x) => x.reader)) : []).join(' and ');
  const idx = getIndex(data);
  let tbl: HTMLElement | null = null;
  if (a.block) {
    const sheets = [...(idx.blockSheets.get(a.block) ?? [])].sort((x, y) => x.year - y.year);
    const rows = sheets.map((s) => {
      const pr = p.sheets[`${s.block}_${s.year}`];
      const rd = unique((idx.buildingsByBY.get(`${s.block}_${s.year}`) ?? []).map((b) => b.reader)).join(' and ') || '—';
      const err = pr && pr.location_error_m != null ? `${Math.round(pr.location_error_m * 10) / 10} m` : 'not measurable';
      return [String(s.year), err, rd, pr ? String(pr.readings.with_outline) : '—', pr ? String(pr.outlines.in_doubt) : '—'];
    });
    tbl = table('method', ['Year', 'Location error', 'Reader', 'Readings with an outline', 'Outlines in doubt'], rows);
  }
  return h('div', null,
    h('p', null, S.methodText(oim, readers), rr && rr.proposed > 0 && ' ' + S.reviewText(reviewer, rr.correct, rr.proposed)),
    tbl);
}

function sources(data: CityData): HTMLElement {
  const s = data.lots.sources;
  return h('ul.src', null, h('li', null, s.sheets), h('li', null, s.osm), h('li', null, s.georeference));
}

function gapList(items: string[]): HTMLElement {
  return h('ul.gaps', null, items.map((g) => h('li', null, g)));
}

export function reportBody(data: CityData, a: Analysis, address: string): HTMLElement {
  const city = data.info.id;
  const outside = !a.block;
  const lot = address || `${a.lat}, ${a.lon}`;
  const advice = outside ? `Underlot read the blocks outlined on the map: ${data.info.description.split(/ \(|:/)[0]}.` : a.advice;
  return h('article.sheet', null,
    letterhead(data.info.name),
    h('div.verdict-parts', { 'data-verdict': a.verdict },
      stampEl(a),
      h('h1.headline.display', null, a.headline),
      advice && h('p.advice', null, ...withGlossary(advice))),
    h('dl.meta', null,
      h('div', null, h('dt', null, 'Lot'), h('dd', null, lot)),
      h('div', null, h('dt', null, 'Block'), h('dd', null, a.blockName ?? 'not processed')),
      h('div', null, h('dt', null, 'Date'), h('dd', null, dateText()))),
    h('p.notice', null, ...withGlossary(NOTICE)),
    sec(1, 'Sources reviewed', sourcesTable(a, data)),
    sec(2, 'Lot record', outside ? h('p.none', null, S.OUTSIDE_RECORD) : recordTable(a, data)),
    sec(3, 'Risk uses at the point and around it (up to 150 m)',
      a.risks.length ? h('div.findings', null, a.risks.map((x) => finding(city, x))) : h('p.none', null, S.NO_RISKS)),
    sec(4, 'Data gaps', gapList(outside ? [S.OUTSIDE_GAPS] : a.gaps)),
    sec(5, 'Suggested next steps', nextSteps(data, a)),
    sec(6, 'Method and precision', method(data, a)),
    sec(7, 'Sources and licenses', sources(data)),
    h('footer.r-foot', null, h('span', null, `Underlot · ${dateText()}`), h('span', null, S.FOOTER_LINE)));
}
