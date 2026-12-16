import { describe, expect, it } from "vitest";
import { parseCommand } from "../src/lib/command";
import { SPOTS } from "../api/_lib/spots";

const spots = SPOTS.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, aliases: s.aliases }));
const id = (q: string) => { const c = parseCommand(q, spots); return c.kind === "spot" ? c.spotId : c.kind; };

describe("chat commands", () => {
  it("surf check = all", () => { expect(id("surf check")).toBe("all"); expect(id("Surf Check!")).toBe("all"); expect(id("surfcheck")).toBe("all"); });
  it("fuzzy spot names", () => {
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
  it("best + board prompts", () => {
    expect(id("best right now")).toBe("best");
    expect(id("surf check best")).toBe("best");
    expect(id("whats the best spot today")).toBe("best");
    const g = parseCommand("groveler spots", spots); expect(g.kind === "board" && g.board).toBe("groveler");
    const th = parseCommand("surf check thruster", spots); expect(th.kind === "board" && th.board).toBe("thruster");
  });
  it("unknown spot / help", () => {
    expect(id("surf check malibu")).toBe("unknown-spot");
    expect(id("hello")).toBe("help");
  });
});
