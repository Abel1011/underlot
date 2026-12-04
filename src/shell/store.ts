// State and events. url.ts is the only code that touches location and history.
export type View = 'map' | '3d' | 'report' | 'about';

export interface Lot { lon: number; lat: number; address: string }

export interface State {
  city: string;
  lot: Lot | null;
  view: View;
  /** year shown on the map ruler, or 'today' */
  year: number | 'today' | null;
  revealing: boolean;
}

type Listener = (s: State, changed: (keyof State)[]) => void;

export class Store {
  state: State = { city: 'new-orleans', lot: null, view: 'map', year: null, revealing: false };
  /** Increments on every search, example, map click or restore; async continuations compare it. */
  epoch = 0;
  private listeners: Listener[] = [];

  on(fn: Listener) { this.listeners.push(fn); }

  bump(): number { return ++this.epoch; }

  set(patch: Partial<State>) {
    const changed: (keyof State)[] = [];
    for (const k of Object.keys(patch) as (keyof State)[]) {
      if (this.state[k] !== patch[k]) { (this.state as any)[k] = patch[k]; changed.push(k); }
    }
    if (changed.length) for (const l of this.listeners) l(this.state, changed);
  }
}

export const store = new Store();
