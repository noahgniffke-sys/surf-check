import { compass } from "../../api/_lib/geo";
import type { HourPoint } from "../../api/_lib/types";
export { compass };
export const TZ = "America/Los_Angeles";
export const HOUR = 3_600_000;

export const fmtTime = (t: number) => new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
export const fmtHour = (t: number) => new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric" }).replace(" ", "").toLowerCase();
export const fmtDay = (t: number) => new Date(t).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" });
export const fmtRange = (a: number, b: number) => `${fmtHour(a)}–${fmtHour(b)}`;
export const fmtDeg = (d: number | null) => (d == null ? "–" : `${compass(d)} ${Math.round(d)}°`);
export const shortTime = (t: number) => fmtTime(t).replace(":00", "").replace(" ", "").toLowerCase();
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** CSS class suffix for wind color coding. */
export function windClass(h: Pick<HourPoint, "windMph" | "windCat"> | null): string {
  if (!h || h.windMph == null) return "none";
  if (h.windMph < 5) return "glassy";
  return h.windCat ?? "none";
}

/** Score color; night hours use a theme-aware token. */
export function scoreColor(score: number, daylight = true): string {
  if (!daylight) return "var(--night)";
  if (score >= 7) return "#10b981";
  if (score >= 5.5) return "#4ade80";
  if (score >= 4) return "#facc15";
  if (score >= 2.5) return "#fb923c";
  return "#ef4444";
}

// ---------- units (US ft/mph/°F ↔ metric m/kt/°C) ----------
export type Units = "us" | "metric";
let UNITS: Units = "us";
export const getUnits = () => UNITS;
export const setUnits = (u: Units) => { UNITS = u; };
export const ftToM = (ft: number) => ft * 0.3048;
export const mphToKt = (mph: number) => mph * 0.868976;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
const mStr = (ft: number) => { const m = ftToM(ft); return Math.abs(m) >= 10 ? m.toFixed(0) : m.toFixed(1); };
export const lenUnit = () => (UNITS === "us" ? "ft" : "m");
/** "2–3" in the current length unit (no unit suffix). */
export const rangeNum = (lo: number, hi: number) => (UNITS === "us" ? `${lo}–${hi}` : `${mStr(lo)}–${mStr(hi)}`);
/** Distance in mi (US) or km (metric). */
export const fmtDist = (km: number) => (UNITS === "us" ? `${km * 0.621371 < 10 ? (km * 0.621371).toFixed(1) : Math.round(km * 0.621371)} mi` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);

/**
 * Convert every imperial quantity in a rendered string ("2–3 ft", "1.5 ft", "6ft", "8 mph", "71°F") to the
 * current units. US mode returns the input unchanged. Used on cards, detail, chat, charts and the map.
 */
export function cu(html: string): string {
  if (UNITS === "us") return html;
  return html
    .replace(/(-?\d+(?:\.\d+)?)(\s?[–-]\s?)(-?\d+(?:\.\d+)?)(\s?)ft\b/g, (_, a, sep, b, sp) => `${mStr(+a)}${sep}${mStr(+b)}${sp}m`)
    .replace(/(-?\d+(?:\.\d+)?)(\s?)ft\b/g, (_, a, sp) => `${mStr(+a)}${sp}m`)
    .replace(/(\d+(?:\.\d+)?)(\s?)mph\b/g, (_, a, sp) => `${Math.round(mphToKt(+a))}${sp}kt`)
    .replace(/(-?\d+(?:\.\d+)?)\s?°F/g, (_, a) => `${Math.round(fToC(+a))}°C`);
}

/** Great-circle distance in km. */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}
