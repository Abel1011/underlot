// "Lot history" of a tapped building, risk point or today's building (BRIEF.md 8.3). Uses the `history` stored in the building.
import { h } from '../dom';
import { MATERIAL_NAME } from '../sanborn/key';
import { OSM_UNNAMED } from '../analysis/texts';
import type { Building, CityData, OsmBuilding, RiskPoint } from '../data/types';
import { decodeChain } from '../card/decode';
import { titlePart, type Selection } from './area';

export const HISTORY_EMPTY = 'Tap a building to see its history.';
const floorsText = (n: number) => `${n} ${n === 1 ? 'floor' : 'floors'}`;
const round1 = (v: number) => Math.round(v * 10) / 10;

function chips(...c: (HTMLElement | null | false)[]): HTMLElement {
  return h('div.v-chips', null, c);
}

function riskChip(name: string): HTMLElement {
  return h('span.tag.on-site.v-risk-chip', null, name);
}

function readBy(readerName: string, reviewed: string | null | undefined): string {
  return `read by ${readerName}` + (reviewed ? ` · reviewed by ${reviewed}` : '');
}

function buildingNode(data: CityData, b: Building): HTMLElement {
  const blockName = data.lots.blocks[b.block] ?? b.block;
  const years = b.history.map((y) => {
    if (!y.sheet) return h('li.v-year', null, h('span.v-y', null, String(y.year)), 'no sheet for this block');
    if (!y.buildings.length) return h('li.v-year', null, h('span.v-y', null, String(y.year)), 'empty lot');
    return h('li.v-year', null,
      h('span.v-y', null, String(y.year)),
      h('span', null,
        y.buildings.map((x, i) =>
          h('span' + (x.risk ? '.v-risk-line' : '') + (x.id === b.id ? '.v-self' : ''), null,
            i ? '; ' : '',
            `${x.use} of ${MATERIAL_NAME[x.material] ?? x.material}, ${floorsText(x.floors)}`,
            x.next_door ? ` (next door, at ${round1(x.distance_m)} m)` : '',
            x.risk ? ` · ${x.risk}` : '',
          ))),
    );
  });
  const today = b.today
    ? `Today: ${b.today.name || OSM_UNNAMED}`
    : 'Today: no OSM footprint covers that spot';
  const meta: string[] = [`Sheet: ${titlePart(b.sheet)}`];
  if (b.label) meta.push(`label: «${b.label}»`);
  meta.push(`floors: ${b.floors} (${b.floors_source})`);
  if (b.height_ft != null) meta.push(`${b.height_ft}' wall`);
  if (b.roof) meta.push(`${b.roof} roof`);
  meta.push(readBy(b.reader, b.risk?.reviewed_by));
  if (b.today) meta.push(`IoU with OSM ${b.iou_osm.toFixed(2)}`);
  return h('div.v-lot', null,
    h('h4.v-lot-title', null, b.use),
    b.address && h('p.v-lot-address', null, b.address),
    h('p.v-lot-id.mono', null, b.id),
    chips(
      h('span.tag.plain', null, b.status),
      b.risk && riskChip(b.risk.name),
    ),
    h('p.v-lot-block', null, h('span.k', null, 'Block'), ' ', blockName),
    h('ul.v-years', null, years, h('li.v-year', null, h('span.v-y', null, 'Today'), today.replace(/^Today: /, ''))),
    h('p.v-lot-meta.mono', null, meta.join(' · ')),
    b.risk && decodeChain(b.risk.label),
    b.doubt_reasons.length > 0 && h('ul.v-doubt', null, b.doubt_reasons.map((r) => h('li', null, r))),
  );
}

function pointNode(data: CityData, p: RiskPoint): HTMLElement {
  const blockName = data.lots.blocks[p.block] ?? p.block;
  return h('div.v-lot', null,
    h('h4.v-lot-title', null, p.use),
    h('p.v-lot-id.mono', null, p.id),
    chips(h('span.tag.plain', null, 'risk point'), riskChip(p.risk.name)),
    h('p.v-lot-block', null, h('span.k', null, 'Block'), ' ', blockName),
    h('ul.v-years', null, h('li.v-year', null, h('span.v-y', null, String(p.year)), h('span.v-risk-line', null, `${p.use} · ${p.risk.name}`))),
    h('p.v-lot-meta.mono', null, `Sheet: ${p.year} · label: «${p.label}» · ${readBy(p.read_by, p.risk.reviewed_by)}`),
    decodeChain(p.label),
  );
}

function osmNode(o: OsmBuilding): HTMLElement {
  return h('div.v-lot', null,
    h('h4.v-lot-title', null, o.name || OSM_UNNAMED),
    chips(h('span.tag.plain', null, 'today')),
    h('p.v-lot-meta.mono', null,
      `Current OpenStreetMap footprint (${o.osm_id}) · ` + (o.levels ? floorsText(o.levels) : 'floors unknown (drawn with 1)')),
  );
}

export function lotNode(data: CityData, sel: Selection | null): HTMLElement {
  if (!sel) return h('p.v-lot-empty', null, HISTORY_EMPTY);
  if (sel.kind === 'building') return buildingNode(data, sel.b);
  if (sel.kind === 'point') return pointNode(data, sel.p);
  return osmNode(sel.o);
}
