import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { SpotSnapshot } from "../../api/_lib/types";
import { cu, esc } from "../lib/format";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
const TILES = {
  light: [ESRI + "World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", ESRI + "World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"],
  dark: [ESRI + "World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", ESRI + "World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"],
};
const ATTR = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const tileLayers = (dark: boolean) => L.layerGroup((dark ? TILES.dark : TILES.light).map((u, i) => L.tileLayer(u, { attribution: i === 0 ? ATTR : undefined, maxNativeZoom: 16, maxZoom: 18, className: i === 0 ? "tiles-base" : "tiles-ref" })));

export interface SpotMap {
  update(spots: SpotSnapshot[], selected: string | null, favs: Set<string>, filterKey: string): void;
  setTheme(dark: boolean): void;
  invalidate(): void;
  focus(id: string): void;
  closeTips(): void;
}

const BOARD: Record<string, string> = { thruster: "🏄 Thruster", groveler: "🐟 Groveler", either: "Either board" };

export function tooltipHtml(s: SpotSnapshot): string {
  const n = s.now;
  return cu(`<b>${esc(s.shortName)}</b><br>${n ? `${n.surfLo}–${n.surfHi} ft · ${n.score.toFixed(1)}/10` : "no data"}<br>${esc(s.verdict.label)} · ${BOARD[s.board.pick] ?? esc(s.board.pick)}`);
}

export function createMap(el: HTMLElement, onSelect: (id: string) => void, dark: boolean): SpotMap {
  const map = L.map(el, { zoomControl: true, attributionControl: true, worldCopyJump: false, preferCanvas: false }).setView([34.5, -118.5], 6);
  let tiles = tileLayers(dark).addTo(map);
  el.dataset.tiles = dark ? "dark" : "light";
  const layer = L.layerGroup().addTo(map);
  const markers = new Map<string, L.Marker>();
  let lastKey = "";

  return {
    update(spots, selected, favs, filterKey) {
      layer.clearLayers(); markers.clear();
      for (const s of spots) {
        const cls = `pin v-${s.verdict.level}${favs.has(s.id) ? " fav" : ""}${s.id === selected ? " sel" : ""}`;
        const icon = L.divIcon({ className: "pin-wrap", html: `<span class="${cls}" data-pin="${s.id}">${favs.has(s.id) ? "★" : ""}</span>`, iconSize: [22, 22], iconAnchor: [11, 11], tooltipAnchor: [0, -12] });
        const m = L.marker([s.lat, s.lon], { icon, title: `${s.shortName}: ${s.verdict.label}`, alt: s.shortName, keyboard: true, zIndexOffset: s.id === selected ? 1000 : favs.has(s.id) ? 500 : 0, riseOnHover: true });
        m.bindTooltip(tooltipHtml(s), { direction: "top", className: "pin-tip", opacity: 1 });
        m.on("click", () => onSelect(s.id));
        m.addTo(layer); markers.set(s.id, m);
      }
      if (filterKey !== lastKey && spots.length) {
        lastKey = filterKey;
        const b = L.latLngBounds(spots.map((s) => [s.lat, s.lon] as [number, number]));
        map.fitBounds(b.pad(0.08), { maxZoom: 11, animate: false });
      }
    },
    setTheme(d) {
      map.removeLayer(tiles);
      tiles = tileLayers(d).addTo(map);
      el.dataset.tiles = d ? "dark" : "light";
    },
    invalidate() { map.invalidateSize(); },
    closeTips() { markers.forEach((m) => m.closeTooltip()); },
    focus(id) { const m = markers.get(id); if (m && !map.getBounds().contains(m.getLatLng())) map.panTo(m.getLatLng()); },
  };
}
