// Transparent, rule-based scoring. Pure functions only (no I/O) so they can be unit tested
// and reused on-device later.
import { angDiff, compass } from "./geo.js";
import type { BoardRec, HourPoint, SurfWindow, Verdict, VerdictLevel, WindCategory } from "./types.js";
import type { SpotConfig } from "./spots.js";

export interface WindClass { cat: WindCategory; detail: string; quality: "good" | "fair" | "poor" }

/** Classify wind relative to the beach. fromDeg = direction the wind blows FROM. */
export function classifyWind(fromDeg: number, mph: number, facing: number): WindClass {
  const d = angDiff(fromDeg, (facing + 180) % 360); // 0 = straight offshore, 180 = straight onshore
  const cat: WindCategory = d <= 60 ? "offshore" : d >= 120 ? "onshore" : "cross-shore";
  let detail = d <= 30 ? "offshore" : d <= 60 ? "cross-offshore" : d < 120 ? "cross-shore" : d < 150 ? "cross-onshore" : "onshore";
  if (mph < 4) detail = "light " + detail;
  return { cat, detail, quality: windQuality(cat, mph) };
}

export function windQuality(cat: WindCategory, mph: number): "good" | "fair" | "poor" {
  if (mph < 5) return "good";
  if (cat === "offshore") return mph <= 18 ? "good" : "fair";
  if (cat === "cross-shore") return mph <= 8 ? "fair" : "poor";
  return mph <= 6 ? "fair" : "poor";
}

/** Rough breaking-face estimate from offshore model swell. Documented in README. */
export function estimateSurf(
  swellFt: number | null, periodS: number | null, swellDir: number | null, waveFt: number | null, spot: Pick<SpotConfig, "facing" | "swellBoost">,
): { ft: number; lo: number; hi: number } {
  const base = Math.max(swellFt ?? 0, (waveFt ?? 0) * 0.8);
  const p = periodS ?? 8;
  const periodFactor = p < 7 ? 0.7 : p < 9 ? 0.9 : p < 11 ? 1.05 : p < 13 ? 1.25 : p < 16 ? 1.45 : 1.6;
  let exposure = 1;
  if (swellDir != null) {
    const d = angDiff(swellDir, spot.facing);
    exposure = d <= 30 ? 1 : d <= 60 ? 0.85 : d <= 90 ? 0.6 : 0.35;
    const b = spot.swellBoost;
    if (b && swellDir >= b.from && swellDir <= b.to) exposure *= b.factor;
  }
  const ft = Math.round(base * periodFactor * exposure * 10) / 10;
  const lo = Math.max(0, Math.floor(ft * 0.85));
  const hi = Math.max(lo + 1, Math.round(ft * 1.15));
  return { ft, lo, hi };
}

export function sizeScore(ft: number, maxGoodFt: number): number {
  if (ft < 0.8) return 0.5;
  if (ft < 1.5) return 2.5;
  if (ft < 2.5) return 4;
  if (ft <= maxGoodFt) return 6 + Math.min(2.5, ft - 2.5);
  if (ft <= maxGoodFt + 2) return 5;
  return 2;
}

export function periodAdj(p: number | null): number {
  if (p == null) return 0;
  return p < 7 ? -1.5 : p < 9 ? -0.5 : p < 12 ? 0.5 : 1;
}

export function windAdj(cat: WindCategory | null, mph: number | null): number {
  if (cat == null || mph == null) return 0;
  if (mph < 5) return 1;
  if (cat === "offshore") return mph <= 15 ? 1 : 0;
  if (cat === "cross-shore") return mph <= 8 ? 0 : mph <= 14 ? -1.5 : -2.5;
  return mph <= 6 ? -0.5 : mph <= 12 ? -2 : -3.5;
}

export function tideAdj(tideFt: number | null, range: [number, number]): number {
  if (tideFt == null) return 0;
  return tideFt < range[0] || tideFt > range[1] ? -0.75 : 0.25;
}

export function scoreHour(
  h: Pick<HourPoint, "surfFt" | "swellPeriod" | "windCat" | "windMph" | "tideFt">,
  spot: Pick<SpotConfig, "maxGoodFt" | "tideRange">,
): number {
  const s = sizeScore(h.surfFt, spot.maxGoodFt) + periodAdj(h.swellPeriod) + windAdj(h.windCat, h.windMph) + tideAdj(h.tideFt, spot.tideRange);
  return Math.round(Math.max(0, Math.min(10, s)) * 10) / 10;
}

const RANK: Record<VerdictLevel, number> = { go: 0, caution: 1, stay: 2 };
export const VERDICT_LABEL: Record<VerdictLevel, string> = { go: "Go", caution: "Caution", stay: "Stay home" };

export function verdictFor(
  h: HourPoint | null, spot: Pick<SpotConfig, "id" | "maxGoodFt" | "tideRange">,
  lifeguard?: { hazard: string | null; closed?: boolean } | null,
): Verdict {
  if (!h) return { level: "stay", label: VERDICT_LABEL.stay, reasons: ["No live data right now."] };
  let level: VerdictLevel = "go";
  const reasons: string[] = [];
  const bump = (l: VerdictLevel, why: string) => { if (RANK[l] > RANK[level]) level = l; reasons.push(why); };
  const size = `${h.surfLo}–${h.surfHi} ft`;
  const mph = h.windMph ?? 0;

  if (h.surfFt < 1) bump("stay", `Basically flat (${size}).`);
  else if (h.surfFt > spot.maxGoodFt + 2) bump("stay", `Too big for an intermediate here (${size}).`);
  else if (h.surfFt > spot.maxGoodFt) bump("caution", `Overhead-ish for this spot (${size}) – pick your waves.`);
  else if (h.surfFt < 2) bump("caution", `Small (${size}) – groveler fun at best.`);
  else reasons.push(`Rideable size: ${size}.`);

  if (h.swellPeriod != null) {
    if (h.swellPeriod >= 12) reasons.push(`${Math.round(h.swellPeriod)}s groundswell = more push.`);
    else if (h.swellPeriod < 8) bump("caution", `Short-period ${Math.round(h.swellPeriod)}s windswell – weak, mushy.`);
  }

  if (h.windCat && h.windMph != null) {
    const w = `${Math.round(mph)} mph ${compass(h.windDir)} (${h.windDetail})`;
    if (mph < 5) reasons.push(`Light wind, clean: ${w}.`);
    else if (h.windCat === "offshore") reasons.push(mph > 18 ? `Strong offshore ${w} – hard paddling, holds faces up.` : `Offshore and groomed: ${w}.`);
    else if (h.windCat === "onshore" && mph >= 15) bump("stay", `Blown out: ${w}.`);
    else if (h.windCat === "onshore" && mph >= 8) bump("caution", `Onshore bump: ${w}.`);
    else if (h.windCat === "cross-shore" && mph >= 12) bump("caution", `Choppy cross-shore: ${w}.`);
    else reasons.push(`Manageable wind: ${w}.`);
  }

  if (h.tideFt != null && (h.tideFt < spot.tideRange[0] || h.tideFt > spot.tideRange[1]))
    reasons.push(`Tide ${h.tideFt.toFixed(1)} ft is outside this spot's sweet spot (${spot.tideRange[0]}–${spot.tideRange[1]} ft).`);

  if (lifeguard?.closed) bump("stay", "Lifeguards have this area marked closed.");
  if (lifeguard?.hazard) {
    const hz = lifeguard.hazard.toLowerCase();
    if (hz.includes("extreme")) bump("stay", `Newport lifeguards: ${lifeguard.hazard}.`);
    else if (hz.includes("high")) bump("caution", `Newport lifeguards posting ${lifeguard.hazard} (rips/currents).`);
  }
  if (spot.id === "wedge" && h.surfFt >= 2) bump("caution", "The Wedge is a heavy shorebreak – bodysurf/bodyboard zone, sketchy on a board.");

  if (h.score < 3) bump("stay", `Low surf score ${h.score}/10.`);
  else if (h.score < 5) bump("caution", `Marginal surf score ${h.score}/10.`);
  else reasons.push(`Surf score ${h.score}/10.`);

  return { level, label: VERDICT_LABEL[level], reasons };
}

export function boardFor(h: HourPoint | null): BoardRec {
  if (!h) return { pick: "groveler", label: "6'2\" Groveler", reason: "No data – default to the forgiving board." };
  const ft = h.surfFt, p = h.swellPeriod ?? 8, mph = h.windMph ?? 0;
  const poorWind = (h.windCat === "onshore" && mph >= 8) || (h.windCat === "cross-shore" && mph >= 12);
  if (ft >= 3.5) return { pick: "thruster", label: "Thruster (3-fin)", reason: `Chest-high+ (${h.surfLo}–${h.surfHi} ft): you want rail, hold and control.` };
  if (ft >= 2.5 && p >= 10 && !poorWind) return { pick: "thruster", label: "Thruster (3-fin)", reason: `Waist–chest with ${Math.round(p)}s push – punchy enough for the thruster.` };
  const why = ft < 2.5 ? `Small (${h.surfLo}–${h.surfHi} ft) – volume to paddle in and keep speed.`
    : poorWind ? "Wind-affected and mushy – the groveler keeps speed through flat sections."
    : `Weak ${Math.round(p)}s swell – groveler makes it fun.`;
  return { pick: "groveler", label: "6'2\" Groveler", reason: why };
}

/** Top-N non-overlapping 2-hour daylight windows for one day. */
export function pickWindows(dayHours: HourPoint[], now: number, n = 3): SurfWindow[] {
  const day = dayHours.filter((h) => h.daylight);
  const blocks: { start: number; end: number; score: number; best: HourPoint }[] = [];
  for (let i = 0; i + 1 < day.length; i++) {
    const a = day[i], b = day[i + 1];
    if (b.t - a.t !== 3_600_000) continue;
    blocks.push({ start: a.t, end: b.t + 3_600_000, score: Math.round(((a.score + b.score) / 2) * 10) / 10, best: a.score >= b.score ? a : b });
  }
  blocks.sort((x, y) => y.score - x.score || x.start - y.start);
  const picked: typeof blocks = [];
  for (const b of blocks) {
    if (picked.length >= n) break;
    if (picked.some((p) => b.start < p.end && p.start < b.end)) continue;
    picked.push(b);
  }
  return picked.map((b) => ({
    start: b.start, end: b.end, score: b.score,
    surf: `${b.best.surfLo}–${b.best.surfHi} ft`,
    wind: b.best.windMph != null ? `${Math.round(b.best.windMph)} mph ${compass(b.best.windDir)} ${b.best.windDetail ?? ""}`.trim() : "wind n/a",
    past: b.end <= now,
  }));
}

export function levelFromScore(score: number): VerdictLevel { return score >= 5.5 ? "go" : score >= 3.5 ? "caution" : "stay"; }

/** Cosine interpolation between tide extremes. */
export function tideAt(t: number, events: { t: number; ft: number }[]): number | null {
  for (let i = 0; i + 1 < events.length; i++) {
    const a = events[i], b = events[i + 1];
    if (t >= a.t && t <= b.t) {
      const x = (t - a.t) / (b.t - a.t);
      return Math.round((a.ft + (b.ft - a.ft) * (1 - Math.cos(Math.PI * x)) / 2) * 100) / 100;
    }
  }
  return null;
}
