// Interactive SVG charts + the swell/wind compass dial. Charts are drawn in a 1000x100 box
// stretched to the container; labels, markers and tooltips are HTML positioned in %.
import type { HourPoint, TideEvent } from "../../api/_lib/types";
import { cu, compass, esc, fmtDay, fmtHour, HOUR, shortTime } from "../lib/format";

export interface ChartPoint { t: number; v: number; tip: string }
interface Series { t0: number; t1: number; min: number; max: number; points: ChartPoint[] }
const registry = new Map<string, Series>();

const xp = (s: Series, t: number) => Math.max(0, Math.min(100, ((t - s.t0) / (s.t1 - s.t0)) * 100));
const yp = (s: Series, v: number) => 100 - ((v - s.min) / (s.max - s.min)) * 100;

function chart(id: string, s: Series, o: {
  cls: string; height: number; now: number; unit: string;
  band?: { t: number; lo: number; hi: number }[]; markers?: { t: number; v: number; label: string; up: boolean }[];
  shade?: [number, number][]; xLabels: { t: number; label: string }[]; yTicks: number[]; ariaLabel: string;
}): string {
  registry.set(id, s);
  const P = (t: number, v: number) => `${(xp(s, t) * 10).toFixed(1)},${yp(s, v).toFixed(2)}`;
  const line = s.points.map((p) => P(p.t, p.v)).join(" ");
  const area = `${P(s.points[0].t, s.min)} ${line} ${P(s.points[s.points.length - 1].t, s.min)}`;
  const band = o.band?.length ? o.band.map((b) => P(b.t, b.hi)).join(" ") + " " + [...o.band].reverse().map((b) => P(b.t, b.lo)).join(" ") : "";
  const shade = (o.shade ?? []).map(([a, b]) => `<rect x="${xp(s, a) * 10}" y="0" width="${Math.max(0, (xp(s, b) - xp(s, a)) * 10)}" height="100" class="shade"/>`).join("");
  const grid = o.yTicks.map((v) => `<line x1="0" x2="1000" y1="${yp(s, v)}" y2="${yp(s, v)}" class="grid"/>`).join("");
  const markers = (o.markers ?? []).map((m) => `<span class="mk ${m.up ? "up" : "dn"}" style="left:${xp(s, m.t)}%;top:${yp(s, m.v)}%"><i></i><em class="mono">${esc(m.label)}</em></span>`).join("");
  const nowOk = o.now >= s.t0 && o.now <= s.t1;
  return `<div class="chart-wrap">
    <div class="ylabels mono" aria-hidden="true">${o.yTicks.map((v) => `<span style="top:${yp(s, v)}%">${Number.isInteger(v) ? v : v.toFixed(1)}${o.unit}</span>`).join("")}</div>
    <div class="ichart ${o.cls}" data-chart="${id}" style="--h:${o.height}px" role="img" aria-label="${esc(o.ariaLabel)}" tabindex="0">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        ${shade}${grid}
        <polygon points="${area}" class="ar"/>
        ${band ? `<polygon points="${band}" class="bd"/>` : ""}
        <polyline points="${line}" class="ln" vector-effect="non-scaling-stroke"/>
      </svg>
      ${nowOk ? `<span class="nowline" style="left:${xp(s, o.now)}%"><b>Now</b></span>` : ""}
      ${markers}
      <span class="guide" hidden></span><span class="gdot" hidden></span><div class="tip" hidden></div>
      <div class="xlabels mono" aria-hidden="true">${o.xLabels.map((l) => `<span style="left:${xp(s, l.t)}%">${esc(l.label)}</span>`).join("")}</div>
    </div>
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

const niceTicks = (min: number, max: number, n = 3) => {
  const step = (max - min) / n;
  const nice = step <= 0.5 ? 0.5 : step <= 1 ? 1 : step <= 2 ? 2 : 3;
  const out: number[] = [];
  for (let v = Math.ceil(min / nice) * nice; v <= max; v += nice) out.push(Math.round(v * 10) / 10);
  return out;
};

export function waveChart(id: string, hours: HourPoint[], now: number, height = 160): string {
  if (hours.length < 2) return `<p class="muted">Wave data unavailable.</p>`;
  const max = Math.max(3, ...hours.map((h) => h.surfHi)) * 1.15;
  const s: Series = {
    t0: hours[0].t, t1: hours[hours.length - 1].t + HOUR, min: 0, max,
    points: hours.map((h) => ({
      t: h.t + HOUR / 2, v: h.surfFt,
      tip: `<b>${fmtDay(h.t)} ${fmtHour(h.t)}</b><br><span class="mono">${h.surfLo}–${h.surfHi} ft</span> surf<br><span class="mono">${h.swellFt ?? "–"} ft @ ${h.swellPeriod ?? "–"}s ${compass(h.swellDir)}</span><br>score <span class="mono">${h.score}</span>/10`,
    })),
  };
  const labels = [0, 6, 12, 18, 24, 30, 36, 42].map((k) => ({ t: s.t0 + k * HOUR, label: k === 0 || k === 24 ? fmtDay(s.t0 + k * HOUR) : fmtHour(s.t0 + k * HOUR) }));
  return chart(id, s, {
    cls: "wave", height, now, unit: "ft",
    band: hours.map((h) => ({ t: h.t + HOUR / 2, lo: h.surfLo, hi: h.surfHi })), shade: nights(hours),
    xLabels: labels, yTicks: niceTicks(0, max), ariaLabel: "Surf height for the next 48 hours; shaded areas are night. Hover or tap for details.",
  });
}

export function tideChart(id: string, hours: HourPoint[], events: TideEvent[], now: number, dayStart: number, height = 150): string {
  const day = hours.filter((h) => h.t >= dayStart - HOUR && h.t < dayStart + 24 * HOUR && h.tideFt != null);
  if (day.length < 2) return `<p class="muted">Tide data unavailable.</p>`;
  const pts: ChartPoint[] = day.map((h) => ({ t: h.t + HOUR / 2, v: h.tideFt!, tip: `<b>${shortTime(h.t + HOUR / 2)}</b><br>tide <span class="mono">${h.tideFt!.toFixed(1)} ft</span>` }));
  for (const e of events) pts.push({ t: e.t, v: e.ft, tip: `<b>${e.type === "H" ? "High" : "Low"} tide · ${shortTime(e.t)}</b><br><span class="mono">${e.ft.toFixed(2)} ft</span>` });
  pts.sort((a, b) => a.t - b.t);
  const inDay = pts.filter((p) => p.t >= dayStart && p.t <= dayStart + 24 * HOUR);
  const vals = inDay.map((p) => p.v);
  const s: Series = { t0: dayStart, t1: dayStart + 24 * HOUR, min: Math.min(...vals) - 0.6, max: Math.max(...vals) + 0.9, points: inDay };
  return chart(id, s, {
    cls: "tide", height, now, unit: "'",
    markers: events.map((e) => ({ t: e.t, v: e.ft, label: cu(`${e.type === "H" ? "▲" : "▼"} ${e.ft.toFixed(1)} ft ${shortTime(e.t)}`), up: e.type === "H" })),
    shade: nights(hours.filter((h) => h.t >= dayStart && h.t < dayStart + 24 * HOUR)),
    xLabels: [0, 3, 6, 9, 12, 15, 18, 21].map((k) => ({ t: dayStart + k * HOUR, label: ["12a", "3a", "6a", "9a", "12p", "3p", "6p", "9p"][k / 3] })),
    yTicks: niceTicks(s.min, s.max), ariaLabel: "Tide height today with highs and lows; shaded areas are night. Hover or tap for details.",
  });
}

/** Wire up hover / tap / keyboard tooltips for every .ichart (event delegation; call once). */
export function bindChartTooltips(root: HTMLElement) {
  const showAt = (el: HTMLElement, frac: number) => {
    const s = registry.get(el.dataset.chart ?? "");
    if (!s) return;
    const t = s.t0 + frac * (s.t1 - s.t0);
    let best = s.points[0];
    for (const p of s.points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    const x = xp(s, best.t), y = yp(s, best.v);
    const guide = el.querySelector<HTMLElement>(".guide")!, dot = el.querySelector<HTMLElement>(".gdot")!, tip = el.querySelector<HTMLElement>(".tip")!;
    guide.hidden = dot.hidden = tip.hidden = false;
    guide.style.left = dot.style.left = `${x}%`;
    dot.style.top = `${y}%`;
    tip.innerHTML = cu(best.tip);
    tip.style.left = `${Math.min(85, Math.max(15, x))}%`;
    tip.style.top = `${Math.max(0, y)}%`;
    el.dataset.pos = String(x / 100);
  };
  const fromEvent = (el: HTMLElement, clientX: number) => { const r = el.getBoundingClientRect(); showAt(el, (clientX - r.left) / r.width); };
  const hide = (el: Element) => el.querySelectorAll<HTMLElement>(".guide,.gdot,.tip").forEach((n) => (n.hidden = true));
  root.addEventListener("pointermove", (e) => { const el = (e.target as Element).closest<HTMLElement>(".ichart"); if (el) fromEvent(el, e.clientX); });
  root.addEventListener("pointerdown", (e) => { const el = (e.target as Element).closest<HTMLElement>(".ichart"); if (el) fromEvent(el, e.clientX); });
  root.addEventListener("pointerout", (e) => {
    const el = (e.target as Element).closest<HTMLElement>(".ichart");
    if (el && (e as PointerEvent).pointerType === "mouse" && !el.contains(e.relatedTarget as Node)) hide(el);
  });
  root.addEventListener("keydown", (e) => {
    const el = (e.target as Element).closest<HTMLElement>(".ichart");
    if (!el || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const pos = Number(el.dataset.pos ?? 0.5) + (e.key === "ArrowRight" ? 0.025 : -0.025);
    showAt(el, Math.max(0, Math.min(1, pos)));
  });
  root.addEventListener("focusout", (e) => { const el = (e.target as Element).closest?.(".ichart"); if (el) hide(el); });
}

/** Compass dial: coastline (land shaded), beach-facing arrow, incoming swell and wind arrows. */
export function compassDial(o: { facing: number; swellDir: number | null; swellPeriod: number | null; swell2Dir?: number | null; swell2Period?: number | null; windDir: number | null; windMph: number | null; windCls: string; windDetail: string | null }): string {
  const C = 70, R = 50;
  const pt = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return [C + r * Math.sin(a), C - r * Math.cos(a)] as const; };
  const land = o.facing + 180;
  const [x1, y1] = pt(land - 90, R), [x2, y2] = pt(land + 90, R);
  const ticks = Array.from({ length: 16 }, (_, i) => { const [a, b] = pt(i * 22.5, R), [c, d] = pt(i * 22.5, i % 4 === 0 ? R - 7 : R - 4); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" class="tick"/>`; }).join("");
  const lbl = ["N", "E", "S", "W"].map((l, i) => { const [x, y] = pt(i * 90, R + 11); return `<text x="${x}" y="${y + 3.5}" class="cardinal">${l}</text>`; }).join("");
  const arrow = (dir: number | null, cls: string, marker: string) => {
    if (dir == null) return "";
    const [ax, ay] = pt(dir, R + 2), [bx, by] = pt(dir, 13);
    return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="${cls}" marker-end="url(#${marker})"/>`;
  };
  const [fx, fy] = pt(o.facing, 24);
  const has2 = o.swell2Dir != null;
  const desc = `Beach faces ${compass(o.facing)}. Swell from ${compass(o.swellDir)}${o.swellPeriod ? ` at ${Math.round(o.swellPeriod)} seconds` : ""}.${has2 ? ` Secondary swell from ${compass(o.swell2Dir)}${o.swell2Period ? ` at ${Math.round(o.swell2Period)} seconds` : ""}.` : ""} Wind from ${compass(o.windDir)}${o.windMph != null ? ` at ${o.windMph} mph` : ""}, ${o.windDetail ?? "unknown"}.`;
  return `<figure class="dial">
    <svg viewBox="0 0 140 140" role="img" aria-label="${esc(desc)}">
      <defs>
        <marker id="ah-swell" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah-swell"/></marker>
        <marker id="ah-swell2" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah-swell2"/></marker>
        <marker id="ah-wind" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah-wind w-${o.windCls}"/></marker>
      </defs>
      <circle cx="${C}" cy="${C}" r="${R}" class="sea"/>
      <path d="M${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2} Z" class="land"/>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="coast"/>
      ${ticks}${lbl}
      <line x1="${C}" y1="${C}" x2="${fx}" y2="${fy}" class="facing"/>
      ${has2 ? arrow(o.swell2Dir!, "swell2-arrow", "ah-swell2") : ""}
      ${arrow(o.swellDir, "swell-arrow", "ah-swell")}
      ${arrow(o.windDir, `wind-arrow w-${o.windCls}`, "ah-wind")}
      <circle cx="${C}" cy="${C}" r="3" class="hub"/>
    </svg>
    <figcaption class="dial-key small">
      <span><i class="key swell"></i>Swell ${compass(o.swellDir)} <span class="mono">${o.swellPeriod ? Math.round(o.swellPeriod) + "s" : ""}</span></span>
      ${has2 ? `<span><i class="key swell2"></i>2nd swell ${compass(o.swell2Dir)} <span class="mono">${o.swell2Period ? Math.round(o.swell2Period) + "s" : ""}</span></span>` : ""}
      <span><i class="key wind w-${o.windCls}"></i>Wind ${compass(o.windDir)} · ${esc(o.windDetail ?? "n/a")}</span>
      <span><i class="key land"></i>Land · beach faces ${compass(o.facing)}</span>
    </figcaption>
  </figure>`;
}
