// City of Newport Beach lifeguard report.
// 1) The city's Surf Report page (newportbeachca.gov) – now mostly points to the recorded phone report.
// 2) The lifeguards' live Watchtower feed (the same public data behind safebeachday.com/county/newportbeach):
//    agency-wide hazard level, public bulletins and per-tower flags (closures, stingrays, jellyfish, rescues).
import { getText } from "./http.js";
import type { LifeguardReport, TowerNote } from "./types.js";

export const CITY_SURF_REPORT_URL = "https://www.newportbeachca.gov/government/departments/fire-department/marine-operations-division/surf-report";
export const WATCHTOWER_GRAPHQL = "https://api-yourwatchtower.graphcdn.app/";
export const NEWPORT_AGENCY_ID = "ckzprwps0020915mkrxsgwexs";
// Last-known content of the city page, used when the page can't be fetched from the server.
export const CITY_FALLBACK_PHONE = "949-644-3171";
export const CITY_FALLBACK_NOTES = [
  "Recorded Surf & Weather Report: 949-644-3171 (city page unreachable – last known info).",
  "The Surf Report is updated twice daily at 7:30 a.m. and 2 p.m.",
];
export const SAFE_BEACH_DAY_URL = "https://safebeachday.com/county/newportbeach/";

const QUERY = `query ReadDashboardData($agencyId: ID, $towerIds: [ID!]) {
  readAgencyDashboardData(agencyId: $agencyId, towerIds: $towerIds) {
    id globalOverride timezone
    publicBulletins { id message title createdAt urgency pinOnDashboard }
    towers { towerId override overrideReason platformTowerName stingrays jellyfish rescues isClosed hideFromPublic }
  }
}`;

const decode = (s: string) => s
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#8217;|&rsquo;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

export function htmlToText(html: string): string {
  return decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, ". ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Pull the article body out of the city page and split into short notes. */
export function parseCityReport(html: string): { notes: string[]; phone: string | null } {
  const text = htmlToText(html);
  let body = "";
  const fs = text.search(/Font Size/i);
  const after = fs >= 0 ? text.slice(fs) : text;
  const fp = after.search(/Feedback[\s.]+Print/i);
  if (fp >= 0) {
    body = after.slice(fp).replace(/^Feedback[\s.]+Print/i, "");
    const end = body.search(/Free viewers are required|Sitemap \||View Full Site/i);
    if (end >= 0) body = body.slice(0, end);
  } else {
    // Layout changed: keep only sentences that look like conditions.
    body = text.split(/(?<=[.!?])\s+/).filter((s) => /surf|swell|water temp|wind|rip|current|hazard|visibility|tide/i.test(s) && s.length < 300).join(" ");
  }
  const notes = body
    .replace(/(\d{3}-\d{3}-\d{4})/g, " $1. ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9(])/)
    .map((s) => s.replace(/^[.\s]+/, "").replace(/\s*\.\s*\.+$/, ".").trim())
    .filter((s) => s.length > 3 && s.length < 400 && !/^\(?\d{3}\)?[-. ]\d{3}-\d{4}\.?$/.test(s))
    .slice(0, 12);
  const phone = body.match(/\(?\d{3}\)?[-. ]\d{3}-\d{4}/)?.[0] ?? null;
  return { notes, phone };
}

export function towerNote(t: any): TowerNote {
  return {
    name: String(t.platformTowerName ?? "Tower"), override: t.override ?? null, isClosed: !!t.isClosed,
    stingrays: Number(t.stingrays ?? 0), jellyfish: Number(t.jellyfish ?? 0), rescues: Number(t.rescues ?? 0),
  };
}

export async function fetchLifeguard(): Promise<LifeguardReport> {
  const report: LifeguardReport = {
    ok: false, fetchedAt: Date.now(), agency: "Newport Beach Lifeguards", hazard: null, bulletins: [], towers: [], flaggedTowers: [],
    notes: [], phone: null, sourceUrls: [CITY_SURF_REPORT_URL, SAFE_BEACH_DAY_URL],
  };
  const errors: string[] = [];
  const [city, wt] = await Promise.allSettled([
    getText(CITY_SURF_REPORT_URL, {
      timeoutMs: 12000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 surf-check/1.0",
        Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9",
      },
    }),
    getText(WATCHTOWER_GRAPHQL, {
      method: "POST", timeoutMs: 12000,
      headers: { "Content-Type": "application/json", Origin: "https://safebeachday.com", Referer: SAFE_BEACH_DAY_URL },
      body: JSON.stringify({ query: QUERY, variables: { agencyId: NEWPORT_AGENCY_ID } }),
    }),
  ]);
  if (city.status === "fulfilled") {
    const { notes, phone } = parseCityReport(city.value);
    report.notes = notes; report.phone = phone;
  } else {
    errors.push("city page: " + (city.reason as Error).message);
    report.notes = [...CITY_FALLBACK_NOTES];
    report.phone = CITY_FALLBACK_PHONE;
  }

  if (wt.status === "fulfilled") {
    try {
      const d = JSON.parse(wt.value)?.data?.readAgencyDashboardData;
      if (!d) throw new Error("empty Watchtower response");
      report.hazard = d.globalOverride ?? null;
      report.bulletins = (d.publicBulletins ?? []).map((b: any) => ({ title: b.title ?? "", message: b.message ?? "", urgency: b.urgency ?? null, createdAt: b.createdAt ?? null }));
      report.towers = (d.towers ?? []).filter((t: any) => !t.hideFromPublic).map(towerNote);
      report.flaggedTowers = report.towers.filter((t) => t.override || t.isClosed || t.stingrays > 0 || t.jellyfish > 0 || t.rescues > 0);
    } catch (e) { errors.push("watchtower: " + (e as Error).message); }
  } else errors.push("watchtower: " + (wt.reason as Error).message);

  report.ok = report.hazard != null || report.notes.length > 0;
  if (errors.length) report.error = errors.join("; ");
  return report;
}
