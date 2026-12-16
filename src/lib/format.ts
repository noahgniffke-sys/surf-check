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
