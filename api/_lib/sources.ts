// Data layer: one function per public source. Each returns plain data or throws.
import { getJson, getText } from "./http.js";
import { compassToDeg } from "./geo.js";
import { localToEpoch, TZ, ymdCompact, DAY } from "./time.js";
import type { BuoyObs, TideEvent } from "./types.js";

type LatLon = { lat: number; lon: number };
const cToF = (c: number | null | undefined) => (c == null || Number.isNaN(c) ? null : Math.round((c * 9) / 5 + 32));
const arr = <T>(x: T | T[]): T[] => (Array.isArray(x) ? x : [x]);

export interface MarineHour {
  swellFt: number | null; swellPeriod: number | null; swellDir: number | null;
  swell2Ft: number | null; swell2Period: number | null; swell2Dir: number | null;
  chopFt: number | null; chopPeriod: number | null; chopDir: number | null;
  waveFt: number | null; seaF: number | null; seaLevelFt: number | null;
}
export interface WindHour { windMph: number | null; gustMph: number | null; windDir: number | null; airF: number | null }
export type HourMap<T> = Map<number, T>;

/** Open-Meteo Marine API (free, no key). One request for all spots. */
export async function fetchMarine(points: LatLon[]): Promise<HourMap<MarineHour>[]> {
  const u = new URL("https://marine-api.open-meteo.com/v1/marine");
  u.searchParams.set("latitude", points.map((p) => p.lat).join(","));
  u.searchParams.set("longitude", points.map((p) => p.lon).join(","));
  // 12 variables, one batched request per ~25 locations: primary + secondary swell and wind chop are separated so a
  // long-period groundswell hiding behind a short-period swell is never missed.
  u.searchParams.set("hourly", [
    "wave_height", "swell_wave_height", "swell_wave_period", "swell_wave_direction",
    "secondary_swell_wave_height", "secondary_swell_wave_period", "secondary_swell_wave_direction",
    "wind_wave_height", "wind_wave_period", "wind_wave_direction", "sea_surface_temperature", "sea_level_height_msl",
  ].join(","));
  u.searchParams.set("timezone", TZ);
  u.searchParams.set("forecast_days", "7");
  u.searchParams.set("length_unit", "imperial");
  u.searchParams.set("cell_selection", "sea");
  const data = arr(await getJson<any>(u.toString(), { timeoutMs: 12000 }));
  return data.map((d: any) => {
    const h = d.hourly, m: HourMap<MarineHour> = new Map();
    h.time.forEach((t: string, i: number) => {
      m.set(localToEpoch(t), {
        swellFt: h.swell_wave_height?.[i] ?? null, swellPeriod: h.swell_wave_period?.[i] ?? null, swellDir: h.swell_wave_direction?.[i] ?? null,
        swell2Ft: h.secondary_swell_wave_height?.[i] ?? null, swell2Period: h.secondary_swell_wave_period?.[i] ?? null, swell2Dir: h.secondary_swell_wave_direction?.[i] ?? null,
        chopFt: h.wind_wave_height?.[i] ?? null, chopPeriod: h.wind_wave_period?.[i] ?? null, chopDir: h.wind_wave_direction?.[i] ?? null,
        waveFt: h.wave_height?.[i] ?? null,
        seaF: cToF(h.sea_surface_temperature?.[i]), seaLevelFt: h.sea_level_height_msl?.[i] ?? null,
      });
    });
    return m;
  });
}

/** Open-Meteo Forecast API (free, no key): hourly wind + air temp. */
export async function fetchOpenMeteoWind(points: LatLon[]): Promise<{ hours: HourMap<WindHour>; current: WindHour | null }[]> {
  const u = new URL("https://api.open-meteo.com/v1/forecast");
  u.searchParams.set("latitude", points.map((p) => p.lat).join(","));
  u.searchParams.set("longitude", points.map((p) => p.lon).join(","));
  u.searchParams.set("hourly", "temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m");
  u.searchParams.set("current", "temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m");
  u.searchParams.set("wind_speed_unit", "mph");
  u.searchParams.set("temperature_unit", "fahrenheit");
  u.searchParams.set("timezone", TZ);
  u.searchParams.set("forecast_days", "7");
  const data = arr(await getJson<any>(u.toString(), { timeoutMs: 12000 }));
  return data.map((d: any) => {
    const h = d.hourly, hours: HourMap<WindHour> = new Map();
    h.time.forEach((t: string, i: number) => hours.set(localToEpoch(t), {
      windMph: h.wind_speed_10m?.[i] ?? null, gustMph: h.wind_gusts_10m?.[i] ?? null, windDir: h.wind_direction_10m?.[i] ?? null, airF: h.temperature_2m?.[i] ?? null,
    }));
    const c = d.current;
    return { hours, current: c ? { windMph: c.wind_speed_10m ?? null, gustMph: c.wind_gusts_10m ?? null, windDir: c.wind_direction_10m ?? null, airF: c.temperature_2m ?? null } : null };
  });
}

/** NWS api.weather.gov hourly forecast (free; REQUIRES a User-Agent). Fallback for wind/air temp. */
export async function fetchNwsWind(p: LatLon): Promise<HourMap<WindHour>> {
  const headers = { Accept: "application/geo+json" };
  const pt = await getJson<any>(`https://api.weather.gov/points/${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, { headers, timeoutMs: 9000 });
  const fc = await getJson<any>(pt.properties.forecastHourly, { headers, timeoutMs: 12000 });
  const m: HourMap<WindHour> = new Map();
  for (const per of fc.properties.periods ?? []) {
    const speeds = String(per.windSpeed ?? "").match(/\d+/g)?.map(Number) ?? [];
    const t = Date.parse(per.startTime);
    m.set(t - (t % 3_600_000), {
      windMph: speeds.length ? Math.max(...speeds) : null, gustMph: null,
      windDir: compassToDeg(per.windDirection),
      airF: per.temperatureUnit === "C" ? cToF(per.temperature) : per.temperature ?? null,
    });
  }
  return m;
}

/** NOAA CO-OPS high/low tide predictions (free, no key). */
export async function fetchTides(station: string, now = Date.now()): Promise<TideEvent[]> {
  const u = new URL("https://api.tidesandcurrents.noaa.gov/api/prod/datagetter");
  Object.entries({
    product: "predictions", application: "surf-check", station, datum: "MLLW", units: "english",
    time_zone: "lst_ldt", interval: "hilo", format: "json", begin_date: ymdCompact(now - DAY), range: String(24 * 9),
  }).forEach(([k, v]) => u.searchParams.set(k, v));
  const d = await getJson<any>(u.toString(), { timeoutMs: 10000 });
  if (!d.predictions) throw new Error(d.error?.message ?? "no tide predictions");
  return d.predictions.map((p: any) => ({ t: localToEpoch(p.t), ft: Math.round(parseFloat(p.v) * 100) / 100, type: p.type === "H" ? "H" : "L" }));
}

/** NDBC realtime buoy text feed (free). e.g. 46253 San Pedro South, 46222 San Pedro. */
export async function fetchBuoy(id: string, name: string): Promise<BuoyObs> {
  const txt = await getText(`https://www.ndbc.noaa.gov/data/realtime2/${id}.txt`, { timeoutMs: 9000 });
  const lines = txt.split("\n").filter(Boolean);
  const cols = lines[0].replace(/^#/, "").trim().split(/\s+/);
  const rows = lines.filter((l) => !l.startsWith("#")).map((l) => l.trim().split(/\s+/));
  const val = (row: string[], c: string) => { const v = row[cols.indexOf(c)]; return v == null || v === "MM" ? null : parseFloat(v); };
  const waveRow = rows.find((r) => val(r, "WVHT") != null) ?? rows[0];
  const tempRow = rows.find((r) => val(r, "WTMP") != null);
  const [Y, M, D, h, mi] = waveRow.slice(0, 5).map(Number);
  const wv = val(waveRow, "WVHT");
  return {
    id, name, t: Date.UTC(Y, M - 1, D, h, mi),
    waveFt: wv == null ? null : Math.round(wv * 3.28084 * 10) / 10,
    periodS: val(waveRow, "DPD"), dir: val(waveRow, "MWD"),
    waterF: tempRow ? cToF(val(tempRow, "WTMP")) : null,
  };
}
