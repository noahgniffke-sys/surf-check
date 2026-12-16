// Orchestrates all sources into one Snapshot (the API's single response shape).
import { REGION_LABEL, SPOTS, TIDE_STATIONS, type SpotConfig } from "./spots.js";
import { fetchBuoy, fetchMarine, fetchNwsWind, fetchOpenMeteoWind, fetchTides, type HourMap, type MarineHour, type WindHour } from "./sources.js";
import { fetchLifeguard } from "./lifeguard.js";
import { boardFor, classifyWind, estimateSurf, levelFromScore, pickWindows, scoreHour, tideAt, verdictFor } from "./scoring.js";
import { sunTimes } from "./sun.js";
import { DAY, HOUR, localDateKey, localHour, localToEpoch, startOfLocalDay, TZ } from "./time.js";
import type { BuoyObs, DayForecast, HourPoint, LifeguardReport, Snapshot, SourceStatus, SpotSnapshot, TideEvent, WindCategory } from "./types.js";

const msg = (r: PromiseSettledResult<unknown>) => (r.status === "rejected" ? String((r.reason as Error)?.message ?? r.reason) : "ok");
const round1 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 10) / 10);

let memo: { at: number; snap: Snapshot } | null = null;
let inflight: Promise<Snapshot> | null = null;
const MEMO_MS = 10 * 60_000;

const MIN_FORCE_MS = 5 * 60_000; // "fresh" can't hammer upstream APIs

export async function getSnapshot(force = false): Promise<Snapshot> {
  if (memo && Date.now() - memo.at < (force ? MIN_FORCE_MS : MEMO_MS)) return memo.snap;
  if (inflight) return inflight;
  inflight = buildSnapshot().then((snap) => { memo = { at: Date.now(), snap }; return snap; }).finally(() => { inflight = null; });
  return inflight;
}

/** Group spots that share a model grid cell so each upstream location is requested once. */
function gridGroups(step: number): { points: { lat: number; lon: number }[]; index: number[] } {
  const keys = new Map<string, number>(), points: { lat: number; lon: number }[] = [];
  const index = SPOTS.map((s) => {
    const k = `${Math.round(s.lat / step)}:${Math.round(s.lon / step)}`;
    if (!keys.has(k)) { keys.set(k, points.length); points.push({ lat: s.lat, lon: s.lon }); }
    return keys.get(k)!;
  });
  return { points, index };
}

/** Split a multi-location request into parallel chunks (keeps URLs and responses small). */
async function chunked<T>(points: { lat: number; lon: number }[], size: number, fn: (p: { lat: number; lon: number }[]) => Promise<T[]>): Promise<T[]> {
  const parts: { lat: number; lon: number }[][] = [];
  for (let i = 0; i < points.length; i += size) parts.push(points.slice(i, i + size));
  return (await Promise.all(parts.map(fn))).flat();
}

export const MARINE_GRID = gridGroups(0.03);
export const WIND_GRID = gridGroups(0.05);

export async function buildSnapshot(now = Date.now()): Promise<Snapshot> {
  const sources: SourceStatus[] = [];
  const stations = [...new Set(SPOTS.map((s) => s.tideStation))];

  const [marineR, omWindR, lgR, buoyR, buoy2R, ...tideRs] = await Promise.allSettled([
    chunked(MARINE_GRID.points, 25, fetchMarine).then((cells) => MARINE_GRID.index.map((i) => cells[i])),
    chunked(WIND_GRID.points, 25, fetchOpenMeteoWind).then((cells) => WIND_GRID.index.map((i) => cells[i])),
    fetchLifeguard(),
    fetchBuoy("46253", "San Pedro South"),
    fetchBuoy("46222", "San Pedro"),
    ...stations.map((st) => fetchTides(st, now)),
  ]);

  sources.push({ id: "open-meteo-marine", name: "Open-Meteo Marine (waves, swell, sea temp)", ok: marineR.status === "fulfilled", detail: marineR.status === "fulfilled" ? `ok (${MARINE_GRID.points.length} grid points)` : msg(marineR) });

  // Wind: Open-Meteo first, NWS hourly as a fallback (one call per area).
  let windBySpot: HourMap<WindHour>[] | null = null;
  let currentBySpot: (WindHour | null)[] = SPOTS.map(() => null);
  if (omWindR.status === "fulfilled") {
    windBySpot = omWindR.value.map((x) => x.hours);
    currentBySpot = omWindR.value.map((x) => x.current);
    sources.push({ id: "open-meteo-forecast", name: "Open-Meteo Forecast (wind, air temp)", ok: true, detail: `ok (${WIND_GRID.points.length} grid points)` });
  } else {
    sources.push({ id: "open-meteo-forecast", name: "Open-Meteo Forecast (wind, air temp)", ok: false, detail: msg(omWindR) });
    const regions = [...new Set(SPOTS.map((s) => s.region))];
    const nws = await Promise.allSettled(regions.map((g) => fetchNwsWind(SPOTS.find((s) => s.region === g)!)));
    const ok = nws.some((r) => r.status === "fulfilled");
    sources.push({ id: "nws", name: "NWS api.weather.gov hourly (wind, air temp – fallback)", ok, detail: nws.map(msg).join(" / ") });
    if (ok) windBySpot = SPOTS.map((s) => { const r = nws[regions.indexOf(s.region)]; return r.status === "fulfilled" ? r.value : new Map(); });
  }

  const tidesByStation = new Map<string, TideEvent[]>();
  stations.forEach((st, i) => { const r = tideRs[i]; if (r.status === "fulfilled") tidesByStation.set(st, r.value as TideEvent[]); });
  sources.push({ id: "noaa-tides", name: `NOAA CO-OPS tides (${stations.map((s) => `${TIDE_STATIONS[s] ?? s} ${s}`).join(", ")})`, ok: tidesByStation.size > 0, detail: tideRs.map(msg).join(" / ") });

  const buoy: BuoyObs | null = buoyR.status === "fulfilled" ? buoyR.value : buoy2R.status === "fulfilled" ? buoy2R.value : null;
  sources.push({ id: "ndbc", name: "NDBC buoys 46253 / 46222 (observed swell, water temp)", ok: !!buoy, detail: `${msg(buoyR)} / ${msg(buoy2R)}` });

  const lifeguard: LifeguardReport | null = lgR.status === "fulfilled" ? lgR.value : null;
  sources.push({ id: "newport-lifeguards", name: "Newport Beach lifeguard report (city page + Watchtower feed)", ok: !!lifeguard?.ok, detail: lifeguard ? (lifeguard.error ?? "ok") : msg(lgR) });
  sources.push({ id: "surfline", name: "Surfline", ok: false, detail: "Not used: unofficial kbyg endpoints are bot-protected (HTTP 403) and Surfline has no public API." });

  const dayStart = startOfLocalDay(now);
  const midLat = SPOTS[0].lat, midLon = SPOTS[0].lon;
  const sunByDay = new Map<string, { sunrise: number; sunset: number }>();
  const sunFor = (t: number) => {
    const k = localDateKey(t);
    let s = sunByDay.get(k);
    if (!s) { s = sunTimes(localToEpoch(k + "T12:00"), midLat, midLon); sunByDay.set(k, s); }
    return s;
  };

  const spots = SPOTS.map((spot, i) => buildSpot(spot, {
    now, dayStart, sunFor,
    marine: marineR.status === "fulfilled" ? marineR.value[i] : null,
    wind: windBySpot?.[i] ?? null,
    current: currentBySpot[i],
    tides: tidesByStation.get(spot.tideStation) ?? [],
    buoy, lifeguard,
  }));

  return { generatedAt: now, timezone: TZ, sun: sunFor(now), spots, buoy, lifeguard, sources };
}

interface Ctx {
  now: number; dayStart: number; sunFor: (t: number) => { sunrise: number; sunset: number };
  marine: HourMap<MarineHour> | null; wind: HourMap<WindHour> | null; current: WindHour | null;
  tides: TideEvent[]; buoy: BuoyObs | null; lifeguard: LifeguardReport | null;
}

function makeHour(spot: SpotConfig, t: number, ctx: Ctx, windOverride?: WindHour | null): HourPoint | null {
  const m = ctx.marine?.get(t);
  const w = windOverride ?? ctx.wind?.get(t) ?? null;
  if (!m && !w) return null;
  const surf = estimateSurf(m?.swellFt ?? null, m?.swellPeriod ?? null, m?.swellDir ?? null, m?.waveFt ?? null, spot);
  const wc = w?.windDir != null && w.windMph != null ? classifyWind(w.windDir, w.windMph, spot.facing) : null;
  const sun = ctx.sunFor(t);
  const h: HourPoint = {
    t, surfFt: surf.ft, surfLo: surf.lo, surfHi: surf.hi,
    waveFt: round1(m?.waveFt), swellFt: round1(m?.swellFt), swellPeriod: round1(m?.swellPeriod), swellDir: m?.swellDir ?? null,
    windMph: w?.windMph != null ? Math.round(w.windMph) : null, gustMph: w?.gustMph != null ? Math.round(w.gustMph) : null,
    windDir: w?.windDir ?? null, windCat: wc?.cat ?? null, windDetail: wc?.detail ?? null,
    airF: w?.airF != null ? Math.round(w.airF) : null, seaF: m?.seaF ?? null,
    tideFt: tideAt(t + HOUR / 2, ctx.tides),
    score: 0,
    daylight: t + HOUR > sun.sunrise - 20 * 60_000 && t < sun.sunset,
  };
  h.score = scoreHour(h, spot);
  return h;
}

function buildSpot(spot: SpotConfig, ctx: Ctx): SpotSnapshot {
  const { now, dayStart } = ctx;
  const allHours: HourPoint[] = [];
  for (let t = dayStart; t < dayStart + 7 * DAY; t += HOUR) {
    const h = makeHour(spot, t, ctx);
    if (h) allHours.push(h);
  }
  const nowHourT = now - ((now - dayStart) % HOUR);
  // "Now" uses the current-conditions wind when available.
  let nowPoint = makeHour(spot, nowHourT, ctx, ctx.current) ?? allHours.find((h) => h.t === nowHourT) ?? null;
  if (nowPoint) {
    nowPoint = { ...nowPoint, tideFt: tideAt(now, ctx.tides) };
    if (nowPoint.seaF == null && ctx.buoy?.waterF != null) nowPoint.seaF = ctx.buoy.waterF;
    nowPoint.score = scoreHour(nowPoint, spot);
  }

  const lgTowers = spot.lifeguardAgency === "newport" && ctx.lifeguard
    ? ctx.lifeguard.towers.filter((t) => spot.lifeguardTowers.some((n) => n.toLowerCase() === t.name.toLowerCase()))
    : [];
  const lifeguard = spot.lifeguardAgency === "newport" && ctx.lifeguard
    ? { agency: ctx.lifeguard.agency, hazard: ctx.lifeguard.hazard, towers: lgTowers }
    : null;
  const towerOverride = lgTowers.find((t) => t.override)?.override ?? null;
  const verdict = verdictFor(nowPoint, spot, lifeguard ? { hazard: towerOverride ?? lifeguard.hazard, closed: lgTowers.some((t) => t.isClosed) } : null);
  const board = boardFor(nowPoint);

  const todayKey = localDateKey(now);
  const todayHours = allHours.filter((h) => localDateKey(h.t) === todayKey);
  const windows = pickWindows(todayHours, now, 3);

  const futureTides = ctx.tides.filter((e) => e.t > now);
  const prevTide = [...ctx.tides].reverse().find((e) => e.t <= now);
  const tideRising = futureTides[0] ? futureTides[0].type === "H" : prevTide ? prevTide.type === "L" : null;

  const daily: DayForecast[] = [];
  const byDay = new Map<string, HourPoint[]>();
  for (const h of allHours) { const k = localDateKey(h.t); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k)!.push(h); }
  for (const [date, hs] of [...byDay.entries()].slice(0, 7)) {
    const lightHours = hs.filter((h) => h.daylight);
    const pool = lightHours.length ? lightHours : hs;
    const best = pool.reduce((a, b) => (b.score > a.score ? b : a), pool[0]);
    const am = hs.filter((h) => { const hr = localHour(h.t); return hr >= 6 && hr <= 10 && h.windMph != null; });
    const amAvg = am.length ? Math.round(am.reduce((s, h) => s + (h.windMph ?? 0), 0) / am.length) : null;
    const amMid = am[Math.floor(am.length / 2)];
    const cats = am.map((h) => h.windCat).filter(Boolean) as WindCategory[];
    const amCat = cats.length ? (["offshore", "cross-shore", "onshore"] as WindCategory[]).sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0] : null;
    const dayT = localToEpoch(date + "T12:00");
    daily.push({
      date,
      label: date === todayKey ? "Today" : new Date(dayT).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" }),
      surfLo: Math.min(...pool.map((h) => h.surfLo)), surfHi: Math.max(...pool.map((h) => h.surfHi)),
      swellPeriod: best.swellPeriod, swellDir: best.swellDir,
      bestScore: best.score, bestHour: best.t,
      amWindMph: amAvg, amWindDir: amMid?.windDir ?? null, amWindCat: amCat,
      tides: ctx.tides.filter((e) => localDateKey(e.t) === date),
      level: levelFromScore(best.score), board: boardFor(best).pick,
      airHiF: hs.some((h) => h.airF != null) ? Math.max(...hs.filter((h) => h.airF != null).map((h) => h.airF!)) : null,
      seaF: hs.find((h) => h.seaF != null)?.seaF ?? null,
    });
  }

  const notes = [...spot.notes];
  if (!ctx.marine) notes.push("Wave model unavailable – sizes may be missing.");
  return {
    id: spot.id, name: spot.name, shortName: spot.shortName, area: spot.area, region: spot.region, regionLabel: REGION_LABEL[spot.region],
    lat: spot.lat, lon: spot.lon, facing: spot.facing, aliases: spot.aliases, tideStation: spot.tideStation, tideStationName: TIDE_STATIONS[spot.tideStation] ?? spot.tideStation,
    now: nowPoint, tideRising,
    nextTides: futureTides.slice(0, 2),
    todayTides: ctx.tides.filter((e) => localDateKey(e.t) === todayKey),
    verdict, board,
    hours: allHours.filter((h) => h.t >= dayStart && h.t < dayStart + 2 * DAY),
    windows, daily, lifeguard, notes,
  };
}
