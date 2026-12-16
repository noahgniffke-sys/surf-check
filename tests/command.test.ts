import { describe, expect, it } from "vitest";
import { parseCommand, spotMatchesQuery } from "../src/lib/command";
import { DEFAULT_FAVORITES, MODEL_TIDE, REGIONS, SPOTS, TIDE_STATIONS, ZONES } from "../api/_lib/spots";
import { leanSnapshot, MARINE_GRID, WIND_GRID } from "../api/_lib/build";
import type { Snapshot } from "../api/_lib/types";

const spots = SPOTS.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, aliases: s.aliases, area: s.area, region: s.region }));
const id = (q: string) => { const c = parseCommand(q, spots); return c.kind === "spot" ? c.spotId : c.kind; };

describe("spot catalog", () => {
  it("has 130 unique CA + Baja spots with valid coords and facings", () => {
    expect(SPOTS.length).toBe(130);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
    for (const s of SPOTS) {
      expect(s.lat).toBeGreaterThan(22.8); expect(s.lat).toBeLessThan(42);
      expect(s.lon).toBeGreaterThan(-124.5); expect(s.lon).toBeLessThan(-109.4);
      expect(s.facing).toBeGreaterThanOrEqual(100); expect(s.facing).toBeLessThanOrEqual(300);
      expect(s.notes[0].length).toBeGreaterThan(10);
      expect(s.aliases.length).toBeGreaterThan(0);
      expect(TIDE_STATIONS[s.tideStation]).toBeTruthy();
    }
  });
  it("11 regions north to south, zones cover them", () => {
    expect(REGIONS.map((r) => r.id)).toEqual(["norcal", "santa-cruz", "central", "sb-ventura", "la", "north-oc", "newport", "south-oc", "sd", "baja-norte", "baja-sur"]);
    const counts = Object.fromEntries(REGIONS.map((r) => [r.id, SPOTS.filter((s) => s.region === r.id).length]));
    expect(counts).toEqual({ norcal: 13, "santa-cruz": 14, central: 9, "sb-ventura": 12, la: 11, "north-oc": 8, newport: 9, "south-oc": 14, sd: 15, "baja-norte": 13, "baja-sur": 12 });
    for (const z of ZONES) for (const r of z.regions) expect(REGIONS.some((x) => x.id === r)).toBe(true);
  });
  it("Baja Sur uses modeled tides, Baja Norte the San Diego NOAA ref", () => {
    expect(SPOTS.filter((s) => s.region === "baja-sur").every((s) => s.tideStation === MODEL_TIDE)).toBe(true);
    expect(SPOTS.filter((s) => s.region === "baja-norte").every((s) => s.tideStation === "9410170")).toBe(true);
    expect(SPOTS.filter((s) => s.tideStation === MODEL_TIDE).every((s) => s.region === "baja-sur")).toBe(true);
  });
  it("shares few upstream grid points", () => {
    expect(MARINE_GRID.index).toHaveLength(130); expect(WIND_GRID.index).toHaveLength(130);
    expect(MARINE_GRID.points.length).toBeLessThanOrEqual(50);
    expect(WIND_GRID.points.length).toBeLessThanOrEqual(40);
  });
  it("keeps the original 6 as default favorites", () => {
    for (const f of DEFAULT_FAVORITES) expect(SPOTS.some((s) => s.id === f)).toBe(true);
    expect(DEFAULT_FAVORITES).toEqual(["river-jetty", "wedge", "18th-st", "newport-point", "hsb-tower-4", "hb-pier"]);
  });
  it("lean API shape drops hourly curves but keeps the strip", () => {
    const fake = { generatedAt: 1, timezone: "America/Los_Angeles", dayStart: 0, sun: { sunrise: 0, sunset: 0 }, buoy: null, lifeguard: null, sources: [],
      spots: [{ id: "x", full: true, hours: [{ t: 0 }], daily: [{ date: "d" }], strip: [[5, 1]], rest: null, now: { score: 5 } }] } as unknown as Snapshot;
    const lean = leanSnapshot(fake);
    expect(lean.spots[0].full).toBe(false); expect(lean.spots[0].hours).toEqual([]); expect(lean.spots[0].daily).toEqual([]);
    expect(lean.spots[0].strip).toEqual([[5, 1]]); expect(fake.spots[0].hours).toHaveLength(1);
  });
});

describe("chat commands", () => {
  it("surf check = my spots; all = everything", () => {
    expect(id("surf check")).toBe("mine"); expect(id("Surf Check!")).toBe("mine"); expect(id("surfcheck")).toBe("mine");
    expect(id("surf check all")).toBe("all"); expect(id("surf check everything")).toBe("all");
  });
  it("surf report / california surf report work like surf check", () => {
    expect(id("surf report")).toBe("mine"); expect(id("Surf Report!")).toBe("mine");
    expect(id("california surf report")).toBe("mine"); expect(id("CA surf report")).toBe("mine");
    expect(id("surf report all")).toBe("all"); expect(id("california surf report all")).toBe("all");
    expect(id("surf report wedge")).toBe("wedge"); expect(id("california surf report lowers")).toBe("lower-trestles");
    expect(id("surf report rincon")).toBe("rincon");
  });
  it("original spots still fuzzy-match", () => {
    expect(id("surf check wedge")).toBe("wedge");
    expect(id("surf check the wedg")).toBe("wedge");
    expect(id("surf check 18th")).toBe("18th-st");
    expect(id("surf check 18th street")).toBe("18th-st");
    expect(id("surf check 17th")).toBe("newport-point");
    expect(id("surf check newport point")).toBe("newport-point");
    expect(id("surf check river jety")).toBe("river-jetty");
    expect(id("surf check tower 4")).toBe("hsb-tower-4");
    expect(id("surf check huntington state")).toBe("hsb-tower-4");
    expect(id("surf check hb pier")).toBe("hb-pier");
    expect(id("surf check huntington pier")).toBe("hb-pier");
  });
  it("new spot aliases", () => {
    const cases: [string, string][] = [
      ["lowers", "lower-trestles"], ["uppers", "upper-trestles"], ["sano", "san-onofre"], ["old mans", "san-onofre"],
      ["salt creek", "salt-creek"], ["creek", "salt-creek"], ["doheny", "doheny"], ["t-street", "t-street"], ["t street", "t-street"],
      ["blackies", "blackies"], ["56th", "54th-st"], ["cliffs", "hb-cliffs"], ["bolsa", "bolsa-chica"], ["seal", "seal-beach-pier"],
      ["cdm", "corona-del-mar"], ["malibu", "malibu"], ["el porto", "el-porto"], ["swamis", "swamis"], ["blacks", "blacks"], ["oside", "oceanside-pier"],
    ];
    for (const [q, want] of cases) expect([q, id("surf check " + q)]).toEqual([q, want]);
    expect(["trestles", "lower-trestles", "upper-trestles"]).toContain(id("surf check trestles"));
  });
  it("new CA + Baja nicknames", () => {
    const cases: [string, string][] = [
      ["lane", "steamer-lane"], ["steamer lane", "steamer-lane"], ["pleasure point", "pleasure-point"], ["obsf", "ocean-beach-sf"], ["rincon", "rincon"],
      ["c-street", "c-street"], ["c street", "c-street"], ["windansea", "windansea"], ["k38", "k-38"], ["k-38", "k-38"], ["san miguel", "san-miguel"],
      ["scorpion bay", "scorpion-bay"], ["zippers", "zippers"], ["cerritos", "cerritos"], ["mavs", "mavericks"], ["ob", "ob-pier"], ["the hook", "the-hook"],
    ];
    for (const [q, want] of cases) expect([q, id("surf check " + q)]).toEqual([q, want]);
  });
  it("CA + Baja regions and zones", () => {
    const g = (q: string) => { const c = parseCommand("surf check " + q, spots); return c.kind === "group" ? c.ids : []; };
    const inR = (...r: string[]) => SPOTS.filter((s) => r.includes(s.region)).length;
    expect(g("norcal")).toHaveLength(inR("norcal", "santa-cruz"));
    expect(g("santa cruz")).toHaveLength(inR("santa-cruz"));
    expect(g("central coast")).toHaveLength(inR("central"));
    expect(g("sb")).toHaveLength(inR("sb-ventura")); expect(g("ventura")).toHaveLength(inR("sb-ventura"));
    expect(g("san diego")).toHaveLength(inR("sd"));
    expect(g("baja")).toHaveLength(inR("baja-norte", "baja-sur"));
    expect(g("baja norte")).toHaveLength(inR("baja-norte"));
    expect(g("baja sur")).toHaveLength(inR("baja-sur")); expect(g("cabo")).toHaveLength(inR("baja-sur"));
    expect(g("socal")).toHaveLength(inR("la", "north-oc", "newport", "south-oc", "sd"));
    expect(g("oc")).toHaveLength(inR("north-oc", "newport", "south-oc"));
  });
  it("regions and cities", () => {
    const so = parseCommand("surf check south oc", spots);
    expect(so.kind).toBe("group");
    if (so.kind === "group") expect(so.ids.length).toBe(SPOTS.filter((s) => s.region === "south-oc").length);
    const sd = parseCommand("surf check north sd", spots);
    expect(sd.kind === "group" && sd.ids.includes("swamis")).toBe(true);
    const lag = parseCommand("surf check laguna", spots);
    expect(lag.kind === "group" ? lag.ids.length > 1 : lag.kind === "spot").toBe(true);
  });
  it("best + board prompts", () => {
    expect(id("best right now")).toBe("best");
    expect(id("surf check best")).toBe("best");
    expect(id("whats the best spot today")).toBe("best");
    const g = parseCommand("groveler spots", spots); expect(g.kind === "board" && g.board).toBe("groveler");
    const th = parseCommand("surf check thruster", spots); expect(th.kind === "board" && th.board).toBe("thruster");
  });
  it("unknown spot / help", () => {
    expect(id("surf check pipeline")).toBe("unknown-spot");
    expect(id("hello")).toBe("help");
  });
  it("list filter matches names, aliases and cities", () => {
    const f = (q: string) => spots.filter((s) => spotMatchesQuery(s, q)).map((s) => s.id);
    expect(f("lowers")).toContain("lower-trestles");
    expect(f("laguna").length).toBeGreaterThan(1);
    expect(f("")).toHaveLength(130);
    expect(f("k-38")).toContain("k-38"); expect(f("rincon")).toContain("rincon"); expect(f("scorpion bay")).toEqual(["scorpion-bay"]);
  });
});
