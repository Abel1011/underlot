import { h } from '../dom';
import type { Analysis } from '../analysis/analyze';

export interface RecordOptions {
  activeYear: number | 'today' | null;
  onYear: (year: number | 'today') => void;
}

/** The lot record: Today on top, the oldest year at the bottom. */
export function lotRecord(a: Analysis, opts: RecordOptions): HTMLElement {
  const rows: HTMLElement[] = [];
  rows.push(
    h('li', null,
      h('button.rec-row.today' + (opts.activeYear === 'today' ? '.active' : ''), {
        type: 'button', title: 'See today on the map', 'data-year': 'today', onclick: () => opts.onYear('today'),
      },
        h('span.rec-year', null, 'Today'),
        h('span.sw.none'),
        h('span.rec-text', null, a.today.text),
        h('span.rec-hatch.hatch-none'),
      ),
    ),
  );
  for (const r of a.history) {
    rows.push(
      h('li', null,
        h('button.rec-row' + (r.bold ? '.bold' : '') + (!r.sheet ? '.nosheet' : '') + (opts.activeYear === r.year ? '.active' : ''), {
          type: 'button', title: `See the ${r.year} sheet on the map`, 'data-year': r.year, onclick: () => opts.onYear(r.year),
        },
          h('span.rec-year', null, String(r.year)),
          h('span.sw' + (r.material ? '.' + r.material : '.none')),
          h('span.rec-text', null, r.text),
          h('span.rec-hatch.hatch-' + r.hatch, { 'aria-label': r.hatch === 'dense' ? 'Risk use on site' : r.hatch === 'loose' ? 'Within 60 m' : null,
            title: r.hatch === 'dense' ? 'A risk use on this lot that year' : r.hatch === 'loose' ? 'A risk use within 60 m that year' : 'No risk use within 60 m that year' }),
        ),
      ),
    );
  }
  return h('div.record-wrap', null,
    h('ol.record', { 'aria-label': 'Lot record' }, rows),
    h('div.rec-ends', null, h('span', null, '↑ Today'), h('span', null, 'Oldest ↓')),
    h('div.rec-key', null,
      h('span', null, h('i.hatch-dense.key-sw'), ' Risk use on site'),
      h('span', null, h('i.hatch-loose.key-sw'), ' Within 60 m'),
      h('span', null, h('i.sw.wood.key-sw'), ' Material per the sheet'),
    ),
  );
}
