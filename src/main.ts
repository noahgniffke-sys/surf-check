import "./styles.css";
import type { Snapshot, SpotSnapshot } from "../api/_lib/types";
import { DEFAULT_FAVORITES } from "../api/_lib/spots";
import { fetchSnapshot, fetchSpot } from "./lib/api";
import { spotMatchesQuery } from "./lib/command";
import { cu, esc, getUnits, haversineKm, HOUR, setUnits, shortTime, type Units } from "./lib/format";
import { bestNow, compareStrip, filterBar, inRegion, guidePanel, highlights, lifeguardPanel, lifeguardPill, spotCard } from "./ui/cards";
import type { SpotMap } from "./ui/map";
import { answer, QUICK_PROMPTS } from "./ui/chat";
import { bindChartTooltips } from "./ui/charts";
import { detailPanel, readout, type Tab } from "./ui/detail";
import { tapMinimizes } from "./lib/collapse";
import { explainSection } from "./lib/explain";
import { chatForecast } from "./lib/forecastView";
import { parseCommand } from "./lib/command";

const REFRESH_MS = 15 * 60_000;
const WIDE = window.matchMedia("(min-width: 1100px)");
const FAV_KEY = "surfcheck.favorites.v1";
const THEME_KEY = "surfcheck.theme";
const UNITS_KEY = "surfcheck.units";
const VIEW_KEY = "surfcheck.view";
const ls = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
setUnits(ls(UNITS_KEY) === "metric" ? "metric" : "us");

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
  /** Mobile: detail panel minimized (tap the same spot again to reopen). */
  detailMin: false,
  /** Chat reply minimized by tapping its header. */
  replyMin: false,
  view: (ls(VIEW_KEY) === "map" ? "map" : "list") as "list" | "map",
  compare: [] as string[],
  loc: null as { lat: number; lon: number } | null,
};
let spotMap: SpotMap | null = null;
let mapLoading: Promise<void> | null = null;

const isDark = () => document.documentElement.dataset.theme === "dark";
function setTheme(t: "light" | "dark", persist = true) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#07141f" : "#e3f1fa");
  if (persist) try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
  const b = document.querySelector<HTMLButtonElement>('[data-action="theme"]');
  if (b) { b.setAttribute("aria-pressed", String(t === "dark")); b.textContent = t === "dark" ? "☀︎" : "☾"; b.title = t === "dark" ? "Switch to light mode" : "Switch to dark mode"; }
  spotMap?.setTheme(t === "dark");
}

const app = document.getElementById("app")!;
app.innerHTML = `
  <a class="skip" href="#spot-search">Skip to spot list</a><a class="skip" href="#detail">Skip to spot details</a>
  <header class="topbar">
    <div class="brand"><span class="logo" aria-hidden="true">🌊</span><div><h1>California Surf Report</h1><p class="status" id="status" role="status">Loading live conditions…</p></div></div>
    <div class="top-actions">
      <span id="lgpill"></span>
      <button class="icon-btn" data-action="guide" aria-expanded="false" aria-controls="guidepanel" aria-label="How to read California Surf Report" title="Guide">?</button>
      <button class="icon-btn units-btn" data-action="units" aria-pressed="false" aria-label="Units" title="Switch units">ft</button>
      <button class="icon-btn" data-action="theme" aria-pressed="false" aria-label="Dark mode">☾</button>
      <button class="icon-btn" data-action="refresh" aria-label="Refresh conditions now" title="Refresh now">↻</button>
    </div>
  </header>
  <section id="lgpanel" class="panel lgpanel" hidden aria-label="Newport Beach lifeguard report"></section>
  <section id="guidepanel" class="panel guidepanel" hidden aria-label="Guide"></section>
  <section class="chatbar" aria-label="Surf report chat">
    <form id="chat" autocomplete="off" role="search">
      <span class="chat-icon" aria-hidden="true">💬</span>
      <label class="sr-only" for="q">Ask California Surf Report</label>
      <input id="q" type="text" placeholder='Ask: "surf report", "surf report rincon", "forecast wedge", "best right now"…' />
      <button class="btn-primary" type="submit">Check</button>
    </form>
    <div class="chips" role="group" aria-label="Quick prompts">${QUICK_PROMPTS.map((q) => `<button class="chip" data-action="ask" data-q="${q}">${q}</button>`).join("")}</div>
    <div id="reply" aria-live="polite"></div>
  </section>
  <section class="highlights" id="highlights" aria-label="Highlights"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></section>
  <section id="comparewrap" aria-live="polite"></section>
  <main class="layout" id="main">
    <section class="list" aria-label="Spots">
      <div class="filters" id="filters"></div>
      <div class="searchrow">
        <label class="sr-only" for="spot-search">Filter spots</label>
        <input id="spot-search" type="search" placeholder="Filter 130 spots: lowers, rincon, steamer lane, k-38, scorpion bay…" autocomplete="off" />
        <span id="count" class="fcount small" aria-live="polite"></span>
      </div>
      <div class="mapwrap" id="mapwrap" hidden><div id="map" class="map" aria-label="Map of surf spots. Pins are colored by verdict: green go, amber caution, red stay."></div>
        <p class="map-legend small"><span><i class="pin v-go"></i>Go</span><span><i class="pin v-caution"></i>Caution</span><span><i class="pin v-stay"></i>Stay out</span><span><i class="pin v-go fav">★</i>Favorite</span><span class="muted">Tap a pin for details</span></p></div>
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
  const loc = state.loc;
  list = [...list].sort((a, b) =>
    state.sort === "near" && loc ? haversineKm(loc, a) - haversineKm(loc, b)
    : state.sort === "biggest" ? (b.now?.surfFt ?? 0) - (a.now?.surfFt ?? 0)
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
    ? `<div class="reply-card${state.replyMin ? " is-min" : ""}"><div class="reply-head"><button type="button" class="reply-toggle" data-action="toggle-reply" aria-expanded="${!state.replyMin}" aria-controls="reply-body" title="${state.replyMin ? "Expand" : "Minimize"}"><span class="reply-chev" aria-hidden="true">${state.replyMin ? "▸" : "▾"}</span><b>${esc(state.reply.title)}</b><span class="reply-hint">${state.replyMin ? "Tap to expand" : "Tap to minimize"}</span></button><button class="icon-btn sm" data-action="dismiss" aria-label="Dismiss reply">✕</button></div><div class="reply-body" id="reply-body"${state.replyMin ? " hidden" : ""}>${cu(state.reply.html)}</div></div>`
    : "";
}

function renderList() {
  const snap = state.snap; if (!snap) return;
  const detail = $("detail");
  if (detail.parentElement?.id === "cards") $("main").appendChild(detail);
  const list = visibleSpots();
  $("filters").innerHTML = filterBar({ ...state, hasLoc: !!state.loc }, snap, state.favs);
  $("count").textContent = `Showing ${list.length} of ${snap.spots.length} spots`;
  const isMap = state.view === "map";
  $("mapwrap").hidden = !isMap;
  $("cards").classList.toggle("map-mode", isMap);
  $("cards").innerHTML = list.length
    ? cu(list.map((s) => spotCard(s, s.id === state.selected, state.favs.has(s.id), dayStart(), snap.generatedAt, state.loc ? haversineKm(state.loc, s) : null)).join(""))
    : `<div class="empty">No spots match. <button class="link-btn" data-action="reset-filters">Reset filters</button></div>`;
  placeDetail();
  if (isMap) renderMap(list);
  renderCompare();
}

function renderMap(list = visibleSpots()) {
  if (spotMap) { spotMap.invalidate(); spotMap.update(list, state.selected, state.favs, `${state.region}|${state.board}|${state.query}`); return; }
  if (!mapLoading) mapLoading = import("./ui/map").then(({ createMap }) => {
    spotMap = createMap($("map"), (id) => select(id, { scroll: false, toggle: true }), isDark());
    spotMap.update(visibleSpots(), state.selected, state.favs, `${state.region}|${state.board}|${state.query}`);
  }).catch((e) => { toast("Map failed to load: " + (e as Error).message); mapLoading = null; });
}

function renderCompare() {
  const spots = state.compare.map((id) => state.snap?.spots.find((s) => s.id === id)).filter(Boolean) as SpotSnapshot[];
  $("comparewrap").innerHTML = cu(compareStrip(spots));
}

function setUnitsUI(u: Units, rerender = true) {
  setUnits(u); lsSet(UNITS_KEY, u);
  const b = document.querySelector<HTMLButtonElement>('[data-action="units"]');
  if (b) { b.textContent = u === "us" ? "ft" : "m"; b.setAttribute("aria-pressed", String(u === "metric")); b.title = u === "us" ? "Using US units (ft, mph, °F). Switch to metric" : "Using metric (m, kt, °C). Switch to US units"; b.setAttribute("aria-label", b.title); }
  if (rerender && state.snap) { renderAll(); spotMap?.update(visibleSpots(), state.selected, state.favs, `${state.region}|${state.board}|${state.query}`); }
}

function nearMe() {
  if (state.loc) { state.sort = "near"; renderList(); return; }
  if (!("geolocation" in navigator)) { toast("Location isn't available in this browser"); return; }
  toast("Finding spots near you…");
  navigator.geolocation.getCurrentPosition(
    (p) => { state.loc = { lat: p.coords.latitude, lon: p.coords.longitude }; state.sort = "near"; renderList(); const s = visibleSpots()[0]; toast(s ? `Closest: ${s.shortName}` : "Sorted by distance"); },
    (err) => { toast(err.code === err.PERMISSION_DENIED ? "Location blocked – allow it in your browser settings, or pick an area instead" : "Couldn't get your location – try again"); state.sort = state.sort === "near" ? "best" : state.sort; renderList(); },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
  );
}

function renderDetail() {
  const s = current(); if (!s || !state.snap) { $("detail").innerHTML = ""; return; }
  if (!s.full) {
    const err = fullErr.get(s.id);
    $("detail").innerHTML = `<div class="detail-card" aria-busy="${!err}"><p class="eyebrow">${esc(s.regionLabel)} · ${esc(s.area)}</p><h2 id="detail-title" tabindex="-1">${esc(s.name)}</h2>${err
      ? `<p class="muted">Couldn't load the forecast (${esc(err)}). <button class="link-btn" data-action="select" data-id="${s.id}">Try again</button></p>`
      : `<p class="muted small">Loading 48h curves and 14-day forecast…</p><div class="skeleton tall"></div><div class="skeleton tall"></div>`}</div>`;
    placeDetail();
    if (!err) ensureFull(s.id);
    return;
  }
  $("detail").innerHTML = cu(detailPanel(s, state.snap, dayStart(), { ...state, fav: state.favs.has(s.id), comparing: state.compare.includes(s.id) }));
  readoutNowH = 0;
  stabilizeReadout((state.preview ?? state.scrub) == null);
  placeDetail();
}

/** Desktop: detail sits beside the list. Mobile: it opens inline right under the selected card. */
function placeDetail() {
  const detail = $("detail");
  const minimized = state.detailMin && !WIDE.matches;
  detail.hidden = minimized;
  detail.classList.toggle("is-min", minimized);
  document.querySelectorAll<HTMLElement>(".spot[data-id]").forEach((c) => {
    const min = minimized && c.dataset.id === state.selected;
    c.classList.toggle("is-min", min);
    if (c.dataset.id === state.selected) c.querySelector(".spot-hit")?.setAttribute("aria-expanded", String(!min));
  });
  if (WIDE.matches) { if (detail.parentElement !== $("main")) $("main").appendChild(detail); return; }
  if (state.view === "map") { $("mapwrap").after(detail); return; }
  const card = document.querySelector(`.spot[data-id="${state.selected}"]`);
  if (card) card.after(detail); else $("cards").prepend(detail);
}

/** Keep the readout at least as tall as its "now" view so hovering/scrubbing hours never shifts the hour bar under the cursor. */
let readoutNowH = 0;
function stabilizeReadout(isNowView: boolean) {
  const ro = document.getElementById("readout"); if (!ro) return;
  ro.style.minHeight = "";
  if (isNowView) readoutNowH = ro.getBoundingClientRect().height;
  else if (readoutNowH) ro.style.minHeight = readoutNowH + "px";
}

function renderScrub() {
  const s = current(); if (!s || !state.snap) return;
  $("readout").innerHTML = cu(readout(s, state.preview ?? state.scrub, state.snap.generatedAt));
  const ex = document.getElementById("explain");
  if (ex && s.full) ex.outerHTML = cu(explainSection(s, state.preview ?? state.scrub));
  stabilizeReadout((state.preview ?? state.scrub) == null);
  const active = state.preview ?? state.scrub ?? state.snap.generatedAt - ((state.snap.generatedAt - dayStart()) % HOUR);
  document.querySelectorAll<HTMLElement>(".scrub .hr").forEach((b) => { const on = Number(b.dataset.t) === active; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
}

function renderAll() {
  renderStatus(); renderPanels(); renderReply();
  if (!state.snap) return;
  $("highlights").innerHTML = cu(highlights(state.snap, state.favs));
  renderList(); renderDetail();
  $("foot").innerHTML = `<div class="sources">${state.snap.sources.map((s) => `<span class="src ${s.ok ? "ok" : "bad"}" title="${esc(s.detail)}"><span aria-hidden="true">${s.ok ? "●" : "○"}</span> ${esc(s.name)}<span class="sr-only">: ${s.ok ? "working" : "unavailable"}</span></span>`).join("")}</div>
    <p>Surf heights are estimates from model swell, period and each beach's exposure – always check with lifeguards. Not affiliated with Surfline or the City of Newport Beach. <a href="https://github.com/noahgniffke-sys/surf-check" target="_blank" rel="noopener">Source on GitHub</a></p>`;
}

const stacked = () => !WIDE.matches;

/** Minimize the mobile detail panel (keeps the spot selected so tapping it again reopens it). */
function minimizeDetail() {
  if (!stacked()) return;
  state.detailMin = true;
  spotMap?.closeTips();
  renderList(); renderDetail();
}

function select(id: string, opts: { scroll?: boolean; scrub?: number | null; toggle?: boolean } = {}) {
  if (opts.toggle && tapMinimizes({ stacked: stacked(), sameSpot: state.selected === id, detailOpen: !state.detailMin })) { minimizeDetail(); return; }
  state.detailMin = false;
  if (state.selected !== id) state.openDay = null;
  state.selected = id;
  state.scrub = opts.scrub ?? null;
  state.preview = null;
  history.replaceState(null, "", "#" + id);
  renderList(); renderDetail();
  if (state.view === "map") spotMap?.focus(id);
  if (opts.scroll !== false && !WIDE.matches && state.view === "list") document.querySelector(`.spot[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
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
  const cmd = state.snap ? parseCommand(q, state.snap.spots) : null;
  if (cmd?.kind === "forecast" && state.snap) {
    const id = cmd.spotId ?? (state.selected && state.snap.spots.some((s) => s.id === state.selected) ? state.selected : null) ?? bestNow(state.snap, state.favs)?.id ?? null;
    if (!id || (!cmd.spotId && cmd.query && !/^(my|mine|here|me)$/.test(cmd.query))) {
      state.replyMin = false; state.reply = { title: "Which spot?", html: `I couldn't find "${esc(cmd.query)}". Try <code>14 day forecast wedge</code> or <code>forecast lowers</code>.` };
      renderReply(); return;
    }
    state.replyMin = false; state.reply = { title: "14-day forecast", html: '<p class="muted small">Loading the 2-week forecast…</p>' };
    renderReply();
    for (let i = 0; pending.has(id) && i < 100; i++) await new Promise((r) => setTimeout(r, 100));
    await ensureFull(id);
    const s = fullCache.get(id) ?? state.snap?.spots.find((x) => x.id === id);
    if (!s) return;
    state.replyMin = false; state.reply = { title: `14-day forecast · ${s.name}`, html: cu(chatForecast(s)) };
    renderReply();
    select(id, { scroll: false });
    return;
  }
  const r = answer(q, state.snap, state.favs);
  state.replyMin = false; state.reply = { title: r.title, html: r.html };
  renderReply();
  if (r.selectId) select(r.selectId, { scroll: false });
}

// ---- events (delegated) ----
document.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-action]");
  if (!el) return;
  const a = el.dataset.action!, v = el.dataset.v ?? "";
  switch (a) {
    case "select": {
      const id = el.dataset.id!;
      // Only a tap on the spot card itself toggles; "Try again" / chat links just open.
      const fromCard = !!el.closest(".spot");
      fullErr.delete(id); select(id, { toggle: fromCard });
      break;
    }
    case "minimize-detail": minimizeDetail(); break;
    case "window": state.tab = "overview"; select(el.dataset.id!, { scrub: Number(el.dataset.t) }); break;
    case "region": state.region = v; renderList(); break;
    case "board": state.board = v; renderList(); break;
    case "sort": if (v === "near") nearMe(); else { state.sort = v; renderList(); } break;
    case "view": state.view = v as "list" | "map"; lsSet(VIEW_KEY, v); renderList(); renderDetail(); break;
    case "units": setUnitsUI(getUnits() === "us" ? "metric" : "us"); toast(getUnits() === "us" ? "Units: ft · mph · °F" : "Units: m · kt · °C"); break;
    case "compare": {
      const id = el.dataset.id!;
      if (state.compare.includes(id)) state.compare = state.compare.filter((x) => x !== id);
      else state.compare = [...state.compare.filter((x) => x !== id), id].slice(-2);
      renderCompare(); renderDetail();
      if (state.compare.length === 2) $("comparewrap").scrollIntoView({ behavior: "smooth", block: "nearest" });
      else if (state.compare.includes(id)) toast("Added to compare – now pick a second spot");
      break;
    }
    case "compare-remove": state.compare = state.compare.filter((x) => x !== el.dataset.id); renderCompare(); renderDetail(); break;
    case "compare-clear": state.compare = []; renderCompare(); renderDetail(); break;
    case "reset-filters": state.region = state.board = "all"; state.query = ""; ($("spot-search") as HTMLInputElement).value = ""; renderList(); break;
    case "tab": state.tab = v as Tab; renderDetail(); document.getElementById(`tab-${v}`)?.focus(); break;
    case "scrub": state.scrub = Number(el.dataset.t); state.preview = null; renderScrub(); break;
    case "now": state.scrub = state.preview = null; renderScrub(); break;
    case "open-forecast": state.tab = "forecast"; select(el.dataset.id!, { scroll: false }); renderDetail(); document.getElementById("detail")?.scrollIntoView({ behavior: "smooth", block: "start" }); break;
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
      $("highlights").innerHTML = state.snap ? cu(highlights(state.snap, state.favs)) : "";
      renderList(); renderDetail();
      document.querySelector<HTMLElement>(`${el.classList.contains("big") ? ".d-actions " : `.spot[data-id="${id}"] `}.star`)?.focus();
      break;
    }
    case "share": share(el.dataset.id!); break;
    case "ask": ($("q") as HTMLInputElement).value = el.dataset.q ?? ""; ask(el.dataset.q ?? ""); break;
    case "dismiss": state.reply = null; state.replyMin = false; renderReply(); ($("q") as HTMLInputElement).focus(); break;
    case "toggle-reply": state.replyMin = !state.replyMin; renderReply(); break;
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
    else if (state.reply && !state.replyMin) { state.replyMin = true; renderReply(); }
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
WIDE.addEventListener("change", () => { if (WIDE.matches) { state.detailMin = false; renderList(); renderDetail(); } else placeDetail(); });
setTheme(isDark() ? "dark" : "light", false);
setUnitsUI(getUnits(), false);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - state.lastFetch > REFRESH_MS) load(); });
setInterval(() => load(), REFRESH_MS);
load();
