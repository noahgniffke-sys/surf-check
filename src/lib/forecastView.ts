// 14-day forecast tab: trend chart, 14 day cards, plain-English 2-week outlook. Also the chat 2-week summary.
import type { SpotSnapshot } from "../../api/_lib/types";
import type { Forecast14, ForecastDay } from "../../api/_lib/forecast14";
import { compass, esc, fmtHour, ftToM, getUnits, lenUnit, mphToKt, rangeNum, scoreColor, shortTime, windClass } from "./format";
import { badge, BOARD, boardBadge } from "../ui/cards";
import { sizeFeel } from "./explain";

const LEVEL_LABEL = { go: "Go", caution: "Caution", stay: "Stay home" } as const;
const L = (ft: number, digits = 1) => (getUnits() === "us" ? ft.toFixed(digits) + " ft" : ftToM(ft).toFixed(digits) + " m");
const LR = (lo: number, hi: number) => (getUnits() === "us" ? lo + "–" + hi + " ft" : ftToM(lo).toFixed(1) + "–" + ftToM(hi).toFixed(1) + " m");
const W = (mph: number) => (getUnits() === "us" ? Math.round(mph) + " mph" : Math.round(mphToKt(mph)) + " kt");
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);
const some = (xs: string[], n: number) => (xs.length > n ? xs.slice(0, n).join(", ") + " and " + (xs.length - n) + " more" : list(xs));

export function forecastChart(fc: Forecast14): string {
  const days = fc.days;
  const Wd = 700, H = 230, pl = 34, pr = 10, pt = 22, pb = 40;
  const iw = Wd - pl - pr, ih = H - pt - pb;
  const maxHi = Math.max(2, ...days.filter((d) => d.available).map((d) => d.surfHi));
  const yMax = Math.ceil(maxHi * 1.1);
  const bw = iw / days.length;
  const ySurf = (ft: number) => pt + ih - (ft / yMax) * ih;
  const yScore = (s: number) => pt + ih - (s / 10) * ih;
  const metric = getUnits() === "metric";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const ft = yMax * f, y = ySurf(ft);
    const lab = metric ? ftToM(ft).toFixed(1) : String(Math.round(ft * 10) / 10);
    return '<line x1="' + pl + '" x2="' + (Wd - pr) + '" y1="' + y + '" y2="' + y + '" class="fc-grid"/><text x="' + (pl - 5) + '" y="' + (y + 3.5) + '" class="fc-axis" text-anchor="end">' + lab + "</text>";
  }).join("");
  const bars = days.map((d, i) => {
    const x = pl + i * bw;
    if (!d.available) return '<text x="' + (x + bw / 2) + '" y="' + (pt + ih - 6) + '" class="fc-axis" text-anchor="middle">n/a</text>';
    const y1 = ySurf(d.surfHi), y0 = ySurf(d.surfLo);
    const tip = d.label + ": surf " + rangeNum(d.surfLo, d.surfHi) + " " + lenUnit() + " · score " + d.bestScore.toFixed(1) + "/10 · " + LEVEL_LABEL[d.level] + (d.longRange ? " · long-range" : "");
    return '<g class="fc-bar' + (d.best ? " is-best" : "") + (d.longRange ? " is-lr" : "") + '"><title>' + esc(tip) + "</title>" +
      '<rect x="' + (x + bw * 0.18) + '" y="' + y1 + '" width="' + bw * 0.64 + '" height="' + Math.max(2, y0 - y1) + '" rx="4" class="fc-surf" style="fill:' + scoreColor(d.bestScore) + '"/>' +
      (d.best ? '<text x="' + (x + bw / 2) + '" y="' + (y1 - 5) + '" class="fc-star" text-anchor="middle">★</text>' : "") + "</g>";
  }).join("");
  const pts = days.map((d, i) => (d.available ? [pl + i * bw + bw / 2, yScore(d.bestScore)] : null)).filter(Boolean) as number[][];
  const line = pts.length > 1 ? '<polyline points="' + pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ") + '" class="fc-line"/>' : "";
  const dots = days.map((d, i) => (d.available ? '<circle cx="' + (pl + i * bw + bw / 2) + '" cy="' + yScore(d.bestScore) + '" r="3.2" class="fc-dot"/>' : "")).join("");
  const labels = days.map((d, i) => {
    const x = pl + i * bw + bw / 2;
    const wd = d.label === "Today" ? "Today" : d.label.split(",")[0];
    const dn = d.label === "Today" ? "" : d.label.split(" ")[2] ?? "";
    return '<text x="' + x + '" y="' + (H - pb + 15) + '" class="fc-axis' + (d.best ? " fc-best-lbl" : "") + '" text-anchor="middle">' + esc(wd) + '</text><text x="' + x + '" y="' + (H - pb + 28) + '" class="fc-axis" text-anchor="middle">' + esc(dn) + "</text>";
  }).join("");
  const divX = pl + 7 * bw;
  const divider = '<line x1="' + divX + '" x2="' + divX + '" y1="' + (pt - 12) + '" y2="' + (H - pb + 4) + '" class="fc-divider"/>' +
    '<text x="' + (pl + 3.5 * bw) + '" y="' + (pt - 8) + '" class="fc-week" text-anchor="middle">This week</text>' +
    '<text x="' + (pl + 10.5 * bw) + '" y="' + (pt - 8) + '" class="fc-week" text-anchor="middle">Next week · long-range</text>';
  return '<figure class="fc-chart"><svg viewBox="0 0 ' + Wd + " " + H + '" role="img" aria-label="14-day surf height and score trend. Surf height in ' + (metric ? "meters" : "feet") + '.">' +
    ticks + divider + bars + line + dots + labels +
    '<text x="' + pl + '" y="' + (H - 2) + '" class="fc-axis">Surf (' + lenUnit() + ") = bars · score /10 = line · ★ best days</text></svg></figure>";
}

function dayCard(d: ForecastDay, open: boolean): string {
  if (!d.available) return '<div class="day fc-day na"><span class="d-name">' + esc(d.label) + '</span><span class="muted small">No model data for this day</span></div>';
  const wc = windClass({ windMph: d.amWindMph, windCat: d.amWindCat });
  const hi = d.tides.find((e) => e.type === "H"), lo = d.tides.find((e) => e.type === "L");
  const tides = d.tides.length ? [hi ? "▲ " + hi.ft.toFixed(1) + " ft " + shortTime(hi.t) : "", lo ? "▼ " + lo.ft.toFixed(1) + " ft " + shortTime(lo.t) : ""].filter(Boolean).join("<br>") : "n/a this far out";
  return '<button class="day fc-day' + (open ? " open" : "") + (d.best ? " is-best" : "") + (d.longRange ? " is-lr" : "") + '" data-action="day" data-v="' + d.date + '" aria-expanded="' + open + '">' +
    (d.best ? '<span class="fc-best-tag">★ Best day</span>' : "") +
    '<span class="d-name">' + esc(d.label) + "</span>" +
    '<span class="d-surf"><b>' + rangeNum(d.surfLo, d.surfHi) + "</b> " + lenUnit() + "</span>" +
    badge(d.level, LEVEL_LABEL[d.level]) +
    '<span class="d-row"><span class="muted">Best</span> ' + (d.bestHour ? fmtHour(d.bestHour) : "–") + ' <span class="score" style="--c:' + scoreColor(d.bestScore) + '">' + d.bestScore.toFixed(1) + "</span></span>" +
    '<span class="d-row"><span class="muted">Swell</span> ' + (d.swellFt != null ? d.swellFt + " ft " : "") + (d.swellPeriod != null ? Math.round(d.swellPeriod) + "s " : "") + compass(d.swellDir) + "</span>" +
    '<span class="d-row"><span class="muted">AM wind</span> <span class="wtxt w-' + wc + '">' + esc(d.windSummary) + "</span></span>" +
    '<span class="d-row fc-tide"><span class="muted">Tide</span> <span>' + tides + "</span></span>" +
    '<span class="d-row">' + BOARD[d.board].icon + " " + BOARD[d.board].label + "</span>" +
    (d.source === "gfs" || d.source === "mixed" ? '<span class="fc-src">GFS Wave long-range</span>' : "") +
    (open ? '<span class="d-more">' + (d.tides.length > 2 ? "All tides: " + d.tides.map((e) => (e.type === "H" ? "▲" : "▼") + " " + e.ft.toFixed(1) + " ft " + shortTime(e.t)).join(" · ") + "<br>" : "") + "Air high " + (d.airHiF ?? "–") + "°F" + (d.longRange ? "<br>Long-range outlook – lower confidence." : "") + "</span>" : "") +
    "</button>";
}

export interface OutlookLine { icon: string; text: string }

/** Plain-English 2-week outlook, formatted in the active units. */
export function twoWeekOutlook(s: Pick<SpotSnapshot, "shortName">, fc: Forecast14): OutlookLine[] {
  const av = fc.days.filter((d) => d.available);
  if (!av.length) return [{ icon: "ℹ️", text: "The 2-week forecast isn't available right now." }];
  const out: OutlookLine[] = [];
  const name = (d: ForecastDay) => (d.label === "Today" ? "today" : d.label);
  const best = av.filter((d) => d.best).sort((a, b) => a.dayIndex - b.dayIndex);
  if (best.length) {
    const top = [...best].sort((a, b) => b.bestScore - a.bestScore)[0];
    out.push({ icon: "★", text: "Best day" + (best.length > 1 ? "s" : "") + " overall: " + list(best.map(name)) + ". The top one is " + name(top) + " with surf around " + LR(top.surfLo, top.surfHi) + " (" + sizeFeel((top.surfLo + top.surfHi) / 2).split(" – ")[0] + ") and a score of " + top.bestScore.toFixed(1) + "/10." });
  }
  const biggest = [...av].sort((a, b) => b.surfHi - a.surfHi || b.surfLo - a.surfLo)[0];
  const smallLimit = getUnits() === "metric" ? "0.6 m" : "2 ft";
  const small = av.filter((d) => d.surfHi <= 2);
  out.push({ icon: "🌊", text: "Biggest surf: " + name(biggest) + ", around " + LR(biggest.surfLo, biggest.surfHi) + (biggest.swellPeriod != null ? ", with swell about " + Math.round(biggest.swellPeriod) + " seconds apart" : "") + "." + (small.length ? " Smallest: " + some(small.map(name), 4) + " look small (" + smallLimit + " or less on the high end)." : "") });
  const clean = av.filter((d) => d.amWindMph != null && (d.amWindMph < 5 || d.amWindCat === "offshore"));
  const windy = av.filter((d) => d.amWindMph != null && d.amWindMph >= 12 && d.amWindCat !== "offshore");
  out.push({ icon: "💨", text: (clean.length ? "Cleanest mornings (light or offshore wind, which keeps waves smooth): " + some(clean.map(name), 5) + "." : "No clearly clean mornings in the next two weeks.") + (windy.length ? " Windier, bumpier mornings: " + list(windy.slice(0, 4).map((d) => name(d) + " (" + W(d.amWindMph!) + ")")) + "." : "") });
  const w1 = av.filter((d) => !d.longRange), w2 = av.filter((d) => d.longRange);
  const avg = (xs: ForecastDay[]) => (xs.length ? xs.reduce((a, d) => a + d.bestScore, 0) / xs.length : null);
  const a1 = avg(w1), a2 = avg(w2);
  let trend = "";
  if (a1 != null && a2 != null) trend = a2 > a1 + 0.7 ? " Next week looks better overall than this week." : a2 < a1 - 0.7 ? " Next week looks slower overall than this week." : " Next week looks similar overall to this week.";
  const gfs = fc.gfsFromDay != null ? " From day " + (fc.gfsFromDay + 1) + " the numbers come from NOAA's GFS Wave model, a coarser global model" + (fc.gfsFactor != null && Math.abs(fc.gfsFactor - 1) >= 0.1 ? " adjusted (×" + fc.gfsFactor + ") to line up with the local model used earlier in the forecast" : "") + "." : "";
  out.push({ icon: "🔭", text: "Days 8–14 are a long-range outlook: they show broad swell trends, but the exact size and timing can shift as storms develop, so check again closer to the day." + trend + gfs + (w2.some((d) => !d.tides.length) ? " Tide times aren't available that far ahead here." : "") });
  const missing = fc.days.filter((d) => !d.available);
  if (missing.length) out.push({ icon: "ℹ️", text: "No model data for " + list(missing.map(name)) + ", so those days are left blank rather than guessed." });
  return out;
}

export function forecast14Tab(s: SpotSnapshot, openDay: string | null): string {
  const fc = s.forecast14;
  if (fc === undefined) return '<div class="tabpane"><p class="muted small">Loading the 14-day forecast…</p><div class="skeleton tall"></div></div>';
  if (!fc || !fc.days.length) return '<div class="tabpane"><p class="muted">The 14-day forecast is unavailable right now.</p>' + fallback7(s) + "</div>";
  const w1 = fc.days.filter((d) => d.week === 1), w2 = fc.days.filter((d) => d.week === 2);
  const bestNames = fc.days.filter((d) => d.best).map((d) => d.label === "Today" ? "Today" : d.label);
  return '<div class="tabpane fc14">' +
    '<div class="fc-head"><h4>14-day surf &amp; score trend</h4>' + (bestNames.length ? '<span class="fc-best-tag">★ Best: ' + esc(bestNames.join(", ")) + "</span>" : "") + "</div>" +
    forecastChart(fc) +
    '<h4 class="fc-week-title">This week · Higher confidence</h4><div class="days">' + w1.map((d) => dayCard(d, openDay === d.date)).join("") + "</div>" +
    '<h4 class="fc-week-title lr">Next week · Long-range outlook <small>(lower confidence)</small></h4><div class="days">' + w2.map((d) => dayCard(d, openDay === d.date)).join("") + "</div>" +
    '<p class="muted small">Tap a day for details. Morning wind = average 6–10am.</p>' +
    '<section class="explain fc-outlook" aria-label="What the next 2 weeks look like"><div class="explain-head"><h3>What the next 2 weeks look like</h3><p class="muted small">Plain-English outlook for ' + esc(s.shortName) + "</p></div>" +
    '<ul class="outlook-list">' + twoWeekOutlook(s, fc).map((o) => '<li><span aria-hidden="true">' + o.icon + "</span><span>" + esc(o.text) + "</span></li>").join("") + "</ul></section></div>";
}

function fallback7(s: SpotSnapshot): string {
  return '<div class="days">' + s.daily.map((d) => '<div class="day"><span class="d-name">' + esc(d.label) + '</span><span class="d-surf"><b>' + rangeNum(d.surfLo, d.surfHi) + "</b> " + lenUnit() + "</span>" + badge(d.level, LEVEL_LABEL[d.level]) + "</div>").join("") + "</div>";
}

/** Chat: compact 2-week summary. */
export function chatForecast(s: SpotSnapshot): string {
  const fc = s.forecast14;
  if (!fc || !fc.days.length) return "<p>The 14-day forecast isn't available right now.</p>";
  const rows = fc.days.map((d) => '<li class="cf-row' + (d.best ? " is-best" : "") + (d.longRange && d.dayIndex === 7 ? " wk2" : "") + '">' +
    '<span class="cf-day">' + (d.best ? "★ " : "") + esc(d.label) + "</span>" +
    (d.available ? '<span class="mono">' + rangeNum(d.surfLo, d.surfHi) + " " + lenUnit() + "</span>" + badge(d.level, LEVEL_LABEL[d.level]) + '<span class="muted small">' + (d.swellPeriod != null ? Math.round(d.swellPeriod) + "s " + compass(d.swellDir) : "") + " · " + esc(d.windSummary) + '</span><span class="score" style="--c:' + scoreColor(d.bestScore) + '">' + d.bestScore.toFixed(1) + "</span>" : '<span class="muted small">no model data</span>') + "</li>").join("");
  return '<ol class="cf-list">' + rows + "</ol>" +
    '<div class="explain explain-compact"><div class="explain-head"><h4>What the next 2 weeks look like</h4></div><ul class="outlook-list">' + twoWeekOutlook(s, fc).map((o) => '<li><span aria-hidden="true">' + o.icon + "</span><span>" + esc(o.text) + "</span></li>").join("") + "</ul></div>" +
    '<p class="small"><button class="link-btn strong" data-action="open-forecast" data-id="' + s.id + '">Open the 14-Day Forecast tab →</button></p>';
}
