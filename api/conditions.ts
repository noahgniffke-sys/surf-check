// GET /api/conditions[?spot=<id>][&full=1][&fresh=1]
// Lean live snapshot for every spot (now, verdict, board, windows, tides, 24h score strip).
// Per-spot 48h curves + 7-day forecast: /api/spot?id=<id> (or ?spot=<id> here). CDN-cached 15 min.
import { getSnapshot, leanSnapshot } from "./_lib/build.js";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=600",
  "Access-Control-Allow-Origin": "*",
};

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  try {
    const snap = await getSnapshot(url.searchParams.get("fresh") === "1");
    const spotId = url.searchParams.get("spot");
    const body = spotId ? { ...snap, spots: snap.spots.filter((s) => s.id === spotId) } : url.searchParams.get("full") === "1" ? snap : leanSnapshot(snap);
    return new Response(JSON.stringify(body), { headers: HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
  }
}
