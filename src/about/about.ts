// About view (BRIEF.md section 8.5). Copy is verbatim from the brief; every number comes from the data.
import '../styles/about.css';
import type { CityData } from '../data/types';
import { h, svg } from '../dom';
import { KEY } from '../sanborn/key';
import { boringLog } from './illustration';
import { computeFigures, fmtInt, pct } from './figures';

/** Seven concentric irregular rings, deterministic, pushed off the top-right corner. */
function contours(): SVGElement {
  const rings: string[] = [];
  for (let k = 1; k <= 7; k++) {
    const r = 70 + k * 62;
    const pts: string[] = [];
    const N = 48;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const wob = 1 + 0.09 * Math.sin(3 * a + k * 0.7) + 0.05 * Math.sin(5 * a + k * 1.9) + 0.03 * Math.sin(8 * a + k);
      pts.push(`${(500 + Math.cos(a) * r * wob * 1.15).toFixed(1)},${(500 + Math.sin(a) * r * wob).toFixed(1)}`);
    }
    rings.push(`<path d="M${pts.join('L')}Z"/>`);
  }
  return svg(`<svg class="ab-contours" viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">${rings.join('')}</svg>`);
}

const hatchTab = () => h('span.ab-tab', { 'aria-hidden': 'true' });
const heading = (text: string, id: string) => h('h2.ab-h', { id }, text);

function stat(value: string, label: string, extra?: Node | null) {
  return h('li.ab-fig', null, h('b', null, value), h('span', null, label), extra);
}

export function renderAbout(container: HTMLElement, data: CityData): void {
  const f = computeFigures(data);
  const years = data.lots.years;
  const lastYear = years.length ? Math.max(...years) : null;

  // Figures
  const figs: Node[] = [
    stat(fmtInt(f.buildings), 'buildings read'),
    stat(fmtInt(f.risks), 'risk uses'),
  ];
  if (f.medianError) {
    figs.push(stat(`${f.medianError.value.toFixed(2)} m`, `typical location error (median of ${f.medianError.sheets} sheets)`));
  }
  const vf = f.verification;
  if (vf.kind === 'verified') {
    figs.push(stat(`${vf.v}/${vf.n}`, 'risks verified by a person, after the model review'));
  } else {
    figs.push(stat(`${vf.r}/${vf.n}`, 'risks reviewed', vf.discarded != null ? h('span.ab-sub', null, `(${vf.discarded} false proposals discarded)`) : null));
  }

  const agreement = f.agreement
    ? h('div.ab-agree', null,
        h('h3', null, 'Reader agreement'),
        h('p.ab-note', null, 'A new reading of the same outlines, compared with the reading Underlot publishes.'),
        h('ul', null,
          ...(
            [['Label', f.agreement.label], ['Use', f.agreement.use], ['Risk', f.agreement.risk]] as const
          ).map(([name, [a, b]]) =>
            h('li', null, h('b', null, pct(a, b)), h('span', null, `${name} matches `, h('i', null, `${fmtInt(a)}/${fmtInt(b)}`))))))
    : null;

  // Steps
  const steps: [string, string][] = [
    ['The sheets', `${fmtInt(data.info.located_sheets)} Library of Congress sheets, placed on the map by OldInsuranceMaps.net volunteers.`],
    ['The tracing', 'Computer vision crops each block and traces each building by its color: pink brick, yellow wood, blue stone.'],
    ['The reading', 'An AI reader decodes the abbreviated labels ([FILL\'G STA.] [DRY CLEAN\'G]) and a second model reviews each risk use on the crop.'],
    ['The verdict', 'For your lot it crosses each year with the risk uses: on site, adjoining or within 60 m, with the evidence for each.'],
  ];

  // Key panel
  const abbrs = [...KEY.slice(0, 9), ...['CONC. FL.', 'D.', 'S.', 'A.'].map((s) => KEY.find((k) => k.sheet === s)!)];
  const colors: [string, string][] = [['brick', 'Brick'], ['wood', 'Wood'], ['stone', 'Stone'], ['iron', 'Iron']];

  const keyPanel = h('div.ab-key', null,
    h('div.ab-key-col', null,
      h('h3', null, h('b', null, 'Colors'), ': the material'),
      h('ul.ab-sw', null, ...colors.map(([c, n]) => h('li', null, h('span.ab-swatch', { style: `background:var(--${c})` }), n))),
      h('p', null, 'Underlot traces each outline by its color and checks it against the written material, when the sheet writes it.')),
    h('div.ab-key-col', null,
      h('h3', null, h('b', null, 'Abbreviations'), ': the use'),
      h('ul.ab-abbr', null, ...abbrs.map((k) =>
        h('li', { class: k.risk ? 'risk' : '' }, h('span.chip', null, k.sheet), h('span', null, k.period)))),
      h('p', null, h('span.hl', null, 'Highlighted in green'), `: the ones that reveal a risk use for the soil. Underlot recognizes ${KEY.length} abbreviations.`)),
    h('div.ab-key-col', null,
      h('h3', null, h('b', null, 'Symbols and numbers')),
      h('ul.ab-sym', null,
        h('li', null, svg('<svg width="44" height="26" viewBox="0 0 44 26" aria-hidden="true"><rect x="3" y="3" width="38" height="20" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/></svg>'), h('span', null, 'Dotted line · open side, no wall')),
        h('li', null, svg('<svg width="44" height="26" viewBox="0 0 44 26" aria-hidden="true"><circle cx="22" cy="13" r="11" fill="none" stroke="var(--ink)" stroke-width="1.8"/><text x="22" y="16.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="500" fill="var(--ink)">G.T.</text></svg>'), h('span', null, 'Circle with G.T. · gasoline tank')),
        h('li', null, h('span.ab-num', null, '2'), h('span', null, 'Number on the building · floors')),
        h('li', null, h('span.ab-num', null, '3042'), h('span', null, 'Number by the street · the lot\'s address'))),
      h('p', null, 'With the numbers on the sheets, Underlot places an address on the right lot even when the search puts it in the roadway.')));

  const audiences: [string, string][] = [
    ['Buyers and tenants', 'Someone about to buy or lease a lot who wants to know whether paying for a study is worth it.'],
    ['Environmental consultants', 'The environmental consultant, who receives the evidence in order, with the sheet and the Library of Congress link.'],
    ['Neighbors and journalists', 'Neighbors and journalists researching a corner.'],
  ];

  const scope = [
    h('li', null, 'A quick reference to decide whether a Phase I is worth it; the conclusion on contamination belongs to an environmental professional.'),
    h('li', null, lastYear != null
      ? `It covers the sheets up to ${lastYear}; for later years, aerial photos and state records.`
      : 'For later years, aerial photos and state records.'),
    h('li', null, 'Each risk carries its crop, and a ',
      h('a', { href: `verify.html?city=${encodeURIComponent(data.info.id)}` }, 'verification page'),
      ' lets a person confirm every reading.'),
  ];

  const page = h('article.about', null,
    contours(),
    h('div.ab-inner', null,
      h('header.ab-hero', null,
        h('div.ab-hero-text', null,
          h('p.ab-kicker', null, hatchTab(), 'Historical source review · ASTM E1527-21'),
          h('h1.ab-title', null, 'A lot\'s use history, ', h('em', null, 'in seconds')),
          h('p.ab-lead', null,
            'In the United States, whoever buys contaminated land can inherit the cleanup. That is why the pre-purchase environmental review (',
            h('strong', null, 'ASTM E1527-21'),
            ') requires a look at the lot\'s past uses, and the main source is the ',
            h('strong', null, 'Sanborn insurance maps'),
            ': they drew every building in thousands of cities between 1867 and 1970. Today a consultant reads them by hand, sheet by sheet. Underlot reads them for you.')),
        h('figure.ab-log', null, boringLog())),

      h('section.ab-sec', { 'aria-labelledby': 'ab-steps' },
        heading('How it works', 'ab-steps'),
        h('ol.ab-steps', null, ...steps.map(([t, p], i) =>
          h('li', null, h('span.ab-n', null, String(i + 1).padStart(2, '0')), hatchTab(), h('h3', null, t), h('p', null, p))))),

      h('section.ab-sec', { 'aria-labelledby': 'ab-figs' },
        heading('In numbers', 'ab-figs'),
        h('ul.ab-figs', null, ...figs),
        agreement),

      h('section.ab-sec', { 'aria-labelledby': 'ab-key' },
        heading('The Sanborn key Underlot reads again', 'ab-key'),
        h('p.ab-intro', null, 'Sanborn maps are more than drawings with text: they are a language. Every atlas came with its printed code of colors, symbols and abbreviations, and almost nobody can read it today. Underlot decodes it building by building and translates it into today\'s risks.'),
        keyPanel),

      h('div.ab-two', null,
        h('section.ab-sec', { 'aria-labelledby': 'ab-who' },
          heading('Who it\'s for', 'ab-who'),
          h('ul.ab-who', null, ...audiences.map(([t, p]) => h('li', null, h('b', null, t), h('span', null, p))))),
        h('section.ab-sec', { 'aria-labelledby': 'ab-scope' },
          heading('Its scope', 'ab-scope'),
          h('ul.ab-scope', null, ...scope))),

      h('section.ab-sec', { 'aria-labelledby': 'ab-src' },
        heading('Sources', 'ab-src'),
        h('p.ab-src', null, 'Sanborn sheets from the Library of Congress (public domain), placed by OldInsuranceMaps.net. Today\'s map and buildings © OpenStreetMap contributors. Address search with Nominatim.'))));

  container.replaceChildren(page);
}
