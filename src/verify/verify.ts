import { h, clear } from '../dom';
import { assetUrl, fetchJson } from '../data/load';
import type { SampleFile, SampleRisk, SampleRandom } from '../data/types';
import { decodeChain } from '../card/decode';
import { logoSvg } from '../shell/topbar';
import {
  RANDOM_FIELDS, loadAnswers, saveAnswers, summarize, buildResults, hasStoredAnswers, seedFromVerification, type Answers,
} from './storage';

const FIELD_NAME: Record<string, string> = { material: 'Material', floors: 'Floors', use: 'Use', risk: 'Risk', outline: 'Outline' };
const FIELD_HELP: Record<string, string> = {
  material: 'The material of the building matches the sheet color.',
  floors: 'The number of floors matches the sheet.',
  use: 'The use matches what the label says.',
  risk: 'The building has no risk use (a "Right" here means the image shows none).',
  outline: 'The green outline covers a single whole building.',
};

function cityId(): string {
  return new URLSearchParams(location.search).get('city') || 'new-orleans';
}

let uid = 0;

/** A group of radio buttons drawn as 40 px buttons. */
function radios(legend: string, desc: string, name: string, options: [string, string][], value: string | undefined, onChange: (v: string) => void): HTMLElement {
  const fs = h('fieldset.q', null, h('legend', null, h('strong', null, legend), ' ', h('span.q-desc', null, desc)));
  const row = h('div.opts');
  for (const [val, text] of options) {
    const id = `r${++uid}`;
    const input = h<HTMLInputElement>('input', { type: 'radio', name, id, value: val });
    if (value === val) input.checked = true;
    input.addEventListener('change', () => onChange(val));
    row.append(input, h('label', { for: id }, text));
  }
  fs.append(row);
  return fs;
}

function note(label: string, value: string | undefined, onInput: (v: string) => void): HTMLElement {
  const id = `n${++uid}`;
  const input = h<HTMLInputElement>('input', { type: 'text', id, autocomplete: 'off' });
  input.value = value ?? '';
  input.addEventListener('input', () => onInput(input.value));
  return h('div.note', null, h('label', { for: id }, label), input);
}

export async function startVerify(root: HTMLElement): Promise<void> {
  const city = cityId();
  document.title = 'Underlot · Verify the readings';
  const back = h('a.back', { href: `./?city=${encodeURIComponent(city)}` }, '← Back to the map');
  const head = h('header.vhead', null,
    h('div.brand', null, logoSvg(28), h('span.brand-t', null, 'Underlot'), h('span.brand-s', null, 'Human review')),
    h('h1.display', null, 'Verify the readings'),
    h('p.intro', null, 'Look at each image and answer what it asks. No Sanborn knowledge needed: next to each risk is what its abbreviation means. Your answers are saved in this browser. ', back),
  );
  root.append(head);
  const body = h('main.vbody', null, h('p.msg', { role: 'status' }, 'Loading the sample…'));
  root.append(body);

  let sample: SampleFile;
  try {
    sample = await fetchJson<SampleFile>(assetUrl(city, 'verification/sample.json'));
    if (!sample.risks?.length && !sample.random?.length) throw new Error('empty');
  } catch {
    clear(body);
    body.append(h('p.msg', { role: 'alert' }, 'There is no verification sample for this city, or it could not be loaded.'), h('p', null, back.cloneNode(true)));
    return;
  }

  const answers: Answers = loadAnswers(city);
  // A first visit starts from the confirmations already recorded for the city, so it shows what was checked.
  let seeded: { n: number; date: string } | null = null;
  if (!hasStoredAnswers(city)) {
    try {
      const v = await fetchJson<{ date: string | null; risks?: { block: string; year: number; label: string; legible: boolean | null; in_place: boolean | null }[] }>(assetUrl(city, 'verification.json'));
      if (v.date) {
        const n = seedFromVerification(sample, answers, v);
        if (n) { seeded = { n, date: v.date }; saveAnswers(city, answers); }
      }
    } catch { /* no verification file: start empty */ }
  }
  const summaryEl = h('section.summary', { 'aria-label': 'Review progress' });
  const download = h<HTMLButtonElement>('button.btn.primary', { type: 'button' }, 'Download results');

  const renderSummary = () => {
    const s = summarize(sample, answers);
    clear(summaryEl);
    summaryEl.append(
      h('div.sum-main', null,
        h('span.sum', { id: 'sum-reviewed' }, `Reviewed: ${s.reviewed}/${s.total}`),
        h('span.sum', { id: 'sum-risks' }, `Risks confirmed: ${s.confirmed}/${s.risks}`),
      ),
      ...(seeded ? [h('p.sum-note', null, `${seeded.n} risk answers come from the review of ${seeded.date}. Change any answer if you see it differently.`)] : []),
      h('ul.rates', null, s.fields.map((f) =>
        h('li', { 'data-field': f.field }, `${FIELD_NAME[f.field]}: ${f.answered ? Math.round((100 * f.right) / f.answered) + ' %' : '–'} (${f.right}/${f.answered})`))),
      download,
    );
  };
  const persist = () => { saveAnswers(city, answers); renderSummary(); };

  download.addEventListener('click', () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const blob = new Blob([JSON.stringify(buildResults(sample, answers, today), null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h<HTMLAnchorElement>('a', { href: url, download: 'verification.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  const riskItem = (r: SampleRisk, i: number): HTMLElement => {
    const x = (answers.risks[r.id] ??= {});
    const chain = decodeChain(r.label);
    const meta = [
      r.kind === 'point' ? `Risk point ${r.id} | No outline` : `Building ${r.id}`,
      r.block, `${r.year} sheet`, `read by ${r.read_by}`,
      r.reviewed_by ? `reviewed by ${r.reviewed_by}` : null,
    ].filter(Boolean).join(' · ');
    return h('article.item', { id: `risk-${r.id}` },
      h('img.crop', { src: assetUrl(city, r.crop), alt: `${r.risk.name}, ${r.year} sheet crop`, loading: 'lazy' }),
      h('div.item-body', null,
        h('h3.item-h', null, `${i + 1}. `, meta),
        h('div.info', null,
          h('p', null, 'Underlot reads it as ', h('strong', null, r.risk.name), ':'),
          chain ?? h('p.nochain', null, h('span.hl', null, r.label), ' ', r.risk.detail),
          chain && h('p.detail', null, r.risk.detail)),
        radios('Legible?', `The image reads «${r.label}» (even with another spelling)`, `leg-${r.id}`,
          [['yes', 'Yes'], ['no', 'No'], ['unsure', "Can't tell"]], x.legible, (v) => { x.legible = v; persist(); }),
        note('If not, what do you see?', x.legible_note, (v) => { x.legible_note = v; persist(); }),
        radios('In place?', 'The green box is on that text, or on what it names: the circle of a tank, the building of a shop', `pl-${r.id}`,
          [['yes', 'Yes'], ['no', 'No']], x.in_place, (v) => { x.in_place = v; persist(); }),
        note('If not, what do you see?', x.in_place_note, (v) => { x.in_place_note = v; persist(); }),
      ),
    );
  };

  const randomItem = (r: SampleRandom, i: number): HTMLElement => {
    const x = (answers.random[r.id] ??= {});
    const shown: Record<string, string> = {
      material: r.material, floors: String(r.floors), use: r.use, risk: 'No risk use', outline: 'Traced building',
    };
    return h('article.item', { id: `rand-${r.id}` },
      h('img.crop', { src: assetUrl(city, r.crop), alt: `${r.use}, ${r.year} sheet crop`, loading: 'lazy' }),
      h('div.item-body', null,
        h('h3.item-h', null, `${i + 1}. Building ${r.id} · ${r.block} · ${r.year} sheet`),
        h('div.info', null,
          h('p', null, 'Label: ', h('span.hl', null, r.label)),
          h('p.detail', null, `Floors source: ${r.floors_source}.`)),
        RANDOM_FIELDS.map((f) => [
          radios(FIELD_NAME[f], f === 'outline' ? 'The green outline covers a single whole building' : `${FIELD_HELP[f]} Underlot says: ${shown[f]}`, `${f}-${r.id}`,
            [['right', 'Right'], ['wrong', 'Wrong']], x[f], (v) => { x[f] = v; persist(); }),
          note('Correction (if wrong)', x[f + '_note'], (v) => { x[f + '_note'] = v; persist(); }),
        ]),
      ),
    );
  };

  clear(body);
  body.append(
    summaryEl,
    h('h2.section-h', null, `The ${sample.risks.length} risk uses`),
    h('p.sub', null, 'Two questions per risk: whether the text can be read in the image, and whether the green box is in place.'),
    h('div.items', null, sample.risks.map(riskItem)),
    h('h2.section-h', null, `${sample.random.length} random buildings`),
    h('p.sub', null, 'Random among the labeled buildings. The green outline is the traced building.'),
    h('div.items', null, sample.random.map(randomItem)),
  );
  renderSummary();
}
