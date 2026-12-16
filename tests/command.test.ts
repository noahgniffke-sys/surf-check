import { describe, expect, it } from "vitest";
import { parseCommand, spotMatchesQuery } from "../src/lib/command";
import { DEFAULT_FAVORITES, REGIONS, SPOTS } from "../api/_lib/spots";

const spots = SPOTS.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, aliases: s.aliases, area: s.area, region: s.region }));
const id = (q: string) => { const c = parseCommand(q, spots); return c.kind === "spot" ? c.spotId : c.kind; };

describe("spot catalog", () => {
  it("has 45 unique spots with valid coords", () => {
    expect(SPOTS.length).toBe(45);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
    for (const s of SPOTS) {
      expect(s.lat).toBeGreaterThan(32.8); expect(s.lat).toBeLessThan(34.1);
      expect(s.lon).toBeGreaterThan(-119); expect(s.lon).toBeLessThan(-117.1);
    }
  });
  it("keeps the original 6 as default favorites", () => {
    for (const f of DEFAULT_FAVORITES) expect(SPOTS.some((s) => s.id === f)).toBe(true);
    expect(DEFAULT_FAVORITES).toEqual(["river-jetty", "wedge", "18th-st", "newport-point", "hsb-tower-4", "hb-pier"]);
  });
  it("every region has spots", () => {
    for (const r of REGIONS) expect(SPOTS.filter((s) => s.region === r.id).length).toBeGreaterThan(4);
  });
});

describe("chat commands", () => {
  it("surf check = my spots; all = everything", () => {
    expect(id("surf check")).toBe("mine"); expect(id("Surf Check!")).toBe("mine"); expect(id("surfcheck")).toBe("mine");
    expect(id("surf check all")).toBe("all"); expect(id("surf check everything")).toBe("all");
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
    expect(id("surf check rincon")).toBe("unknown-spot");
    expect(id("hello")).toBe("help");
  });
  it("list filter matches names, aliases and cities", () => {
    const f = (q: string) => spots.filter((s) => spotMatchesQuery(s, q)).map((s) => s.id);
    expect(f("lowers")).toContain("lower-trestles");
    expect(f("laguna").length).toBeGreaterThan(1);
    expect(f("")).toHaveLength(45);
  });
});
