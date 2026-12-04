// Sheet overlay: one <img> per block of the chosen year in a pane between tiles and vectors, placed with a CSS matrix()
// so its 4 crop corners land on corners_m, and clipped to the block polygon offset 6 m outward (BRIEF.md 8.2).
import L from 'leaflet';
import type { CityData, Sheet } from '../data/types';
import { assetUrl } from '../data/load';
import { type Affine, type Pt, applyAffine, cropToMeters, invertAffine, mToLonlat, offsetPolygon } from '../geo';

export const WEB_WIDTH = 1400;
export const CLIP_OFFSET_M = 6;

interface Placed {
  sheet: Sheet;
  img: HTMLImageElement;
  w: number;
  h: number;
  toMeters: Affine;   // crop px -> meters
  loaded: Promise<void>;
}

export class SheetLayer {
  private pane: HTMLElement;
  private placed = new Map<string, Placed>();
  private data: CityData | null = null;
  private opacity = 0.92;
  private year: number | null = null;

  constructor(private map: L.Map) {
    const pane = map.createPane('sheets');
    pane.style.zIndex = '250';
    this.pane = pane;
    const replace = () => this.replaceAll();
    map.on('zoom viewreset zoomend moveend resize', replace);
    map.on('zoomanim', (e: any) => this.replaceAll(e.zoom, e.center));
  }

  setData(data: CityData | null) {
    this.clear();
    this.data = data;
  }

  clear() {
    for (const p of this.placed.values()) p.img.remove();
    this.placed.clear();
    this.year = null;
  }

  setOpacity(o: number) {
    this.opacity = o;
    for (const p of this.placed.values()) p.img.style.opacity = String(o);
  }

  /** Shows the sheets of one year (null removes them). */
  setYear(year: number | null) {
    if (!this.data) return;
    this.year = year;
    const wanted = new Set<string>();
    if (year != null) {
      for (const s of Object.values(this.data.lots.sheets)) if (s.year === year) wanted.add(`${s.block}_${s.year}`);
    }
    for (const [k, p] of [...this.placed]) {
      if (!wanted.has(k)) { p.img.remove(); this.placed.delete(k); }
    }
    for (const k of wanted) if (!this.placed.has(k)) this.add(this.data.lots.sheets[k]);
    this.replaceAll();
  }

  /** Resolves when the images of the given year are loaded (for the reveal), without showing them. */
  preload(year: number, filter?: (s: Sheet) => boolean): Promise<void[]> {
    if (!this.data) return Promise.resolve([]);
    const jobs: Promise<void>[] = [];
    for (const s of Object.values(this.data.lots.sheets)) {
      if (s.year !== year || (filter && !filter(s))) continue;
      jobs.push(new Promise<void>((res) => {
        const im = new Image();
        im.onload = im.onerror = () => res();
        im.src = assetUrl(this.data!.info.id, s.image_web);
      }));
    }
    return Promise.all(jobs);
  }

  whenLoaded(): Promise<void> {
    return Promise.all([...this.placed.values()].map((p) => p.loaded)).then(() => undefined);
  }

  private add(s: Sheet) {
    const data = this.data!;
    const w = WEB_WIDTH;
    const h = Math.round((WEB_WIDTH * s.crop_size[1]) / s.crop_size[0]);
    const img = document.createElement('img');
    img.className = 'sheet-img';
    img.alt = '';
    img.draggable = false;
    img.style.width = `${w}px`;
    img.style.height = `${h}px`;
    img.style.opacity = String(this.opacity);
    const toMeters = cropToMeters(s.corners_m, s.crop_size);
    // Clip: block polygon offset outward, converted to image px through the inverse of the corner transform.
    const inv = invertAffine(toMeters);
    const clip = offsetPolygon(s.block_m, CLIP_OFFSET_M).map((p) => {
      const c = applyAffine(inv, p);
      return `${((c[0] * w) / s.crop_size[0]).toFixed(1)}px ${((c[1] * h) / s.crop_size[1]).toFixed(1)}px`;
    });
    img.style.clipPath = `polygon(${clip.join(',')})`;
    const loaded = new Promise<void>((res) => {
      img.onload = img.onerror = () => res();
    });
    img.src = assetUrl(data.info.id, s.image_web);
    this.pane.appendChild(img);
    this.placed.set(`${s.block}_${s.year}`, { sheet: s, img, w, h, toMeters, loaded });
  }

  /** Re-places every image; zoom and center come from a zoomanim event during the animation. */
  replaceAll(zoom?: number, center?: L.LatLng) {
    if (!this.data) return;
    const o = this.data.lots.local_origin;
    const m = this.map as any;
    const toLayer = (pt: Pt): L.Point => {
      const [lon, lat] = mToLonlat(pt[0], pt[1], o);
      const ll = L.latLng(lat, lon);
      return zoom != null && center ? m._latLngToNewLayerPoint(ll, zoom, center) : this.map.latLngToLayerPoint(ll);
    };
    for (const p of this.placed.values()) {
      const { w, h, toMeters, sheet } = p;
      const at = (u: number, v: number) => toLayer(applyAffine(toMeters, [(u * sheet.crop_size[0]) / w, (v * sheet.crop_size[1]) / h]));
      const tl = at(0, 0), tr = at(w, 0), bl = at(0, h);
      const a = (tr.x - tl.x) / w, b = (tr.y - tl.y) / w;
      const c = (bl.x - tl.x) / h, d = (bl.y - tl.y) / h;
      p.img.style.transform = `matrix(${a},${b},${c},${d},${tl.x},${tl.y})`;
    }
  }
}
