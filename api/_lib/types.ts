// Shared data contract between the API (server) and the UI (client / future native app).
export type RegionId = "norcal" | "santa-cruz" | "central" | "sb-ventura" | "la" | "north-oc" | "newport" | "south-oc" | "sd" | "baja-norte" | "baja-sur";
export type WindCategory = "offshore" | "cross-shore" | "onshore";
export type VerdictLevel = "go" | "caution" | "stay";
export type BoardPick = "thruster" | "groveler";

export interface TideEvent { t: number; ft: number; type: "H" | "L" }

export interface HourPoint {
  t: number;              // epoch ms (start of hour)
  surfFt: number;         // estimated breaking face height at the spot
  surfLo: number;
  surfHi: number;
  waveFt: number | null;  // combined significant wave height (model)
  swellFt: number | null; // primary swell height (model)
  swellPeriod: number | null;
  swellDir: number | null; // degrees, direction swell comes FROM
  swell2Ft: number | null; // secondary swell (model)
  swell2Period: number | null;
  swell2Dir: number | null;
  chopFt: number | null;   // local wind waves
  chopPeriod: number | null;
  chopDir: number | null;
  dominant: 1 | 2;         // which swell drives the surf estimate (2 = secondary)
  windMph: number | null;
  gustMph: number | null;
  windDir: number | null;  // degrees, direction wind comes FROM
  windCat: WindCategory | null;
  windDetail: string | null;
  airF: number | null;
  seaF: number | null;
  tideFt: number | null;
  score: number;           // 0-10 surfability
  daylight: boolean;
}

export interface SurfWindow { start: number; end: number; score: number; surf: string; wind: string; past: boolean }

export interface DayForecast {
  date: string; label: string;
  surfLo: number; surfHi: number;
  swellPeriod: number | null; swellDir: number | null;
  bestScore: number; bestHour: number | null;
  amWindMph: number | null; amWindDir: number | null; amWindCat: WindCategory | null;
  tides: TideEvent[];
  level: VerdictLevel; board: BoardPick;
  airHiF: number | null; seaF: number | null;
}

export interface TowerNote { name: string; override: string | null; isClosed: boolean; stingrays: number; jellyfish: number; rescues: number }

export interface LifeguardReport {
  ok: boolean; fetchedAt: number; agency: string;
  hazard: string | null;
  bulletins: { title: string; message: string; urgency: string | null; createdAt: string | null }[];
  towers: TowerNote[];
  flaggedTowers: TowerNote[];
  notes: string[];
  phone: string | null;
  sourceUrls: string[];
  error?: string;
}

export interface BuoyObs { id: string; name: string; t: number; waveFt: number | null; periodS: number | null; dir: number | null; waterF: number | null }

export interface Verdict { level: VerdictLevel; label: string; reasons: string[] }
export interface BoardRec { pick: BoardPick; label: string; reason: string }

export interface SpotSnapshot {
  id: string; name: string; shortName: string; area: string;
  region: RegionId; regionLabel: string;
  lat: number; lon: number; facing: number; aliases: string[];
  tideStation: string; tideStationName: string;
  now: HourPoint | null;
  tideRising: boolean | null;
  nextTides: TideEvent[];
  todayTides: TideEvent[];
  verdict: Verdict;
  board: BoardRec;
  /** false in the lean /api/conditions list: hours + daily are empty until /api/spot?id= is fetched. */
  full: boolean;
  /** Today's 24 hourly scores from local midnight: [score, daylight 1/0]. Always present (drives the card bar). */
  strip: [number, number][];
  /** Best remaining daylight window today (null when the day is done). */
  rest: SurfWindow | null;
  hours: HourPoint[];      // today 00:00 local -> +48h
  /** Only on /api/spot: 14-day daily forecast (null if the long-range sources failed). */
  forecast14?: import("./forecast14.js").Forecast14 | null;
  windows: SurfWindow[];   // top 3 for today
  daily: DayForecast[];    // up to 7 days
  lifeguard: { agency: string; hazard: string | null; towers: TowerNote[] } | null;
  notes: string[];
  /** Verified public live-cam page (HTTP 200), if any. */
  camUrl: string | null;
  /** Nearest Scripps CDIP MOP alongshore point (California only). */
  cdipMop: string | null;
  /** Only on /api/spot: CDIP nearshore reading (null if unavailable or THREDDS was slow). */
  nearshore?: Nearshore | null;
  /** Tide sweet spot for this break (ft, MLLW; modeled spots: relative to mean sea level). */
  tideRange: [number, number];
}

/** Scripps CDIP MOP nearshore model (10 m depth, refraction + shoaling included). */
export interface Nearshore {
  mop: string; depthM: number; lat: number; lon: number;
  t: number; hsFt: number; tpS: number | null; dpDeg: number | null;
  series: { t: number; hsFt: number; tpS: number | null; dpDeg: number | null }[];
  url: string;
}

export interface SourceStatus { id: string; name: string; ok: boolean; detail: string }

export interface Snapshot {
  generatedAt: number;
  timezone: string;
  /** Local midnight (epoch ms) of the snapshot's day. */
  dayStart: number;
  sun: { sunrise: number; sunset: number };
  spots: SpotSnapshot[];
  buoy: BuoyObs | null;
  lifeguard: LifeguardReport | null;
  sources: SourceStatus[];
}
