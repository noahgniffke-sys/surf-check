// Spot catalog. facing = compass bearing the beach faces (toward open ocean).
// Wind blowing FROM (facing + 180) is offshore. Coordinates are approximate (±200 m), north to south.
import type { RegionId } from "./types.js";
export type { RegionId } from "./types.js";

export const REGIONS: { id: RegionId; label: string; short: string; aliases: string[] }[] = [
  { id: "norcal", label: "NorCal / SF Bay", short: "NorCal / SF", aliases: ["sf bay", "bay area", "norcal sf bay", "north coast", "humboldt", "san francisco area", "sf area"] },
  { id: "santa-cruz", label: "Santa Cruz / Monterey", short: "Santa Cruz", aliases: ["santa cruz", "monterey", "santa cruz monterey", "monterey bay", "santa cruz area"] },
  { id: "central", label: "Central Coast", short: "Central Coast", aliases: ["central coast", "slo", "san luis obispo", "big sur", "slo county"] },
  { id: "sb-ventura", label: "Santa Barbara / Ventura", short: "SB / Ventura", aliases: ["sb", "santa barbara", "ventura", "sb ventura", "santa barbara ventura", "805"] },
  { id: "la", label: "LA / South Bay", short: "LA / South Bay", aliases: ["la", "los angeles", "south bay", "la south bay", "malibu area"] },
  { id: "north-oc", label: "North OC", short: "North OC", aliases: ["north oc", "north orange county", "seal beach area", "huntington beach area", "hb area"] },
  { id: "newport", label: "Newport / Balboa", short: "Newport", aliases: ["newport", "newport beach", "newport balboa", "balboa"] },
  { id: "south-oc", label: "South OC", short: "South OC", aliases: ["south oc", "south orange county", "south county"] },
  { id: "sd", label: "San Diego", short: "San Diego", aliases: ["san diego", "sd", "north sd", "north san diego", "north county", "san diego county"] },
  { id: "baja-norte", label: "Baja Norte", short: "Baja Norte", aliases: ["baja norte", "north baja", "northern baja", "rosarito area", "ensenada area", "baja california norte"] },
  { id: "baja-sur", label: "Baja Sur", short: "Baja Sur", aliases: ["baja sur", "south baja", "southern baja", "bcs", "baja california sur", "cabo", "los cabos", "todos santos", "cabo san lucas"] },
];

/** Quick super-regions for the filter pills and chat. */
export const ZONES: { id: string; label: string; aliases: string[]; regions: RegionId[] }[] = [
  { id: "norcal", label: "NorCal", aliases: ["norcal", "nor cal", "northern california"], regions: ["norcal", "santa-cruz"] },
  { id: "central", label: "Central", aliases: ["central", "central cal", "central california"], regions: ["central", "sb-ventura"] },
  { id: "socal", label: "SoCal", aliases: ["socal", "so cal", "southern california"], regions: ["la", "north-oc", "newport", "south-oc", "sd"] },
  { id: "oc", label: "OC", aliases: ["oc", "orange county"], regions: ["north-oc", "newport", "south-oc"] },
  { id: "baja", label: "Baja", aliases: ["baja", "baja california", "mexico"], regions: ["baja-norte", "baja-sur"] },
];

export interface SpotConfig {
  id: string; name: string; shortName: string;
  /** City / beach area shown under the name. */
  area: string;
  region: RegionId;
  lat: number; lon: number; facing: number;
  aliases: string[];
  /** NOAA CO-OPS station id, or MODEL_TIDE for modeled sea level (Baja Sur). */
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
  /** Verified public live-cam page (checked for HTTP 200). */
  camUrl?: string;
  /** Nearest Scripps CDIP MOP alongshore point (10 m depth). */
  cdipMop?: string;
}

/** Noah's original six – starred by default in the UI. */
export const DEFAULT_FAVORITES = ["river-jetty", "wedge", "18th-st", "newport-point", "hsb-tower-4", "hb-pier"];

// NOAA CO-OPS tide stations (+ modeled sea level where NOAA has no station)
const CRESCENT = "9419750", NORTH_SPIT = "9418767", ARENA = "9416841", SF = "9414290", MONTEREY = "9413450", PORT_SAN_LUIS = "9412110",
  SANTA_BARBARA = "9411340", SANTA_MONICA = "9410840", LA_HARBOR = "9410660", NEWPORT = "9410580", LA_JOLLA = "9410230", SAN_DIEGO = "9410170";
export const MODEL_TIDE = "model";
const MODEL = MODEL_TIDE;
export const TIDE_STATIONS: Record<string, string> = {
  [CRESCENT]: "Crescent City", [NORTH_SPIT]: "North Spit, Humboldt Bay", [ARENA]: "Arena Cove", [SF]: "San Francisco",
  [MONTEREY]: "Monterey", [PORT_SAN_LUIS]: "Port San Luis", [SANTA_BARBARA]: "Santa Barbara",
  [SANTA_MONICA]: "Santa Monica", [LA_HARBOR]: "Los Angeles Outer Harbor", [NEWPORT]: "Newport Bay Entrance", [LA_JOLLA]: "La Jolla",
  [SAN_DIEGO]: "San Diego",
  [MODEL]: "Modeled sea level (Open-Meteo) – no NOAA station in Baja Sur",
};
/** Shown instead of the station name for Baja Norte (Mexican coast, nearest US station). */
export const tideLabel = (station: string, region: RegionId) =>
  region === "baja-norte" && station === SAN_DIEGO ? "San Diego 9410170 (nearest NOAA ref – Baja times ±20 min)" : TIDE_STATIONS[station] ?? station;

type Opt = Partial<Pick<SpotConfig, "maxGoodFt" | "tideRange" | "swellBoost" | "lifeguardAgency" | "lifeguardTowers" | "shortName">>;
function s(id: string, name: string, area: string, region: RegionId, lat: number, lon: number, facing: number, tideStation: string, aliases: string[], notes: string, o: Opt = {}): SpotConfig {
  return {
    id, name, shortName: o.shortName ?? name, area, region, lat, lon, facing, aliases, tideStation,
    maxGoodFt: o.maxGoodFt ?? 6, tideRange: o.tideRange ?? (tideStation === MODEL ? [-9, 9] : [1.5, 4.5]), swellBoost: o.swellBoost,
    lifeguardAgency: o.lifeguardAgency ?? null, lifeguardTowers: o.lifeguardTowers ?? [],
    notes: tideStation === MODEL ? [notes, "Times are Pacific – Baja Sur runs 1 h ahead Nov–Mar. Tides are modeled, not NOAA predictions."] : [notes],
  };
}
const nb = (towers: string[]): Opt => ({ lifeguardAgency: "newport", lifeguardTowers: towers });

export const SPOTS: SpotConfig[] = [
  // ---------- NorCal / SF Bay ----------
  s("south-beach-cc", "South Beach · Crescent City", "Crescent City", "norcal", 41.7385, -124.1835, 200, CRESCENT,
    ["south beach", "crescent city", "south beach crescent city"], "Harbor-sheltered beachbreak – one of the few North Coast spots that handles big NW swell. Cold, sharky.", { shortName: "South Beach CC" }),
  s("moonstone", "Moonstone Beach", "Trinidad", "norcal", 41.0300, -124.1135, 255, NORTH_SPIT,
    ["moonstone", "moonstone beach", "little river"], "Little River mouth beachbreak; picks up everything. 5/4 wetsuit territory."),
  s("camel-rock", "Camel Rock", "Trinidad", "norcal", 41.0430, -124.1195, 260, NORTH_SPIT,
    ["camel rock", "camel", "houda point"], "Right point off the rock near Houda Point; best on mid-size NW with N wind."),
  s("humboldt-jetty", "Humboldt North Jetty", "Eureka", "norcal", 40.7695, -124.2370, 280, NORTH_SPIT,
    ["north jetty", "humboldt jetty", "humboldt north jetty", "eureka", "the jetty humboldt"], "Heavy jetty peaks at the harbor mouth; strong currents – experts.", { shortName: "Humboldt Jetty", maxGoodFt: 5 }),
  s("shelter-cove", "Shelter Cove · Deadman's", "Shelter Cove", "norcal", 40.0245, -124.0665, 180, ARENA,
    ["shelter cove", "deadmans", "deadman s", "lost coast"], "Lost Coast cove sheltered from N wind; needs W/SW swell. Remote.", { shortName: "Shelter Cove" }),
  s("caspar", "Caspar · Mendocino", "Mendocino", "norcal", 39.3615, -123.8165, 275, ARENA,
    ["caspar", "mendocino", "caspar beach", "big river"], "Cove beachbreak that works when the open coast is too big.", { shortName: "Caspar" }),
  s("bolinas", "Bolinas", "Bolinas", "norcal", 37.9065, -122.6865, 195, SF,
    ["bolinas", "the patch", "patch", "bolinas channel"], "Soft, sheltered longboard waves; tight-knit locals – keep a low profile.", { maxGoodFt: 5 }),
  s("stinson", "Stinson Beach", "Stinson Beach", "norcal", 37.8990, -122.6430, 210, SF,
    ["stinson", "stinson beach"], "Marin beachbreak; best on S/SW swells, sharky."),
  s("ocean-beach-sf", "Ocean Beach SF", "San Francisco", "norcal", 37.7600, -122.5110, 265, SF,
    ["obsf", "ob sf", "ocean beach sf", "ocean beach san francisco", "kellys cove", "kelly s cove", "sloat", "vfw", "noriega", "judah"],
    "Powerful, cold beachbreak with brutal paddle-outs and rips. Best fall/winter on E wind; experts when overhead.", { shortName: "OB SF", maxGoodFt: 6 }),
  s("rockaway", "Rockaway Beach · Pacifica", "Pacifica", "norcal", 37.6100, -122.4965, 275, SF,
    ["rockaway", "rockaway pacifica", "rockaway beach"], "Small cove beachbreak; fun on mid-size NW.", { shortName: "Rockaway" }),
  s("linda-mar", "Linda Mar · Pacifica", "Pacifica", "norcal", 37.5985, -122.5020, 285, SF,
    ["linda mar", "lindamar", "pacifica", "pacifica state beach"], "Pacifica's beginner-friendly cove; sheltered from big NW.", { shortName: "Linda Mar" }),
  s("montara", "Montara State Beach", "Montara", "norcal", 37.5480, -122.5150, 270, SF,
    ["montara", "montara state beach"], "Open, punchy beachbreak that picks up everything.", { shortName: "Montara" }),
  s("mavericks", "Mavericks · Pillar Point", "Half Moon Bay", "norcal", 37.4930, -122.5010, 255, SF,
    ["mavericks", "mavs", "maverick s", "pillar point", "half moon bay", "hmb"], "World-famous big-wave reef. Experts only – watch from the bluff.",
    { shortName: "Mavericks", maxGoodFt: 3 }),

  // ---------- Santa Cruz / Monterey ----------
  s("waddell", "Waddell Creek", "Davenport", "santa-cruz", 37.0960, -122.2785, 225, MONTEREY,
    ["waddell", "waddell creek", "davenport"], "Exposed beachbreak; blown out by noon, kiters take over."),
  s("four-mile", "Four Mile", "Santa Cruz", "santa-cruz", 36.9656, -122.1250, 215, MONTEREY,
    ["four mile", "4 mile", "4mile"], "Reef break north of town; consistent and less crowded."),
  s("natural-bridges", "Natural Bridges", "Santa Cruz", "santa-cruz", 36.9515, -122.0575, 190, MONTEREY,
    ["natural bridges", "bridges"], "Reef left; best on W swell, low–mid tide.", { tideRange: [0, 3.5] }),
  s("mitchells-cove", "Mitchell's Cove", "Santa Cruz", "santa-cruz", 36.9520, -122.0410, 185, MONTEREY,
    ["mitchells", "mitchell s cove", "mitchells cove"], "Fun low-tide reef on West Cliff.", { tideRange: [0, 3] }),
  s("steamer-lane", "Steamer Lane", "Santa Cruz", "santa-cruz", 36.9515, -122.0256, 180, MONTEREY,
    ["lane", "the lane", "steamer lane", "steamers", "middle peak", "the slot", "indicators"], "Santa Cruz's premier right point; heavy crowds, rocky cliff entry.", { maxGoodFt: 7 }),
  s("cowells", "Cowell's", "Santa Cruz", "santa-cruz", 36.9620, -122.0230, 165, MONTEREY,
    ["cowells", "cowell s", "cowells beach"], "Mellow longboard/beginner rights inside the Lane.", { maxGoodFt: 4 }),
  s("26th-ave", "26th Ave", "Santa Cruz", "santa-cruz", 36.9610, -121.9870, 185, MONTEREY,
    ["26th", "26th ave", "26th avenue"], "Beach/reef peaks on the Eastside; good on W/NW."),
  s("pleasure-point", "Pleasure Point", "Santa Cruz", "santa-cruz", 36.9560, -121.9700, 175, MONTEREY,
    ["pleasure point", "38th", "38th ave", "sewer peak", "pp"], "Ribbon of reefs (Sewer Peak, 38th); best on W/NW, lower tides. Crowded.", { tideRange: [0, 3.5] }),
  s("the-hook", "The Hook", "Santa Cruz", "santa-cruz", 36.9585, -121.9640, 170, MONTEREY,
    ["the hook", "hook", "41st", "41st ave"], "Long right reef at 41st Ave; longboard favorite.", { tideRange: [0, 3.5] }),
  s("capitola", "Capitola", "Capitola", "santa-cruz", 36.9714, -121.9516, 185, MONTEREY,
    ["capitola", "capitola beach", "capitola jetty"], "Soft jetty waves when everywhere else is huge.", { maxGoodFt: 4 }),
  s("manresa", "Manresa", "Aptos", "santa-cruz", 36.9276, -121.8600, 240, MONTEREY,
    ["manresa", "manresa state beach", "la selva"], "Open beachbreak; heavy and rippy when solid."),
  s("moss-landing", "Moss Landing", "Moss Landing", "santa-cruz", 36.8100, -121.7910, 265, MONTEREY,
    ["moss landing", "moss", "moss landing jetty"], "Canyon-focused jetty peaks – heavy and sharky. Experts.", { maxGoodFt: 5, swellBoost: { from: 250, to: 310, factor: 1.25 } }),
  s("asilomar", "Asilomar", "Pacific Grove", "santa-cruz", 36.6230, -121.9420, 285, MONTEREY,
    ["asilomar", "pacific grove", "asilomar state beach"], "Reefy peaks on the Monterey Peninsula; best on moderate W swells."),
  s("carmel-beach", "Carmel Beach", "Carmel", "santa-cruz", 36.5520, -121.9295, 255, MONTEREY,
    ["carmel", "carmel beach", "carmel by the sea"], "Steep beachbreak on S/W swells; strong shorebreak."),

  // ---------- Central Coast ----------
  s("sand-dollar", "Sand Dollar Beach", "Big Sur", "central", 35.9239, -121.4690, 220, MONTEREY,
    ["sand dollar", "sand dollar beach"], "Big Sur crescent; punchy beachbreak on S/W swells, remote."),
  s("cayucos-pier", "Cayucos Pier", "Cayucos", "central", 35.4479, -120.9070, 225, PORT_SAN_LUIS,
    ["cayucos", "cayucos pier"], "Friendly pier peaks; good beginner zone.", { shortName: "Cayucos" }),
  s("morro-rock", "Morro Rock", "Morro Bay", "central", 35.3730, -120.8665, 285, PORT_SAN_LUIS,
    ["morro", "morro rock", "morro bay", "the rock"], "Wedgy peaks next to the rock; can get heavy."),
  s("hazards", "Hazards · Montaña de Oro", "Los Osos", "central", 35.2830, -120.8870, 260, PORT_SAN_LUIS,
    ["hazards", "montana de oro", "spooners"], "Reefy rights in Montaña de Oro; needs W swell.", { shortName: "Hazards" }),
  s("avila", "Avila Beach", "Avila Beach", "central", 35.1790, -120.7330, 185, PORT_SAN_LUIS,
    ["avila", "avila beach"], "Protected cove; only breaks on big swell.", { shortName: "Avila" }),
  s("pismo-pier", "Pismo Beach Pier", "Pismo Beach", "central", 35.1383, -120.6446, 250, PORT_SAN_LUIS,
    ["pismo", "pismo pier", "pismo beach"], "Pier peaks; mellow most days.", { shortName: "Pismo Pier" }),
  s("oceano", "Oceano", "Oceano", "central", 35.1050, -120.6320, 260, PORT_SAN_LUIS,
    ["oceano", "oceano dunes", "grover beach"], "Long open beachbreak; best on clean NW mornings."),
  s("surf-beach", "Surf Beach", "Lompoc", "central", 34.6813, -120.6068, 265, PORT_SAN_LUIS,
    ["surf beach", "lompoc", "vandenberg"], "Powerful beachbreak by Vandenberg; closed in plover season (Mar–Sep)."),
  s("jalama", "Jalama", "Lompoc", "central", 34.5110, -120.5010, 220, SANTA_BARBARA,
    ["jalama", "jalama beach"], "Raw, windy beachbreak near Point Conception; go early."),

  // ---------- Santa Barbara / Ventura ----------
  s("el-capitan", "El Capitán", "Goleta", "sb-ventura", 34.4580, -120.0240, 195, SANTA_BARBARA,
    ["el cap", "el capitan", "el capitán"], "Rare right point; only breaks on big W/NW winter swell with the right angle.", { swellBoost: { from: 150, to: 240, factor: 0.8 } }),
  s("coal-oil-point", "Coal Oil Point · Devereux", "Isla Vista", "sb-ventura", 34.4070, -119.8790, 200, SANTA_BARBARA,
    ["devereux", "coal oil point", "sands"], "Point/reef off UCSB's west end; best on NW.", { shortName: "Coal Oil Point" }),
  s("campus-point", "Campus Point", "Isla Vista", "sb-ventura", 34.4048, -119.8441, 195, SANTA_BARBARA,
    ["campus point", "campus", "ucsb"], "Right point at UCSB; works on W/NW winter swell."),
  s("leadbetter", "Leadbetter", "Santa Barbara", "sb-ventura", 34.4009, -119.7010, 175, SANTA_BARBARA,
    ["leadbetter", "ledbetter", "leadbetter beach"], "Soft right point; longboard heaven on W swell.", { maxGoodFt: 5 }),
  s("sandspit", "Sandspit", "Santa Barbara", "sb-ventura", 34.4050, -119.6883, 160, SANTA_BARBARA,
    ["sandspit", "the spit", "sand spit"], "Heavy, hollow shorebreak off the harbor; experts only, needs a big W.", { maxGoodFt: 4 }),
  s("hammonds", "Hammond's", "Montecito", "sb-ventura", 34.4180, -119.6340, 185, SANTA_BARBARA,
    ["hammonds", "hammond s", "montecito"], "Montecito reef; mellow on bigger W swells."),
  s("rincon", "Rincon", "Carpinteria", "sb-ventura", 34.3730, -119.4770, 210, SANTA_BARBARA,
    ["rincon", "rincon point", "queen of the coast", "the cove", "indicator"], "The Queen of the Coast – world-class right point on W/NW winter swell. Crowded.",
    { maxGoodFt: 8, tideRange: [0.5, 4] }),
  s("mondos", "Mondo's", "Ventura", "sb-ventura", 34.3215, -119.3750, 215, SANTA_BARBARA,
    ["mondos", "mondo s"], "Gentle cobble peaks; perfect beginner/longboard spot.", { maxGoodFt: 4 }),
  s("emma-wood", "Emma Wood", "Ventura", "sb-ventura", 34.2842, -119.3224, 215, SANTA_BARBARA,
    ["emma wood", "emma", "emma wood state beach"], "Cobblestone reefs; handles wind better than town."),
  s("c-street", "C-Street · Ventura Point", "Ventura", "sb-ventura", 34.2745, -119.3010, 205, SANTA_BARBARA,
    ["c street", "c st", "cst", "california street", "ventura point", "surfers point", "the point ventura"], "Long right point in Ventura; very consistent on most swells.",
    { shortName: "C-Street" }),
  s("silver-strand", "Silver Strand", "Oxnard", "sb-ventura", 34.1590, -119.2235, 240, SANTA_MONICA,
    ["silver strand", "oxnard", "the strand oxnard"], "Jetty-sheltered peaks; good on S swells, localized."),
  s("county-line", "County Line", "Malibu", "sb-ventura", 34.0523, -118.9616, 200, SANTA_MONICA,
    ["county line", "county", "yerba buena"], "Reefy beachbreak at the LA line; solid on W swells."),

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

  s("leo-carrillo", "Leo Carrillo", "Malibu", "la", 34.0442, -118.9393, 200, SANTA_MONICA,
    ["leo", "leo carrillo", "leo carillo"], "Rocky right point; good on W swells. Tidepools at low."),
  s("topanga", "Topanga", "Malibu", "la", 34.0383, -118.5830, 180, SANTA_MONICA,
    ["topanga", "topanga point"], "Fast right point; best on S/SW swells, crowded."),
  s("sunset-pch", "Sunset Point", "Pacific Palisades", "la", 34.0386, -118.5548, 185, SANTA_MONICA,
    ["sunset", "sunset point", "sunset blvd", "sunset boulevard"], "Long soft right point at Sunset Blvd; longboard friendly.", { shortName: "Sunset" }),
  s("torrance", "Torrance · Haggerty's", "Torrance", "la", 33.8100, -118.3925, 255, SANTA_MONICA,
    ["torrance", "torrance beach", "haggertys", "haggerty s", "haggerty"], "Torrance beachbreak into Haggerty's reef; best on winter W swells.", { shortName: "Torrance" }),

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

  // ---------- San Diego ----------
  s("oceanside-harbor", "Oceanside Harbor", "Oceanside", "sd", 33.2055, -117.3940, 250, LA_JOLLA,
    ["oceanside harbor", "oside harbor", "harbor", "the harbor"], "Jetty-groomed peaks; often the best sandbars in Oceanside.", { shortName: "O'side Harbor" }),
  s("oceanside-pier", "Oceanside Pier", "Oceanside", "sd", 33.1935, -117.3870, 255, LA_JOLLA,
    ["oside", "oceanside", "oceanside pier", "o side", "oside pier"], "Punchy pier peaks; picks up W and S swells.", { shortName: "O'side Pier" }),
  s("tamarack", "Tamarack", "Carlsbad", "sd", 33.1470, -117.3465, 255, LA_JOLLA,
    ["tamarack", "carlsbad", "tamarack beach"], "Carlsbad beachbreak with a jetty; fun, user-friendly."),
  s("ponto", "Ponto", "Carlsbad", "sd", 33.0870, -117.3130, 255, LA_JOLLA,
    ["ponto", "south ponto", "ponto beach"], "Sandbar peaks at South Carlsbad State Beach; can be excellent on NW."),
  s("swamis", "Swami's", "Encinitas", "sd", 33.0345, -117.2925, 250, LA_JOLLA,
    ["swamis", "swami s", "swami", "encinitas"], "Long right reef point below the temple; best on W/NW winter swells, lower tide. Crowded.",
    { maxGoodFt: 7, tideRange: [0.5, 3.5] }),
  s("cardiff-reef", "Cardiff Reef", "Cardiff", "sd", 33.0130, -117.2810, 255, LA_JOLLA,
    ["cardiff", "cardiff reef", "the reef"], "Friendly reef with lefts and rights; longboard favorite, best low–mid tide.",
    { tideRange: [0, 3] }),
  s("blacks", "Black's Beach", "La Jolla", "sd", 32.8890, -117.2530, 265, LA_JOLLA,
    ["blacks", "black s", "blacks beach", "black s beach", "torrey pines"], "Heavy canyon-focused beachbreak – often double the size of anywhere else. Experts on big days; steep trail.",
    { maxGoodFt: 5, swellBoost: { from: 235, to: 300, factor: 1.4 } }),
  s("del-mar", "Del Mar", "Del Mar", "sd", 32.9590, -117.2690, 260, LA_JOLLA,
    ["del mar", "15th st del mar", "del mar beach"], "Consistent beachbreak; best on combo swell, mid tide."),
  s("la-jolla-shores", "La Jolla Shores", "La Jolla", "sd", 32.8580, -117.2570, 275, LA_JOLLA,
    ["la jolla shores", "shores", "the shores"], "Gentle beachbreak – San Diego's classic learn-to-surf beach.", { maxGoodFt: 4 }),
  s("windansea", "Windansea", "La Jolla", "sd", 32.8312, -117.2811, 255, LA_JOLLA,
    ["windansea", "windandsea", "wind an sea", "wind and sea"], "Powerful reef peaks; heavy locals, shallow at low tide.", { tideRange: [1, 4] }),
  s("tourmaline", "Tourmaline", "Pacific Beach", "sd", 32.8053, -117.2622, 245, LA_JOLLA,
    ["tourmaline", "tourmo", "tourmaline surf park"], "Longboard-friendly reef; mellow and crowded."),
  s("pacific-beach", "Pacific Beach · Crystal Pier", "Pacific Beach", "sd", 32.7970, -117.2580, 260, LA_JOLLA,
    ["pb", "pacific beach", "crystal pier", "pb pier"], "Busy pier peaks; good on W and S.", { shortName: "PB" }),
  s("ob-pier", "Ocean Beach Pier", "Ocean Beach", "sd", 32.7490, -117.2550, 265, SAN_DIEGO,
    ["ob", "ob pier", "ocean beach pier", "ocean beach sd", "ocean beach san diego"], "Peaks around the pier; rippy, watch the pilings.", { shortName: "OB Pier" }),
  s("sunset-cliffs", "Sunset Cliffs", "Point Loma", "sd", 32.7210, -117.2560, 260, SAN_DIEGO,
    ["sunset cliffs", "ab street", "garbage", "luscombs"], "Reefs below the cliffs; steep access, many peaks.", { tideRange: [0.5, 4] }),
  s("imperial-beach", "Imperial Beach", "Imperial Beach", "sd", 32.5796, -117.1348, 250, SAN_DIEGO,
    ["ib", "imperial beach", "ib pier", "imperial beach pier"], "Pier peaks by the border; check Tijuana River water-quality closures."),

  // ---------- Baja Norte ----------
  s("rosarito", "Rosarito", "Rosarito", "baja-norte", 32.3500, -117.0640, 260, SAN_DIEGO,
    ["rosarito", "rosarito beach", "rosarito pier"], "Beachbreak by the pier; fun on W/NW."),
  s("calafia", "Calafia", "Rosarito", "baja-norte", 32.3219, -117.0520, 250, SAN_DIEGO,
    ["calafia", "calafia point"], "Reef/point below the Calafia hotel; best on NW."),
  s("popotla", "Popotla", "Rosarito", "baja-norte", 32.2817, -117.0360, 250, SAN_DIEGO,
    ["popotla"], "Fishing-village reef; rights on NW swell."),
  s("k-38", "K-38", "Rosarito", "baja-norte", 32.2589, -116.9863, 245, SAN_DIEGO,
    ["k38", "k 38", "k-38", "km 38", "kilometer 38", "k 38 and a half"], "Classic Baja right reef; best on W/NW winter swell, low–mid tide.", { tideRange: [0.5, 4] }),
  s("las-gaviotas", "Las Gaviotas", "Rosarito", "baja-norte", 32.2538, -116.9650, 240, SAN_DIEGO,
    ["gaviotas", "las gaviotas"], "Gated-community reef with long rights."),
  s("puerto-nuevo", "Puerto Nuevo", "Rosarito", "baja-norte", 32.2430, -116.9360, 235, SAN_DIEGO,
    ["puerto nuevo", "lobster village"], "Reefy rights and lefts by the lobster village."),
  s("la-fonda", "La Fonda", "La Misión", "baja-norte", 32.1659, -116.9045, 255, SAN_DIEGO,
    ["la fonda", "fonda", "km 59", "la mision"], "Powerful beach/reef combo; heavy when big."),
  s("salsipuedes", "Salsipuedes", "Ensenada", "baja-norte", 31.9768, -116.7906, 255, SAN_DIEGO,
    ["salsi", "salsipuedes"], "Boulder point below the bluffs; long rights on big NW, rough dirt access."),
  s("san-miguel", "San Miguel", "Ensenada", "baja-norte", 31.9045, -116.7310, 225, SAN_DIEGO,
    ["san miguel", "sanmi", "san miguel ensenada"], "Famous cobble right point; best on NW winter swell.", { maxGoodFt: 7 }),
  s("three-ms", "3 M's · Stacks", "Ensenada", "baja-norte", 31.8973, -116.7137, 230, SAN_DIEGO,
    ["3 ms", "3 m s", "three ms", "tres emes", "3 emes", "stacks", "the stacks"], "Reef points next to San Miguel; experienced surfers.", { shortName: "3 M's" }),
  s("playa-hermosa", "Playa Hermosa", "Ensenada", "baja-norte", 31.8368, -116.6150, 260, SAN_DIEGO,
    ["playa hermosa", "ensenada", "hermosa ensenada"], "Ensenada town beachbreak; small and mellow.", { maxGoodFt: 4 }),
  s("cuatro-casas", "Cuatro Casas", "San Vicente", "baja-norte", 30.9335, -116.2422, 260, SAN_DIEGO,
    ["cuatro casas", "quatro casas", "4 casas"], "Remote point/reef; consistent and uncrowded. Bring everything."),
  s("punta-baja", "Punta Baja", "El Rosario", "baja-norte", 29.9490, -115.8117, 200, SAN_DIEGO,
    ["punta baja", "el rosario"], "Remote left point; strong NW winds – best mornings."),

  // ---------- Baja Sur ----------
  s("punta-abreojos", "Punta Abreojos", "Abreojos", "baja-sur", 26.7093, -113.5760, 220, MODEL,
    ["abreojos", "punta abreojos"], "Remote right point; needs W/NW or SW swell.", { shortName: "Abreojos" }),
  s("scorpion-bay", "Scorpion Bay · San Juanico", "San Juanico", "baja-sur", 26.2338, -112.4854, 195, MODEL,
    ["scorpion bay", "scorpions", "san juanico", "juanico"], "Series of long right points; summer S swells. Remote.", { shortName: "Scorpion Bay" }),
  s("punta-conejo", "Punta Conejo", "La Paz", "baja-sur", 24.0650, -111.0150, 240, MODEL,
    ["conejo", "punta conejo"], "Exposed right point; very windy afternoons."),
  s("la-pastora", "La Pastora", "Todos Santos", "baja-sur", 23.4900, -110.2800, 245, MODEL,
    ["pastora", "la pastora"], "Rugged beach/point north of Todos Santos; strong currents."),
  s("san-pedrito", "San Pedrito", "El Pescadero", "baja-sur", 23.3674, -110.2050, 240, MODEL,
    ["san pedrito", "pedrito"], "Heavy beachbreak and rocky point; experienced surfers."),
  s("cerritos", "Cerritos", "El Pescadero", "baja-sur", 23.3300, -110.1780, 230, MODEL,
    ["cerritos", "los cerritos", "playa cerritos"], "Friendly beachbreak/point – the Todos Santos beginner hub."),
  s("monumentos", "Monumentos", "Cabo San Lucas", "baja-sur", 22.8982, -109.8700, 170, MODEL,
    ["monuments", "monumentos", "playa monumentos"], "Powerful left reef near Cabo San Lucas; S swells."),
  s("acapulquito", "Acapulquito · Old Man's", "San José del Cabo", "baja-sur", 23.0240, -109.7161, 165, MODEL,
    ["acapulquito", "old man s cabo", "old mans cabo", "cabo old mans"], "Gentle reef rights by the hotel strip; longboard-friendly.", { shortName: "Acapulquito", maxGoodFt: 5 }),
  s("zippers", "Zippers", "San José del Cabo", "baja-sur", 23.0293, -109.7141, 160, MODEL,
    ["zippers", "zipper", "zippers cabo"], "Fast, shallow right reef; summer S-swell magnet, crowded."),
  s("costa-azul", "Costa Azul · La Roca", "San José del Cabo", "baja-sur", 23.0310, -109.7125, 160, MODEL,
    ["costa azul", "la roca", "the rock cabo"], "Beach/reef peaks next to Zippers; mellower option.", { shortName: "Costa Azul" }),
  s("shipwrecks", "Shipwrecks", "East Cape", "baja-sur", 23.1195, -109.5281, 140, MODEL,
    ["shipwrecks", "shipwreck"], "East Cape right point named for the wreck; summer S swell."),
  s("nine-palms", "Nine Palms", "East Cape", "baja-sur", 23.1400, -109.4900, 120, MODEL,
    ["nine palms", "9 palms", "santa elena"], "Long sand-bottom right on the East Cape; needs big S swell."),
];

/** Spot-specific tide sweet spots (ft MLLW; Baja Sur: ft relative to modeled mean sea level). */
export const TIDE_WINDOWS: Record<string, [number, number]> = {"lower-trestles": [0.5,4.5], "upper-trestles": [0.5,4], "church": [1,4], "san-onofre": [1,4.5], "cottons": [1,4], "lasuen": [0.5,3.5], "t-street": [1,4], "doheny": [2,5], "strands": [1.5,5], "salt-creek": [1,4], "brooks-st": [0.5,3.5], "thalia-st": [1,4], "rockpile": [0,3], "wedge": [2.5,6], "newport-point": [1,4], "swamis": [0,3], "cardiff-reef": [0,3], "blacks": [0.5,4], "windansea": [1,4], "tourmaline": [0.5,4], "sunset-cliffs": [0.5,4], "ob-pier": [1,5], "ponto": [1,4.5], "malibu": [0.5,3.5], "topanga": [1,4], "sunset-pch": [0.5,3.5], "leo-carrillo": [0,3], "redondo-breakwater": [1,4], "county-line": [0.5,3.5], "rincon": [0,3.5], "c-street": [0.5,4], "emma-wood": [0.5,4], "mondos": [0.5,4], "hammonds": [0,3], "sandspit": [2,5], "leadbetter": [0.5,3.5], "campus-point": [0,3], "coal-oil-point": [0,3], "el-capitan": [0.5,3.5], "steamer-lane": [1,4.5], "cowells": [1,4.5], "pleasure-point": [0,3.5], "the-hook": [0,3.5], "capitola": [2,5], "natural-bridges": [0,3.5], "mitchells-cove": [0,3], "ocean-beach-sf": [2,5.5], "mavericks": [0,3.5], "morro-rock": [2,5.5], "asilomar": [1,4], "carmel-beach": [2,5], "k-38": [0.5,4], "san-miguel": [1,4.5], "three-ms": [1,4], "salsipuedes": [1,4], "calafia": [0.5,3.5], "scorpion-bay": [-1.5,1], "zippers": [-0.5,2], "monumentos": [-0.5,2], "san-pedrito": [-1,1.5], "acapulquito": [-1,2], "punta-abreojos": [-1.5,1]};

/** Public live-cam pages verified to return HTTP 200 (Dec 2026). Anything returning 403/404/timeouts was skipped. */
export const CAMS: Record<string, string> = {
  "hb-pier": "https://hbcams.com/",
  "goldenwest": "https://hbcams.com/webcams-huntington-beach-north-of-pier/",
  "hb-cliffs": "https://hbcams.com/webcams-huntington-beach-north-of-pier/",
  "wedge": "https://www.livebeaches.com/webcams/wedge-surf-cam-newport-beach-surfline/",
  "oceanside-pier": "https://www.livebeaches.com/webcams/oceanside-pier-beach-live-webcam-rooftop-view/",
  "ocean-beach-sf": "https://www.surfoutlook.com/surfcam/sanfrancisco/ocean-beach"
};

/** Nearest CDIP MOP alongshore point (computed from MOP metadata; all within 2.5 km of the break). */
export const CDIP_MOP: Record<string, string> = {
  "south-beach-cc": "DN174", "moonstone": "HU708", "camel-rock": "HU712", "humboldt-jetty": "HU541", "shelter-cove": "HU029", "caspar": "M0562", "stinson": "MA122", "ocean-beach-sf": "SF029", "rockaway": "SM387", "linda-mar": "SM376", "montara": "SM339", "mavericks": "SM303", "waddell": "SC320", "four-mile": "SC204", "natural-bridges": "SC167", "mitchells-cove": "SC159", "steamer-lane": "SC149", "cowells": "SC149", "26th-ave": "SC127", "pleasure-point": "SC116", "the-hook": "SC113", "capitola": "SC111", "manresa": "SC046", "moss-landing": "MO895", "asilomar": "MO720", "carmel-beach": "MO645", "sand-dollar": "MO106", "cayucos-pier": "SL402", "morro-rock": "SL349", "hazards": "SL295", "avila": "SL144", "pismo-pier": "SL092", "oceano": "SL074", "surf-beach": "B1401", "jalama": "B1086", "el-capitan": "B0572", "coal-oil-point": "B0416", "campus-point": "B0382", "leadbetter": "B0231", "sandspit": "B0222", "hammonds": "B0168", "rincon": "B0001", "mondos": "VE564", "emma-wood": "VE489", "c-street": "VE464", "silver-strand": "VE307", "county-line": "VE020", "malibu": "L0903", "zuma": "L1062", "venice-breakwater": "L0677", "el-porto": "L0574", "manhattan-pier": "L0553", "hermosa-pier": "L0528", "redondo-breakwater": "L0507", "leo-carrillo": "L1180", "topanga": "L0809", "sunset-pch": "L0781", "torrance": "L0465", "seal-beach-pier": "OC643", "surfside": "OC620", "anderson-st": "OC615", "bolsa-chica": "OC572", "hb-cliffs": "OC544", "goldenwest": "OC529", "hb-pier": "OC514", "hsb-tower-4": "OC482", "river-jetty": "OC467", "54th-st": "OC453", "36th-st": "OC436", "blackies": "OC427", "18th-st": "OC422", "newport-point": "OC421", "wedge": "OC381", "corona-del-mar": "OC371", "crystal-cove": "OC316", "rockpile": "OC273", "thalia-st": "OC264", "brooks-st": "OC258", "salt-creek": "OC176", "strands": "OC164", "doheny": "OC131", "san-clemente-pier": "OC042", "t-street": "OC036", "lasuen": "OC024", "cottons": "OC010", "upper-trestles": "OC001", "lower-trestles": "D1203", "church": "D1195", "san-onofre": "D1178", "oceanside-harbor": "D0930", "oceanside-pier": "D0903", "tamarack": "D0843", "ponto": "D0769", "swamis": "D0708", "cardiff-reef": "D0679", "blacks": "D0540", "del-mar": "D0619", "la-jolla-shores": "D0504", "windansea": "D0457", "tourmaline": "D0416", "pacific-beach": "D0406", "ob-pier": "D0348", "sunset-cliffs": "D0319", "imperial-beach": "D0053",
};

for (const s of SPOTS) {
  if (TIDE_WINDOWS[s.id]) s.tideRange = TIDE_WINDOWS[s.id];
  if (CAMS[s.id]) s.camUrl = CAMS[s.id];
  if (CDIP_MOP[s.id]) s.cdipMop = CDIP_MOP[s.id];
}

export const REGION_LABEL = Object.fromEntries(REGIONS.map((r) => [r.id, r.label])) as Record<RegionId, string>;
