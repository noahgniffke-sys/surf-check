// Chat-style command parsing + fuzzy spot matching. Pure, UI-agnostic.
export interface SpotRef { id: string; name: string; shortName: string; aliases: string[] }
export type Command =
  | { kind: "all" }
  | { kind: "best" }
  | { kind: "board"; board: "thruster" | "groveler" }
  | { kind: "spot"; spotId: string; query: string }
  | { kind: "unknown-spot"; query: string }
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

export function parseCommand(input: string, spots: SpotRef[]): Command {
  const n = normalize(input);
  if (!n || n === "help" || n === "?") return { kind: "help" };
  const m = n.match(/^(?:surf ?check|check|surf|sc)\b ?(.*)$/);
  const rest = m ? m[1].trim() : n;
  if (m && (!rest || rest === "all" || rest === "everything" || rest === "all spots")) return { kind: "all" };
  if (/^(what s |whats |where s |wheres )?(the )?(best|top)( spot| one| surf)?( right)?( now| today)?$/.test(rest)) return { kind: "best" };
  if (/grovel|\bfish\b|small board/.test(rest)) return { kind: "board", board: "groveler" };
  if (/thruster|shortboard|short board|3 fin|three fin|tri fin/.test(rest)) return { kind: "board", board: "thruster" };
  const hit = matchSpot(rest, spots);
  if (hit) return { kind: "spot", spotId: hit.spot.id, query: rest };
  return m ? { kind: "unknown-spot", query: rest } : { kind: "help" };
}
