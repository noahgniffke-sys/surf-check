// Chat-style command parsing + fuzzy spot matching. Pure, UI-agnostic.
import { REGIONS, ZONES } from "../../api/_lib/spots";

export interface SpotRef { id: string; name: string; shortName: string; aliases: string[]; area?: string; region?: string }
export type Command =
  | { kind: "mine" }
  | { kind: "all" }
  | { kind: "best" }
  | { kind: "board"; board: "thruster" | "groveler" }
  | { kind: "group"; label: string; ids: string[] }
  | { kind: "spot"; spotId: string; query: string }
  | { kind: "unknown-spot"; query: string }
  | { kind: "forecast"; spotId: string | null; query: string }
  | { kind: "help" };

export function normalize(s: string): string {
  return s.toLowerCase().replace(/street/g, "st").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function similarity(q: string, c: string): number {
  if (q === c) return 1;
  const digitsQ = q.match(/\d+/g)?.join(","), digitsC = c.match(/\d+/g)?.join(",");
  if (digitsQ && digitsC && digitsQ !== digitsC) return 0; // "17th" must never match "18th"
  if (c.startsWith(q) || q.startsWith(c)) return 0.92;
  if (c.includes(q) || q.includes(c)) return 0.85;
  const qt = q.split(" "), ct = c.split(" ");
  const overlap = qt.filter((t) => ct.includes(t)).length / Math.max(qt.length, ct.length);
  const lev = 1 - levenshtein(q, c) / Math.max(q.length, c.length);
  return Math.max(overlap * 0.8, lev);
}

export function matchSpot<T extends SpotRef>(query: string, spots: T[]): { spot: T; score: number } | null {
  const q = normalize(query).replace(/^the /, "");
  if (!q) return null;
  let best: { spot: T; score: number } | null = null;
  for (const s of spots) {
    for (const c of [s.name, s.shortName, s.id.replace(/-/g, " "), ...s.aliases].map(normalize)) {
      const sc = similarity(q, c.replace(/^the /, ""));
      if (!best || sc > best.score) best = { spot: s, score: sc };
    }
  }
  return best && best.score >= 0.6 ? best : null;
}

/** Text filter for the spot list: matches name, area, region and nicknames. */
export function spotMatchesQuery(s: SpotRef & { regionLabel?: string }, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const hay = normalize([s.name, s.shortName, s.area ?? "", s.regionLabel ?? "", ...s.aliases].join(" | "));
  if (hay.includes(q)) return true;
  const tokens = hay.split(" ");
  return q.split(" ").every((w) => tokens.some((t) => t.startsWith(w)));
}

export function parseCommand(input: string, spots: SpotRef[]): Command {
  const n = normalize(input);
  if (!n || n === "help" || n === "?") return { kind: "help" };
  const m = n.match(/^(?:(?:ca |california )?surf ?reports?|surf ?check|check|surf|sc)\b ?(.*)$/);
  const fc = n.match(/^(?:(?:\d+ ?day|two week|2 ?weeks?|weekly|long range|extended) )?(?:forecast|outlook)\b ?(.*)$/) ?? n.match(/^(?:for the |over the |in the )?(?:next )?(?:2|two) weeks?\b ?(.*)$/) ?? n.match(/^next week\b ?(.*)$/);
  if (fc) {
    let q = fc[1].replace(/^(?:for|at|in) /, "").replace(/^(?:the )?(?:next )?(?:2|two) weeks? /, "").replace(/ forecast$/, "").trim();
    if (/^(?:surf|report|check)$/.test(q)) q = "";
    if (!q || /^(my|mine|here|me)$/.test(q)) return { kind: "forecast", spotId: null, query: q };
    const hit = matchSpot(q, spots);
    return { kind: "forecast", spotId: hit ? hit.spot.id : null, query: q };
  }
  const rest = (m ? m[1] : n).trim().replace(/ spots?$/, (x) => (/(grovel|thruster|fish)/.test(n) ? x : ""));
  if (m && !rest) return { kind: "mine" };
  if (/^(my|mine|my spots|favorites|favourites|favs?|starred)$/.test(rest)) return { kind: "mine" };
  if (/^(all|everything|all spots|everywhere)$/.test(rest)) return { kind: "all" };
  if (/^(what s |whats |where s |wheres )?(the )?(best|top)( spot| one| surf)?( right)?( now| today)?$/.test(rest)) return { kind: "best" };
  if (/grovel|\bfish\b|small board/.test(rest)) return { kind: "board", board: "groveler" };
  if (/thruster|shortboard|short board|3 fin|three fin|tri fin/.test(rest)) return { kind: "board", board: "thruster" };
  const region = REGIONS.find((r) => r.aliases.includes(rest) || normalize(r.label) === rest);
  if (region) return { kind: "group", label: region.label, ids: spots.filter((s) => s.region === region.id).map((s) => s.id) };
  const zone = ZONES.find((z) => z.aliases.includes(rest));
  if (zone) return { kind: "group", label: zone.label, ids: spots.filter((s) => s.region && (zone.regions as string[]).includes(s.region)).map((s) => s.id) };
  const hit = matchSpot(rest, spots);
  if (hit && hit.score === 1) return { kind: "spot", spotId: hit.spot.id, query: rest };
  const city = spots.filter((s) => s.area && (normalize(s.area) === rest || normalize(s.area).startsWith(rest + " ")));
  if (city.length) return { kind: "group", label: city[0].area!, ids: city.map((s) => s.id) };
  if (hit) return { kind: "spot", spotId: hit.spot.id, query: rest };
  return m ? { kind: "unknown-spot", query: rest } : { kind: "help" };
}
