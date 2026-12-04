import { h } from '../dom';
import { decode } from '../sanborn/key';

/** The decode chain: one line per abbreviation found, in label order, each once.
 * Returns null when the label matches no entry (no chain is shown). */
export function decodeChain(label: string, opts: { mono?: boolean } = {}): HTMLElement | null {
  const entries = decode(label);
  if (!entries.length) return null;
  return h('ul.decode', { 'aria-label': 'How the label decodes' },
    entries.map((e) =>
      h('li.decode-row' + (e.risk ? '.risk' : ''), null,
        h('span.chip', null, e.sheet),
        h('span.arrow', { 'aria-hidden': 'true' }, '→'),
        h('span.period', null, e.period),
        h('span.arrow', { 'aria-hidden': 'true' }, '→'),
        h('span.today', null, e.risk ? h('strong', null, e.today) : e.today),
      ),
    ),
  );
}
