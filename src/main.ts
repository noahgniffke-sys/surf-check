import "./styles.css";
import type { Snapshot, SpotSnapshot } from "../api/_lib/types";
import { DEFAULT_FAVORITES } from "../api/_lib/spots";
import { fetchSnapshot, fetchSpot } from "./lib/api";
import { spotMatchesQuery } from "./lib/command";
import { esc, HOUR, shortTime } from "./lib/format";
import { bestNow, filterBar, inRegion, guidePanel, highlights, lifeguardPanel, lifeguardPill, spotCard } from "./ui/cards";
import { answer, QUICK_PROMPTS } from "./ui/chat";
import { bindChartTooltips } from "./ui/charts";
import { detailPanel, readout, type Tab } from "./ui/detail";

const REFRESH_MS = 15 * 60_000;
const WIDE = window.matchMedia("(min-width: 1100px)");
const FAV_KEY = "surfcheck.favorites.v1";
const THEME_KEY = "surfcheck.theme";

function loadFavs(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "null"); if (Array.isArray(v)) return new Set(v); } catch { /* ignore */ }
  return new Set(DEFAULT_FAVORITES);
}
const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...state.favs])); } catch { /* private mode */ } };

const state = {
  snap: null as Snapshot | null,
  lastFetch: 0,
  error: null as string | null,
  loading: false,
  selected: (decodeURIComponent(location.hash.slice(1)) || null) as string | null,
  region: "all", board: "all", sort: "best", query: "",
  tab: "overview" as Tab,
  scrub: null as number | null,
  preview: null as number | null,
  openDay: null as string | null,
  lgOpen: false, guideOpen: false,
  favs: loadFavs(),
  reply: null as { title: string; html: string } | null,
};

const isDark = () => document.documentElement.dataset.theme === "dark";
function setTheme(t: "light" | "dark", persist = true) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#07141f" : "#e3f1fa");
  if (persist) try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
  const b = document.querySelector<HTMLButtonElement>('[data-action="theme"]');
  if (b) { b.setAttribute("aria-pressed", String(t === "dark")); b.textContent = t === "dark" ? "☀︎" : "☾"; b.title = t === "dark" ? "Switch to light mode" : "Switch to dark mode"; }
}

const app = document.getElementById("app")!;
app.innerHTML = `
  <a class="skip" href="#spot-search">Skip to spot list</a><a class="skip" href="#detail">Skip to spot details</a>
  <header class="topbar">
    <div class="brand"><span class="logo" aria-hidden="true">🌊</span><div><h1>Surf Check</h1><p class="status" id="status" role="status">Loading live conditions…</p></div></div>
    <div class="top-actions">
      <span id="lgpill"></span>
      <button class="icon-btn" data-action="guide" aria-expanded="false" aria-controls="guidepanel" aria-label="How to read Surf Check" title="Guide">?</button>
      <button class="icon-btn" data-action="theme" aria-pressed="false" aria-label="Dark mode">☾</button>
      <button class="icon-btn" data-action="refresh" aria-label="Refresh conditions now" title="Refresh now">↻</button>
    </div>
  </header>
  <section id="lgpanel" class="panel lgpanel" hidden aria-label="Newport Beach lifeguard report"></section>
  <section id="guidepanel" class="panel guidepanel" hidden aria-label="Guide"></section>
  <section class="chatbar" aria-label="Surf check chat">
    <form id="chat" autocomplete="off" role="search">
      <span class="chat-icon" aria-hidden="true">💬</span>
      <label class="sr-only" for="q">Ask Surf Check</label>
      <input id="q" type="text" placeholder='Ask: "surf check", "surf check rincon", "surf check baja sur", "best right now"…' />
      <button class="btn-primary" type="submit">Check</button>
    </form>
    <div class="chips" role="group" aria-label="Quick prompts">${QUICK_PROMPTS.map((q) => `<button class="chip" data-action="ask" data-q="${q}">${q}</button>`).join("")}</div>
    <div id="reply" aria-live="polite"></div>
  </section>
  <section class="highlights" id="highlights" aria-label="Highlights"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></section>
  <main class="layout" id="main">
    <section class="list" aria-label="Spots">
      <div class="filters" id="filters"></div>
      <div class="searchrow">
        <label class="sr-only" for="spot-search">Filter spots</label>
        <input id="spot-search" type="search" placeholder="Filter 130 spots: lowers, rincon, steamer lane, k-38, scorpion bay…" autocomplete="off" />
        <span id="count" class="fcount small" aria-live="polite"></span>
      </div>
      <div class="cards" id="cards"><div class="skeleton tall"></div><div class="skeleton tall"></div></div>
    </section>
    <aside class="detail" id="detail" aria-label="Spot detail" tabindex="-1"></aside>
  </main>
  <footer class="foot" id="foot"></footer>
  <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>`;

const $ = (id: string) => document.getElementById(id)!;
const dayStart = () => state.snap?.dayStart ?? Date.now();

// ----- per-spot detail (48h curves + 7-day) is fetched on demand and cached per snapshot -----
const fullCache = new Map<string, SpotSnapshot>();
const fullErr = new Map<string, string>();
const pending = new Set<string>();
let fullGen = 0;
function hydrate() {
  if (!state.snap) return;
  if (fullGen !== state.snap.generatedAt) { fullCache.clear(); fullErr.clear(); fullGen = state.snap.generatedAt; }
  state.snap.spots = state.snap.spots.map((s) => fullCache.get(s.id) ?? s);
}
async function ensureFull(id: string) {
  if (!state.snap || pending.has(id) || fullCache.has(id)) return;
  pending.add(id); fullErr.delete(id);
  const gen = fullGen;
  try {
    const r = await fetchSpot(id);
    if (gen !== fullGen || !state.snap) return;
    fullCache.set(id, r.spot);
    const i = state.snap.spots.findIndex((s) => s.id === id);
    if (i >= 0) state.snap.spots[i] = r.spot;
  } catch (e) { fullErr.set(id, (e as Error).message); }
  finally { pending.delete(id); }
  if (state.selected === id) renderDetail();
}
const current = (): SpotSnapshot | null => state.snap?.spots.find((s) => s.id === state.selected) ?? null;

function visibleSpots(): SpotSnapshot[] {
  if (!state.snap) return [];
  let list = state.snap.spots.filter((s) =>
    inRegion(s, state.region, state.favs) &&
    (state.board === "all" || s.board.pick === state.board) &&
    spotMatchesQuery(s, state.query));
  const windRank = (s: SpotSnapshot) => {
    const n = s.now; if (!n || n.windMph == null) return 999;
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
    ? `<span class="live-dot${state.error ? " bad" : ""}" aria-hidden="true"></span>${state.loading ? "Refreshing…" : `Updated ${shortTime(s.generatedAt)} PT`}<span class="hide-sm"> · auto every 15 min</span>${state.error ? " · last refresh failed" : ""}`
    : state.error ? `Couldn't load conditions (${esc(state.error)}). Retrying…` : "Loading live conditions…";
}

function renderPanels() {
  const lg = state.snap?.lifeguard ?? null;
  $("lgpill").innerHTML = lifeguardPill(lg, state.lgOpen);
  $("lgpanel").hidden = !state.lgOpen;
  $("lgpanel").innerHTML = state.lgOpen ? lifeguardPanel(lg) : "";
  $("guidepanel").hidden = !state.guideOpen;
  $("guidepanel").innerHTML = state.guideOpen ? guidePanel() : "";
  document.querySelector('.top-actions [data-action="guide"]')?.setAttribute("aria-expanded", String(state.guideOpen));
}

function renderReply() {
  $("reply").innerHTML = state.reply
    ? `<div class="reply-card"><div class="reply-head"><b>${esc(state.reply.title)}</b><button class="icon-btn sm" data-action="dismiss" aria-label="Dismiss reply">✕</button></div><div class="reply-body">${state.reply.html}</div></div>`
    : "";
}

function renderList() {
  const snap = state.snap; if (!snap) return;
  const detail = $("detail");
  if (detail.parentElement?.id === "cards") $("main").appendChild(detail);
  const list = visibleSpots();
  $("filters").innerHTML = filterBar(state, snap, state.favs);
  $("count").textContent = `Showing ${list.length} of ${snap.spots.length} spots`;
  $("cards").innerHTML = list.length
    ? list.map((s) => spotCard(s, s.id === state.selected, state.favs.has(s.id), dayStart(), snap.generatedAt)).join("")
    : `<div class="empty">No spots match. <button class="link-btn" data-action="reset-filters">Reset filters</button></div>`;
  placeDetail();
}

function renderDetail() {
  const s = current(); if (!s || !state.snap) { $("detail").innerHTML = ""; return; }
  if (!s.full) {
    const err = fullErr.get(s.id);
    $("detail").innerHTML = `<div class="detail-card" aria-busy="${!err}"><p class="eyebrow">${esc(s.regionLabel)} · ${esc(s.area)}</p><h2 id="detail-title" tabindex="-1">${esc(s.name)}</h2>${err
      ? `<p class="muted">Couldn't load the forecast (${esc(err)}). <button class="link-btn" data-action="select" data-id="${s.id}">Try again</button></p>`
      : `<p class="muted small">Loading 48h curves and 7-day forecast…</p><div class="skeleton tall"></div><div class="skeleton tall"></div>`}</div>`;
    placeDetail();
    if (!err) ensureFull(s.id);
    return;
  }
  $("detail").innerHTML = detailPanel(s, state.snap, dayStart(), { ...state, fav: state.favs.has(s.id) });
  placeDetail();
}

/** Desktop: detail sits beside the list. Mobile: it opens inline right under the selected card. */
function placeDetail() {
  const detail = $("detail");
  if (WIDE.matches) { if (detail.parentElement !== $("main")) $("main").appendChild(detail); return; }
  const card = document.querySelector(`.spot[data-id="${state.selected}"]`);
  if (card) card.after(detail); else $("cards").prepend(detail);
}

function renderScrub() {
  const s = current(); if (!s || !state.snap) return;
  $("readout").innerHTML = readout(s, state.preview ?? state.scrub, state.snap.generatedAt);
  const active = state.preview ?? state.scrub ?? state.snap.generatedAt - ((state.snap.generatedAt - dayStart()) % HOUR);
  document.querySelectorAll<HTMLElement>(".scrub .hr").forEach((b) => { const on = Number(b.dataset.t) === active; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
}

function renderAll() {
  renderStatus(); renderPanels(); renderReply();
  if (!state.snap) return;
  $("highlights").innerHTML = highlights(state.snap, state.favs);
  renderList(); renderDetail();
  $("foot").innerHTML = `<div class="sources">${state.snap.sources.map((s) => `<span class="src ${s.ok ? "ok" : "bad"}" title="${esc(s.detail)}"><span aria-hidden="true">${s.ok ? "●" : "○"}</span> ${esc(s.name)}<span class="sr-only">: ${s.ok ? "working" : "unavailable"}</span></span>`).join("")}</div>
    <p>Surf heights are estimates from model swell, period and each beach's exposure – always check with lifeguards. Not affiliated with Surfline or the City of Newport Beach. <a href="https://github.com/noahgniffke-sys/surf-check" target="_blank" rel="noopener">Source on GitHub</a></p>`;
}

function select(id: string, opts: { scroll?: boolean; scrub?: number | null } = {}) {
  if (state.selected !== id) state.openDay = null;
  state.selected = id;
  state.scrub = opts.scrub ?? null;
  state.preview = null;
  history.replaceState(null, "", "#" + id);
  renderList(); renderDetail();
  if (opts.scroll !== false && !WIDE.matches) document.querySelector(`.spot[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function toast(msg: string) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false; t.classList.add("show");
  clearTimeout((toast as any).timer);
  (toast as any).timer = setTimeout(() => { t.classList.remove("show"); setTimeout(() => (t.hidden = true), 250); }, 2200);
}

async function share(id: string) {
  const url = `${location.origin}${location.pathname}#${id}`;
  try { await navigator.clipboard.writeText(url); toast("Link copied: " + url.replace(/^https?:\/\//, "")); }
  catch {
    const i = document.createElement("input"); i.value = url; document.body.appendChild(i); i.select();
    try { document.execCommand("copy"); toast("Link copied"); } catch { toast(url); }
    i.remove();
  }
}

async function load(fresh = false) {
  state.loading = true; renderStatus();
  try {
    state.snap = await fetchSnapshot(fresh);
    hydrate();
    state.lastFetch = Date.now();
    state.error = null;
    if (!state.selected || !state.snap.spots.some((s) => s.id === state.selected))
      state.selected = (bestNow(state.snap, state.favs) ?? bestNow(state.snap))?.id ?? null;
  } catch (e) {
    state.error = (e as Error).message;
  }
  state.loading = false;
  renderAll();
  if (fresh && !state.error) toast("Conditions refreshed");
}

async function ask(q: string) {
  if (!q.trim()) return;
  if (Date.now() - state.lastFetch > REFRESH_MS) await load();
  const r = answer(q, state.snap, state.favs);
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
    case "select": fullErr.delete(el.dataset.id!); select(el.dataset.id!); break;
    case "window": state.tab = "overview"; select(el.dataset.id!, { scrub: Number(el.dataset.t) }); break;
    case "region": state.region = v; renderList(); break;
    case "board": state.board = v; renderList(); break;
    case "sort": state.sort = v; renderList(); break;
    case "reset-filters": state.region = state.board = "all"; state.query = ""; ($("spot-search") as HTMLInputElement).value = ""; renderList(); break;
    case "tab": state.tab = v as Tab; renderDetail(); document.getElementById(`tab-${v}`)?.focus(); break;
    case "scrub": state.scrub = Number(el.dataset.t); state.preview = null; renderScrub(); break;
    case "now": state.scrub = state.preview = null; renderScrub(); break;
    case "day": state.openDay = state.openDay === v ? null : v; renderDetail(); break;
    case "lg-toggle": state.lgOpen = !state.lgOpen; state.guideOpen = false; renderPanels(); break;
    case "guide": state.guideOpen = !state.guideOpen; state.lgOpen = false; renderPanels(); break;
    case "theme": setTheme(isDark() ? "light" : "dark"); break;
    case "fav": {
      const id = el.dataset.id!;
      const on = !state.favs.has(id);
      if (on) state.favs.add(id); else state.favs.delete(id);
      saveFavs();
      const name = state.snap?.spots.find((s) => s.id === id)?.shortName ?? id;
      toast(on ? `★ Added ${name} to favorites` : `Removed ${name} from favorites`);
      $("highlights").innerHTML = state.snap ? highlights(state.snap, state.favs) : "";
      renderList(); renderDetail();
      document.querySelector<HTMLElement>(`${el.classList.contains("big") ? ".d-actions " : `.spot[data-id="${id}"] `}.star`)?.focus();
      break;
    }
    case "share": share(el.dataset.id!); break;
    case "ask": ($("q") as HTMLInputElement).value = el.dataset.q ?? ""; ask(el.dataset.q ?? ""); break;
    case "dismiss": state.reply = null; renderReply(); ($("q") as HTMLInputElement).focus(); break;
    case "refresh": load(true); break;
  }
});
document.addEventListener("keydown", (e) => {
  const el = e.target as HTMLElement;
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && el.matches(".scrub .hr")) {
    const sib = (e.key === "ArrowRight" ? el.nextElementSibling : el.previousElementSibling) as HTMLElement | null;
    if (sib?.matches(".hr")) { e.preventDefault(); sib.focus(); sib.click(); }
  }
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && el.matches('[role="tab"]')) {
    const tabs = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
    const i = tabs.indexOf(el) + (e.key === "ArrowRight" ? 1 : -1);
    tabs[(i + tabs.length) % tabs.length]?.click();
  }
  if (e.key === "Escape") {
    if (state.lgOpen || state.guideOpen) { state.lgOpen = state.guideOpen = false; renderPanels(); }
    else if (state.reply) { state.reply = null; renderReply(); }
  }
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(el.tagName)) { e.preventDefault(); $("spot-search").focus(); }
});
document.addEventListener("pointerover", (e) => {
  const el = (e.target as Element).closest<HTMLElement>(".scrub .hr");
  if (el && (e as PointerEvent).pointerType === "mouse") { state.preview = Number(el.dataset.t); renderScrub(); }
});
document.addEventListener("pointerout", (e) => {
  const track = (e.target as Element).closest(".scrub-track");
  if (track && !track.contains(e.relatedTarget as Node) && state.preview != null) { state.preview = null; renderScrub(); }
});
$("chat").addEventListener("submit", (e) => { e.preventDefault(); ask(($("q") as HTMLInputElement).value); });
document.addEventListener("change", (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.id === "region-select") { state.region = el.value || "all"; renderList(); document.getElementById("region-select")?.focus(); }
});
// Warm the detail cache when a mouse hovers a card (cheap: CDN-cached per spot).
document.addEventListener("pointerover", (e) => {
  if ((e as PointerEvent).pointerType !== "mouse") return;
  const card = (e.target as Element).closest<HTMLElement>(".spot[data-id]");
  if (card) { const id = card.dataset.id!; clearTimeout((ensureFull as any).t); (ensureFull as any).t = setTimeout(() => ensureFull(id), 150); }
});
$("spot-search").addEventListener("input", (e) => { state.query = (e.target as HTMLInputElement).value; renderList(); });
window.addEventListener("hashchange", () => { const id = decodeURIComponent(location.hash.slice(1)); if (id && id !== state.selected && state.snap?.spots.some((s) => s.id === id)) select(id); });
bindChartTooltips(document.body);
WIDE.addEventListener("change", () => placeDetail());
setTheme(isDark() ? "dark" : "light", false);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - state.lastFetch > REFRESH_MS) load(); });
setInterval(() => load(), REFRESH_MS);
load();
