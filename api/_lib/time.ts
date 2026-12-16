export const TZ = "America/Los_Angeles";
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    dtfCache.set(tz, f);
  }
  return f;
}

function parts(epoch: number, tz = TZ) {
  const p: Record<string, string> = {};
  for (const x of dtf(tz).formatToParts(new Date(epoch))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}

/** Offset of tz from UTC in minutes at the given instant (PT: -480 or -420). */
export function tzOffsetMin(epoch: number, tz = TZ): number {
  const p = parts(epoch, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(epoch / 1000) * 1000) / 60000);
}

/** "YYYY-MM-DD[T ]HH:mm" wall-clock time in tz -> epoch ms */
export function localToEpoch(s: string, tz = TZ): number {
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return NaN;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  const off = tzOffsetMin(guess, tz);
  let e = guess - off * 60000;
  const off2 = tzOffsetMin(e, tz);
  if (off2 !== off) e = guess - off2 * 60000;
  return e;
}

export function localDateKey(epoch: number, tz = TZ): string {
  const p = parts(epoch, tz);
  return `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export function localHour(epoch: number, tz = TZ): number { return parts(epoch, tz).h; }

export function startOfLocalDay(epoch: number, tz = TZ): number { return localToEpoch(localDateKey(epoch, tz) + "T00:00", tz); }

export function ymdCompact(epoch: number, tz = TZ): string { return localDateKey(epoch, tz).replace(/-/g, ""); }
