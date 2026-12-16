// Plain-English explainer: turns one hour of a spot's numbers into beginner-friendly sentences.
import type { BoardRec, HourPoint, Nearshore, SpotSnapshot, VerdictLevel } from "../../api/_lib/types";
import { boardFor, levelFromScore } from "../../api/_lib/scoring";
import { compass } from "../../api/_lib/geo";
import { esc, ftToM, getUnits, HOUR, mphToKt, windClass, type Units } from "./format";

export interface ExplainRow { key: "waves" | "wind" | "tide" | "bottom"; icon: string; title: string; text: string[] }
export interface Explanation { when: string; rows: ExplainRow[] }

export interface ExplainOpts {
  /** Selected hour (scrubber); null/undefined = now. */
  t?: number | null;
  nearshore?: Nearshore | null;
  units?: Units;
  now?: number;
}

const DIRS: Record<string, string> = { N: "north", NNE: "north-northeast", NE: "northeast", ENE: "east-northeast", E: "east", ESE: "east-southeast", SE: "southeast", SSE: "south-southeast", S: "south", SSW: "south-southwest", SW: "southwest", WSW: "west-southwest", W: "west", WNW: "west-northwest", NW: "northwest", NNW: "north-northwest" };
const dirWord = (d: number | null | undefined) => (d == null ? "" : DIRS[compass(d)] ?? compass(d));

function fmt(units: Units) {
  const len = (ft: number, digits = 1) => (units === "us" ? ft.toFixed(digits) + " ft" : ftToM(ft).toFixed(digits) + " m");
  const range = (lo: number, hi: number) => (units === "us" ? lo + "–" + hi + " ft" : ftToM(lo).toFixed(1) + "–" + ftToM(hi).toFixed(1) + " m");
  const wind = (mph: number) => (units === "us" ? Math.round(mph) + " mph" : Math.round(mphToKt(mph)) + " kt");
  return { len, range, wind };
}

/** How big the waves feel on a person standing in the water (face height). */
export function sizeFeel(ft: number): string {
  if (ft < 1) return "basically flat – barely ankle-high ripples";
  if (ft < 1.5) return "about ankle- to knee-high – tiny";
  if (ft < 2.5) return "about knee- to thigh-high – small";
  if (ft < 3.5) return "about waist-high – small but fun";
  if (ft < 4.5) return "about chest- to shoulder-high – solid, punchy waves";
  if (ft < 5.5) return "about head-high – powerful waves";
  if (ft < 8) return "overhead – big, serious surf";
  return "well overhead – huge, expert-only surf";
}

export function periodExplain(p: number | null): string {
  if (p == null) return "";
  const s = Math.round(p);
  const r = Math.round(p);
  if (r >= 14) return "The " + s + "-second period means a long-range groundswell: it traveled far across the ocean, so it brings more push and power, with longer quiet gaps (lulls) between sets of waves.";
  if (r >= 10) return "The " + s + "-second period means a mid-period swell: a decent mix of power and frequency – more organized than local chop, but not the strongest groundswell.";
  return "The " + s + "-second period means short-period local wind swell: waves arrive close together and are weaker and bumpier, with less push.";
}

function wavesRow(h: HourPoint, u: ReturnType<typeof fmt>): string[] {
  const out: string[] = [];
  out.push("Surf is about " + u.range(h.surfLo, h.surfHi) + " on the face – " + sizeFeel(h.surfFt) + ".");
  const useSecond = h.dominant === 2 && h.swell2Ft != null;
  const mainFt = useSecond ? h.swell2Ft : h.swellFt, mainP = useSecond ? h.swell2Period : h.swellPeriod, mainD = useSecond ? h.swell2Dir : h.swellDir;
  if (mainFt != null) {
    out.push((useSecond ? "The main energy comes from the secondary swell: " : "The main (primary) swell is ") + u.len(mainFt) + (mainD != null ? " coming from the " + dirWord(mainD) : "") + ". " + periodExplain(mainP));
  }
  if (useSecond && h.swellFt != null) {
    out.push("On top of that, the primary swell (" + u.len(h.swellFt) + (h.swellPeriod != null ? " at " + Math.round(h.swellPeriod) + " seconds" : "") + (h.swellDir != null ? " from the " + dirWord(h.swellDir) : "") + ") is smaller here, but it can make waves arrive from a slightly different angle.");
  } else if (h.swell2Ft != null && h.swell2Ft >= 0.4) {
    out.push("A second swell (" + u.len(h.swell2Ft) + (h.swell2Period != null ? " at " + Math.round(h.swell2Period) + " seconds" : "") + (h.swell2Dir != null ? " from the " + dirWord(h.swell2Dir) : "") + ") is also running, which adds a bit of size and can make the peaks less tidy.");
  }
  if (h.chopFt != null && h.chopFt >= 0.3) {
    out.push("Local wind chop of about " + u.len(h.chopFt) + " is mixed in" + (h.chopDir != null ? " from the " + dirWord(h.chopDir) : "") + ", which adds small bumps on the surface.");
  }
  return out.map((x) => x.replace(/\s+/g, " ").trim());
}

function windRow(h: HourPoint, u: ReturnType<typeof fmt>): string[] {
  if (h.windMph == null) return ["Wind data isn't available for this hour."];
  const cls = windClass(h);
  const speed = u.wind(h.windMph);
  const from = h.windDir != null ? " from the " + dirWord(h.windDir) : "";
  const gust = h.gustMph != null && h.gustMph >= h.windMph + 5 ? " (gusting to " + u.wind(h.gustMph) + ")" : "";
  if (cls === "glassy") return ["Wind is very light at " + speed + from + gust + " – that's called glassy. The water looks smooth like glass, so waves stay clean and well-shaped."];
  const d = h.windDetail ?? h.windCat ?? "";
  const strong = h.windMph >= 15;
  let what: string;
  if (d === "offshore") what = "Offshore means the wind blows from the beach out toward the ocean. It holds wave faces up and smooths them, so waves look clean and organized" + (strong ? " – though a wind this strong can blow spray in your face and make paddling out harder." : ".");
  else if (d === "cross-offshore") what = "Cross-offshore means the wind blows mostly out to sea but at an angle along the beach. It usually keeps waves fairly clean, with maybe a little texture.";
  else if (d === "cross-shore" || h.windCat === "cross-shore") what = "Cross-shore means the wind blows sideways along the beach. It adds some bumps and can make waves a bit uneven" + (strong ? ", and at this strength it gets choppy." : ".");
  else if (d === "cross-onshore") what = "Cross-onshore means the wind blows in from the ocean at an angle. It pushes on the waves and roughs up the surface, so expect some bump.";
  else what = "Onshore means the wind blows in from the ocean toward the beach. It pushes waves over early and makes the surface bumpy and choppy" + (strong ? " – at this strength it can blow the surf out completely." : ".");
  return ["Wind is " + speed + from + gust + ". " + what];
}

function tideRow(h: HourPoint, s: SpotSnapshot, rising: boolean | null, u: ReturnType<typeof fmt>): string[] {
  if (h.tideFt == null) return ["Tide data isn't available for this hour."];
  const [lo, hi] = s.tideRange;
  const t = h.tideFt;
  const move = rising == null ? "" : rising ? " and rising" : " and falling";
  const out = ["The tide is " + u.len(t) + move + ". The tide is the water level going up and down through the day; it changes how deep the water is over the sandbar or reef where waves break."];
  const inside = t >= lo && t <= hi;
  const sweet = "This break's sweet spot is roughly " + u.len(lo) + " to " + u.len(hi) + ".";
  if (inside) {
    out.push(sweet + " Right now the tide is inside that range – a good level for waves to break well here.");
  } else if (t < lo) {
    out.push(sweet + " Right now it's lower than that, so the water can be shallow: waves may break fast, close out (break all at once) or feel dumpy.");
    if (rising != null) out.push(rising ? "The tide is rising, so it's moving toward the sweet spot." : "The tide is still falling, so it's moving further away from the sweet spot for now.");
  } else {
    out.push(sweet + " Right now it's higher than that, so deeper water can make waves softer, slower, or break right on the sand (a shorebreak).");
    if (rising != null) out.push(rising ? "The tide is still rising, so it's moving further away from the sweet spot for now." : "The tide is falling, so it's moving toward the sweet spot.");
  }
  return out;
}

function bottomRow(s: SpotSnapshot, h: HourPoint, isNow: boolean, nearshore: Nearshore | null | undefined, u: ReturnType<typeof fmt>): string[] {
  const out: string[] = [];
  if (nearshore) {
    out.push("The CDIP nearshore number (" + u.len(nearshore.hsFt) + (nearshore.tpS != null ? " at " + Math.round(nearshore.tpS) + " seconds" : "") + ") comes from a Scripps model of the waves in about 10 m (33 ft) of water just outside the lineup, after underwater reefs and the shape of the coast have bent and changed the swell.");
  }
  const level: VerdictLevel = isNow ? s.verdict.level : levelFromScore(h.score);
  const board: BoardRec = isNow ? s.board : boardFor(h);
  const verdict = level === "go"
    ? "Bottom line: Go. If you walked down to the beach " + (isNow ? "right now" : "at this hour") + ", you'd likely find fun, rideable surf."
    : level === "caution"
      ? "Bottom line: Caution. It's surfable, but something isn't ideal (size, wind, tide or conditions), so check the water first and be picky about waves."
      : "Bottom line: Stay out for now. Conditions are poor" + (h.surfFt < 1 ? " – basically flat" : "") + ", so it's probably not worth paddling out" + (isNow ? " right now" : " at this hour") + ".";
  out.push(verdict + " Score: " + h.score.toFixed(1) + " out of 10.");
  out.push(board.pick === "thruster"
    ? "Board pick: a thruster (a regular 3-fin shortboard) – the waves have enough size or push for a board that turns and holds well."
    : "Board pick: a groveler (a shorter, wider, floatier board like a 6'2\" fish) – it paddles easily and keeps speed in smaller or weaker waves.");
  if (!h.daylight) out.push("Note: it's dark at this hour.");
  return out;
}

/** Build the plain-English breakdown for a spot at a given hour. */
export function explainSpot(s: SpotSnapshot, opts: ExplainOpts = {}): Explanation {
  const units = opts.units ?? getUnits();
  const u = fmt(units);
  const t = opts.t ?? null;
  const h = t == null ? s.now : s.hours.find((x) => x.t === t) ?? s.now;
  if (!h) return { when: "", rows: [] };
  const isNow = t == null || !s.hours.some((x) => x.t === t);
  let rising: boolean | null;
  if (isNow) rising = s.tideRising;
  else { const next = s.hours.find((x) => x.t === h.t + HOUR); rising = next?.tideFt != null && h.tideFt != null ? next.tideFt > h.tideFt : null; }
  const ns = isNow ? (opts.nearshore !== undefined ? opts.nearshore : s.nearshore ?? null) : null;
  return {
    when: isNow ? "now" : "selected hour",
    rows: [
      { key: "waves", icon: "🌊", title: "Waves & Swell", text: wavesRow(h, u) },
      { key: "wind", icon: "💨", title: "Wind", text: windRow(h, u) },
      { key: "tide", icon: "🌙", title: "Tide", text: tideRow(h, s, rising, u) },
      { key: "bottom", icon: "✅", title: ns ? "Nearshore & Bottom Line" : "Bottom Line", text: bottomRow(s, h, isNow, ns, u) },
    ],
  };
}

/** Full section for the bottom of a spot's Overview & Windows tab. */
export function explainSection(s: SpotSnapshot, t: number | null): string {
  const ex = explainSpot(s, { t });
  if (!ex.rows.length) return "";
  return '<section class="explain" id="explain" aria-label="What this actually means">' +
    '<div class="explain-head"><h3>What this actually means</h3><p class="muted small">Plain-English breakdown of the numbers above' + (ex.when === "now" ? "" : " for the selected hour") + "</p></div>" +
    '<div class="explain-grid">' + ex.rows.map((r) => '<div class="ex-card ex-' + r.key + '"><h4><span aria-hidden="true">' + r.icon + "</span> " + esc(r.title) + "</h4>" + r.text.map((p) => "<p>" + esc(p) + "</p>").join("") + "</div>").join("") + "</div></section>";
}

/** Compact summary placed at the bottom of a chat spot report (always for "now"). */
export function explainSummary(s: SpotSnapshot, units: Units = getUnits()): string {
  const ex = explainSpot(s, { t: null, units });
  if (!ex.rows.length) return "";
  return '<div class="explain explain-compact"><div class="explain-head"><h4>Plain-English summary</h4><p class="muted small">What these numbers mean, in simple terms</p></div>' +
    '<dl class="ex-list">' + ex.rows.map((r) => '<div class="ex-item"><dt><span aria-hidden="true">' + r.icon + "</span> " + esc(r.title) + "</dt><dd>" + r.text.map(esc).join(" ") + "</dd></div>").join("") + "</dl></div>";
}
