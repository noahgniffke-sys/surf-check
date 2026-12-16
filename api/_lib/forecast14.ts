// 14-day forecast for one spot, built on demand by /api/spot (never part of the lean /api/conditions list).
//
// Sources (all free, no key):
//  - Days 1-~9: Open-Meteo Marine default ("best match", the same model behind the live report and 7-day view).
//    Its hourly data ends partway through day 10.
//  - Remaining hours through day 14: NOAA GFS Wave 0.16° (Open-Meteo models=ncep_gfswave016), which runs 16 days.
//    GFS Wave is a coarser global model and reads systematically different near the coast, so for each spot its
//    heights are scaled by the median ratio (default / GFS) over the hours where both models overlap. The factor is
//    reported per spot so the UI can say so. Hours where GFS has no data stay null – nothing is invented.
//  - Wind: Open-Meteo Forecast, 16 days. Tides: NOAA CO-OPS hi/lo predictions for 16 days; Baja Sur uses modeled
//    sea level from Open-Meteo Marine (available ~10 days), later days simply have no tide listed.
import { MODEL_TIDE, type SpotConfig } from "./spots.js";
import { getJson } from "./http.js";
import { boardFor, classifyWind, domPeriod, estimateSurf, levelFromScore, scoreHour, tideAt } from "./scoring.js";
import { sunTimes } from "./sun.js";
import { DAY, HOUR, localDateKey, localHour, localToEpoch, TZ, ymdCompact } from "./time.js";
import type { DayForecast, HourPoint, TideEvent, WindCategory } from "./types.js";

const M2FT = 3.28084;
const r1 = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? null : Math.round(n * 10) / 10);

export type FcSource = "marine" | "gfs";

export interface MarineSeries { time: number[]; [k: string]: (number | null)[] | number[] }
export interface WindSeries { time: number[]; wind: (number | null)[]; gust: (number | null)[]; dir: (number | null)[]; air: (number | null)[] }

export interface ForecastDay extends DayForecast {
  dayIndex: number;          // 0 = today
  week: 1 | 2;
  longRange: boolean;        // days 8-14
  source: FcSource | "mixed" | null;
  available: boolean;        // false when no wave model covers this day
  swellFt: number | null;
  windSummary: string;
  best: boolean;             // one of the best upcoming days
}

export interface Forecast14 {
  days: ForecastDay[];
  bestDates: string[];
  gfsFactor: number | null;  // scaling applied to GFS Wave heights for this spot
  gfsFromDay: number | null; // first day index that uses GFS
  sources: { marine: boolean; gfs: boolean; wind: boolean; tides: boolean };
  note: string;
}

const MARINE_VARS = [
  "wave_height", "swell_wave_height", "swell_wave_period", "swell_wave_direction",
  "secondary_swell_wave_height", "secondary_swell_wave_period", "secondary_swell_wave_direction",
  "wind_wave_height", "wind_wave_period", "wind_wave_direction", "sea_level_height_msl",
];

/** Parse an Open-Meteo marine response (metric) into epoch-keyed arrays in feet. Exported for tests. */
export function parseMarine(d: any): MarineSeries {
  const h = d?.hourly ?? {};
  const time: number[] = (h.time ?? []).map((t: string) => localToEpoch(t));
  const out: MarineSeries = { time };
  for (const v of MARINE_VARS) {
    const a: (number | null)[] = h[v] ?? time.map(() => null);
    out[v] = a.map((x) => (x == null ? null : v.includes("height") || v.includes("sea_level") ? x * M2FT : x));
  }
  return out;
}

export function parseWind(d: any): WindSeries {
  const h = d?.hourly ?? {};
  return {
    time: (h.time ?? []).map((t: string) => localToEpoch(t)),
    wind: h.wind_speed_10m ?? [], gust: h.wind_gusts_10m ?? [], dir: h.wind_direction_10m ?? [], air: h.temperature_2m ?? [],
  };
}

async function fetchMarineModel(p: { lat: number; lon: number }, model: string | null, days: number): Promise<MarineSeries> {
  const u = new URL("https://marine-api.open-meteo.com/v1/marine");
  u.searchParams.set("latitude", String(p.lat));
  u.searchParams.set("longitude", String(p.lon));
  u.searchParams.set("hourly", MARINE_VARS.join(","));
  u.searchParams.set("timezone", TZ);
  u.searchParams.set("forecast_days", String(days));
  u.searchParams.set("cell_selection", "sea");
  if (model) u.searchParams.set("models", model);
  return parseMarine(await getJson<any>(u.toString(), { timeoutMs: 9000 }));
}

async function fetchWind16(p: { lat: number; lon: number }): Promise<WindSeries> {
  const u = new URL("https://api.open-meteo.com/v1/forecast");
  u.searchParams.set("latitude", String(p.lat));
  u.searchParams.set("longitude", String(p.lon));
  u.searchParams.set("hourly", "temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m");
  u.searchParams.set("wind_speed_unit", "mph");
  u.searchParams.set("temperature_unit", "fahrenheit");
  u.searchParams.set("timezone", TZ);
  u.searchParams.set("forecast_days", "16");
  return parseWind(await getJson<any>(u.toString(), { timeoutMs: 9000 }));
}

async function fetchTides16(station: string, now: number): Promise<TideEvent[]> {
  const u = new URL("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter");
  Object.entries({
    product: "predictions", application: "surf-check", station, datum: "MLLW", units: "english",
    time_zone: "lst_ldt", interval: "hilo", format: "json", begin_date: ymdCompact(now - DAY), range: String(24 * 16),
  }).forEach(([k, v]) => u.searchParams.set(k, v));
  const d = await getJson<any>(u.toString(), { timeoutMs: 9000 });
  if (!d.predictions) throw new Error(d.error?.message ?? "no tide predictions");
  return d.predictions.map((p: any) => ({ t: localToEpoch(p.t), ft: Math.round(parseFloat(p.v) * 100) / 100, type: p.type === "H" ? "H" : "L" }));
}

/** Modeled high/low tides from hourly sea level (relative to the mean of the window). */
export function modelTidesFrom(series: MarineSeries | null): TideEvent[] {
  if (!series) return [];
  const sl = series.sea_level_height_msl as (number | null)[];
  const pts = series.time.map((t, i) => ({ t, v: sl[i] })).filter((p): p is { t: number; v: number } => p.v != null);
  const mean = pts.length ? pts.reduce((a, p) => a + p.v, 0) / pts.length : 0;
  const out: TideEvent[] = [];
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = pts[i - 1].v - mean, b = pts[i].v - mean, c = pts[i + 1].v - mean;
    if (!((b >= a && b > c) || (b <= a && b < c))) continue;
    const den = a - 2 * b + c;
    const off = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    out.push({ t: Math.round(pts[i].t + off * HOUR), ft: Math.round((b - 0.25 * (a - c) * off) * 100) / 100, type: b >= a && b > c ? "H" : "L" });
  }
  return out;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * Median ratio of default-model to GFS wave height over overlapping hours (both at least 0.3 ft), clamped to
 * [0.5, 4]. Returns null when there are fewer than 24 overlapping hours.
 */
export function overlapFactor(def: MarineSeries | null, gfs: MarineSeries | null): number | null {
  if (!def || !gfs) return null;
  const g = new Map(gfs.time.map((t, i) => [t, (gfs.wave_height as (number | null)[])[i]]));
  const rs: number[] = [];
  def.time.forEach((t, i) => {
    const a = (def.wave_height as (number | null)[])[i], b = g.get(t);
    if (a != null && b != null && a >= 0.3 && b >= 0.3) rs.push(a / b);
  });
  if (rs.length < 24) return null;
  return Math.round(Math.max(0.5, Math.min(4, median(rs))) * 100) / 100;
}

interface Merged { m: Record<string, number | null>; source: FcSource }

/** Hour-by-hour merge: default marine where it has data, otherwise scaled GFS Wave. Exported for tests. */
export function mergeMarine(def: MarineSeries | null, gfs: MarineSeries | null, factor: number | null): Map<number, Merged> {
  const out = new Map<number, Merged>();
  const pick = (s: MarineSeries, i: number, k: string) => ((s[k] as (number | null)[])[i] ?? null);
  const keys = MARINE_VARS.filter((k) => k !== "sea_level_height_msl");
  if (def) def.time.forEach((t, i) => {
    if (pick(def, i, "wave_height") == null && pick(def, i, "swell_wave_height") == null) return;
    const m: Record<string, number | null> = {};
    for (const k of keys) m[k] = pick(def, i, k);
    out.set(t, { m, source: "marine" });
  });
  if (gfs) {
    const wave = gfs.wave_height as (number | null)[];
    const landMasked = wave.every((x) => x == null || x === 0);
    if (!landMasked) gfs.time.forEach((t, i) => {
      if (out.has(t)) return;
      if (pick(gfs, i, "wave_height") == null && pick(gfs, i, "swell_wave_height") == null) return;
      const f = factor ?? 1;
      const m: Record<string, number | null> = {};
      for (const k of keys) { const v = pick(gfs, i, k); m[k] = v == null ? null : k.includes("height") ? v * f : v; }
      out.set(t, { m, source: "gfs" });
    });
  }
  return out;
}

function hourFrom(spot: SpotConfig, t: number, mg: Merged | undefined, w: { wind: number | null; gust: number | null; dir: number | null; air: number | null } | undefined, tides: TideEvent[], sun: { sunrise: number; sunset: number }): HourPoint | null {
  if (!mg) return null; // no wave data -> no hour (never invented)
  const m = mg.m;
  const surf = estimateSurf(m.swell_wave_height, m.swell_wave_period, m.swell_wave_direction, m.wave_height, spot,
    { ft: m.secondary_swell_wave_height, period: m.secondary_swell_wave_period, dir: m.secondary_swell_wave_direction });
  const wc = w?.dir != null && w.wind != null ? classifyWind(w.dir, w.wind, spot.facing) : null;
  const h: HourPoint = {
    t, surfFt: surf.ft, surfLo: surf.lo, surfHi: surf.hi,
    waveFt: r1(m.wave_height), swellFt: r1(m.swell_wave_height), swellPeriod: r1(m.swell_wave_period), swellDir: m.swell_wave_direction ?? null,
    swell2Ft: r1(m.secondary_swell_wave_height), swell2Period: r1(m.secondary_swell_wave_period), swell2Dir: m.secondary_swell_wave_direction ?? null,
    chopFt: r1(m.wind_wave_height), chopPeriod: r1(m.wind_wave_period), chopDir: m.wind_wave_direction ?? null, dominant: surf.dominant,
    windMph: w?.wind != null ? Math.round(w.wind) : null, gustMph: w?.gust != null ? Math.round(w.gust) : null, windDir: w?.dir ?? null,
    windCat: wc?.cat ?? null, windDetail: wc?.detail ?? null,
    airF: w?.air != null ? Math.round(w.air) : null, seaF: null,
    tideFt: tideAt(t + HOUR / 2, tides), score: 0,
    daylight: t + HOUR > sun.sunrise - 20 * 60_000 && t < sun.sunset,
  };
  h.score = scoreHour(h, spot);
  return h;
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const comp = (d: number | null | undefined) => (d == null ? "" : COMPASS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16]);

export interface BuildInput {
  def: MarineSeries | null; gfs: MarineSeries | null; wind: WindSeries | null; tides: TideEvent[];
  dayStart: number; now: number;
}

/** Pure builder: 14 daily summaries from the merged model series. Exported for tests. */
export function buildForecast14(spot: SpotConfig, inp: BuildInput): Forecast14 {
  const factor = overlapFactor(inp.def, inp.gfs);
  const merged = mergeMarine(inp.def, inp.gfs, factor);
  const windAt = new Map<number, { wind: number | null; gust: number | null; dir: number | null; air: number | null }>();
  if (inp.wind) inp.wind.time.forEach((t, i) => windAt.set(t, { wind: inp.wind!.wind[i] ?? null, gust: inp.wind!.gust[i] ?? null, dir: inp.wind!.dir[i] ?? null, air: inp.wind!.air[i] ?? null }));
  const sunCache = new Map<string, { sunrise: number; sunset: number }>();
  const sunFor = (t: number) => { const k = localDateKey(t); let s = sunCache.get(k); if (!s) { s = sunTimes(localToEpoch(k + "T12:00"), spot.lat, spot.lon); sunCache.set(k, s); } return s; };

  const todayKey = localDateKey(inp.dayStart);
  const days: ForecastDay[] = [];
  let gfsFromDay: number | null = null;
  for (let d = 0; d < 14; d++) {
    const noon = inp.dayStart + d * DAY + 12 * HOUR;
    const date = localDateKey(noon);
    const hs: HourPoint[] = [];
    const srcs = new Set<FcSource>();
    for (let t = inp.dayStart + d * DAY - 2 * HOUR; t < inp.dayStart + (d + 1) * DAY + 2 * HOUR; t += HOUR) {
      if (localDateKey(t) !== date) continue;
      const mg = merged.get(t);
      const h = hourFrom(spot, t, mg, windAt.get(t), inp.tides, sunFor(t));
      if (h && mg) { hs.push(h); srcs.add(mg.source); }
    }
    const dayT = localToEpoch(date + "T12:00");
    const label = date === todayKey ? "Today" : new Date(dayT).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });
    const source: ForecastDay["source"] = srcs.size === 0 ? null : srcs.size === 2 ? "mixed" : [...srcs][0];
    if (gfsFromDay == null && (source === "gfs" || source === "mixed")) gfsFromDay = d;
    const tides = inp.tides.filter((e) => localDateKey(e.t) === date);
    if (!hs.length) {
      days.push({ date, label, surfLo: 0, surfHi: 0, swellPeriod: null, swellDir: null, bestScore: 0, bestHour: null, amWindMph: null, amWindDir: null, amWindCat: null,
        tides, level: "stay", board: "groveler", airHiF: null, seaF: null, dayIndex: d, week: d < 7 ? 1 : 2, longRange: d >= 7, source, available: false, swellFt: null, windSummary: "No data", best: false });
      continue;
    }
    const light = hs.filter((h) => h.daylight);
    const pool = light.length ? light : hs;
    const best = pool.reduce((a, b) => (b.score > a.score ? b : a), pool[0]);
    const am = hs.filter((h) => { const hr = localHour(h.t); return hr >= 6 && hr <= 10 && h.windMph != null; });
    const amAvg = am.length ? Math.round(am.reduce((s, h) => s + (h.windMph ?? 0), 0) / am.length) : null;
    const amMid = am[Math.floor(am.length / 2)];
    const cats = am.map((h) => h.windCat).filter(Boolean) as WindCategory[];
    const amCat = cats.length ? (["offshore", "cross-shore", "onshore"] as WindCategory[]).sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0] : null;
    const windSummary = amAvg == null ? "wind n/a" : [amAvg + " mph", comp(amMid?.windDir), amAvg < 5 ? "light" : amMid?.windDetail ?? amCat ?? ""].filter(Boolean).join(" ");
    const dom = best.dominant === 2 && best.swell2Ft != null;
    days.push({
      date, label,
      surfLo: Math.min(...pool.map((h) => h.surfLo)), surfHi: Math.max(...pool.map((h) => h.surfHi)),
      swellPeriod: r1(domPeriod(best)), swellDir: dom ? best.swell2Dir : best.swellDir,
      bestScore: best.score, bestHour: best.t,
      amWindMph: amAvg, amWindDir: amMid?.windDir ?? null, amWindCat: amCat,
      tides, level: levelFromScore(best.score), board: boardFor(best).pick,
      airHiF: hs.some((h) => h.airF != null) ? Math.max(...hs.filter((h) => h.airF != null).map((h) => h.airF!)) : null, seaF: null,
      dayIndex: d, week: d < 7 ? 1 : 2, longRange: d >= 7, source, available: true,
      swellFt: dom ? best.swell2Ft : best.swellFt, windSummary, best: false,
    });
  }
  const ranked = days.filter((d) => d.available).sort((a, b) => b.bestScore - a.bestScore || a.dayIndex - b.dayIndex);
  const bestDates = ranked.filter((d) => d.bestScore >= Math.max(3.5, (ranked[0]?.bestScore ?? 0) - 0.5)).slice(0, 3).map((d) => d.date);
  if (!bestDates.length && ranked.length) bestDates.push(ranked[0].date);
  for (const d of days) d.best = bestDates.includes(d.date);
  const note = gfsFromDay != null
    ? "Days 1–" + gfsFromDay + " use the same Open-Meteo Marine model as the live report. From day " + (gfsFromDay + 1) + " the outlook uses NOAA GFS Wave (0.16°), a coarser global model" + (factor != null && factor !== 1 ? ", scaled ×" + factor + " for this spot to match the local model over the days both cover" : "") + ". Treat days 8–14 as broad trends."
    : "All days use the Open-Meteo Marine model behind the live report.";
  return { days, bestDates, gfsFactor: factor, gfsFromDay, sources: { marine: !!inp.def, gfs: !!inp.gfs, wind: !!inp.wind, tides: inp.tides.length > 0 }, note };
}

const cache = new Map<string, { at: number; data: Forecast14 }>();
const TTL = 60 * 60_000;

/** Fetch + build the 14-day forecast for one spot (memoised 1 h per warm instance). */
export async function getForecast14(spot: SpotConfig, dayStart: number, now = Date.now()): Promise<Forecast14 | null> {
  const hit = cache.get(spot.id);
  if (hit && now - hit.at < TTL && hit.data.days[0]?.date === localDateKey(dayStart)) return hit.data;
  const model = spot.tideStation === MODEL_TIDE;
  const [defR, gfsR, windR, tideR] = await Promise.allSettled([
    fetchMarineModel(spot, null, 10),
    fetchMarineModel(spot, "ncep_gfswave016", 16),
    fetchWind16(spot),
    model ? Promise.resolve(null) : fetchTides16(spot.tideStation, now),
  ]);
  const def = defR.status === "fulfilled" ? defR.value : null;
  const gfs = gfsR.status === "fulfilled" ? gfsR.value : null;
  const wind = windR.status === "fulfilled" ? windR.value : null;
  if (!def && !gfs) return hit?.data ?? null;
  const tides = model ? modelTidesFrom(def) : tideR.status === "fulfilled" && tideR.value ? tideR.value : [];
  const data = buildForecast14(spot, { def, gfs, wind, tides, dayStart, now });
  cache.set(spot.id, { at: now, data });
  return data;
}
