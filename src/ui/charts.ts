import type { HourPoint, SurfWindow, TideEvent } from "../../api/_lib/types";
import { fmtHour, fmtTime, scoreColor } from "../lib/format";

const HOUR = 3_600_000;

/** Wave-height sparkline (estimated surf, 48h) with a now marker. */
export function waveSparkline(hours: HourPoint[], now: number, w = 300, h = 64): string {
  if (hours.length < 2) return "";
  const t0 = hours[0].t, t1 = hours[hours.length - 1].t;
  const max = Math.max(3, ...hours.map((x) => x.surfHi));
  const x = (t: number) => ((t - t0) / (t1 - t0)) * w;
  const y = (v: number) => h - 14 - (v / max) * (h - 22);
  const mid = hours.map((p) => `${x(p.t).toFixed(1)},${y(p.surfFt).toFixed(1)}`).join(" ");
  const band = hours.map((p) => `${x(p.t).toFixed(1)},${y(p.surfHi).toFixed(1)}`).join(" ") + " " + [...hours].reverse().map((p) => `${x(p.t).toFixed(1)},${y(p.surfLo).toFixed(1)}`).join(" ");
  const nx = x(now);
  const nights = nightRects(hours, x, h - 12);
  const peak = hours.reduce((a, b) => (b.surfFt > a.surfFt ? b : a));
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" role="img" aria-label="Wave height next 48 hours">
    ${nights}
    <polygon points="${band}" fill="rgba(56,189,248,.18)"/>
    <polyline points="${mid}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linejoin="round"/>
    ${now >= t0 && now <= t1 ? `<line x1="${nx}" x2="${nx}" y1="0" y2="${h - 12}" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="3 2"/>` : ""}
    <text x="${x(peak.t)}" y="${Math.max(9, y(peak.surfHi) - 3)}" class="lbl" text-anchor="middle">${peak.surfLo}–${peak.surfHi}ft</text>
    <text x="2" y="${h - 1}" class="lbl">today</text><text x="${w / 2}" y="${h - 1}" class="lbl" text-anchor="middle">tomorrow</text><text x="${w - 2}" y="${h - 1}" class="lbl" text-anchor="end">48h</text>
  </svg>`;
}

function nightRects(hours: HourPoint[], x: (t: number) => number, h: number): string {
  let out = "", start: number | null = null;
  for (const p of hours) {
    if (!p.daylight && start == null) start = p.t;
    if (p.daylight && start != null) { out += `<rect x="${x(start)}" y="0" width="${x(p.t) - x(start)}" height="${h}" fill="rgba(0,0,0,.25)"/>`; start = null; }
  }
  if (start != null) out += `<rect x="${x(start)}" y="0" width="${x(hours[hours.length - 1].t) - x(start)}" height="${h}" fill="rgba(0,0,0,.25)"/>`;
  return out;
}

/** Tide curve for today with hi/lo labels and now marker. */
export function tideGraph(hours: HourPoint[], events: TideEvent[], now: number, dayStart: number, w = 300, h = 74): string {
  const day = hours.filter((p) => p.t >= dayStart && p.t < dayStart + 24 * HOUR && p.tideFt != null);
  if (day.length < 2) return `<div class="muted small">Tide data unavailable</div>`;
  const vals = [...day.map((p) => p.tideFt!), ...events.map((e) => e.ft)];
  const lo = Math.min(...vals) - 0.3, hi = Math.max(...vals) + 0.5;
  const x = (t: number) => ((t - dayStart) / (24 * HOUR)) * w;
  const y = (v: number) => h - 14 - ((v - lo) / (hi - lo)) * (h - 26);
  const pts = day.map((p) => `${x(p.t + HOUR / 2).toFixed(1)},${y(p.tideFt!).toFixed(1)}`);
  const area = `${x(day[0].t + HOUR / 2)},${h - 12} ${pts.join(" ")} ${x(day[day.length - 1].t + HOUR / 2)},${h - 12}`;
  const nowP = day.find((p) => now >= p.t && now < p.t + HOUR);
  const labels = events.map((e) => `<circle cx="${x(e.t)}" cy="${y(e.ft)}" r="2.5" fill="#e2e8f0"/><text x="${Math.min(w - 20, Math.max(20, x(e.t)))}" y="${e.type === "H" ? y(e.ft) - 5 : y(e.ft) + 11}" class="lbl" text-anchor="middle">${e.type} ${e.ft.toFixed(1)}' ${fmtTime(e.t).replace(":00", "").replace(" ", "").toLowerCase()}</text>`).join("");
  return `<svg viewBox="0 0 ${w} ${h}" class="tide" role="img" aria-label="Tide today">
    <polygon points="${area}" fill="rgba(45,212,191,.16)"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="#2dd4bf" stroke-width="2"/>
    ${labels}
    ${nowP ? `<line x1="${x(now)}" x2="${x(now)}" y1="0" y2="${h - 12}" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="3 2"/>` : ""}
    <text x="0" y="${h - 1}" class="lbl">12a</text><text x="${w / 4}" y="${h - 1}" class="lbl" text-anchor="middle">6a</text><text x="${w / 2}" y="${h - 1}" class="lbl" text-anchor="middle">12p</text><text x="${(3 * w) / 4}" y="${h - 1}" class="lbl" text-anchor="middle">6p</text>
  </svg>`;
}

/** 24-hour timeline strip, colored by surf score, with the top windows bracketed. */
export function timelineStrip(hours: HourPoint[], windows: SurfWindow[], now: number, dayStart: number): string {
  const day = hours.filter((p) => p.t >= dayStart && p.t < dayStart + 24 * HOUR);
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - dayStart) / (24 * HOUR)) * 100));
  const cells = day.map((p) => `<span class="cell" style="left:${pct(p.t)}%;width:${100 / 24}%;background:${scoreColor(p.score, p.daylight)}" title="${fmtHour(p.t)} · score ${p.score} · ${p.surfLo}–${p.surfHi}ft · ${p.windMph ?? "–"}mph ${p.windDetail ?? ""}"></span>`).join("");
  const wins = windows.map((w, i) => `<span class="win${w.past ? " past" : ""}" style="left:${pct(w.start)}%;width:${pct(w.end) - pct(w.start)}%"><b>${i + 1}</b></span>`).join("");
  const nowMark = now >= dayStart && now < dayStart + 24 * HOUR ? `<span class="now" style="left:${pct(now)}%"></span>` : "";
  return `<div class="timeline" aria-label="24 hour surf timeline">${cells}${wins}${nowMark}</div>
    <div class="ticks"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>`;
}

/** Wind arrow pointing where the wind is blowing TO. */
export function windArrow(fromDeg: number | null, size = 18): string {
  if (fromDeg == null) return "";
  return `<svg class="arrow" width="${size}" height="${size}" viewBox="0 0 24 24" style="transform:rotate(${(fromDeg + 180) % 360}deg)"><path d="M12 2l6 12h-4v8h-4v-8H6z" fill="currentColor"/></svg>`;
}
