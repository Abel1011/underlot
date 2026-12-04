// The only module that touches location and history (BRIEF.md 8.1).
import { round6 } from '../geo';
import type { Lot, View } from './store';

export interface UrlState { city: string | null; lot: Lot | null; view: View }

const HASH_VIEW: Record<string, View> = { '#3d': '3d', '#report': 'report', '#about': 'about' };
const VIEW_HASH: Record<View, string> = { map: '', '3d': '#3d', report: '#report', about: '#about' };

export function readUrl(): UrlState {
  const q = new URLSearchParams(location.search);
  const lon = parseFloat(q.get('lon') ?? '');
  const lat = parseFloat(q.get('lat') ?? '');
  const lot = Number.isFinite(lon) && Number.isFinite(lat) ? { lon, lat, address: q.get('address') ?? '' } : null;
  return { city: q.get('city'), lot, view: HASH_VIEW[location.hash] ?? 'map' };
}

function queryFor(city: string, lot: Lot | null): string {
  const q = new URLSearchParams();
  q.set('city', city);
  if (lot) {
    q.set('lon', round6(lot.lon).toFixed(6));
    q.set('lat', round6(lot.lat).toFixed(6));
    if (lot.address) q.set('address', lot.address);
  }
  // URLSearchParams writes spaces as "+"; the address uses encodeURIComponent.
  return '?' + q.toString().replace(/\+/g, '%20');
}

/** Choosing a lot (or a city) replaces the query and keeps the hash. */
export function replaceQuery(city: string, lot: Lot | null) {
  history.replaceState(history.state, '', location.pathname + queryFor(city, lot) + location.hash);
}

/** A view change pushes a history entry. */
export function pushView(view: View, city: string, lot: Lot | null) {
  const target = location.pathname + queryFor(city, lot) + VIEW_HASH[view];
  if (target === location.pathname + location.search + location.hash) return;
  history.pushState(null, '', target);
}

/** A view the URL asked for but the app cannot show (the report with no lot) is corrected in place. */
export function replaceView(view: View, city: string, lot: Lot | null) {
  history.replaceState(history.state, '', location.pathname + queryFor(city, lot) + VIEW_HASH[view]);
}

export function viewFromHash(): View { return HASH_VIEW[location.hash] ?? 'map'; }
