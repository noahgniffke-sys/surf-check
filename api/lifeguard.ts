// GET /api/lifeguard – Newport Beach lifeguard report (scraped + cached 15 min on the CDN).
import { fetchLifeguard } from "./_lib/lifeguard.js";

let memo: { at: number; body: string } | null = null;

export async function GET(): Promise<Response> {
  if (!memo || Date.now() - memo.at > 10 * 60_000) {
    const report = await fetchLifeguard();
    memo = { at: Date.now(), body: JSON.stringify(report) };
  }
  return new Response(memo.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=120, s-maxage=900, stale-while-revalidate=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
