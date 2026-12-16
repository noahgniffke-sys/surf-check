// GET /api/conditions[?spot=<id>][&fresh=1]
// Aggregated live snapshot for all spots. Cached on Vercel's CDN for 15 min.
import { getSnapshot } from "./_lib/build.js";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  try {
    const snap = await getSnapshot(url.searchParams.get("fresh") === "1");
    const spotId = url.searchParams.get("spot");
    const body = spotId ? { ...snap, spots: snap.spots.filter((s) => s.id === spotId) } : snap;
    return new Response(JSON.stringify(body), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=1800",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
}
