// Overview pieces: lifeguard pill/panel, guide, highlight tiles, filter bar and compact spot cards.
import type { BoardPick, HourPoint, LifeguardReport, Snapshot, SpotSnapshot, SurfWindow, VerdictLevel } from "../../api/_lib/types";
import { REGIONS, ZONES } from "../../api/_lib/spots";
import { compass, esc, fmtDeg, fmtDist, fmtRange, fmtTime, HOUR, lenUnit, rangeNum, scoreColor, windClass } from "../lib/format";

export const BOARD: Record<BoardPick, { icon: string; label: string }> = {
  thruster: { icon: "🏄", label: "Thruster" },
  groveler: { icon: "🐟", label: "6'2\" Groveler" },
};

export const badge = (level: VerdictLevel, label: string) => `<span class="badge v-${level}">${esc(label)}</span>`;
export const scorePill = (score: number) => `<span class="score mono" style="--c:${scoreColor(score)}" title="Surf score out of 10" aria-label="Score ${score.toFixed(1)} out of 10">${score.toFixed(1)}</span>`;
export const boardBadge = (pick: BoardPick) => `<span class="board-badge b-${pick}">${BOARD[pick].icon} ${BOARD[pick].label}</span>`;

export function windPill(h: HourPoint | null): string {
  if (!h || h.windMph == null) return `<span class="wind-pill w-none">wind n/a</span>`;
  const rot = h.windDir == null ? 0 : (h.windDir + 180) % 360;
  return `<span class="wind-pill w-${windClass(h)}"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" style="transform:rotate(${rot}deg)"><path d="M12 2l6 12h-4v8h-4v-8H6z" fill="currentColor"/></svg><span class="mono">${h.windMph} mph</span> ${compass(h.windDir)} · ${esc(h.windDetail ?? "")}</span>`;
}

export function starButton(id: string, name: string, fav: boolean, big = false): string {
  return `<button class="star${fav ? " on" : ""}${big ? " big" : ""}" data-action="fav" data-id="${id}" aria-pressed="${fav}" aria-label="${fav ? "Remove" : "Add"} ${esc(name)} ${fav ? "from" : "to"} favorites" title="${fav ? "Remove from" : "Add to"} favorites">${fav ? "★" : "☆"}</button>`;
}

export function lifeguardPill(lg: LifeguardReport | null, open: boolean): string {
  if (!lg) return "";
  const hz = (lg.hazard ?? "").toLowerCase();
  const cls = hz.includes("extreme") ? "stay" : hz.includes("high") ? "caution" : hz ? "go" : "none";
  return `<button class="lg-pill lg-${cls}" data-action="lg-toggle" aria-expanded="${open}" aria-controls="lgpanel" aria-label="Newport Beach lifeguards: ${esc(lg.hazard ?? "no level posted")}. Show report">🛟 <span class="hide-sm">Newport lifeguards:</span> <b>${esc(lg.hazard ?? "No level")}</b> <span class="chev" aria-hidden="true">${open ? "▴" : "▾"}</span></button>`;
}

export function lifeguardPanel(lg: LifeguardReport | null): string {
  if (!lg) return "";
  const flags = lg.flaggedTowers.map((t) => {
    const bits = [t.override, t.isClosed ? "closed" : "", t.stingrays ? `${t.stingrays} stingray` : "", t.jellyfish ? `${t.jellyfish} jellyfish` : "", t.rescues ? `${t.rescues} rescues` : ""].filter(Boolean);
    return `<li><b>${esc(t.name)}</b> · ${esc(bits.join(", "))}</li>`;
  }).join("");
  return `<div class="panel-head"><h2 class="h3">Newport Beach lifeguard report</h2><button class="icon-btn sm" data-action="lg-toggle" aria-label="Close lifeguard report">✕</button></div>
  <div class="lg-grid">
    <div><h4>Hazard level</h4><p class="lg-level">${esc(lg.hazard ?? "No level posted")}</p>
      ${lg.phone ? `<p>Recorded surf report: <a href="tel:${lg.phone.replace(/[^\d]/g, "")}">${esc(lg.phone)}</a></p>` : ""}
      <p class="muted small">Applies to Newport / Balboa spots · fetched ${fmtTime(lg.fetchedAt)} PT</p></div>
    <div><h4>Tower flags</h4>${flags ? `<ul>${flags}</ul>` : `<p class="muted">No towers flagged.</p>`}</div>
    <div><h4>Bulletins & notes</h4><ul>${lg.bulletins.map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.message)}</li>`).join("")}${lg.notes.slice(0, 3).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
      <p class="muted small"><a href="${lg.sourceUrls[0]}" target="_blank" rel="noopener">City surf report</a> · <a href="${lg.sourceUrls[1]}" target="_blank" rel="noopener">Safe Beach Day</a></p></div>
  </div>`;
}

export function guidePanel(): string {
  return `<div class="panel-head"><h2 class="h3">How to read California Surf Report</h2><button class="icon-btn sm" data-action="guide" aria-label="Close guide">✕</button></div>
  <div class="guide-grid">
    <div><h4>Verdict</h4><ul class="plain">
      <li>${badge("go", "Go")} Rideable size, decent wind, score 5.5+.</li>
      <li>${badge("caution", "Caution")} Small, overhead, bumpy, lifeguard hazard, or a heavy spot.</li>
      <li>${badge("stay", "Stay home")} Flat, blown out, way too big, or closed.</li></ul></div>
    <div><h4>Score 0–10</h4><p class="small">Size + swell period + wind + tide, tuned for an intermediate surfer.</p>
      <div class="scale" aria-hidden="true"><span style="background:#ef4444"></span><span style="background:#fb923c"></span><span style="background:#facc15"></span><span style="background:#4ade80"></span><span style="background:#10b981"></span></div>
      <div class="scale-l small mono"><span>0</span><span>2.5</span><span>4</span><span>5.5</span><span>7+</span></div></div>
    <div><h4>Wind</h4><ul class="plain small">
      <li><span class="wind-pill w-offshore">offshore / light</span> clean, groomed faces</li>
      <li><span class="wind-pill w-cross-shore">cross-shore</span> some texture</li>
      <li><span class="wind-pill w-onshore">onshore</span> bumpy, mushy</li></ul></div>
    <div><h4>Boards</h4><ul class="plain small">
      <li>${boardBadge("thruster")} chest-high+ or punchy groundswell</li>
      <li>${boardBadge("groveler")} small, weak or wind-affected</li></ul>
      <p class="small muted">Surf heights are estimates from model swell, period and each beach's exposure.</p></div>
  </div>`;
}

export function bestNow(snap: Snapshot, ids?: Set<string>): SpotSnapshot | null {
  return [...snap.spots].filter((s) => s.now && (!ids || ids.has(s.id))).sort((a, b) => b.now!.score - a.now!.score)[0] ?? null;
}

/** Best 2-hour daylight block that hasn't ended yet today (falls back to 1 hour late in the day). */
export function remainingWindow(s: SpotSnapshot, _now?: number): SurfWindow | null {
  return s.rest ?? null;
}

export function nextBestWindow(snap: Snapshot, ids?: Set<string>): { s: SpotSnapshot; w: SurfWindow } | null {
  const all = snap.spots.filter((s) => !ids || ids.has(s.id)).map((s) => ({ s, w: remainingWindow(s, snap.generatedAt) })).filter((x): x is { s: SpotSnapshot; w: SurfWindow } => !!x.w);
  return all.sort((a, b) => b.w.score - a.w.score || a.w.start - b.w.start)[0] ?? null;
}

export function highlights(snap: Snapshot, favs: Set<string>): string {
  const b = bestNow(snap), bf = bestNow(snap, favs), nw = nextBestWindow(snap, favs.size ? favs : undefined), buoy = snap.buoy;
  return `
    <button class="hl" ${b ? `data-action="select" data-id="${b.id}" aria-label="Best right now: ${esc(b.name)}. Open details"` : "disabled"}>
      <span class="hl-k">Best right now · ${snap.spots.length} spots</span>
      <span class="hl-v">${b ? esc(b.shortName) : "–"}</span>
      <span class="hl-s">${b ? `<span class="mono">${b.now!.surfLo}–${b.now!.surfHi} ft</span> · ${b.verdict.label} · ${BOARD[b.board.pick].label}` : ""}${bf && bf.id !== b?.id ? `<br>★ Best of mine: ${esc(bf.shortName)} (<span class="mono">${bf.now!.score.toFixed(1)}</span>)` : ""}</span>
    </button>
    <button class="hl" ${nw ? `data-action="window" data-id="${nw.s.id}" data-t="${nw.w.start}" aria-label="Next best window at my spots: ${esc(nw.s.name)} ${fmtRange(nw.w.start, nw.w.end)}"` : "disabled"}>
      <span class="hl-k">Next best window${favs.size ? " · ★ my spots" : ""}</span>
      <span class="hl-v">${nw ? `${esc(nw.s.shortName)} · <span class="mono">${fmtRange(nw.w.start, nw.w.end)}</span>` : "Done for today"}</span>
      <span class="hl-s">${nw ? `<span class="mono">${nw.w.score}</span>/10 · ${esc(nw.w.surf)} · ${esc(nw.w.wind)}` : "Sun's down – check the 7-day forecast"}</span>
    </button>
    <div class="hl static">
      <span class="hl-k">Buoy ${buoy?.id ?? ""} · Sun</span>
      <span class="hl-v mono">${buoy?.waveFt ?? "–"} ft @ ${buoy?.periodS ?? "–"}s</span>
      <span class="hl-s">${buoy ? `${fmtDeg(buoy.dir)} · water <span class="mono">${buoy.waterF ?? "–"}°F</span> · ` : ""}sunset <span class="mono">${fmtTime(snap.sun.sunset)}</span></span>
    </div>`;
}

export interface FilterState { region: string; board: string; sort: string }
const pill = (group: string, v: string, label: string, cur: string, count?: number) =>
  `<button class="fpill${cur === v ? " on" : ""}" data-action="${group}" data-v="${v}" aria-pressed="${cur === v}">${label}${count != null ? ` <span class="cnt mono">${count}</span>` : ""}</button>`;

/** Does a spot belong to the current region filter? ("all" | "fav" | "z:<zone>" | region id) */
export function inRegion(s: SpotSnapshot, region: string, favs: Set<string>): boolean {
  if (region === "all") return true;
  if (region === "fav") return favs.has(s.id);
  if (region.startsWith("z:")) return !!ZONES.find((z) => z.id === region.slice(2))?.regions.includes(s.region);
  return s.region === region;
}

export interface FilterUI { region: string; board: string; sort: string; view: "list" | "map"; hasLoc: boolean }
export function filterBar(st: FilterUI, snap: Snapshot, favs: Set<string>): string {
  const count = (r: string) => snap.spots.filter((s) => inRegion(s, r, favs)).length;
  const isRegion = REGIONS.some((r) => r.id === st.region);
  return `<div class="fgroup zones" role="group" aria-label="Area">${pill("region", "all", "All", st.region, count("all"))}${pill("region", "fav", "★ Mine", st.region, count("fav"))}${ZONES.map((z) => pill("region", "z:" + z.id, z.label, st.region, count("z:" + z.id))).join("")}</div>
    <div class="frow">
      <label class="rselect${isRegion ? " on" : ""}"><span class="sr-only">Region</span>
        <select id="region-select" aria-label="Region">
          <option value="" ${isRegion ? "" : "selected"}>All regions…</option>
          ${REGIONS.map((r) => `<option value="${r.id}" ${st.region === r.id ? "selected" : ""}>${esc(r.label)} (${count(r.id)})</option>`).join("")}
        </select>
      </label>
      <div class="fgroup seg" role="group" aria-label="View">${pill("view", "list", "☰ List", st.view)}${pill("view", "map", "🗺 Map", st.view)}</div>
    </div>
    <div class="frow">
      <div class="fgroup" role="group" aria-label="Board">${pill("board", "all", "All boards", st.board)}${pill("board", "thruster", "🏄 Thruster", st.board)}${pill("board", "groveler", "🐟 Groveler", st.board)}</div>
      <div class="fgroup" role="group" aria-label="Sort by"><span class="flabel">Sort</span>${pill("sort", "best", "Best now", st.sort)}${pill("sort", "biggest", "Biggest", st.sort)}${pill("sort", "wind", "Cleanest", st.sort)}${pill("sort", "near", st.hasLoc ? "📍 Nearest" : "📍 Near me", st.sort)}</div>
    </div>`;
}

/** Side-by-side comparison of two (or one, waiting for a second) spots. */
export function compareStrip(spots: SpotSnapshot[]): string {
  if (!spots.length) return "";
  const rows: [string, (s: SpotSnapshot) => string][] = [
    ["Verdict", (s) => badge(s.verdict.level, s.verdict.label)],
    ["Surf", (s) => (s.now ? `<b class="mono">${s.now.surfLo}–${s.now.surfHi} ft</b>` : "–")],
    ["Score", (s) => (s.now ? scorePill(s.now.score) : "–")],
    ["Primary swell", (s) => (s.now ? `<span class="mono">${s.now.swellFt ?? "–"} ft @ ${s.now.swellPeriod ?? "–"}s ${compass(s.now.swellDir)}</span>` : "–")],
    ["Secondary swell", (s) => (s.now?.swell2Ft != null && s.now.swell2Ft >= 0.4 ? `<span class="mono">${s.now.swell2Ft} ft @ ${s.now.swell2Period ?? "–"}s ${compass(s.now.swell2Dir)}</span>` : `<span class="muted">none</span>`)],
    ["Wind", (s) => windPill(s.now)],
    ["Tide", (s) => (s.now?.tideFt != null ? `<span class="mono">${s.now.tideFt.toFixed(1)} ft</span> ${s.tideRising == null ? "" : s.tideRising ? "↑" : "↓"}` : "–")],
    ["Best window left", (s) => (s.rest ? `<span class="mono">${fmtRange(s.rest.start, s.rest.end)}</span> · ${s.rest.score.toFixed(1)}` : `<span class="muted">done for today</span>`)],
    ["Board", (s) => boardBadge(s.board.pick)],
  ];
  const head = spots.map((s) => `<th scope="col"><button class="link-btn strong" data-action="select" data-id="${s.id}">${esc(s.shortName)}</button><span class="muted small"> ${esc(s.area)}</span> <button class="icon-btn sm" data-action="compare-remove" data-id="${s.id}" aria-label="Remove ${esc(s.shortName)} from compare">✕</button></th>`).join("");
  const winner = spots.length === 2 && spots[0].now && spots[1].now ? (spots[0].now.score >= spots[1].now.score ? spots[0] : spots[1]) : null;
  return `<div class="panel compare" role="region" aria-label="Compare spots">
    <div class="panel-head"><h3>⇄ Compare</h3><button class="icon-btn sm" data-action="compare-clear" aria-label="Close compare">✕</button></div>
    ${spots.length < 2 ? `<p class="muted small">Pick a second spot and press <b>⇄ Compare</b> in its detail header (or tap a map pin, then Compare).</p>` : ""}
    <div class="cmp-scroll"><table class="cmp"><thead><tr><th></th>${head}</tr></thead><tbody>
      ${rows.map(([label, fn]) => `<tr><th scope="row">${label}</th>${spots.map((s) => `<td>${fn(s)}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>
    ${winner ? `<p class="cmp-win">🏆 <b>${esc(winner.shortName)}</b> looks better right now (${winner.now!.score.toFixed(1)}/10).</p>` : ""}
  </div>`;
}

export function miniBar(s: SpotSnapshot, dayStart: number, now: number): string {
  const day = s.strip.map(([score, light]) => ({ score, daylight: light === 1 }));
  const nowPct = ((now - dayStart) / (24 * HOUR)) * 100;
  const wins = s.windows.map((w) => `<span class="mw" style="left:${((w.start - dayStart) / (24 * HOUR)) * 100}%;width:${((w.end - w.start) / (24 * HOUR)) * 100}%"></span>`).join("");
  return `<div class="minibar" aria-hidden="true">${day.map((h) => `<span style="background:${scoreColor(h.score, h.daylight)}"></span>`).join("")}${wins}<i style="left:${nowPct}%"></i></div>`;
}

export function spotCard(s: SpotSnapshot, selected: boolean, fav: boolean, dayStart: number, now: number, distKm: number | null = null): string {
  const n = s.now;
  const label = `${s.name}, ${s.area}. ${s.verdict.label}${n ? `, ${n.surfLo} to ${n.surfHi} feet, score ${n.score.toFixed(1)}, ${BOARD[s.board.pick].label}` : ""}`;
  return `<article class="spot${selected ? " is-selected" : ""}" data-id="${s.id}">
    <button class="spot-hit" data-action="select" data-id="${s.id}" aria-pressed="${selected}" aria-label="${esc(label)}"></button>
    <div class="spot-top">
      <div class="spot-name"><h3>${esc(s.shortName)}</h3><span class="muted small">${esc(s.area)}${distKm != null ? ` · <span class="dist mono">📍 ${fmtDist(distKm)}</span>` : ""}</span></div>
      <div class="spot-badges">${badge(s.verdict.level, s.verdict.label)}${n ? scorePill(n.score) : ""}${starButton(s.id, s.shortName, fav)}</div>
    </div>
    <div class="spot-mid">
      <div class="surf"><b class="mono">${n ? rangeNum(n.surfLo, n.surfHi) : "–"}</b><span>${lenUnit()}</span></div>
      <div class="spot-meta">
        <span class="swell mono">${n ? `${n.swellFt ?? "–"} ft @ ${n.swellPeriod ?? "–"}s ${compass(n.swellDir)}` : "no swell data"}</span>
        ${windPill(n)}
      </div>
    </div>
    <div class="spot-bot">${boardBadge(s.board.pick)}${miniBar(s, dayStart, now)}</div>
  </article>`;
}
