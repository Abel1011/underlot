import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CityData } from '../data/types';
import { getIndex } from '../data';
import { mToLonlat, vertexMean } from '../geo';
import { SheetLayer } from './sheets';

export const ATTRIBUTION = '© OpenStreetMap contributors · sheets: Library of Congress / OldInsuranceMaps';

export interface MapController {
  map: L.Map;
  sheets: SheetLayer;
  setCity(data: CityData): void;
  setYear(year: number | 'today'): void;
  setOpacity(o: number): void;
  setMarker(lon: number, lat: number): void;
  clearMarker(): void;
  fitCity(): void;
  onClick(fn: (lon: number, lat: number) => void): void;
  stop(): void;
}

export function tileUrl(): string {
  return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
}

export function createMap(container: HTMLElement): MapController {
  const map = L.map(container, { zoomControl: true, attributionControl: true, zoomSnap: 1, maxZoom: 20, minZoom: 10, preferCanvas: false })
    .setView([29.969, -90.051], 16);
  map.attributionControl.setPrefix(false);
  L.tileLayer(tileUrl(), { maxZoom: 20, maxNativeZoom: 19, attribution: ATTRIBUTION, className: 'osm-tiles' }).addTo(map);
  const sheets = new SheetLayer(map);

  map.createPane('outlines').style.zIndex = '300';
  map.createPane('markers').style.zIndex = '600';
  const covLayer = L.layerGroup([], { pane: 'outlines' }).addTo(map);
  const blockLayer = L.layerGroup([], { pane: 'outlines' }).addTo(map);
  const riskLayer = L.layerGroup().addTo(map);
  let marker: L.Marker | null = null;
  let data: CityData | null = null;
  let year: number | 'today' = 'today';
  let clickFn: ((lon: number, lat: number) => void) | null = null;

  map.on('click', (e: L.LeafletMouseEvent) => clickFn?.(e.latlng.lng, e.latlng.lat));

  function draw() {
    covLayer.clearLayers();
    blockLayer.clearLayers();
    riskLayer.clearLayers();
    if (!data) return;
    const o = data.lots.local_origin;
    const idx = getIndex(data);
    const ll = (p: [number, number]) => { const [lon, lat] = mToLonlat(p[0], p[1], o); return L.latLng(lat, lon); };
    if (year !== 'today') {
      for (const s of data.coverage.sheets) {
        if (s.year !== year) continue;
        L.polygon(s.outline.map(([lon, lat]) => L.latLng(lat, lon)), { className: 'cov-outline', interactive: false, fill: false, weight: 0.8, opacity: 0.25, dashArray: '2 4', pane: 'outlines' }).addTo(covLayer);
      }
    }
    for (const id of idx.blockIds) {
      const list = idx.blockSheets.get(id)!;
      const s = (year !== 'today' && list.find((x) => x.year === year)) || list[0];
      L.polygon(s.block_m.map(ll), {
        className: year === 'today' ? 'block-outline today' : 'block-outline', interactive: false, weight: 1.3, opacity: 0.8,
        dashArray: '5 4', fill: year === 'today', fillOpacity: year === 'today' ? 0.12 : 0, pane: 'outlines',
      }).addTo(blockLayer);
    }
    for (const r of idx.risks) {
      if (year !== 'today' && r.year !== year) continue;
      const c = r.outline ? vertexMean(r.outline) : r.at;
      const icon = L.divIcon({ className: 'risk-marker-wrap', html: '<span class="risk-marker"></span>', iconSize: [20, 20], iconAnchor: [10, 10] });
      const m = L.marker(ll(c), { icon, pane: 'markers', keyboard: false, title: '' });
      m.bindTooltip(`${r.year} · ${r.risk.name}`, { direction: 'top', offset: [0, -8] });
      m.on('click', (e) => { L.DomEvent.stop(e); clickFn?.(ll(c).lng, ll(c).lat); });
      m.addTo(riskLayer);
    }
  }

  return {
    map, sheets,
    setCity(d) {
      data = d;
      sheets.setData(d);
      draw();
    },
    setYear(y) {
      year = y;
      sheets.setYear(y === 'today' ? null : y);
      draw();
    },
    setOpacity: (o) => sheets.setOpacity(o),
    setMarker(lon, lat) {
      const icon = L.divIcon({ className: 'point-marker-wrap', html: '<span class="point-marker"></span>', iconSize: [30, 30], iconAnchor: [15, 15] });
      if (!marker) marker = L.marker([lat, lon], { icon, pane: 'markers', interactive: false, keyboard: false }).addTo(map);
      else marker.setLatLng([lat, lon]);
    },
    clearMarker() { marker?.remove(); marker = null; },
    fitCity() {
      if (!data) return;
      const o = data.lots.local_origin;
      const pts: L.LatLng[] = [];
      for (const s of Object.values(data.lots.sheets)) for (const p of s.block_m) { const [lon, lat] = mToLonlat(p[0], p[1], o); pts.push(L.latLng(lat, lon)); }
      map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 18, animate: false });
    },
    onClick(fn) { clickFn = fn; },
    stop() { map.stop(); },
  };
}
