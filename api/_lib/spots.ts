// Spot config. facing = compass bearing the beach faces (toward open ocean).
// Wind blowing FROM (facing + 180) is offshore. Coordinates are approximate.
export interface SpotConfig {
  id: string; name: string; shortName: string; area: "Newport Beach" | "Huntington Beach";
  lat: number; lon: number; facing: number;
  aliases: string[];
  tideStation: string;
  /** Height (ft) above which an intermediate should be careful here. */
  maxGoodFt: number;
  /** Preferred tide window in ft MLLW. */
  tideRange: [number, number];
  /** Extra amplification for swells from this direction band (e.g. The Wedge on S swells). */
  swellBoost?: { from: number; to: number; factor: number };
  lifeguardAgency: "newport" | null;
  lifeguardTowers: string[];
  notes: string[];
}

export const SPOTS: SpotConfig[] = [
  {
    id: "river-jetty", name: "River Jetty", shortName: "River Jetty", area: "Newport Beach",
    lat: 33.6303, lon: -117.9573, facing: 220,
    aliases: ["river jetty", "river jetties", "the river", "santa ana river", "river mouth", "rivermouth", "jetty", "river"],
    tideStation: "9410580", maxGoodFt: 6, tideRange: [1.5, 4.5],
    lifeguardAgency: "newport", lifeguardTowers: ["The River", "Tower 74"],
    notes: ["Jetty-protected peaks; best mid tide, can close out on big lows."],
  },
  {
    id: "wedge", name: "The Wedge", shortName: "Wedge", area: "Newport Beach",
    lat: 33.5929, lon: -117.8818, facing: 195,
    aliases: ["wedge", "the wedge", "balboa wedge", "west jetty"],
    tideStation: "9410580", maxGoodFt: 4, tideRange: [1.0, 4.5],
    swellBoost: { from: 150, to: 215, factor: 1.6 },
    lifeguardAgency: "newport", lifeguardTowers: ["Tower Wedge", "West Jetty"],
    notes: ["Heavy shorebreak wedge off the jetty; mostly bodysurf/bodyboard. Blackball (no boards) is often posted in summer."],
  },
  {
    id: "18th-st", name: "18th St", shortName: "18th St", area: "Newport Beach",
    lat: 33.6058, lon: -117.9252, facing: 210,
    aliases: ["18th", "18th st", "18th street", "eighteenth", "eighteenth street"],
    tideStation: "9410580", maxGoodFt: 6, tideRange: [1.5, 4.5],
    lifeguardAgency: "newport", lifeguardTowers: ["Tower 18", "Tower 19", "Tower 20"],
    notes: ["Newport beachbreak near the pier; shifty peaks, mid tide."],
  },
  {
    id: "newport-point", name: "17th St / Newport Point", shortName: "Newport Point", area: "Newport Beach",
    lat: 33.6050, lon: -117.9236, facing: 210,
    aliases: ["17th", "17th st", "17th street", "seventeenth", "newport point", "the point", "point"],
    tideStation: "9410580", maxGoodFt: 6, tideRange: [1.5, 4.5],
    lifeguardAgency: "newport", lifeguardTowers: ["Tower 17", "Tower 15"],
    notes: ["Sandbar point/beachbreak; can get hollow on S swells."],
  },
  {
    id: "hsb-tower-4", name: "Tower 4 · Huntington State Beach", shortName: "HSB Tower 4", area: "Huntington Beach",
    lat: 33.6395, lon: -117.9740, facing: 220,
    aliases: ["tower 4", "tower four", "huntington state", "huntington state beach", "hsb", "state beach", "t4"],
    tideStation: "9410580", maxGoodFt: 6, tideRange: [1.5, 5],
    lifeguardAgency: null, lifeguardTowers: [],
    notes: ["Open beachbreak, takes most swell; gets wind early. Huntington State Beach lifeguards (State Parks) aren't in the Newport report."],
  },
  {
    id: "hb-pier", name: "Huntington Pier", shortName: "HB Pier", area: "Huntington Beach",
    lat: 33.6555, lon: -118.0005, facing: 215,
    aliases: ["huntington pier", "hb pier", "huntington beach pier", "pier", "huntington", "hb", "surf city"],
    tideStation: "9410580", maxGoodFt: 6, tideRange: [1, 5],
    lifeguardAgency: null, lifeguardTowers: [],
    notes: ["Consistent and crowded; works on most tides. City of HB lifeguards aren't in the Newport report."],
  },
];
