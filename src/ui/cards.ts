import type { DayForecast, LifeguardReport, Snapshot, SpotSnapshot } from "../../api/_lib/types";
import { compass, esc, fmtDeg, fmtHour, fmtRange, fmtTime } from "../lib/format";
import { tideGraph, timelineStrip, waveSparkline, windArrow } from "./charts";

const startOfDay = (snap: Snapshot) => snap.spots[0]?.hours[0]?.t ?? snap.generatedAt;
const BOARD_ICON = { thruster: "🏄", groveler: "🐟" } as const;

export function verdictPill(level: string, label: string): string {
  return `<span class="pill v-${level}">${esc(label)}</span>`;
}

export function windChip(s: SpotSnapshot): string {
  const n = s.now;
  if (!n || n.windMph == null) return `<span class="chip">wind n/a</span>`;
  const cls = n.windMph < 5 ? "glassy" : n.windCat ?? "";
  return `<span class="chip wind-${cls}">${windArrow(n.windDir, 14)} ${n.windMph} mph ${fmtDeg(n.windDir)} · ${esc(n.windDetail ?? "")}</span>`;
}

export function lifeguardBanner(lg: LifeguardReport | null): string {
  if (!lg) return "";
  const hz = (lg.hazard ?? "").toLowerCase();
  const cls = hz.includes("extreme") ? "stay" : hz.includes("high") ? "caution" : hz ? "go" : "none";
  const flagged = lg.flaggedTowers.slice(0, 8).map((t) => {
    const bits = [t.override, t.isClosed ? "closed" : "", t.stingrays ? `${t.stingrays} stingray` : "", t.jellyfish ? `${t.jellyfish} jellyfish` : "", t.rescues ? `${t.rescues} rescues` : ""].filter(Boolean);
    return `<li><b>${esc(t.name)}</b>: ${esc(bits.join(", "))}</li>`;
  }).join("");
  const bulletins = lg.bulletins.slice(0, 3).map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.message)}</li>`).join("");
  const notes = lg.notes.slice(0, 4).map((n) => `<li>${esc(n)}</li>`).join("");
  return `<section class="lifeguard lg-${cls}">
    <div class="lg-head"><span class="lg-icon">🛟</span><div><div class="lg-title">Newport Beach Lifeguards · <b>${esc(lg.hazard ?? "no hazard level posted")}</b></div>
    <div class="small muted">Recorded surf report${lg.phone ? ` <a href="tel:${lg.phone.replace(/[^\d]/g, "")}">${esc(lg.phone)}</a>` : ""} · fetched ${fmtTime(lg.fetchedAt)}</div></div></div>
    <details><summary>Report details</summary>
      ${bulletins ? `<h4>Bulletins</h4><ul>${bulletins}</ul>` : `<p class="small muted">No public bulletins posted.</p>`}
      ${flagged ? `<h4>Tower flags</h4><ul>${flagged}</ul>` : ""}
      ${notes ? `<h4>City surf report page</h4><ul>${notes}</ul>` : ""}
      <p class="small muted">Sources: <a href="${lg.sourceUrls[0]}" target="_blank" rel="noopener">newportbeachca.gov</a> · <a href="${lg.sourceUrls[1]}" target="_blank" rel="noopener">Safe Beach Day / Watchtower</a></p>
    </details>
  </section>`;
}

export function summaryStrip(snap: Snapshot): string {
  const ranked = [...snap.spots].filter((s) => s.now).sort((a, b) => (b.now!.score - a.now!.score));
  const best = ranked[0];
  const allWins = snap.spots.flatMap((s) => s.windows.filter((w) => !w.past).map((w) => ({ s, w }))).sort((a, b) => b.w.score - a.w.score);
  const bw = allWins[0];
  return `<section class="summary">
    <div class="sum-item"><label>Best right now</label><b>${best ? esc(best.shortName) : "–"}</b><span>${best ? `${best.now!.surfLo}–${best.now!.surfHi} ft · score ${best.now!.score}` : ""}</span></div>
    <div class="sum-item"><label>Best window left today</label><b>${bw ? esc(bw.s.shortName) : "None left"}</b><span>${bw ? `${fmtRange(bw.w.start, bw.w.end)} · ${bw.w.score}/10` : "check tomorrow"}</span></div>
    <div class="sum-item"><label>Buoy ${snap.buoy?.id ?? ""}</label><b>${snap.buoy?.waveFt ?? "–"} ft @ ${snap.buoy?.periodS ?? "–"}s</b><span>${snap.buoy ? `${fmtDeg(snap.buoy.dir)} · ${snap.buoy.waterF ?? "–"}°F` : ""}</span></div>
    <div class="sum-item"><label>Sun</label><b>${fmtTime(snap.sun.sunrise)}</b><span>sets ${fmtTime(snap.sun.sunset)}</span></div>
  </section>`;
}

function dayRow(d: DayForecast): string {
  const tides = d.tides.map((t) => `${t.type}${t.ft.toFixed(1)} ${fmtTime(t.t).replace(":00", "").replace(" ", "").toLowerCase()}`).join(" · ");
  return `<tr>
    <td><b>${esc(d.label)}</b></td>
    <td><span class="dot v-${d.level}"></span>${d.surfLo}–${d.surfHi} ft</td>
    <td>${d.swellPeriod ?? "–"}s ${compass(d.swellDir)}</td>
    <td class="wind-${d.amWindMph != null && d.amWindMph < 5 ? "glassy" : d.amWindCat ?? ""} wtxt">${d.amWindMph ?? "–"} mph ${compass(d.amWindDir)}</td>
    <td>${d.bestHour ? fmtHour(d.bestHour) : "–"} <small>(${d.bestScore})</small></td>
    <td>${d.board === "thruster" ? "Thruster" : "Groveler"}</td>
    <td class="small">${tides}</td>
  </tr>`;
}

export function spotCard(s: SpotSnapshot, snap: Snapshot): string {
  const n = s.now;
  const now = snap.generatedAt;
  const dayStart = startOfDay(snap);
  const nextTide = s.nextTides[0];
  const tower = s.lifeguard?.towers.filter((t) => t.override || t.isClosed || t.stingrays || t.jellyfish) ?? [];
  return `<article class="card" id="spot-${s.id}">
    <header class="card-head">
      <div><h2>${esc(s.name)}</h2><div class="small muted">${esc(s.area)} · faces ${fmtDeg(s.facing)}</div></div>
      ${verdictPill(s.verdict.level, s.verdict.label)}
    </header>
    <div class="hero">
      <div class="surf"><span class="big">${n ? `${n.surfLo}–${n.surfHi}` : "–"}</span><span class="unit">ft</span>
        <div class="small muted">score ${n?.score ?? "–"}/10</div></div>
      <div class="board b-${s.board.pick}"><div class="board-name">${BOARD_ICON[s.board.pick]} ${esc(s.board.label)}</div><div class="small">${esc(s.board.reason)}</div></div>
    </div>
    <div class="stats">
      <div class="stat"><label>Swell</label><b>${n?.swellFt ?? "–"} ft @ ${n?.swellPeriod ?? "–"}s</b><span>${fmtDeg(n?.swellDir ?? null)}</span></div>
      <div class="stat"><label>Wind</label>${windChip(s)}<span>${n?.gustMph ? `gusts ${n.gustMph} mph` : "&nbsp;"}</span></div>
      <div class="stat"><label>Tide</label><b>${n?.tideFt != null ? n.tideFt.toFixed(1) + " ft" : "–"} ${s.tideRising == null ? "" : s.tideRising ? "↑ rising" : "↓ falling"}</b>
        <span>${nextTide ? `next ${nextTide.type === "H" ? "high" : "low"} ${nextTide.ft.toFixed(1)}' @ ${fmtTime(nextTide.t)}` : ""}</span></div>
      <div class="stat"><label>Sea / Air</label><b>${n?.seaF ?? "–"}° / ${n?.airF ?? "–"}°F</b><span>buoy ${snap.buoy?.waterF ?? "–"}°F</span></div>
    </div>
    <div class="charts">
      <figure><figcaption>Waves · 48h</figcaption>${waveSparkline(s.hours, now)}</figure>
      <figure><figcaption>Tide · today</figcaption>${tideGraph(s.hours, s.todayTides, now, dayStart)}</figure>
    </div>
    <figure class="tl"><figcaption>Today's surf windows</figcaption>${timelineStrip(s.hours, s.windows, now, dayStart)}</figure>
    <ol class="windows">${s.windows.map((w) => `<li class="${w.past ? "past" : ""}"><b>${fmtRange(w.start, w.end)}</b> · ${w.score}/10 · ${esc(w.surf)} · ${esc(w.wind)}${w.past ? " <em>(passed)</em>" : ""}</li>`).join("")}</ol>
    <ul class="reasons">${s.verdict.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
    ${tower.length ? `<div class="tower-flags">🛟 ${tower.map((t) => esc(`${t.name}: ${[t.override, t.isClosed ? "closed" : "", t.stingrays ? "stingrays" : "", t.jellyfish ? "jellyfish" : ""].filter(Boolean).join(", ")}`)).join(" · ")}</div>` : ""}
    <details class="forecast"><summary>${s.daily.length}-day forecast</summary>
      <div class="table-wrap"><table><thead><tr><th>Day</th><th>Surf</th><th>Swell</th><th>AM wind</th><th>Best</th><th>Board</th><th>Tides</th></tr></thead>
      <tbody>${s.daily.map(dayRow).join("")}</tbody></table></div>
      <p class="small muted">${s.notes.map(esc).join(" ")}</p>
    </details>
  </article>`;
}
