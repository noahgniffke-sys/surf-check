// Spot catalog. facing = compass bearing the beach faces (toward open ocean).
// Wind blowing FROM (facing + 180) is offshore. Coordinates are approximate (±100 m).
export type RegionId = "newport" | "north-oc" | "south-oc" | "la" | "north-sd";

export const REGIONS: { id: RegionId; label: string; short: string; aliases: string[] }[] = [
  { id: "la", label: "LA / South Bay", short: "LA / South Bay", aliases: ["la", "los angeles", "south bay", "la south bay", "malibu area"] },
  { id: "north-oc", label: "North OC", short: "North OC", aliases: ["north oc", "north orange county", "seal beach area", "huntington beach area", "hb area"] },
  { id: "newport", label: "Newport / Balboa", short: "Newport", aliases: ["newport", "newport beach", "newport balboa", "balboa"] },
  { id: "south-oc", label: "South OC", short: "South OC", aliases: ["south oc", "south orange county", "south county"] },
  { id: "north-sd", label: "North San Diego", short: "North SD", aliases: ["north sd", "north san diego", "north county", "san diego", "sd"] },
];

export interface SpotConfig {
  id: string; name: string; shortName: string;
  /** City / beach area shown under the name. */
  area: string;
  region: RegionId;
  lat: number; lon: number; facing: number;
  aliases: string[];
  tideStation: string;
  /** Height (ft) above which an intermediate should be careful here. */
  maxGoodFt: number;
  /** Preferred tide window in ft MLLW. */
  tideRange: [number, number];
  /** Amplify (or damp, factor < 1) swells from this direction band. */
  swellBoost?: { from: number; to: number; factor: number };
  lifeguardAgency: "newport" | null;
  lifeguardTowers: string[];
  notes: string[];
}

/** Noah's original six – starred by default in the UI. */
export const DEFAULT_FAVORITES = ["river-jetty", "wedge", "18th-st", "newport-point", "hsb-tower-4", "hb-pier"];

// NOAA CO-OPS tide stations
const SANTA_MONICA = "9410840", LA_HARBOR = "9410660", NEWPORT = "9410580", LA_JOLLA = "9410230";
export const TIDE_STATIONS: Record<string, string> = {
  [SANTA_MONICA]: "Santa Monica", [LA_HARBOR]: "Los Angeles Outer Harbor", [NEWPORT]: "Newport Bay Entrance", [LA_JOLLA]: "La Jolla",
};

type Opt = Partial<Pick<SpotConfig, "maxGoodFt" | "tideRange" | "swellBoost" | "lifeguardAgency" | "lifeguardTowers" | "shortName">>;
function s(id: string, name: string, area: string, region: RegionId, lat: number, lon: number, facing: number, tideStation: string, aliases: string[], notes: string, o: Opt = {}): SpotConfig {
  return {
    id, name, shortName: o.shortName ?? name, area, region, lat, lon, facing, aliases, tideStation,
    maxGoodFt: o.maxGoodFt ?? 6, tideRange: o.tideRange ?? [1.5, 4.5], swellBoost: o.swellBoost,
    lifeguardAgency: o.lifeguardAgency ?? null, lifeguardTowers: o.lifeguardTowers ?? [], notes: [notes],
  };
}
const nb = (towers: string[]): Opt => ({ lifeguardAgency: "newport", lifeguardTowers: towers });

export const SPOTS: SpotConfig[] = [
  // ---------- LA / South Bay ----------
  s("malibu", "Malibu · First Point", "Malibu", "la", 34.0355, -118.6785, 175, SANTA_MONICA,
    ["malibu", "first point", "1st point", "surfrider", "surfrider beach", "bu"], "World-famous right point; longboard heaven on S swells. Crowded, mostly flat in winter.",
    { shortName: "Malibu", maxGoodFt: 5, tideRange: [1, 4] }),
  s("zuma", "Zuma Beach", "Malibu", "la", 34.0155, -118.8225, 200, SANTA_MONICA,
    ["zuma", "zuma beach", "westward"], "Powerful open beachbreak; takes W and S swell, heavy shorebreak when big."),
  s("venice-breakwater", "Venice Breakwater", "Venice", "la", 33.9822, -118.4735, 245, SANTA_MONICA,
    ["venice", "venice breakwater", "the breakwater", "venice bw"], "Sand-bottom peaks off the breakwater; best on combo swell, mid tide."),
  s("el-porto", "El Porto", "Manhattan Beach", "la", 33.8995, -118.4205, 250, SANTA_MONICA,
    ["el porto", "porto", "manhattan north", "44th st"], "Most consistent South Bay beachbreak, picks up NW and S. Crowded on dawn patrol."),
  s("manhattan-pier", "Manhattan Beach Pier", "Manhattan Beach", "la", 33.8843, -118.4110, 250, SANTA_MONICA,
    ["manhattan", "manhattan pier", "manhattan beach", "mb pier"], "Peaks either side of the pier; mellower than El Porto."),
  s("hermosa-pier", "Hermosa Beach Pier", "Hermosa Beach", "la", 33.8618, -118.4008, 250, SANTA_MONICA,
    ["hermosa", "hermosa pier", "hermosa beach"], "Classic South Bay pier peaks; can get punchy on W swells."),
  s("redondo-breakwater", "Redondo Breakwater", "Redondo Beach", "la", 33.8465, -118.3995, 255, SANTA_MONICA,
    ["redondo", "redondo breakwater", "the bw", "breakwater"], "Heavy, wedgey A-frame on W swells; experienced surfers, sketchy when big.",
    { maxGoodFt: 5 }),

  // ---------- North OC ----------
  s("seal-beach-pier", "Seal Beach Pier", "Seal Beach", "north-oc", 33.7385, -118.1055, 200, LA_HARBOR,
    ["seal", "seal beach", "seal beach pier", "seal pier"], "South-swell magnet by the pier/jetty; shuffle for stingrays in summer.",
    { shortName: "Seal Beach" }),
  s("surfside", "Surfside", "Seal Beach", "north-oc", 33.7275, -118.0875, 210, LA_HARBOR,
    ["surfside", "surfside jetty"], "Jetty-groomed beachbreak; good on S/SW swells."),
  s("anderson-st", "Anderson St", "Sunset Beach", "north-oc", 33.7225, -118.0790, 215, LA_HARBOR,
    ["anderson", "anderson st", "anderson street", "sunset beach"], "Sunset Beach sandbars; uncrowded fun peaks on combo swell."),
  s("bolsa-chica", "Bolsa Chica State Beach", "Huntington Beach", "north-oc", 33.6960, -118.0480, 220, NEWPORT,
    ["bolsa", "bolsa chica", "bolsa chica state beach", "bolsa state beach"], "Long, mellow beachbreak; good beginner/longboard option.",
    { shortName: "Bolsa Chica" }),
  s("hb-cliffs", "Huntington Cliffs · Dog Beach", "Huntington Beach", "north-oc", 33.6740, -118.0235, 225, NEWPORT,
    ["cliffs", "huntington cliffs", "hb cliffs", "dog beach", "the cliffs"], "Below the bluffs; consistent peaks, often a touch bigger than town.",
    { shortName: "HB Cliffs" }),
  s("goldenwest", "Goldenwest", "Huntington Beach", "north-oc", 33.6670, -118.0125, 220, NEWPORT,
    ["goldenwest", "golden west", "goldenwest st"], "Open HB beachbreak between the Cliffs and the pier; works on most swells."),
  s("hb-pier", "Huntington Pier", "Huntington Beach", "north-oc", 33.6555, -118.0005, 215, NEWPORT,
    ["huntington pier", "hb pier", "huntington beach pier", "pier", "huntington", "hb", "surf city", "southside", "northside"],
    "Consistent and crowded; works on most tides. City of HB lifeguards aren't in the Newport report.", { shortName: "HB Pier", tideRange: [1, 5] }),
  s("hsb-tower-4", "Tower 4 · Huntington State Beach", "Huntington Beach", "north-oc", 33.6395, -117.9740, 220, NEWPORT,
    ["tower 4", "tower four", "huntington state", "huntington state beach", "hsb", "state beach", "t4"],
    "Open beachbreak, takes most swell; gets wind early. Huntington State Beach lifeguards (State Parks) aren't in the Newport report.",
    { shortName: "HSB Tower 4", tideRange: [1.5, 5] }),

  // ---------- Newport / Balboa ----------
  s("river-jetty", "River Jetty", "Newport Beach", "newport", 33.6303, -117.9573, 220, NEWPORT,
    ["river jetty", "river jetties", "the river", "santa ana river", "river mouth", "rivermouth", "jetty", "river"],
    "Jetty-protected peaks; best mid tide, can close out on big lows.", nb(["The River", "Tower 74"])),
  s("54th-st", "54th / 56th St", "Newport Beach", "newport", 33.6228, -117.9470, 220, NEWPORT,
    ["56th", "56th st", "54th", "54th st", "54th 56th", "fifty sixth"], "Groin-sculpted West Newport peaks; can be hollow and heavy on S swells.",
    { ...nb(["Tower 52", "Tower 56"]), shortName: "56th St" }),
  s("36th-st", "36th St", "Newport Beach", "newport", 33.6152, -117.9365, 220, NEWPORT,
    ["36th", "36th st", "thirty sixth"], "Shifty Newport beachbreak; good fallback when the groins are packed.", nb(["Tower 36", "Tower 32", "Tower 40"])),
  s("blackies", "Blackies", "Newport Beach", "newport", 33.6083, -117.9305, 220, NEWPORT,
    ["blackies", "blackie s", "21st st", "20th st", "mcfadden", "newport pier"], "Mellow longboard peaks just north of Newport Pier (20th–21st St).",
    { ...nb(["Newport Pier", "McFadden Square", "Tower 22", "Tower 24"]), maxGoodFt: 5 }),
  s("18th-st", "18th St", "Newport Beach", "newport", 33.6058, -117.9252, 210, NEWPORT,
    ["18th", "18th st", "18th street", "eighteenth", "eighteenth street"], "Newport beachbreak near the pier; shifty peaks, mid tide.",
    nb(["Tower 18", "Tower 19", "Tower 20"])),
  s("newport-point", "17th St / Newport Point", "Newport Beach", "newport", 33.6050, -117.9236, 210, NEWPORT,
    ["17th", "17th st", "17th street", "seventeenth", "newport point", "the point", "point"], "Sandbar point/beachbreak; can get hollow on S swells.",
    { ...nb(["Tower 17", "Tower 15"]), shortName: "Newport Point" }),
  s("wedge", "The Wedge", "Newport Beach", "newport", 33.5929, -117.8818, 195, NEWPORT,
    ["wedge", "the wedge", "balboa wedge", "west jetty"], "Heavy shorebreak wedge off the jetty; mostly bodysurf/bodyboard. Blackball (no boards) is often posted in summer.",
    { ...nb(["Tower Wedge", "West Jetty"]), shortName: "Wedge", maxGoodFt: 4, tideRange: [1.0, 4.5], swellBoost: { from: 150, to: 215, factor: 1.6 } }),
  s("corona-del-mar", "Corona del Mar · Big Corona", "Corona del Mar", "newport", 33.5918, -117.8745, 205, NEWPORT,
    ["cdm", "corona del mar", "big corona", "corona"], "Usually small; jetty-side bodyboard wedge on big S swells. Good beginner day.",
    { ...nb(["CDMHQ", "East Jetty", "Tower 3", "Tower 5"]), shortName: "Corona del Mar", maxGoodFt: 4, swellBoost: { from: 0, to: 360, factor: 0.75 } }),
  s("crystal-cove", "Crystal Cove · Reef Point", "Crystal Cove", "newport", 33.5640, -117.8245, 220, NEWPORT,
    ["crystal cove", "reef point", "crystal", "cove"], "Reef/sand mix in the state park; fun on mid-size SW swell, uncrowded.",
    { shortName: "Crystal Cove", tideRange: [1, 4] }),

  // ---------- South OC ----------
  s("rockpile", "Rockpile", "Laguna Beach", "south-oc", 33.5455, -117.7905, 245, NEWPORT,
    ["rockpile", "rock pile", "heisler park", "heisler", "laguna rockpile"], "Laguna's best reef right; heavy-ish on W swells, needs lower tide. Locals.",
    { maxGoodFt: 5, tideRange: [0.5, 3.5] }),
  s("thalia-st", "Thalia St", "Laguna Beach", "south-oc", 33.5392, -117.7822, 235, NEWPORT,
    ["thalia", "thalia st", "thalia street"], "Fun Laguna beachbreak/reef combo; works on S–W swells."),
  s("brooks-st", "Brooks St", "Laguna Beach", "south-oc", 33.5352, -117.7765, 230, NEWPORT,
    ["brooks", "brooks st", "brooks street"], "Rocky reef peaks; best on S swells and lower tides.", { maxGoodFt: 5, tideRange: [0.5, 3.5] }),
  s("salt-creek", "Salt Creek", "Dana Point", "south-oc", 33.4785, -117.7240, 235, NEWPORT,
    ["salt creek", "creek", "the creek", "salt", "monarch bay"], "Punchy peaks off the point and middles; very consistent, very crowded."),
  s("strands", "Strands", "Dana Point", "south-oc", 33.4705, -117.7160, 225, NEWPORT,
    ["strands", "the strands", "strand"], "Open beachbreak south of Salt Creek; less crowded, shifty."),
  s("doheny", "Doheny State Beach", "Dana Point", "south-oc", 33.4615, -117.6855, 185, NEWPORT,
    ["doheny", "doheny state beach", "dana point harbor"], "Gentle longboard/beginner waves; sheltered, needs a solid S swell. Check water quality after rain.",
    { shortName: "Doheny", maxGoodFt: 5, swellBoost: { from: 0, to: 360, factor: 0.6 } }),
  s("san-clemente-pier", "San Clemente Pier", "San Clemente", "south-oc", 33.4190, -117.6205, 235, NEWPORT,
    ["san clemente pier", "sc pier", "san clemente", "pier san clemente"], "Peaks around the pier; fun all-rounder.", { shortName: "SC Pier" }),
  s("t-street", "T-Street", "San Clemente", "south-oc", 33.4140, -117.6130, 230, NEWPORT,
    ["t street", "tst", "t st", "trafalgar"], "Reefy-sand peaks; wraps S swells, can get heavy shorebreak."),
  s("lasuen", "Lasuen · Lost Winds", "San Clemente", "south-oc", 33.4075, -117.6050, 230, NEWPORT,
    ["lasuen", "lost winds", "riviera"], "Mellow San Clemente reef/sand; longboard-friendly.", { shortName: "Lasuen" }),
  s("cottons", "Cottons", "San Clemente", "south-oc", 33.3955, -117.5970, 225, NEWPORT,
    ["cottons", "cotton s", "cottons point"], "Long left point reef north of Trestles; needs a W/NW swell."),
  s("upper-trestles", "Upper Trestles", "San Clemente", "south-oc", 33.3870, -117.5925, 220, NEWPORT,
    ["uppers", "upper trestles", "upper"], "Fast, rippable rights; less crowded than Lowers. Long walk from the trail.",
    { shortName: "Uppers", tideRange: [1, 4.5] }),
  s("lower-trestles", "Lower Trestles", "San Clemente", "south-oc", 33.3825, -117.5885, 220, NEWPORT,
    ["lowers", "lower trestles", "trestles", "trestle", "lower"], "World-class cobblestone A-frame; best on S swells, packed with good surfers.",
    { shortName: "Lowers", tideRange: [0.5, 5], swellBoost: { from: 170, to: 215, factor: 1.15 } }),
  s("church", "Church", "San Onofre", "south-oc", 33.3770, -117.5810, 220, NEWPORT,
    ["church", "churches"], "Soft cobblestone rights south of Trestles; great on small/mid S swell."),
  s("san-onofre", "San Onofre · Old Man's", "San Onofre", "south-oc", 33.3730, -117.5665, 220, NEWPORT,
    ["sano", "san onofre", "old mans", "old man s", "old man", "trails", "san o"], "Slow rolling longboard waves; the most relaxed lineup in SoCal.",
    { shortName: "San Onofre", maxGoodFt: 5 }),

  // ---------- North San Diego ----------
  s("oceanside-harbor", "Oceanside Harbor", "Oceanside", "north-sd", 33.2055, -117.3940, 250, LA_JOLLA,
    ["oceanside harbor", "oside harbor", "harbor", "the harbor"], "Jetty-groomed peaks; often the best sandbars in Oceanside.", { shortName: "O'side Harbor" }),
  s("oceanside-pier", "Oceanside Pier", "Oceanside", "north-sd", 33.1935, -117.3870, 255, LA_JOLLA,
    ["oside", "oceanside", "oceanside pier", "o side", "oside pier"], "Punchy pier peaks; picks up W and S swells.", { shortName: "O'side Pier" }),
  s("tamarack", "Tamarack", "Carlsbad", "north-sd", 33.1470, -117.3465, 255, LA_JOLLA,
    ["tamarack", "carlsbad", "tamarack beach"], "Carlsbad beachbreak with a jetty; fun, user-friendly."),
  s("ponto", "Ponto", "Carlsbad", "north-sd", 33.0870, -117.3130, 255, LA_JOLLA,
    ["ponto", "south ponto", "ponto beach"], "Sandbar peaks at South Carlsbad State Beach; can be excellent on NW."),
  s("swamis", "Swami's", "Encinitas", "north-sd", 33.0345, -117.2925, 250, LA_JOLLA,
    ["swamis", "swami s", "swami", "encinitas"], "Long right reef point below the temple; best on W/NW winter swells, lower tide. Crowded.",
    { maxGoodFt: 7, tideRange: [0.5, 3.5] }),
  s("cardiff-reef", "Cardiff Reef", "Cardiff", "north-sd", 33.0130, -117.2810, 255, LA_JOLLA,
    ["cardiff", "cardiff reef", "the reef"], "Friendly reef with lefts and rights; longboard favorite, best low–mid tide.",
    { tideRange: [0, 3] }),
  s("blacks", "Black's Beach", "La Jolla", "north-sd", 32.8890, -117.2530, 265, LA_JOLLA,
    ["blacks", "black s", "blacks beach", "black s beach", "torrey pines"], "Heavy canyon-focused beachbreak – often double the size of anywhere else. Experts on big days; steep trail.",
    { maxGoodFt: 5, swellBoost: { from: 235, to: 300, factor: 1.4 } }),
];

export const REGION_LABEL = Object.fromEntries(REGIONS.map((r) => [r.id, r.label])) as Record<RegionId, string>;
