// Scripps CDIP MOP alongshore model: wave height/period/direction at 10 m depth, ~100 m spacing along
// the California coast, with refraction and shoaling around islands, points and canyons included.
// Read over OPeNDAP ASCII from THREDDS (free, no key). Never allowed to slow /api/spot down.
import { getText } from "./http.js";
import type { Nearshore } from "./types.js";

const BASE = "https://thredds.cdip.ucsd.edu/thredds/dodsC/cdip/model/MOP_alongshore/";
const M_TO_FT = 3.28084;
const TTL_MS = 20 * 60_000, FAIL_TTL_MS = 2 * 60_000;
const cache = new Map<string, { at: number; data: Nearshore | null; ttl: number }>();

export interface MopSeries { time: number[]; hs: number[]; tp: number[]; dp: number[]; lat: number | null; lon: number | null; depth: number | null }

/** Parse an OPeNDAP .ascii response (arrays "name[n]" followed by a CSV row, scalars "name, value"). */
export function parseMopAscii(text: string): MopSeries {
  const body = text.split(/^-{10,}$/m).pop() ?? text;
  const arr = (name: string): number[] => {
    const m = body.match(new RegExp("^" + name + "\\[\\d+\\]\\s*\\n([^\\n]*)", "m"));
    return m ? m[1].split(",").map((x) => Number(x.trim())) : [];
  };
  const scalar = (name: string): number | null => {
    const m = body.match(new RegExp("^" + name + ", ([-\\d.eE]+)", "m"));
    return m ? Number(m[1]) : null;
  };
  return { time: arr("waveTime"), hs: arr("waveHs"), tp: arr("waveTp"), dp: arr("waveDp"), lat: scalar("metaLatitude"), lon: scalar("metaLongitude"), depth: scalar("metaWaterDepth") };
}

const ok = (v: number | undefined, max: number) => v != null && Number.isFinite(v) && v >= 0 && v <= max;

/** Turn a parsed series into the reading closest to "now" + the next 48 h. */
export function toNearshore(mop: string, s: MopSeries, now: number): Nearshore | null {
  const pts = s.time.map((t, i) => ({ t: t * 1000, hs: s.hs[i], tp: s.tp[i], dp: s.dp[i] })).filter((p) => ok(p.hs, 20));
  if (!pts.length) return null;
  const cur = pts.reduce((a, b) => (Math.abs(b.t - now) < Math.abs(a.t - now) ? b : a));
  if (Math.abs(cur.t - now) > 6 * 3_600_000) return null; // stale model run
  const fmt = (p: (typeof pts)[number]) => ({ t: p.t, hsFt: Math.round(p.hs * M_TO_FT * 10) / 10, tpS: ok(p.tp, 40) ? Math.round(p.tp * 10) / 10 : null, dpDeg: ok(p.dp, 360) ? Math.round(p.dp) : null });
  return {
    mop, depthM: s.depth ?? 10, lat: s.lat ?? 0, lon: s.lon ?? 0, ...fmt(cur),
    series: pts.filter((p) => p.t >= now - 3 * 3_600_000 && p.t <= now + 48 * 3_600_000).map(fmt),
    url: `https://thredds.cdip.ucsd.edu/thredds/catalog/cdip/model/MOP_alongshore/catalog.html?dataset=cdip/model/MOP_alongshore/${mop}_forecast.nc`,
  };
}

export async function fetchNearshore(mop: string, now = Date.now(), timeoutMs = 3500): Promise<Nearshore | null> {
  const hit = cache.get(mop);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.data;
  try {
    const txt = await getText(`${BASE}${mop}_forecast.nc.ascii?waveTime,waveHs,waveTp,waveDp,metaLatitude,metaLongitude,metaWaterDepth`, { timeoutMs });
    const data = toNearshore(mop, parseMopAscii(txt), now);
    cache.set(mop, { at: Date.now(), data, ttl: data ? TTL_MS : FAIL_TTL_MS });
    return data;
  } catch {
    cache.set(mop, { at: Date.now(), data: null, ttl: FAIL_TTL_MS });
    return null;
  }
}
