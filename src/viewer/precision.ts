// "Precision and AI checks" (BRIEF.md 8.3): measured precision of this area's sheets, labeled street widths and
// reader agreement. Every figure comes from lots.json and pipeline_check.json.
import { h } from '../dom';
import type { Area } from './area';

const fmtPct = (v: number) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(1)} %`;

export function precisionNode(area: Area): HTMLElement {
  const { data } = area;
  const prec = data.lots.precision.sheets;
  const total = Object.keys(data.lots.sheets).length;
  const sheets = [...area.sheets].sort((a, b) => a.block.localeCompare(b.block) || a.year - b.year);
  const rows = sheets.map((s) => {
    const p = prec[`${s.block}_${s.year}`];
    if (!p) return null;
    const iou = p.osm?.block_iou;
    return h('tr', null,
      h('th', { scope: 'row' }, `${s.block} ${s.year}`),
      h('td', null, p.location_error_m == null ? 'n/a' : `${p.location_error_m} m`),
      h('td', null, iou == null ? 'n/a' : iou.toFixed(2)),
      h('td', null, `${p.color_vs_material.disagree}/${p.color_vs_material.written}`),
      h('td', null, `${p.readings.with_outline}/${p.readings.used}`),
      h('td', null, `${p.outlines.in_doubt}/${p.outlines.kept}`),
    );
  });
  const widths: HTMLElement[] = [];
  for (const s of sheets) {
    const p = prec[`${s.block}_${s.year}`];
    if (!p) continue;
    for (const w of Object.values(p.street_widths)) {
      if (w.measured_ft == null || w.labeled_ft == null || w.delta_pct == null) continue;
      widths.push(h('li.mono', null, `${s.block} ${s.year} ${w.street} ${w.labeled_ft}' → ${w.measured_ft}' (${fmtPct(w.delta_pct)})`));
    }
  }
  const t = data.check.totals;
  const agreement = (t.compared ?? 0) > 0
    ? h('div', null,
        h('h5.v-sub', null, 'Reader agreement'),
        h('p', null, 'A second reading of the same sheets, compared on the same outlines.'),
        h('ul.v-plain', null,
          t.label_pairs > 0 && h('li', null, `Labels: ${t.label_match} of ${t.label_pairs} pairs with a label in both readings match (${Math.round((t.label_match / t.label_pairs) * 100)} %).`),
          h('li', null, `Risk type: ${t.risk_match} of ${t.compared} compared readings agree.`),
          h('li', null, `Use text: ${t.use_match} of ${t.compared} compared readings agree.`),
        ))
    : null;
  return h('div.v-precision', null,
    h('h5.v-sub', null, 'Measured precision'),
    h('p', null, `${rows.filter(Boolean).length} of ${total} processed sheets (the ones in this area)`),
    h('div.v-table-wrap', null,
      h('table.v-table', null,
        h('thead', null, h('tr', null, ['Sheet', 'Loc.', 'IoU', 'Color', 'Read.', 'Doubt'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', null, rows),
      )),
    h('dl.v-cols', null,
      h('dt', null, 'Loc.'), h('dd', null, 'location error of the sheet against today’s street crossings, in meters (n/a when too few control points).'),
      h('dt', null, 'IoU'), h('dd', null, 'overlap between the block traced from the sheet and the block in OpenStreetMap (1 is identical).'),
      h('dt', null, 'Color'), h('dd', null, 'buildings whose written material disagrees with their color, out of those with a written material.'),
      h('dt', null, 'Read.'), h('dd', null, 'readings that received an outline, out of the readings used.'),
      h('dt', null, 'Doubt'), h('dd', null, 'outlines in doubt, out of the outlines kept.'),
    ),
    widths.length > 0 && h('div', null, h('h5.v-sub', null, 'Labeled street widths'), h('ul.v-plain', null, widths)),
    agreement,
  );
}
