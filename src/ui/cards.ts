// Overview pieces: top-bar lifeguard pill, highlight tiles, filter bar and compact spot cards.
import type { BoardPick, HourPoint, LifeguardReport, Snapshot, SpotSnapshot, SurfWindow, VerdictLevel } from "../../api/_lib/types";
import { compass, esc, fmtDeg, fmtRange, fmtTime, HOUR, scoreColor, windClass } from "../lib/format";
import { pickWindows } from "../../api/_lib/scoring";

export const BOARD: Record<BoardPick, { icon: string; label: string }> = {
  thruster: { icon: "🏄", label: "Thruster" },
  groveler: { icon: "🐟", label: "6'2\" Groveler" },
};

export const badge = (level: VerdictLevel, label: string) => `<span class="badge v-${level}">${esc(label)}</span>`;
export const scorePill = (score: number) => `<span class="score" style="--c:${scoreColor(score)}" title="Surf score out of 10">${score.toFixed(1)}</span>`;
export const boardBadge = (pick: BoardPick) => `<span class="board-badge b-${pick}">${BOARD[pick].icon} ${BOARD[pick].label}</span>`;

export function windPill(h: HourPoint | null): string {
  if (!h || h.windMph == null) return `<span class="wind-pill w-none">wind n/a</span>`;
  const rot = h.windDir == null ? 0 : (h.windDir + 180) % 360;
  return `<span class="wind-pill w-${windClass(h)}"><svg viewBox="0 0 24 24" width="13" height="13" style="transform:rotate(${rot}deg)"><path d="M12 2l6 12h-4v8h-4v-8H6z" fill="currentColor"/></svg>${h.windMph} mph ${compass(h.windDir)} · ${esc(h.windDetail ?? "")}</span>`;
}

export function lifeguardPill(lg: LifeguardReport | null, open: boolean): string {
  if (!lg) return "";
  const hz = (lg.hazard ?? "").toLowerCase();
  const cls = hz.includes("extreme") ? "stay" : hz.includes("high") ? "caution" : hz ? "go" : "none";
  return `<button class="lg-pill lg-${cls}" data-action="lg-toggle" aria-expanded="${open}" aria-controls="lgpanel">🛟 <span class="hide-sm">Newport lifeguards:</span> <b>${esc(lg.hazard ?? "No level posted")}</b> <span class="chev">${open ? "▴" : "▾"}</span></button>`;
}

export function lifeguardPanel(lg: LifeguardReport | null): string {
  if (!lg) return "";
  const flags = lg.flaggedTowers.map((t) => {
    const bits = [t.override, t.isClosed ? "closed" : "", t.stingrays ? `${t.stingrays} stingray` : "", t.jellyfish ? `${t.jellyfish} jellyfish` : "", t.rescues ? `${t.rescues} rescues` : ""].filter(Boolean);
    return `<li><b>${esc(t.name)}</b> · ${esc(bits.join(", "))}</li>`;
  }).join("");
  return `<div class="lg-grid">
    <div><h4>Hazard level</h4><p class="lg-level">${esc(lg.hazard ?? "No level posted")}</p>
      ${lg.phone ? `<p>Recorded surf report: <a href="tel:${lg.phone.replace(/[^\d]/g, "")}">${esc(lg.phone)}</a></p>` : ""}
      <p class="muted small">Fetched ${fmtTime(lg.fetchedAt)} PT</p></div>
    <div><h4>Tower flags</h4>${flags ? `<ul>${flags}</ul>` : `<p class="muted">No towers flagged.</p>`}</div>
    <div><h4>Bulletins & notes</h4><ul>${lg.bulletins.map((b) => `<li><b>${esc(b.title)}</b> ${esc(b.message)}</li>`).join("")}${lg.notes.slice(0, 3).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
      <p class="muted small"><a href="${lg.sourceUrls[0]}" target="_blank" rel="noopener">City surf report</a> · <a href="${lg.sourceUrls[1]}" target="_blank" rel="noopener">Safe Beach Day</a></p></div>
  </div>`;
}

export function bestNow(snap: Snapshot): SpotSnapshot | null {
  return [...snap.spots].filter((s) => s.now).sort((a, b) => b.now!.score - a.now!.score)[0] ?? null;
}

/** Best 2-hour daylight block that hasn't ended yet today (falls back to 1 hour late in the day). */
export function remainingWindow(s: SpotSnapshot, now: number): SurfWindow | null {
  const dayStart = s.hours[0]?.t ?? now;
  const nowHour = now - ((now - dayStart) % HOUR);
  const left = s.hours.filter((h) => h.t >= nowHour && h.t < dayStart + 24 * HOUR && h.daylight);
  const w = pickWindows(left, now, 1)[0];
  if (w) return w;
  const h = left.sort((a, b) => b.score - a.score)[0];
  return h ? { start: h.t, end: h.t + HOUR, score: h.score, surf: `${h.surfLo}–${h.surfHi} ft`, wind: `${h.windMph ?? "–"} mph ${compass(h.windDir)}`, past: false } : null;
}

export function nextBestWindow(snap: Snapshot): { s: SpotSnapshot; w: SurfWindow } | null {
  const all = snap.spots.map((s) => ({ s, w: remainingWindow(s, snap.generatedAt) })).filter((x): x is { s: SpotSnapshot; w: SurfWindow } => !!x.w);
  return all.sort((a, b) => b.w.score - a.w.score || a.w.start - b.w.start)[0] ?? null;
}

export function highlights(snap: Snapshot): string {
  const b = bestNow(snap), nw = nextBestWindow(snap), buoy = snap.buoy;
  return `
    <button class="hl" ${b ? `data-action="select" data-id="${b.id}"` : "disabled"}>
      <span class="hl-k">Best right now</span>
      <span class="hl-v">${b ? esc(b.shortName) : "–"}</span>
      <span class="hl-s">${b ? `${b.now!.surfLo}–${b.now!.surfHi} ft · ${b.verdict.label} · ${BOARD[b.board.pick].label}` : ""}</span>
    </button>
    <button class="hl" ${nw ? `data-action="window" data-id="${nw.s.id}" data-t="${nw.w.start}"` : "disabled"}>
      <span class="hl-k">Next best window</span>
      <span class="hl-v">${nw ? `${esc(nw.s.shortName)} · ${fmtRange(nw.w.start, nw.w.end)}` : "Done for today"}</span>
      <span class="hl-s">${nw ? `${nw.w.score}/10 · ${esc(nw.w.surf)} · ${esc(nw.w.wind)}` : "Sun's down – check the 7-day forecast"}</span>
    </button>
    <div class="hl static">
      <span class="hl-k">Buoy ${buoy?.id ?? ""} · Sun</span>
      <span class="hl-v">${buoy?.waveFt ?? "–"} ft @ ${buoy?.periodS ?? "–"}s</span>
      <span class="hl-s">${buoy ? `${fmtDeg(buoy.dir)} · water ${buoy.waterF ?? "–"}°F · ` : ""}sunset ${fmtTime(snap.sun.sunset)}</span>
    </div>`;
}

export interface FilterState { area: string; board: string; sort: string }
const pill = (group: string, v: string, label: string, cur: string) => `<button class="fpill${cur === v ? " on" : ""}" data-action="${group}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;

export function filterBar(st: FilterState, shown: number, total: number): string {
  return `<div class="fgroup" role="group" aria-label="Area">${pill("area", "all", "All", st.area)}${pill("area", "Newport Beach", "Newport", st.area)}${pill("area", "Huntington Beach", "Huntington", st.area)}</div>
    <div class="fgroup" role="group" aria-label="Board">${pill("board", "all", "All boards", st.board)}${pill("board", "thruster", "🏄 Thruster", st.board)}${pill("board", "groveler", "🐟 6'2\" Groveler", st.board)}</div>
    <div class="fgroup" role="group" aria-label="Sort"><span class="flabel">Sort</span>${pill("sort", "best", "Best now", st.sort)}${pill("sort", "biggest", "Biggest", st.sort)}${pill("sort", "wind", "Cleanest wind", st.sort)}</div>
    <span class="fcount muted small">${shown} of ${total} spots</span>`;
}

export function miniBar(s: SpotSnapshot, dayStart: number, now: number): string {
  const day = s.hours.filter((h) => h.t >= dayStart && h.t < dayStart + 24 * HOUR);
  const nowPct = ((now - dayStart) / (24 * HOUR)) * 100;
  const wins = s.windows.map((w) => `<span class="mw" style="left:${((w.start - dayStart) / (24 * HOUR)) * 100}%;width:${((w.end - w.start) / (24 * HOUR)) * 100}%"></span>`).join("");
  return `<div class="minibar" aria-hidden="true">${day.map((h) => `<span style="background:${scoreColor(h.score, h.daylight)}"></span>`).join("")}${wins}<i style="left:${nowPct}%"></i></div>`;
}

export function spotCard(s: SpotSnapshot, selected: boolean, dayStart: number, now: number): string {
  const n = s.now;
  return `<article class="spot${selected ? " is-selected" : ""}" data-action="select" data-id="${s.id}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${esc(s.name)}: ${esc(s.verdict.label)}">
    <div class="spot-top">
      <div class="spot-name"><h3>${esc(s.shortName)}</h3><span class="muted small">${esc(s.area.replace(" Beach", ""))}</span></div>
      <div class="spot-badges">${badge(s.verdict.level, s.verdict.label)}${n ? scorePill(n.score) : ""}</div>
    </div>
    <div class="spot-mid">
      <div class="surf"><b>${n ? `${n.surfLo}–${n.surfHi}` : "–"}</b><span>ft</span></div>
      <div class="spot-meta">
        <span class="swell">${n ? `${n.swellFt ?? "–"} ft @ ${n.swellPeriod ?? "–"}s ${compass(n.swellDir)}` : "no swell data"}</span>
        ${windPill(n)}
      </div>
    </div>
    <div class="spot-bot">${boardBadge(s.board.pick)}${miniBar(s, dayStart, now)}</div>
  </article>`;
}
