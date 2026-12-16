// Interactive SVG charts. The SVG is drawn in a 1000x100 box stretched to the container;
// labels, markers and tooltips are HTML positioned in % so they never distort.
import type { HourPoint, TideEvent } from "../../api/_lib/types";
import { compass, esc, fmtDay, fmtHour, HOUR, shortTime } from "../lib/format";

export interface ChartPoint { t: number; v: number; tip: string }
interface Series { t0: number; t1: number; min: number; max: number; points: ChartPoint[] }
const registry = new Map<string, Series>();

const xp = (s: Series, t: number) => Math.max(0, Math.min(100, ((t - s.t0) / (s.t1 - s.t0)) * 100));
const yp = (s: Series, v: number) => 100 - ((v - s.min) / (s.max - s.min)) * 100;

function chart(id: string, s: Series, o: {
  cls: string; height: number; line: string; fill: string; now: number;
  band?: { t: number; lo: number; hi: number }[]; markers?: { t: number; v: number; label: string; up: boolean }[];
  shade?: [number, number][]; xLabels: { t: number; label: string }[]; ariaLabel: string;
}): string {
  registry.set(id, s);
  const P = (t: number, v: number) => `${(xp(s, t) * 10).toFixed(1)},${yp(s, v).toFixed(2)}`;
  const line = s.points.map((p) => P(p.t, p.v)).join(" ");
  const area = `${P(s.points[0].t, s.min)} ${line} ${P(s.points[s.points.length - 1].t, s.min)}`;
  const band = o.band?.length ? o.band.map((b) => P(b.t, b.hi)).join(" ") + " " + [...o.band].reverse().map((b) => P(b.t, b.lo)).join(" ") : "";
  const shade = (o.shade ?? []).map(([a, b]) => `<rect x="${xp(s, a) * 10}" y="0" width="${(xp(s, b) - xp(s, a)) * 10}" height="100" class="shade"/>`).join("");
  const markers = (o.markers ?? []).map((m) => `<span class="mk ${m.up ? "up" : "dn"}" style="left:${xp(s, m.t)}%;top:${yp(s, m.v)}%"><i></i><em>${esc(m.label)}</em></span>`).join("");
  const nowOk = o.now >= s.t0 && o.now <= s.t1;
  return `<div class="ichart ${o.cls}" data-chart="${id}" style="--h:${o.height}px" role="img" aria-label="${esc(o.ariaLabel)}" tabindex="0">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      ${shade}
      <polygon points="${area}" fill="${o.fill}"/>
      ${band ? `<polygon points="${band}" fill="${o.fill}" opacity=".9"/>` : ""}
      <polyline points="${line}" fill="none" stroke="${o.line}" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    </svg>
    ${nowOk ? `<span class="nowline" style="left:${xp(s, o.now)}%"><b>now</b></span>` : ""}
    ${markers}
    <span class="guide" hidden></span><span class="gdot" hidden style="--c:${o.line}"></span><div class="tip" hidden></div>
    <div class="xlabels">${o.xLabels.map((l) => `<span style="left:${xp(s, l.t)}%">${esc(l.label)}</span>`).join("")}</div>
  </div>`;
}

function nights(hours: HourPoint[]): [number, number][] {
  const out: [number, number][] = [];
  let start: number | null = null;
  for (const h of hours) {
    if (!h.daylight && start == null) start = h.t;
    if (h.daylight && start != null) { out.push([start, h.t]); start = null; }
  }
  if (start != null) out.push([start, hours[hours.length - 1].t + HOUR]);
  return out;
}

export function waveChart(id: string, hours: HourPoint[], now: number, height = 150): string {
  if (hours.length < 2) return `<p class="muted">Wave data unavailable.</p>`;
  const max = Math.max(3, ...hours.map((h) => h.surfHi)) * 1.15;
  const s: Series = {
    t0: hours[0].t, t1: hours[hours.length - 1].t, min: 0, max,
    points: hours.map((h) => ({
      t: h.t, v: h.surfFt,
      tip: `<b>${fmtDay(h.t)} ${fmtHour(h.t)}</b><br>${h.surfLo}–${h.surfHi} ft surf<br>${h.swellFt ?? "–"} ft @ ${h.swellPeriod ?? "–"}s ${compass(h.swellDir)}<br>score ${h.score}/10`,
    })),
  };
  const labels = [0, 6, 12, 18, 24, 30, 36, 42].map((k) => ({ t: s.t0 + k * HOUR, label: k === 0 ? fmtDay(s.t0) : k === 24 ? fmtDay(s.t0 + 24 * HOUR) : fmtHour(s.t0 + k * HOUR) }));
  return chart(id, s, {
    cls: "wave", height, line: "#0284c7", fill: "rgba(14,165,233,.16)", now,
    band: hours.map((h) => ({ t: h.t, lo: h.surfLo, hi: h.surfHi })), shade: nights(hours),
    xLabels: labels, ariaLabel: "Surf height for the next 48 hours. Hover or tap for details.",
  });
}

export function tideChart(id: string, hours: HourPoint[], events: TideEvent[], now: number, dayStart: number, height = 150): string {
  const day = hours.filter((h) => h.t >= dayStart - HOUR && h.t < dayStart + 24 * HOUR && h.tideFt != null);
  if (day.length < 2) return `<p class="muted">Tide data unavailable.</p>`;
  const pts: ChartPoint[] = day.map((h) => ({ t: h.t + HOUR / 2, v: h.tideFt!, tip: `<b>${shortTime(h.t + HOUR / 2)}</b><br>tide ${h.tideFt!.toFixed(1)} ft` }));
  for (const e of events) pts.push({ t: e.t, v: e.ft, tip: `<b>${e.type === "H" ? "High" : "Low"} tide · ${shortTime(e.t)}</b><br>${e.ft.toFixed(2)} ft` });
  pts.sort((a, b) => a.t - b.t);
  const inDay = pts.filter((p) => p.t >= dayStart && p.t <= dayStart + 24 * HOUR);
  const vals = inDay.map((p) => p.v);
  const s: Series = { t0: dayStart, t1: dayStart + 24 * HOUR, min: Math.min(...vals) - 0.6, max: Math.max(...vals) + 0.8, points: inDay };
  return chart(id, s, {
    cls: "tide", height, line: "#0d9488", fill: "rgba(20,184,166,.16)", now,
    markers: events.map((e) => ({ t: e.t, v: e.ft, label: `${e.type} ${e.ft.toFixed(1)}' ${shortTime(e.t)}`, up: e.type === "H" })),
    xLabels: [0, 6, 12, 18].map((k) => ({ t: dayStart + k * HOUR, label: ["12a", "6a", "12p", "6p"][k / 6] })),
    ariaLabel: "Tide height today. Hover or tap for details.",
  });
}

/** Wire up hover / tap tooltips for every .ichart (event delegation; call once). */
export function bindChartTooltips(root: HTMLElement) {
  const show = (el: HTMLElement, clientX: number) => {
    const s = registry.get(el.dataset.chart ?? "");
    if (!s) return;
    const r = el.getBoundingClientRect();
    const t = s.t0 + ((clientX - r.left) / r.width) * (s.t1 - s.t0);
    let best = s.points[0];
    for (const p of s.points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    const x = xp(s, best.t), y = yp(s, best.v);
    const guide = el.querySelector<HTMLElement>(".guide")!, dot = el.querySelector<HTMLElement>(".gdot")!, tip = el.querySelector<HTMLElement>(".tip")!;
    guide.hidden = dot.hidden = tip.hidden = false;
    guide.style.left = dot.style.left = `${x}%`;
    dot.style.top = `${y}%`;
    tip.innerHTML = best.tip;
    tip.style.left = `${Math.min(85, Math.max(15, x))}%`;
    tip.style.top = `${Math.max(0, y)}%`;
  };
  const hide = (el: Element) => el.querySelectorAll<HTMLElement>(".guide,.gdot,.tip").forEach((n) => (n.hidden = true));
  root.addEventListener("pointermove", (e) => { const el = (e.target as Element).closest<HTMLElement>(".ichart"); if (el) show(el, e.clientX); });
  root.addEventListener("pointerdown", (e) => { const el = (e.target as Element).closest<HTMLElement>(".ichart"); if (el) show(el, e.clientX); });
  root.addEventListener("pointerout", (e) => {
    const el = (e.target as Element).closest<HTMLElement>(".ichart");
    if (el && (e as PointerEvent).pointerType === "mouse" && !el.contains(e.relatedTarget as Node)) hide(el);
  });
}
