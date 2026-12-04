// Plain-language meaning of the technical terms the card and the report use. Each term becomes an <abbr> with
// its meaning as a tooltip and as accessible text, so a buyer who has never seen "PCE" or "Phase I" can read on.
import { h } from '../dom';

const TERMS: [RegExp, string][] = [
  [/Phase I( study)?/, 'Phase I environmental site assessment (ASTM E1527-21): a study of a property\'s past and present uses, made before buying'],
  [/recognized environmental condition \(REC\)|\bREC\b/, 'Recognized environmental condition: evidence that a property is or may be contaminated, as found by a Phase I'],
  [/chlorinated solvents/, 'Cleaning and degreasing solvents that contain chlorine; they are toxic and last for decades in soil and groundwater'],
  [/\bPCE\b/, 'Perchloroethylene, the usual dry-cleaning solvent; it is toxic and moves through soil into groundwater'],
  [/\bLDEQ\b/, 'Louisiana Department of Environmental Quality'],
  [/\bADEQ\b/, 'Arizona Department of Environmental Quality'],
  [/\bEDMS\b/, 'Electronic Document Management System, the public records search of the LDEQ'],
  [/state tank records/, 'Records of underground storage tanks kept by the state environmental agency: installations, removals and leaks'],
];

/** Text with each known term wrapped in an <abbr> that explains it. */
export function withGlossary(text: string): (string | HTMLElement)[] {
  const out: (string | HTMLElement)[] = [];
  let rest = text;
  for (;;) {
    let best: { i: number; len: number; title: string } | null = null;
    for (const [re, title] of TERMS) {
      const m = re.exec(rest);
      if (m && (!best || m.index < best.i)) best = { i: m.index, len: m[0].length, title };
    }
    if (!best) break;
    if (best.i > 0) out.push(rest.slice(0, best.i));
    const term = rest.slice(best.i, best.i + best.len);
    out.push(h('abbr.term', { title: best.title, tabindex: '0', 'aria-label': `${term}: ${best.title}` }, term));
    rest = rest.slice(best.i + best.len);
  }
  if (rest) out.push(rest);
  return out;
}
