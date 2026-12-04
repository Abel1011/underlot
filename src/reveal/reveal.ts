// The reveal (BRIEF.md 8.2): fly to the lot while nearby sheets preload, then show the sheets oldest to newest.
// Every wait returns early when skip() is called or a newer epoch started.
import type { CityData } from '../data/types';
import type { MapController } from '../map/map';
import type { Store, Lot } from '../shell/store';
import { distToPolygon, lonlatToM } from '../geo';

export const FLY_SECONDS = 1.1;
export const PRELOAD_CAP_MS = 4000;
export const YEAR_MS = 720;
export const FINAL_YEAR_MS = 1000;
export const PRELOAD_RADIUS_M = 400;

export interface RevealRun {
  epoch: number;
  lot: Lot;
  zoom: number;
  years: number[];            // years with a sheet, ascending
  finalYear: number;
  data: CityData;
  setYear: (y: number) => void;
}

export interface Reveal {
  run(r: RevealRun): Promise<void>;
  skip(): void;
  readonly active: boolean;
}

export function createReveal(deps: {
  counter: HTMLElement;
  card: HTMLElement;
  map: () => MapController;
  store: Store;
  reduced: () => boolean;
}): Reveal {
  let current: { cancelled: boolean; wake: (() => void)[]; finish: () => void } | null = null;
  const { counter, card, store } = deps;

  function wait(ms: number, ctl: { cancelled: boolean; wake: (() => void)[] }): Promise<void> {
    return new Promise((res) => {
      if (ctl.cancelled) return res();
      const t = setTimeout(done, ms);
      function done() { clearTimeout(t); res(); }
      ctl.wake.push(done);
    });
  }

  return {
    get active() { return !!current; },
    skip() {
      const c = current;
      if (!c) return;
      c.cancelled = true;
      c.wake.splice(0).forEach((f) => f());
      c.finish();
    },
    async run(r) {
      if (current) this.skip();
      const mc = deps.map();
      const ctl = { cancelled: false, wake: [] as (() => void)[], finish: () => {} };
      const dead = () => ctl.cancelled || r.epoch !== store.epoch;
      const finish = () => {
        if (current !== ctl) return;
        current = null;
        counter.hidden = true;
        card.dataset.reveal = 'done';
        card.querySelectorAll('.rec-row.lit').forEach((e) => e.classList.remove('lit'));
        store.set({ revealing: false });
        r.setYear(r.finalYear);
      };
      ctl.finish = finish;
      current = ctl;
      store.set({ revealing: true });
      card.dataset.reveal = 'running';
      counter.hidden = true;

      const o = r.data.lots.local_origin;
      const p = lonlatToM(r.lot.lon, r.lot.lat, o);
      const near = (s: { block_m: [number, number][] }) => distToPolygon(s.block_m, p) <= PRELOAD_RADIUS_M;
      const preload = Promise.all(r.years.map((y) => mc.sheets.preload(y, near)));
      const fly = new Promise<void>((res) => {
        const m = mc.map;
        const done = () => { m.off('moveend', done); res(); };
        m.on('moveend', done);
        ctl.wake.push(done);
        m.flyTo([r.lot.lat, r.lot.lon], r.zoom, { duration: FLY_SECONDS });
      });
      await Promise.race([Promise.all([fly, preload]), wait(PRELOAD_CAP_MS, ctl)]);
      if (dead()) { if (current === ctl) finish(); return; }

      counter.hidden = false;
      const num = counter.querySelector('b') as HTMLElement;
      let seq = r.years.filter((y) => y <= r.finalYear);
      if (!seq.length) seq = r.years;
      for (let i = 0; i < seq.length; i++) {
        if (dead()) break;
        const y = seq[i];
        r.setYear(y);
        num.textContent = String(y);
        card.querySelectorAll(`.rec-row[data-year="${y}"]`).forEach((e) => e.classList.add('lit'));
        await wait(i === seq.length - 1 ? FINAL_YEAR_MS : YEAR_MS, ctl);
      }
      if (current === ctl) finish();
    },
  };
}
