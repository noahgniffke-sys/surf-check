import { describe, expect, it } from "vitest";
import { boardFor, classifyWind, estimateSurf, pickWindows, scoreHour, tideAt, verdictFor } from "../api/_lib/scoring";
import { compass, angDiff } from "../api/_lib/geo";
import { localToEpoch, localDateKey } from "../api/_lib/time";
import type { HourPoint } from "../api/_lib/types";

const spot = { id: "18th-st", facing: 210, maxGoodFt: 6, tideRange: [1.5, 4.5] as [number, number] };
const hour = (o: Partial<HourPoint>): HourPoint => ({
  t: 0, surfFt: 3, surfLo: 2, surfHi: 4, waveFt: 2, swellFt: 2, swellPeriod: 12, swellDir: 220, windMph: 3, gustMph: 5, windDir: 30,
  windCat: "offshore", windDetail: "offshore", airF: 65, seaF: 62, tideFt: 3, score: 8, daylight: true,
  swell2Ft: null, swell2Period: null, swell2Dir: null, chopFt: null, chopPeriod: null, chopDir: null, dominant: 1, ...o,
});

describe("geo", () => {
  it("compass + angle diff", () => {
    expect(compass(0)).toBe("N"); expect(compass(225)).toBe("SW"); expect(compass(359)).toBe("N");
    expect(angDiff(350, 10)).toBe(20); expect(angDiff(90, 270)).toBe(180);
  });
});

describe("wind classification (SW-facing beach, 210°)", () => {
  it("NE wind is offshore", () => expect(classifyWind(30, 8, 210).cat).toBe("offshore"));
  it("SW wind is onshore", () => expect(classifyWind(220, 12, 210).cat).toBe("onshore"));
  it("NW wind is cross-shore", () => expect(classifyWind(300, 10, 210).cat).toBe("cross-shore"));
  it("light wind flagged", () => expect(classifyWind(220, 2, 210).detail).toMatch(/^light/));
});

describe("surf estimate", () => {
  it("long period + facing swell grows faces", () => {
    const a = estimateSurf(2, 15, 215, 2, { facing: 210 });
    const b = estimateSurf(2, 6, 215, 2, { facing: 210 });
    expect(a.ft).toBeGreaterThan(b.ft);
  });
  it("shadowed swell shrinks", () => {
    expect(estimateSurf(3, 12, 330, 3, { facing: 210 }).ft).toBeLessThan(estimateSurf(3, 12, 210, 3, { facing: 210 }).ft);
  });
});

describe("verdict + board", () => {
  it("clean chest-high offshore = Go + thruster", () => {
    const h = hour({ surfFt: 4, surfLo: 3, surfHi: 5 }); h.score = scoreHour(h, spot);
    expect(verdictFor(h, spot).level).toBe("go");
    expect(boardFor(h).pick).toBe("thruster");
  });
  it("small mushy = groveler", () => expect(boardFor(hour({ surfFt: 1.8, swellPeriod: 7 })).pick).toBe("groveler"));
  it("blown out onshore = stay home", () => {
    const h = hour({ windMph: 18, windCat: "onshore", windDir: 220, windDetail: "onshore" }); h.score = scoreHour(h, spot);
    expect(verdictFor(h, spot).level).toBe("stay");
  });
  it("flat = stay home", () => expect(verdictFor(hour({ surfFt: 0.5, surfLo: 0, surfHi: 1, score: 1 }), spot).level).toBe("stay"));
  it("lifeguard High Hazard = caution", () => {
    const h = hour({ surfFt: 4 }); h.score = scoreHour(h, spot);
    expect(verdictFor(h, spot, { hazard: "High Hazard" }).level).toBe("caution");
  });
});

describe("windows + tides + time", () => {
  it("picks 3 non-overlapping daylight windows", () => {
    const base = localToEpoch("2026-12-16T00:00");
    const hs = Array.from({ length: 24 }, (_, i) => hour({ t: base + i * 3600e3, daylight: i >= 7 && i < 17, score: i === 8 || i === 9 ? 9 : i === 14 ? 7 : 4 }));
    const w = pickWindows(hs, base, 3);
    expect(w).toHaveLength(3);
    for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) expect(w[i].end <= w[j].start || w[j].end <= w[i].start).toBe(true);
    expect(w.some((x) => x.start === base + 8 * 3600e3)).toBe(true);
  });
  it("cosine tide interpolation hits midpoint", () => {
    expect(tideAt(50, [{ t: 0, ft: 0 }, { t: 100, ft: 4 }])).toBeCloseTo(2, 5);
  });
  it("local PT time round-trips", () => {
    const t = localToEpoch("2026-07-04T09:30");
    expect(new Date(t).toISOString()).toBe("2026-07-04T16:30:00.000Z");
    expect(localDateKey(localToEpoch("2026-12-16T23:30"))).toBe("2026-12-16");
  });
});
