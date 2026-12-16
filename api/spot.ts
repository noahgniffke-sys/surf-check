// GET /api/spot?id=<spotId>
// Full detail for one spot: 48h hourly curve (surf, swells, wind, tide), 7-day forecast, tides, and – for
// California spots – the Scripps CDIP MOP nearshore reading (3.5 s budget, never blocks the response). CDN-cached 15 min.
import { getSnapshot } from "./_lib/build.js";
import { fetchNearshore } from "./_lib/nearshore.js";
import { SPOTS } from "./_lib/spots.js";
import { getForecast14 } from "./_lib/forecast14.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=600",
  "Access-Control-Allow-Origin": "*",
};

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const cfg = SPOTS.find((s) => s.id === id);
  if (!cfg) return new Response(JSON.stringify({ error: `Unknown spot "${id}"`, ids: SPOTS.map((s) => s.id) }), { status: 404, headers: { ...HEADERS, "Cache-Control": "public, s-maxage=3600" } });
  try {
    const nearP = cfg.cdipMop ? fetchNearshore(cfg.cdipMop).catch(() => null) : Promise.resolve(null);
    const snapP = getSnapshot();
    const fcP = snapP.then((snap) => getForecast14(cfg, snap.dayStart)).catch(() => null);
    const [snap, nearshore, forecast14] = await Promise.all([snapP, nearP, fcP]);
    const spot = snap.spots.find((s) => s.id === id)!;
    return new Response(JSON.stringify({ generatedAt: snap.generatedAt, dayStart: snap.dayStart, spot: { ...spot, nearshore, forecast14 } }), { headers: HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
  }
}
