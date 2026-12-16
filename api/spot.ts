// GET /api/spot?id=<spotId>
// Full detail for one spot: 48h hourly curve (surf, swell, wind, tide), 7-day forecast, tides. CDN-cached 15 min.
import { getSnapshot } from "./_lib/build.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=600",
  "Access-Control-Allow-Origin": "*",
};

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  try {
    const snap = await getSnapshot();
    const spot = snap.spots.find((s) => s.id === id);
    if (!spot) return new Response(JSON.stringify({ error: `Unknown spot "${id}"`, ids: snap.spots.map((s) => s.id) }), { status: 404, headers: { ...HEADERS, "Cache-Control": "public, s-maxage=3600" } });
    return new Response(JSON.stringify({ generatedAt: snap.generatedAt, dayStart: snap.dayStart, spot }), { headers: HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
  }
}
