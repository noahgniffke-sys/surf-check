import { describe, expect, it } from "vitest";
import { tapMinimizes } from "../src/lib/collapse";
import { parseCommand } from "../src/lib/command";
import { SPOTS } from "../api/_lib/spots";

describe("tap again to minimize (mobile)", () => {
  it("minimizes when the open, selected spot is tapped again on a stacked layout", () => {
    expect(tapMinimizes({ stacked: true, sameSpot: true, detailOpen: true })).toBe(true);
  });
  it("reopens when the selected spot is tapped while minimized", () => {
    expect(tapMinimizes({ stacked: true, sameSpot: true, detailOpen: false })).toBe(false);
  });
  it("opens a different spot normally", () => {
    expect(tapMinimizes({ stacked: true, sameSpot: false, detailOpen: true })).toBe(false);
  });
  it("never minimizes the side-by-side desktop detail", () => {
    expect(tapMinimizes({ stacked: false, sameSpot: true, detailOpen: true })).toBe(false);
  });
  it("typed locations still resolve to spot reports", () => {
    const spots = SPOTS.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, aliases: s.aliases, area: s.area, region: s.region }));
    const c = parseCommand("wedge", spots);
    expect(c.kind).toBe("spot");
  });
});
