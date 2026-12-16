import type { Snapshot, SpotSnapshot } from "../../api/_lib/types";
import { parseCommand } from "../lib/command";
import { esc, fmtDeg, fmtRange, fmtTime } from "../lib/format";

function spotLine(s: SpotSnapshot): string {
  const n = s.now;
  if (!n) return `<li><span class="pill v-stay">No data</span> <b>${esc(s.name)}</b></li>`;
  const next = s.nextTides[0];
  const win = s.windows.find((w) => !w.past);
  return `<li class="chat-spot">
    <div><span class="pill v-${s.verdict.level}">${esc(s.verdict.label)}</span> <b>${esc(s.name)}</b> · ${n.surfLo}–${n.surfHi} ft · ${esc(s.board.label)}</div>
    <div class="small">Swell ${n.swellFt ?? "–"} ft @ ${n.swellPeriod ?? "–"}s ${fmtDeg(n.swellDir)} · Wind ${n.windMph ?? "–"} mph ${fmtDeg(n.windDir)} <span class="wtxt wind-${(n.windMph ?? 9) < 5 ? "glassy" : n.windCat ?? ""}">${esc(n.windDetail ?? "")}</span>
    · Tide ${n.tideFt?.toFixed(1) ?? "–"} ft ${s.tideRising ? "↑" : "↓"}${next ? ` (${next.type === "H" ? "high" : "low"} ${next.ft.toFixed(1)}' ${fmtTime(next.t)})` : ""} · Water ${n.seaF ?? "–"}° / Air ${n.airF ?? "–"}°</div>
    <div class="small muted">${esc(s.verdict.reasons.slice(0, 2).join(" "))}${win ? ` Best window: ${fmtRange(win.start, win.end)} (${win.score}/10).` : ""}</div>
  </li>`;
}

/** Returns HTML for the bot's reply to a chat command. */
export function answer(input: string, snap: Snapshot | null): string {
  if (!snap) return "Still loading the latest conditions – try again in a second.";
  const cmd = parseCommand(input, snap.spots);
  const stamp = `<div class="small muted">Data as of ${fmtTime(snap.generatedAt)} PT</div>`;
  switch (cmd.kind) {
    case "all": {
      const lg = snap.lifeguard?.hazard ? `<div class="small">🛟 Newport lifeguards: <b>${esc(snap.lifeguard.hazard)}</b></div>` : "";
      return `<b>Surf check – all spots</b>${lg}<ul class="chat-list">${snap.spots.map(spotLine).join("")}</ul>${stamp}`;
    }
    case "spot": {
      const s = snap.spots.find((x) => x.id === cmd.spotId)!;
      return `<ul class="chat-list">${spotLine(s)}</ul><a href="#spot-${s.id}" class="small">Jump to ${esc(s.shortName)} card ↓</a>${stamp}`;
    }
    case "unknown-spot":
      return `I don't know a spot called "${esc(cmd.query)}". Try: ${snap.spots.map((s) => `<code>surf check ${esc(s.shortName.toLowerCase())}</code>`).join(", ")}.`;
    default:
      return `Type <code>surf check</code> for every spot, or <code>surf check wedge</code>, <code>surf check 18th</code>, <code>surf check hb pier</code>…`;
  }
}
