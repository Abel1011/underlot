import { h } from '../dom';
import type { CityData } from '../data/types';
import type { Example } from '../search/examples';
import { sideFooter } from './lotcard';

export function cityFigures(data: CityData) {
  const risks = data.lots.buildings.filter((b) => b.risk).length + data.lots.risk_points.length;
  return { buildings: data.lots.buildings.length, blocks: Object.keys(data.lots.blocks).length, risks };
}

const nf = (n: number) => n.toLocaleString('en-US');

export function startCard(data: CityData, examples: Example[], onExample: (e: Example) => void, onAbout: () => void): HTMLElement {
  const years = data.lots.years;
  const f = cityFigures(data);
  return h('div.start-card', null,
    h('h2.start-h.display', null, 'What was ', h('em', null, 'under'), ' your lot?'),
    h('p.start-lead', null, `Gas stations, repair shops, dry cleaners and buried tanks, read from the insurance maps of ${Math.min(...years)} to ${Math.max(...years)}.`),
    h('div.examples', { role: 'group', 'aria-label': 'Examples' },
      examples.map((e) => h('button.chip-ex', { type: 'button', onclick: () => onExample(e) }, e.text))),
    h('ul.figures', null,
      h('li', null, h('b.display', null, nf(f.buildings)), ' buildings read'),
      h('li', null, h('b.display', null, nf(f.blocks)), ' blocks'),
      h('li', null, h('b.display', null, nf(f.risks)), ' risk uses'),
    ),
    h('p.city-desc', null, data.info.description),
    sideFooter(onAbout),
  );
}
