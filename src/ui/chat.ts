import type { Snapshot, SpotSnapshot } from "../../api/_lib/types";
import { parseCommand } from "../lib/command";
import { esc, fmtDeg, fmtRange, shortTime } from "../lib/format";
import { badge, bestNow, BOARD, windPill } from "./cards";
import { explainSummary } from "../lib/explain";

export const QUICK_PROMPTS = ["surf report", "surf report wedge", "surf check lowers", "best right now", "surf report norcal", "surf check baja", "groveler spots"];

function spotRow(s: SpotSnapshot): string {
  const n = s.now;
  if (!n) return `<li class="cr"><b>${esc(s.name)}</b> – no data</li>`;
  const next = s.nextTides[0];
  const win = s.windows.find((w) => !w.past);
  return `<li class="cr">
    <div class="cr-top">${badge(s.verdict.level, s.verdict.label)}<button class="link-btn strong" data-action="select" data-id="${s.id}">${esc(s.name)}</button><span class="cr-surf mono">${n.surfLo}–${n.surfHi} ft</span><span class="muted small">${BOARD[s.board.pick].icon} ${BOARD[s.board.pick].label}</span></div>
    <div class="cr-meta small"><span class="mono">${n.swellFt ?? "–"} ft @ ${n.swellPeriod ?? "–"}s</span> ${fmtDeg(n.swellDir)} · ${windPill(n)} · tide <span class="mono">${n.tideFt?.toFixed(1) ?? "–"} ft</span> ${s.tideRising ? "↑" : "↓"}${next ? ` (${next.type === "H" ? "high" : "low"} ${next.ft.toFixed(1)}' ${shortTime(next.t)})` : ""} · water ${n.seaF ?? "–"}°${win ? ` · best ${fmtRange(win.start, win.end)}` : ""}</div>
  </li>`;
}

const byScore = (a: SpotSnapshot, b: SpotSnapshot) => (b.now?.score ?? 0) - (a.now?.score ?? 0);

/** Bot reply for a chat command. selectId = spot the UI should focus. */
export function answer(input: string, snap: Snapshot | null, favs: Set<string> = new Set()): { title: string; html: string; selectId?: string } {
  if (!snap) return { title: "One sec", html: "Still loading the latest conditions – try again in a moment." };
  const cmd = parseCommand(input, snap.spots);
  const stamp = `<p class="muted small">Data as of ${shortTime(snap.generatedAt)} PT · click a spot name to open it.</p>`;
  const list = (spots: SpotSnapshot[]) => `<ul class="cr-list">${spots.map(spotRow).join("")}</ul>`;
  switch (cmd.kind) {
    case "mine": {
      const mine = snap.spots.filter((s) => favs.has(s.id));
      if (!mine.length) return { title: "No favorites yet", html: `Star spots with ☆ to build your list, or try <code>surf report all</code>.` };
      const lg = snap.lifeguard?.hazard && mine.some((s) => s.region === "newport") ? `<p class="small">🛟 Newport lifeguards: <b>${esc(snap.lifeguard.hazard)}</b></p>` : "";
      return { title: `Surf report · ★ my ${mine.length} spots`, html: `${lg}${list(mine)}<p class="small muted">Try <code>surf report all</code> for all ${snap.spots.length} spots.</p>${stamp}` };
    }
    case "all":
      return { title: `Surf report · all ${snap.spots.length} spots (best first)`, html: `${list([...snap.spots].sort(byScore))}${stamp}` };
    case "group": {
      const g = snap.spots.filter((s) => cmd.ids.includes(s.id)).sort(byScore);
      return { title: `Surf report · ${cmd.label}`, html: `${list(g)}${stamp}`, selectId: g[0]?.id };
    }
    case "best": {
      const b = bestNow(snap);
      if (!b) return { title: "Best right now", html: "No live data right now." };
      const bf = bestNow(snap, favs);
      return { title: `Best right now: ${b.shortName}`, html: `${list([b])}<p class="small">${esc(b.verdict.reasons.slice(0, 3).join(" "))}</p>${bf && bf.id !== b.id ? `<p class="small">★ Best of your spots: <button class="link-btn strong" data-action="select" data-id="${bf.id}">${esc(bf.name)}</button> (${bf.now!.score.toFixed(1)}/10)</p>` : ""}${stamp}`, selectId: b.id };
    }
    case "board": {
      const g = snap.spots.filter((s) => s.board.pick === cmd.board).sort(byScore);
      const label = BOARD[cmd.board].label;
      return {
        title: `${BOARD[cmd.board].icon} ${label} spots right now (${g.length})`,
        html: g.length ? `${list(g)}${stamp}` : `<p>No spots call for the ${esc(label)} right now.</p>${stamp}`,
      };
    }
    case "spot": {
      const s = snap.spots.find((x) => x.id === cmd.spotId)!;
      return { title: `Surf report · ${s.name}`, html: `${list([s])}<p class="small">${esc(s.verdict.reasons.slice(0, 3).join(" "))}</p>${explainSummary(s)}${stamp}`, selectId: s.id };
    }
    case "unknown-spot":
      return { title: "Hmm, unknown spot", html: `I don't know "${esc(cmd.query)}". Try ${["wedge", "lowers", "blackies", "salt creek", "malibu", "swamis"].map((q) => `<button class="chip" data-action="ask" data-q="surf report ${q}">surf report ${q}</button>`).join(" ")}` };
    default:
      return { title: "How to use", html: `Type <code>surf report</code> (or <code>surf check</code>) for your starred spots, <code>surf check all</code>, <code>surf check lowers</code>, <code>surf check laguna</code>, <code>surf check south oc</code>, <code>best right now</code>, or <code>groveler spots</code>.` };
  }
}
