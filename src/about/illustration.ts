// Boring-log illustration for About (BRIEF.md 8.5): dotted house, ground line, five strata.
import { svg } from '../dom';

interface Stratum { year: string; label: string; fill: string; bold?: boolean }

const STRATA: Stratum[] = [
  { year: 'Today', label: 'Current building', fill: 'none' },
  { year: '1951', label: 'Dry cleaner · solvent', fill: 'url(#bl-dense)', bold: true },
  { year: '1908', label: 'Dwelling', fill: 'url(#bl-lines)' },
  { year: '1896', label: 'Dwelling', fill: 'url(#bl-dots)' },
  { year: '1887', label: 'No sheet', fill: 'url(#bl-cross)' },
];

export function boringLog(): SVGElement {
  const x0 = 70, w = 250, top = 150, rowH = 46;
  const rows = STRATA.map((s, i) => {
    const y = top + i * rowH;
    return `<g class="stratum" style="--i:${i}">
      <rect x="${x0}" y="${y}" width="${w}" height="${rowH}" fill="var(--card)"/>
      <rect x="${x0}" y="${y}" width="${w}" height="${rowH}" fill="${s.fill}"/>
      <rect x="${x0}" y="${y}" width="${w}" height="${rowH}" fill="none" stroke="var(--ink)" stroke-width="${s.bold ? 2.5 : 1.5}"/>
      <text x="${x0 - 10}" y="${y + rowH / 2 + 4}" text-anchor="end" class="bl-year">${s.year}</text>
      <g transform="translate(${x0 + w + 10} ${y + rowH / 2})"><text class="bl-label${s.bold ? ' bold' : ''}" y="4">${s.label}</text></g>
    </g>`;
  }).join('');
  const bottom = top + STRATA.length * rowH;
  return svg(`<svg class="boring-log" viewBox="0 0 480 ${bottom + 20}" role="img"
    aria-label="Boring log: today a current building, then 1951 a dry cleaner with solvent, 1908 and 1896 a dwelling, 1887 no sheet">
    <defs>
      <pattern id="bl-dense" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="6" height="6" fill="var(--acid)"/><rect width="1.8" height="6" fill="var(--stripe-dark)"/></pattern>
      <pattern id="bl-lines" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="1" height="8" fill="var(--ink)" opacity=".55"/></pattern>
      <pattern id="bl-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.2" fill="var(--ink)" opacity=".6"/></pattern>
      <pattern id="bl-cross" width="12" height="12" patternUnits="userSpaceOnUse">
        <path d="M3 3l6 6M9 3l-6 6" stroke="var(--ink)" stroke-width="1" opacity=".5"/></pattern>
    </defs>
    <g class="bl-house" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round">
      <path d="M${x0 + 40} ${top} V${top - 56} H${x0 + w - 40} V${top}"/>
      <path d="M${x0 + 30} ${top - 56} L${x0 + w / 2} ${top - 100} L${x0 + w - 30} ${top - 56}"/>
      <path d="M${x0 + w / 2 - 14} ${top} V${top - 30} H${x0 + w / 2 + 14} V${top}"/>
    </g>
    ${rows}
    <path d="M10 ${top} H${x0 + w + 20}" stroke="var(--ink)" stroke-width="3"/>
    <text x="10" y="${top - 8}" class="bl-cap">ground</text>
  </svg>`);
}
