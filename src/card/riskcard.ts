import { h } from '../dom';
import { withGlossary } from './glossary';
import type { RiskHit } from '../analysis/analyze';
import { assetUrl } from '../data/load';
import { decodeChain } from './decode';
import { openLightbox } from './lightbox';

export function distanceTag(hit: RiskHit): HTMLElement {
  const text = hit.distance < 0.05 ? hit.relation : `${hit.relation} · ${Math.round(hit.distance * 10) / 10} m`;
  const cls = hit.relation === 'on site' ? 'on-site' : hit.relation === 'in the area' ? 'plain' : '';
  return h('span.tag' + (cls ? '.' + cls : ''), null, text);
}

/** "Sheet <n> of <year>" linked to the Library of Congress. */
function sheetLink(hit: RiskHit): HTMLElement {
  const text = hit.sheetNumber ? `Sheet ${hit.sheetNumber} of ${hit.year}` : `Sheet of ${hit.year}`;
  return h('span', null, h('a', { href: hit.obj.risk.source, target: '_blank', rel: 'noopener' }, text), ' · Library of Congress');
}

export function readByLine(hit: RiskHit): string {
  const r = hit.obj.risk;
  const parts: string[] = [`Read by ${r.read_by}`];
  if (r.reviewed_by) parts.push(`reviewed by ${r.reviewed_by}`);
  if (hit.verified) parts.push('verified by a person');
  return parts.join(' · ') + '.';
}

export function riskCard(city: string, hit: RiskHit): HTMLElement {
  const r = hit.obj.risk;
  const crop = assetUrl(city, r.crop);
  const alt = `${r.name}, ${hit.year} sheet crop`;
  const imgBtn = h('button.crop-btn', { type: 'button', 'aria-label': `Enlarge: ${alt}` }, h('img', { src: crop, alt, loading: 'lazy' }));
  imgBtn.addEventListener('click', () => openLightbox(crop, alt, imgBtn));
  const chain = decodeChain(hit.decodeLabel);
  return h('article.risk-card.card' + (hit.relation === 'on site' ? '.on-site' : ''), { 'data-risk-id': hit.id },
    imgBtn,
    h('div.risk-body', null,
      h('h4.risk-title', null, h('span.risk-name', null, `${hit.year} · ${r.name}`), ' ', distanceTag(hit)),
      hit.inDoubt && h('span.tag.plain.doubt', null, 'reading in doubt'),
      h('p.sheet-reads', null, h('span.k', null, 'The sheet reads'), ' ', h('span.hl', null, r.label)),
      chain,
      h('p.detail', null, ...withGlossary(r.detail)),
      h('p.source', null, sheetLink(hit)),
      h('p.readby', null, readByLine(hit)),
    ),
  );
}
