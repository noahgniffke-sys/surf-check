import { compass } from "../../api/_lib/geo";
export { compass };
export const TZ = "America/Los_Angeles";

export const fmtTime = (t: number) => new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
export const fmtHour = (t: number) => new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric" }).replace(" ", "").toLowerCase();
export const fmtRange = (a: number, b: number) => `${fmtHour(a)}–${fmtHour(b)}`;
export const fmtDeg = (d: number | null) => (d == null ? "–" : `${compass(d)} ${Math.round(d)}°`);
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function scoreColor(score: number, daylight = true): string {
  if (!daylight) return "#0f1d2a";
  if (score >= 7) return "#10b981";
  if (score >= 5.5) return "#4ade80";
  if (score >= 4) return "#facc15";
  if (score >= 2.5) return "#fb923c";
  return "#ef4444";
}
