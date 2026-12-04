import { h } from '../dom';
import { withGlossary } from './glossary';
import type { Analysis, RiskHit } from '../analysis/analyze';
import type { CityData } from '../data/types';
import { NONE_WITHIN_60 } from '../analysis/texts';
import { lotRecord } from './record';
import { riskCard } from './riskcard';

export interface CardHandlers {
  activeYear: number | 'today' | null;
  onYear: (y: number | 'today') => void;
  onReport: () => void;
  on3D: () => void;
  onAbout: () => void;
}

export function stampEl(a: Pick<Analysis, 'verdict' | 'stamp' | 'stampYears'>): HTMLElement {
  return h('div.stamp.' + a.verdict, { 'data-verdict': a.verdict },
    h('span.sq'),
    h('span', null, a.stamp),
    a.stampYears && h('small', null, a.stampYears),
  );
}

function legend(): HTMLElement {
  const sw = (cls: string, text: string) => h('li', null, h('i.sw.' + cls), ' ', text);
  return h('section.legend', null,
    h('h3.section-h', null, 'Legend'),
    h('ul', null,
      sw('brick', 'Brick'), sw('wood', 'Wood'), sw('stone', 'Stone or concrete'), sw('iron', 'Iron'),
      h('li', null, h('i.hatch-dense.key-sw'), ' Risk use'),
      h('li', null, h('i.key-sw.dashed'), ' Block read by Underlot'),
    ),
    // The four distance words used by the card, the report and the 3D panel, with their limits (BRIEF.md section 7).
    h('p.legend-distances', null,
      h('b', null, 'Distance to a risk: '),
      'on site, 3 m or less · adjoining, 25 m · nearby, 60 m · in the area, 150 m (context only).'),
  );
}

export function sideFooter(onAbout: () => void): HTMLElement {
  return h('div.side-footer', null,
    legend(),
    h('p.about-line', null, ...withGlossary('A quick reference before a Phase I study. '),
      h('a', { href: '#about', onclick: (e: Event) => { e.preventDefault(); onAbout(); } }, 'The Sanborn key, how it works and sources →')),
  );
}

function riskSection(city: string, hits: RiskHit[]): (HTMLElement | false)[] {
  const near = hits.filter((x) => x.relation !== 'in the area');
  const area = hits.filter((x) => x.relation === 'in the area');
  return [
    h('h3.section-h', null, 'Risk uses, with their evidence'),
    near.length ? h('div.risk-list', null, near.map((x) => riskCard(city, x))) : h('p.none', null, NONE_WITHIN_60),
    area.length > 0 && h('details.more', null,
      h('summary', null, `${area.length} more in the area (60-150 m)`),
      h('div.risk-list', null, area.map((x) => riskCard(city, x))),
    ),
  ];
}

function nextSteps(data: CityData, a: Analysis): HTMLElement {
  const reg = data.info.tank_registry;
  return h('ul.steps', null,
    h('li', null, 'Look up the address in the ', h('a', { href: reg.url, target: '_blank', rel: 'noopener' }, reg.name), '.'),
    h('li', null, 'Ask the seller for tank removal papers.'),
    a.verdict !== 'green' && h('li', null, ...withGlossary('If doubt remains, commission a Phase I study.')),
  );
}

/** The lot card inside the read area. */
export function lotCard(data: CityData, a: Analysis, address: string, hd: CardHandlers): HTMLElement {
  const city = data.info.id;
  const place = [address, a.blockName ? a.blockName.replace(/ \(.*$/, '') : ''].filter(Boolean).join(' · ');
  return h('div.lot-card', { 'data-verdict': a.verdict },
    h('div.verdict-parts', null,
      stampEl(a),
      h('h2.headline.display', null, a.headline),
      h('p.advice', null, ...withGlossary(a.advice)),
      h('p.place', null, place || `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)}`),
      h('div.buttons', null,
        h('button.btn.primary', { type: 'button', onclick: hd.onReport }, 'Printable report'),
        h('button.btn', { type: 'button', onclick: hd.on3D }, 'See in 3D'),
      ),
    ),
    h('h3.section-h', null, 'Lot record'),
    lotRecord(a, { activeYear: hd.activeYear, onYear: hd.onYear }),
    h('div.rest', null,
      riskSection(city, a.risks),
      h('h3.section-h', null, "What we don't know"),
      h('ul.gaps', null, a.gaps.map((g) => h('li', null, g))),
      h('h3.section-h', null, 'Next steps'),
      nextSteps(data, a),
      h('p.verify-link', null, h('a', { href: `verify.html?city=${city}` }, 'Verify the readings →')),
    ),
    sideFooter(hd.onAbout),
  );
}

/** The card for a point outside the read area. */
export function outsideCard(data: CityData, a: Analysis, hd: CardHandlers): HTMLElement {
  const city = data.info.id;
  const zone = data.info.description.split(/ \(|:/)[0];
  const near = a.risks;
  const byYear = new Map<number, typeof a.librarySheets>();
  for (const s of a.librarySheets) { const l = byYear.get(s.year) ?? []; l.push(s); byYear.set(s.year, l); }
  return h('div.lot-card.outside', { 'data-verdict': 'gray' },
    h('div.verdict-parts', null,
      stampEl(a),
      h('h2.headline.display', null, a.headline),
      h('p.advice', null, `Underlot read the blocks outlined on the map: ${zone}.`),
    ),
    near.length > 0 && [
      h('h3.section-h', null, 'Risk uses read nearby (150 m)'),
      h('div.risk-list', null, near.map((x) => riskCard(city, x))),
    ],
    h('h3.section-h', null, 'Library sheets for this point'),
    h('ol.record.library', null,
      byYear.size === 0 ? h('li.rec-row', null, h('span.rec-text', null, 'No located sheets cover this point.')) :
        [...byYear].map(([year, list]) =>
          h('li.rec-row', null,
            h('span.rec-year', null, String(year)),
            h('span.rec-text', null, list.map((s, i) => [
              i > 0 && ' · ',
              h('a', { href: s.loc_url, target: '_blank', rel: 'noopener' }, (s.title.split('|').pop() ?? s.title).trim()),
            ])),
          )),
    ),
    sideFooter(hd.onAbout),
  );
}
