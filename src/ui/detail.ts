// Focus panel for the selected spot: hour scrubber + tabs.
import type { HourPoint, Snapshot, SpotSnapshot } from "../../api/_lib/types";
import { boardFor, levelFromScore } from "../../api/_lib/scoring";
import { compass, esc, fmtDay, fmtDeg, fmtHour, fmtRange, fmtTime, HOUR, lenUnit, rangeNum, scoreColor, shortTime, windClass } from "../lib/format";
import { badge, BOARD, boardBadge, remainingWindow, starButton, windPill } from "./cards";
import { compassDial, tideChart, waveChart } from "./charts";
import { explainSection } from "../lib/explain";

export type Tab = "overview" | "tide" | "forecast";
export interface DetailState { tab: Tab; scrub: number | null; preview: number | null; openDay: string | null; fav: boolean; comparing: boolean }

const LEVEL_LABEL = { go: "Go", caution: "Caution", stay: "Stay home" } as const;

export function hourAt(s: SpotSnapshot, t: number | null): HourPoint | null {
  if (t == null) return s.now;
  return s.hours.find((h) => h.t === t) ?? s.now;
}

export function readout(s: SpotSnapshot, t: number | null, now: number): string {
  const h = hourAt(s, t);
  const isNow = t == null;
  if (!h) return `<div class="readout"><p class="muted">No data for this hour.</p></div>`;
  const next = s.hours.find((x) => x.t === h.t + HOUR);
  const rising = isNow ? s.tideRising : next?.tideFt != null && h.tideFt != null ? next.tideFt > h.tideFt : null;
  const board = isNow ? s.board : boardFor(h);
  const level = isNow ? s.verdict.level : levelFromScore(h.score);
  const has2 = h.swell2Ft != null && h.swell2Ft >= 0.4;
  const ns = s.nearshore ?? null; // shown for scrubbed hours too, so the readout keeps its height while hovering the hour bar
  const when = isNow ? `Now · ${fmtTime(now)}` : `${fmtDay(h.t)} ${fmtRange(h.t, h.t + HOUR)}${h.daylight ? "" : " · dark"}`;
  return `<div class="readout${isNow ? "" : " is-scrub"}" aria-live="polite">
    <div class="ro-head"><span class="ro-when">${when}</span>${badge(level, isNow ? s.verdict.label : LEVEL_LABEL[level])}
      ${isNow ? "" : `<button class="link-btn" data-action="now">↺ Back to now</button>`}</div>
    <div class="ro-body"><div class="ro-main"><div class="ro-grid">
      <div class="ro"><span>Surf</span><b class="mono">${h.surfLo}–${h.surfHi} ft</b></div>
      <div class="ro"><span>Primary swell${h.dominant === 1 ? " ★" : ""}</span><b class="mono">${h.swellFt ?? "–"} ft @ ${h.swellPeriod ?? "–"}s</b><small>${fmtDeg(h.swellDir)}</small></div>
      ${has2 ? `<div class="ro ro-2"><span>Secondary swell${h.dominant === 2 ? " ★" : ""}</span><b class="mono">${h.swell2Ft} ft @ ${h.swell2Period ?? "–"}s</b><small>${fmtDeg(h.swell2Dir)}</small></div>` : ""}
      ${h.chopFt != null && h.chopFt >= 0.3 ? `<div class="ro"><span>Wind chop</span><b class="mono">${h.chopFt} ft @ ${h.chopPeriod ?? "–"}s</b><small>${fmtDeg(h.chopDir)}</small></div>` : ""}
      <div class="ro"><span>Wind</span>${windPill(h)}${h.gustMph ? `<small>gusts ${h.gustMph} mph</small>` : ""}</div>
      <div class="ro"><span>Tide</span><b class="mono">${h.tideFt != null ? h.tideFt.toFixed(1) + " ft" : "–"} ${rising == null ? "" : rising ? "↑" : "↓"}</b><small>${rising == null ? "" : rising ? "rising" : "falling"}</small></div>
      <div class="ro"><span>Score</span><b class="mono" style="color:${scoreColor(h.score)}">${h.score.toFixed(1)}<small>/10</small></b></div>
      <div class="ro"><span>Board</span>${boardBadge(board.pick)}</div>
    </div>
    <p class="ro-why small">${esc(board.reason)}</p>
    ${ns ? `<div class="nearshore"><span class="ns-badge">CDIP 10m Nearshore</span><span class="mono"><b>${ns.hsFt} ft</b> @ ${ns.tpS ?? "–"}s ${fmtDeg(ns.dpDeg)}</span><small class="muted">Scripps MOP <a href="${ns.url}" target="_blank" rel="noopener">${esc(ns.mop)}</a> · ${shortTime(ns.t)} · wave height at 10 m depth incl. refraction &amp; shoaling</small></div>` : ""}</div>
    ${compassDial({ facing: s.facing, swellDir: h.swellDir, swellPeriod: h.swellPeriod, swell2Dir: has2 ? h.swell2Dir : null, swell2Period: has2 ? h.swell2Period : null, windDir: h.windDir, windMph: h.windMph, windCls: windClass(h), windDetail: h.windDetail })}
    </div>
  </div>`;
}

export function scrubber(s: SpotSnapshot, dayStart: number, now: number, active: number | null): string {
  const day = s.hours.filter((h) => h.t >= dayStart && h.t < dayStart + 24 * HOUR);
  const nowT = now - ((now - dayStart) % HOUR);
  const activeT = active ?? nowT;
  const pct = (t: number) => ((t - dayStart) / (24 * HOUR)) * 100;
  return `<div class="scrub" role="listbox" aria-label="Pick an hour today">
    <div class="scrub-track">
      ${day.map((h) => `<button class="hr${h.t === activeT ? " on" : ""}${h.daylight ? "" : " night"}${h.t === nowT ? " is-now" : ""}" data-action="scrub" data-t="${h.t}" style="--c:${scoreColor(h.score, h.daylight)}" role="option" aria-selected="${h.t === activeT}" aria-label="${fmtHour(h.t)}, score ${h.score}"></button>`).join("")}
      ${s.windows.map((w, i) => `<span class="swin${w.past ? " past" : ""}" style="left:${pct(w.start)}%;width:${pct(w.end) - pct(w.start)}%"><b>${i + 1}</b></span>`).join("")}
    </div>
    <div class="scrub-ticks"><span>12a</span><span>3a</span><span>6a</span><span>9a</span><span>12p</span><span>3p</span><span>6p</span><span>9p</span><span>12a</span></div>
    <p class="muted small hint">Hover or tap an hour to inspect it. Numbered brackets = today's top 3 windows.</p>
  </div>`;
}

function overviewTab(s: SpotSnapshot, now: number, scrubT: number | null): string {
  const rest = remainingWindow(s, now);
  const restHtml = rest ? `<button class="win-card rest" data-action="window" data-id="${s.id}" data-t="${rest.start}"><span class="wn">★</span><span class="wt"><b>Best of what's left: ${fmtRange(rest.start, rest.end)}</b><small>${esc(rest.surf)} · ${esc(rest.wind)}</small></span><span class="score" style="--c:${scoreColor(rest.score)}">${rest.score.toFixed(1)}</span></button>` : "";
  const tower = s.lifeguard?.towers.filter((t) => t.override || t.isClosed || t.stingrays || t.jellyfish) ?? [];
  return `<div class="tabpane">
    <div class="two">
      <section><h4>Why ${esc(s.verdict.label.toLowerCase())}</h4><ul class="reasons">${s.verdict.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
        <p class="small"><b>${BOARD[s.board.pick].icon} ${esc(s.board.label)}:</b> ${esc(s.board.reason)}</p></section>
      <section><h4>Top windows today</h4>
        <div class="wins">${s.windows.every((w) => w.past) ? restHtml : ""}${s.windows.map((w, i) => `<button class="win-card${w.past ? " past" : ""}" data-action="window" data-id="${s.id}" data-t="${w.start}">
          <span class="wn">${i + 1}</span><span class="wt"><b>${fmtRange(w.start, w.end)}</b>${w.past ? " <em>passed</em>" : ""}<small>${esc(w.surf)} · ${esc(w.wind)}</small></span><span class="score" style="--c:${scoreColor(w.score)}">${w.score.toFixed(1)}</span></button>`).join("") || `<p class="muted">No daylight windows left.</p>`}</div>
      </section>
    </div>
    ${tower.length ? `<p class="tower-flags">🛟 ${tower.map((t) => esc(`${t.name}: ${[t.override, t.isClosed ? "closed" : "", t.stingrays ? "stingrays" : "", t.jellyfish ? "jellyfish" : ""].filter(Boolean).join(", ")}`)).join(" · ")}</p>` : ""}
    <p class="muted small">${s.notes.map(esc).join(" ")}</p>
    ${explainSection(s, scrubT)}
  </div>`;
}

function tideTab(s: SpotSnapshot, snap: Snapshot, dayStart: number): string {
  const now = snap.generatedAt;
  return `<div class="tabpane">
    <section><h4>Surf height · next 48h</h4>${waveChart(`wave-${s.id}`, s.hours, now, 170)}</section>
    <section><h4>Tide · today</h4>${tideChart(`tide-${s.id}`, s.hours, s.todayTides, now, dayStart, 150)}</section>
    <div class="two">
      <section><h4>Today's highs & lows</h4><table class="tbl"><tbody>${s.todayTides.map((e) => `<tr class="${e.t < now ? "muted" : ""}"><td>${e.type === "H" ? "▲ High" : "▼ Low"}</td><td>${fmtTime(e.t)}</td><td><b>${e.ft.toFixed(2)} ft</b></td></tr>`).join("")}</tbody></table>
        <p class="muted small">${s.tideStation === "model" ? "Modeled sea level (Open-Meteo), ft relative to mean – no NOAA station" : `NOAA ${esc(s.tideStationName)} (${esc(s.tideStation)}) · MLLW`}</p>
        <p class="small">Sweet spot here: <b class="mono">${s.tideRange[0]} ft to ${s.tideRange[1]} ft</b></p></section>
      <section><h4>Observed buoy</h4>${snap.buoy ? `<p><b>${snap.buoy.waveFt ?? "–"} ft @ ${snap.buoy.periodS ?? "–"}s</b> from ${fmtDeg(snap.buoy.dir)}<br><span class="muted small">NDBC ${snap.buoy.id} ${esc(snap.buoy.name)} · water ${snap.buoy.waterF ?? "–"}°F · ${fmtTime(snap.buoy.t)}</span></p>` : `<p class="muted">Buoy unavailable.</p>`}</section>
    </div>
  </div>`;
}

function forecastTab(s: SpotSnapshot, openDay: string | null): string {
  return `<div class="tabpane"><div class="days">${s.daily.map((d) => {
    const open = openDay === d.date;
    const wc = windClass({ windMph: d.amWindMph, windCat: d.amWindCat });
    return `<button class="day${open ? " open" : ""}" data-action="day" data-v="${d.date}" aria-expanded="${open}">
      <span class="d-name">${esc(d.label)}</span>
      <span class="d-surf"><b>${rangeNum(d.surfLo, d.surfHi)}</b> ${lenUnit()}</span>
      ${badge(d.level, LEVEL_LABEL[d.level])}
      <span class="d-row"><span class="muted">Best</span> ${d.bestHour ? fmtHour(d.bestHour) : "–"} <span class="score" style="--c:${scoreColor(d.bestScore)}">${d.bestScore.toFixed(1)}</span></span>
      <span class="d-row"><span class="muted">Swell</span> ${d.swellPeriod ?? "–"}s ${compass(d.swellDir)}</span>
      <span class="d-row"><span class="muted">AM wind</span> <span class="wtxt w-${wc}">${d.amWindMph ?? "–"} mph ${compass(d.amWindDir)}</span></span>
      <span class="d-row">${BOARD[d.board].icon} ${BOARD[d.board].label}</span>
      ${open ? `<span class="d-more">${d.tides.map((e) => `${e.type === "H" ? "▲" : "▼"} ${e.ft.toFixed(1)} ft ${shortTime(e.t)}`).join(" · ")}<br>Air high ${d.airHiF ?? "–"}°F · sea ${d.seaF ?? "–"}°F · AM wind ${esc(d.amWindCat ?? "n/a")}</span>` : ""}
    </button>`;
  }).join("")}</div><p class="muted small">Tap a day for tides and temps.</p></div>`;
}

export function detailPanel(s: SpotSnapshot, snap: Snapshot, dayStart: number, st: DetailState): string {
  const tabs: [Tab, string][] = [["overview", "Overview & Windows"], ["tide", "Tide & Swell"], ["forecast", "7-Day Forecast"]];
  const body = st.tab === "tide" ? tideTab(s, snap, dayStart) : st.tab === "forecast" ? forecastTab(s, st.openDay) : overviewTab(s, snap.generatedAt, st.preview ?? st.scrub);
  return `<div class="detail-card">
    <header class="d-head">
      <div><p class="eyebrow">${esc(s.regionLabel)} · ${esc(s.area)} · faces ${fmtDeg(s.facing)}</p><h2 id="detail-title" tabindex="-1">${esc(s.name)}</h2>
        <div class="d-badges">${badge(s.verdict.level, s.verdict.label)}${boardBadge(s.board.pick)}</div></div>
      <div class="d-actions">${starButton(s.id, s.shortName, st.fav, true)}<button class="icon-btn" data-action="share" data-id="${s.id}" aria-label="Copy link to ${esc(s.name)}" title="Copy link">🔗</button><button class="icon-btn cmp-btn${st.comparing ? " on" : ""}" data-action="compare" data-id="${s.id}" aria-pressed="${st.comparing}" title="Compare side by side">⇄ <span class="hide-sm">Compare</span></button>${s.camUrl ? `<a class="icon-btn cam-btn" href="${esc(s.camUrl)}" target="_blank" rel="noopener" aria-label="Live cam for ${esc(s.name)} (opens a new tab)">📹 <span class="hide-sm">Live Cam ↗</span></a>` : ""}</div>
    </header>
    <div id="readout">${readout(s, st.preview ?? st.scrub, snap.generatedAt)}</div>
    ${scrubber(s, dayStart, snap.generatedAt, st.preview ?? st.scrub)}
    <nav class="tabs" role="tablist" aria-label="Spot details">${tabs.map(([k, l]) => `<button role="tab" id="tab-${k}" class="tab${st.tab === k ? " on" : ""}" aria-selected="${st.tab === k}" aria-controls="tabpanel" tabindex="${st.tab === k ? 0 : -1}" data-action="tab" data-v="${k}">${l}</button>`).join("")}</nav>
    <div id="tabpanel" role="tabpanel" aria-labelledby="tab-${st.tab}">${body}</div>
  </div>`;
}
