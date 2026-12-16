import "./styles.css";
import type { Snapshot } from "../api/_lib/types";
import { fetchSnapshot } from "./lib/api";
import { esc, fmtTime } from "./lib/format";
import { lifeguardBanner, spotCard, summaryStrip } from "./ui/cards";
import { answer } from "./ui/chat";

const REFRESH_MS = 15 * 60_000;
let snap: Snapshot | null = null;
let lastFetch = 0;
let error: string | null = null;

const app = document.getElementById("app")!;
app.innerHTML = `
  <header class="top">
    <div class="brand"><span class="logo">🌊</span><div><h1>Surf Check</h1><div class="small muted" id="updated">Loading live conditions…</div></div></div>
    <button id="refresh" class="btn" aria-label="Refresh">↻</button>
  </header>
  <form id="chat" class="chat" autocomplete="off">
    <input id="q" type="text" placeholder='Type "surf check" or "surf check wedge"' aria-label="Surf check command" />
    <button class="btn send" type="submit">Check</button>
  </form>
  <div id="thread" class="thread"></div>
  <div id="lifeguard"></div>
  <div id="summary"></div>
  <main id="cards" class="cards"><div class="loading">Pulling swell, wind and tides…</div></main>
  <footer class="foot small muted" id="foot"></footer>`;

const $ = (id: string) => document.getElementById(id)!;

function render() {
  if (!snap) { if (error) $("cards").innerHTML = `<div class="loading">Couldn't load conditions (${esc(error)}). Retrying…</div>`; return; }
  $("updated").textContent = `Live · updated ${fmtTime(snap.generatedAt)} PT · auto-refresh 15 min${error ? " · last refresh failed" : ""}`;
  $("lifeguard").innerHTML = lifeguardBanner(snap.lifeguard);
  $("summary").innerHTML = summaryStrip(snap);
  const open = new Set([...document.querySelectorAll<HTMLDetailsElement>("details[open]")].map((d) => d.closest("[id]")?.id + "|" + d.className));
  $("cards").innerHTML = snap.spots.map((s) => spotCard(s, snap!)).join("");
  document.querySelectorAll<HTMLDetailsElement>("details").forEach((d) => { if (open.has(d.closest("[id]")?.id + "|" + d.className)) d.open = true; });
  $("foot").innerHTML = `Data: ${snap.sources.map((s) => `<span class="src ${s.ok ? "ok" : "bad"}" title="${esc(s.detail)}">${s.ok ? "●" : "○"} ${esc(s.name)}</span>`).join(" ")}
    <br/>Surf heights are estimates from model swell, period and spot exposure. Always check with lifeguards. Not affiliated with Surfline or the City of Newport Beach.`;
}

async function load(fresh = false) {
  try {
    snap = await fetchSnapshot(fresh);
    lastFetch = Date.now();
    error = null;
  } catch (e) {
    error = (e as Error).message;
  }
  render();
}

function say(html: string, who: "me" | "bot") {
  const div = document.createElement("div");
  div.className = `msg ${who}`;
  div.innerHTML = html;
  const thread = $("thread");
  thread.appendChild(div);
  while (thread.children.length > 6) thread.removeChild(thread.firstChild!);
  div.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

$("chat").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("q") as HTMLInputElement;
  const text = input.value.trim();
  if (!text) return;
  say(esc(text), "me");
  input.value = "";
  if (Date.now() - lastFetch > REFRESH_MS) await load();
  say(answer(text, snap), "bot");
});
$("refresh").addEventListener("click", () => load(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastFetch > REFRESH_MS) load(); });
setInterval(() => load(), REFRESH_MS);
load();
