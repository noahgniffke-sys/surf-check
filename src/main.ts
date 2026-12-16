import "./styles.css";
import type { Snapshot, SpotSnapshot } from "../api/_lib/types";
import { fetchSnapshot } from "./lib/api";
import { esc, HOUR, shortTime } from "./lib/format";
import { bestNow, filterBar, highlights, lifeguardPanel, lifeguardPill, spotCard } from "./ui/cards";
import { answer, QUICK_PROMPTS } from "./ui/chat";
import { bindChartTooltips } from "./ui/charts";
import { detailPanel, readout, scrubber, type Tab } from "./ui/detail";

const REFRESH_MS = 15 * 60_000;
const WIDE = window.matchMedia("(min-width: 1100px)");

const state = {
  snap: null as Snapshot | null,
  lastFetch: 0,
  error: null as string | null,
  loading: false,
  selected: decodeURIComponent(location.hash.slice(1)) || null as string | null,
  area: "all", board: "all", sort: "best",
  tab: "overview" as Tab,
  scrub: null as number | null,   // pinned hour (null = now)
  preview: null as number | null, // hovered hour
  openDay: null as string | null,
  lgOpen: false,
  reply: null as { title: string; html: string } | null,
};

const app = document.getElementById("app")!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand"><span class="logo" aria-hidden="true">🌊</span><div><h1>Surf Check</h1><p class="status" id="status">Loading live conditions…</p></div></div>
    <div class="top-actions"><span id="lgpill"></span><button class="icon-btn" data-action="refresh" aria-label="Refresh now" title="Refresh now">↻</button></div>
  </header>
  <section id="lgpanel" class="lgpanel" hidden></section>
  <section class="chatbar" aria-label="Surf check chat">
    <form id="chat" autocomplete="off">
      <span class="chat-icon" aria-hidden="true">💬</span>
      <input id="q" type="text" placeholder='Ask: "surf check", "surf check wedge", "best right now"…' aria-label="Surf check command" />
      <button class="btn-primary" type="submit">Check</button>
    </form>
    <div class="chips">${QUICK_PROMPTS.map((q) => `<button class="chip" data-action="ask" data-q="${q}">${q}</button>`).join("")}</div>
    <div id="reply"></div>
  </section>
  <section class="highlights" id="highlights"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></section>
  <div class="layout">
    <section class="list" aria-label="Spots">
      <div class="filters" id="filters"></div>
      <div class="cards" id="cards"><div class="skeleton tall"></div><div class="skeleton tall"></div></div>
    </section>
    <aside class="detail" id="detail" aria-label="Spot detail"></aside>
  </div>
  <footer class="foot" id="foot"></footer>`;

const $ = (id: string) => document.getElementById(id)!;
const dayStart = () => state.snap?.spots[0]?.hours[0]?.t ?? Date.now();
const current = (): SpotSnapshot | null => state.snap?.spots.find((s) => s.id === state.selected) ?? null;

function visibleSpots(): SpotSnapshot[] {
  if (!state.snap) return [];
  let list = state.snap.spots.filter((s) => (state.area === "all" || s.area === state.area) && (state.board === "all" || s.board.pick === state.board));
  const windRank = (s: SpotSnapshot) => {
    const n = s.now; if (!n || n.windMph == null) return 99;
    const cat = n.windMph < 5 || n.windCat === "offshore" ? 0 : n.windCat === "cross-shore" ? 1 : 2;
    return cat * 50 + n.windMph;
  };
  list = [...list].sort((a, b) =>
    state.sort === "biggest" ? (b.now?.surfFt ?? 0) - (a.now?.surfFt ?? 0)
    : state.sort === "wind" ? windRank(a) - windRank(b)
    : (b.now?.score ?? 0) - (a.now?.score ?? 0));
  return list;
}

function renderStatus() {
  const s = state.snap;
  $("status").innerHTML = s
    ? `<span class="live-dot${state.error ? " bad" : ""}"></span>${state.loading ? "Refreshing…" : `Updated ${shortTime(s.generatedAt)} PT`}<span class="hide-sm"> · auto every 15 min</span>${state.error ? " · last refresh failed" : ""}`
    : state.error ? `Couldn't load conditions (${esc(state.error)}). Retrying…` : "Loading live conditions…";
}

function renderLifeguard() {
  const lg = state.snap?.lifeguard ?? null;
  $("lgpill").innerHTML = lifeguardPill(lg, state.lgOpen);
  const panel = $("lgpanel");
  panel.hidden = !state.lgOpen;
  panel.innerHTML = state.lgOpen ? lifeguardPanel(lg) : "";
}

function renderReply() {
  $("reply").innerHTML = state.reply
    ? `<div class="reply-card"><div class="reply-head"><b>${esc(state.reply.title)}</b><button class="icon-btn sm" data-action="dismiss" aria-label="Dismiss">✕</button></div>${state.reply.html}</div>`
    : "";
}

function renderList() {
  const snap = state.snap; if (!snap) return;
  const detail = $("detail");
  if (detail.parentElement?.id === "cards") document.querySelector(".layout")!.appendChild(detail);
  const list = visibleSpots();
  $("filters").innerHTML = filterBar(state, list.length, snap.spots.length);
  $("cards").innerHTML = list.length
    ? list.map((s) => spotCard(s, s.id === state.selected, dayStart(), snap.generatedAt)).join("")
    : `<div class="empty">No spots match these filters. <button class="link-btn" data-action="reset-filters">Reset filters</button></div>`;
  placeDetail();
}

function renderDetail() {
  const s = current(); if (!s || !state.snap) { $("detail").innerHTML = ""; return; }
  $("detail").innerHTML = detailPanel(s, state.snap, dayStart(), state);
  placeDetail();
}

/** Desktop: detail sits beside the list. Mobile: it opens inline right under the selected card. */
function placeDetail() {
  const detail = $("detail");
  if (WIDE.matches) {
    const layout = document.querySelector(".layout")!;
    if (detail.parentElement !== layout) layout.appendChild(detail);
    return;
  }
  const card = document.querySelector(`.spot[data-id="${state.selected}"]`);
  const cards = $("cards");
  if (card) card.after(detail); else cards.prepend(detail);
}

/** Cheap partial update while hovering the scrubber. */
function renderScrub() {
  const s = current(); if (!s || !state.snap) return;
  $("readout").innerHTML = readout(s, state.preview ?? state.scrub, state.snap.generatedAt);
  const active = state.preview ?? state.scrub ?? state.snap.generatedAt - ((state.snap.generatedAt - dayStart()) % HOUR);
  document.querySelectorAll<HTMLElement>(".scrub .hr").forEach((b) => { const on = Number(b.dataset.t) === active; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
}

function renderAll() {
  renderStatus(); renderLifeguard(); renderReply();
  if (!state.snap) return;
  $("highlights").innerHTML = highlights(state.snap);
  renderList(); renderDetail();
  $("foot").innerHTML = `<div class="sources">${state.snap.sources.map((s) => `<span class="src ${s.ok ? "ok" : "bad"}" title="${esc(s.detail)}">${s.ok ? "●" : "○"} ${esc(s.name)}</span>`).join("")}</div>
    <p>Surf heights are estimates from model swell, period and each beach's exposure – always check with lifeguards. Not affiliated with Surfline or the City of Newport Beach. <a href="https://github.com/noahgniffke-sys/surf-check" target="_blank" rel="noopener">Source</a></p>`;
}

function select(id: string, opts: { scroll?: boolean; scrub?: number | null } = {}) {
  if (state.selected !== id) { state.openDay = null; }
  state.selected = id;
  state.scrub = opts.scrub ?? null;
  state.preview = null;
  history.replaceState(null, "", "#" + id);
  renderList(); renderDetail();
  if (opts.scroll !== false && !WIDE.matches) document.querySelector(`.spot[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function load(fresh = false) {
  state.loading = true; renderStatus();
  try {
    state.snap = await fetchSnapshot(fresh);
    state.lastFetch = Date.now();
    state.error = null;
    if (!state.selected || !state.snap.spots.some((s) => s.id === state.selected)) state.selected = bestNow(state.snap)?.id ?? state.snap.spots[0]?.id ?? null;
  } catch (e) {
    state.error = (e as Error).message;
  }
  state.loading = false;
  renderAll();
}

async function ask(q: string) {
  if (!q.trim()) return;
  if (Date.now() - state.lastFetch > REFRESH_MS) await load();
  const r = answer(q, state.snap);
  state.reply = { title: r.title, html: r.html };
  renderReply();
  if (r.selectId) select(r.selectId, { scroll: false });
}

// ---- events (delegated) ----
document.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-action]");
  if (!el) return;
  const a = el.dataset.action!, v = el.dataset.v ?? "";
  switch (a) {
    case "select": select(el.dataset.id!); break;
    case "window": state.tab = "overview"; select(el.dataset.id!, { scrub: Number(el.dataset.t) }); break;
    case "area": state.area = v; renderList(); break;
    case "board": state.board = v; renderList(); break;
    case "sort": state.sort = v; renderList(); break;
    case "reset-filters": state.area = state.board = "all"; renderList(); break;
    case "tab": state.tab = v as Tab; renderDetail(); break;
    case "scrub": state.scrub = Number(el.dataset.t); state.preview = null; renderScrub(); break;
    case "now": state.scrub = state.preview = null; renderScrub(); break;
    case "day": state.openDay = state.openDay === v ? null : v; renderDetail(); break;
    case "lg-toggle": state.lgOpen = !state.lgOpen; renderLifeguard(); break;
    case "ask": ($("q") as HTMLInputElement).value = el.dataset.q ?? ""; ask(el.dataset.q ?? ""); break;
    case "dismiss": state.reply = null; renderReply(); break;
    case "refresh": load(true); break;
  }
});
document.addEventListener("keydown", (e) => {
  const el = e.target as HTMLElement;
  if ((e.key === "Enter" || e.key === " ") && el.matches("article[data-action]")) { e.preventDefault(); el.click(); }
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && el.matches(".scrub .hr")) {
    const sib = (e.key === "ArrowRight" ? el.nextElementSibling : el.previousElementSibling) as HTMLElement | null;
    if (sib?.matches(".hr")) { e.preventDefault(); sib.focus(); sib.click(); }
  }
  if (e.key === "Escape" && state.lgOpen) { state.lgOpen = false; renderLifeguard(); }
});
document.addEventListener("pointerover", (e) => {
  const el = (e.target as Element).closest<HTMLElement>(".scrub .hr");
  if (el && (e as PointerEvent).pointerType === "mouse") { state.preview = Number(el.dataset.t); renderScrub(); }
});
document.addEventListener("pointerout", (e) => {
  const track = (e.target as Element).closest(".scrub-track");
  if (track && !track.contains(e.relatedTarget as Node) && state.preview != null) { state.preview = null; renderScrub(); }
});
$("chat").addEventListener("submit", (e) => { e.preventDefault(); const i = $("q") as HTMLInputElement; ask(i.value); });
bindChartTooltips(document.body);
WIDE.addEventListener("change", () => placeDetail());
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - state.lastFetch > REFRESH_MS) load(); });
setInterval(() => load(), REFRESH_MS);
load();
