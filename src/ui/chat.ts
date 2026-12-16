import type { Snapshot, SpotSnapshot } from "../../api/_lib/types";
import { parseCommand } from "../lib/command";
import { esc, fmtDeg, fmtRange, shortTime } from "../lib/format";
import { badge, bestNow, BOARD, windPill } from "./cards";

export const QUICK_PROMPTS = ["surf check", "surf check wedge", "best right now", "groveler spots"];

function spotRow(s: SpotSnapshot): string {
  const n = s.now;
  if (!n) return `<li class="cr"><b>${esc(s.name)}</b> – no data</li>`;
  const next = s.nextTides[0];
  const win = s.windows.find((w) => !w.past);
  return `<li class="cr">
    <div class="cr-top">${badge(s.verdict.level, s.verdict.label)}<button class="link-btn strong" data-action="select" data-id="${s.id}">${esc(s.name)}</button><span class="cr-surf">${n.surfLo}–${n.surfHi} ft</span><span class="muted small">${BOARD[s.board.pick].icon} ${BOARD[s.board.pick].label}</span></div>
    <div class="cr-meta small">${n.swellFt ?? "–"} ft @ ${n.swellPeriod ?? "–"}s ${fmtDeg(n.swellDir)} · ${windPill(n)} · tide ${n.tideFt?.toFixed(1) ?? "–"} ft ${s.tideRising ? "↑" : "↓"}${next ? ` (${next.type === "H" ? "high" : "low"} ${next.ft.toFixed(1)}' ${shortTime(next.t)})` : ""} · water ${n.seaF ?? "–"}°${win ? ` · best ${fmtRange(win.start, win.end)}` : ""}</div>
  </li>`;
}

/** Bot reply for a chat command. selectId = spot the UI should focus. */
export function answer(input: string, snap: Snapshot | null): { title: string; html: string; selectId?: string } {
  if (!snap) return { title: "One sec", html: "Still loading the latest conditions – try again in a moment." };
  const cmd = parseCommand(input, snap.spots);
  const stamp = `<p class="muted small">Data as of ${shortTime(snap.generatedAt)} PT · click a spot name to open it.</p>`;
  switch (cmd.kind) {
    case "all": {
      const lg = snap.lifeguard?.hazard ? `<p class="small">🛟 Newport lifeguards: <b>${esc(snap.lifeguard.hazard)}</b></p>` : "";
      return { title: "Surf check · all spots", html: `${lg}<ul class="cr-list">${snap.spots.map(spotRow).join("")}</ul>${stamp}` };
    }
    case "best": {
      const b = bestNow(snap);
      if (!b) return { title: "Best right now", html: "No live data right now." };
      return { title: `Best right now: ${b.shortName}`, html: `<ul class="cr-list">${spotRow(b)}</ul><p class="small">${esc(b.verdict.reasons.slice(0, 3).join(" "))}</p>${stamp}`, selectId: b.id };
    }
    case "board": {
      const list = snap.spots.filter((s) => s.board.pick === cmd.board);
      const label = BOARD[cmd.board].label;
      return {
        title: `${BOARD[cmd.board].icon} ${label} spots right now`,
        html: list.length ? `<ul class="cr-list">${list.map(spotRow).join("")}</ul>${stamp}` : `<p>No spots call for the ${esc(label)} right now.</p>${stamp}`,
      };
    }
    case "spot": {
      const s = snap.spots.find((x) => x.id === cmd.spotId)!;
      return { title: `Surf check · ${s.name}`, html: `<ul class="cr-list">${spotRow(s)}</ul><p class="small">${esc(s.verdict.reasons.slice(0, 3).join(" "))}</p>${stamp}`, selectId: s.id };
    }
    case "unknown-spot":
      return { title: "Hmm, unknown spot", html: `I don't know "${esc(cmd.query)}". Try ${snap.spots.map((s) => `<button class="chip" data-action="ask" data-q="surf check ${esc(s.shortName.toLowerCase())}">surf check ${esc(s.shortName.toLowerCase())}</button>`).join(" ")}` };
    default:
      return { title: "How to use", html: `Type <code>surf check</code> for every spot, <code>surf check wedge</code> for one spot, <code>best right now</code>, or <code>groveler spots</code>.` };
  }
}
