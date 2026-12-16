import { afterEach, describe, expect, it } from "vitest";
import { estimateSurf } from "../api/_lib/scoring";
import { parseMopAscii, toNearshore } from "../api/_lib/nearshore";
import { cu, fmtDist, haversineKm, rangeNum, setUnits } from "../src/lib/format";
import { compareStrip } from "../src/ui/cards";

const spot = { facing: 210 };

describe("multi-swell surf estimate", () => {
  it("a long-period secondary groundswell raises the estimate and becomes dominant", () => {
    const solo = estimateSurf(2, 8, 270, 2.2, spot);
    const both = estimateSurf(2, 8, 270, 2.2, spot, { ft: 2.5, period: 16, dir: 200 });
    expect(both.ft).toBeGreaterThan(solo.ft);
    expect(both.dominant).toBe(2);
    expect(solo.dominant).toBe(1);
  });
  it("a tiny or missing secondary changes nothing", () => {
    const solo = estimateSurf(3, 12, 220, 3, spot);
    expect(estimateSurf(3, 12, 220, 3, spot, { ft: null, period: null, dir: null }).ft).toBe(solo.ft);
    expect(estimateSurf(3, 12, 220, 3, spot, { ft: 0.2, period: 6, dir: 300 }).dominant).toBe(1);
  });
});

describe("CDIP MOP parsing", () => {
  const SAMPLE = "Dataset {\n    Int32 waveTime[waveTime = 3];\n    Float32 waveHs[waveTime = 3];\n    Float32 waveTp[waveTime = 3];\n    Float32 waveDp[waveTime = 3];\n    Float32 metaLatitude;\n    Float32 metaLongitude;\n    Float32 metaWaterDepth;\n} cdip/model/MOP_alongshore/OC500_forecast.nc;\n---------------------------------------------\nwaveTime[3]\n1797120000, 1797130800, 1797141600\n\nwaveHs[3]\n0.51765996, 0.49698466, 0.48035958\n\nwaveTp[3]\n13.333333, 12.5, 12.5\n\nwaveDp[3]\n199.04558, 200.24751, 199.79172\n\nmetaLatitude, 33.64071\nmetaLongitude, -117.99596\nmetaWaterDepth, 10.0\n";
  it("parses the OPeNDAP ascii arrays and metadata", () => {
    const p = parseMopAscii(SAMPLE);
    expect(p.time).toEqual([1797120000, 1797130800, 1797141600]);
    expect(p.hs[0]).toBeCloseTo(0.5177, 3);
    expect(p.tp[1]).toBe(12.5);
    expect(p.lat).toBeCloseTo(33.6407, 3);
    expect(p.depth).toBe(10);
  });
  it("picks the reading nearest now and converts to feet", () => {
    const n = toNearshore("OC500", parseMopAscii(SAMPLE), 1797131000 * 1000)!;
    expect(n.mop).toBe("OC500");
    expect(n.hsFt).toBeCloseTo(1.6, 1);
    expect(n.tpS).toBe(12.5);
    expect(n.series.length).toBeGreaterThan(0);
  });
  it("returns null when the data is far from now", () => {
    expect(toNearshore("OC500", parseMopAscii(SAMPLE), (1797120000 + 86400 * 3) * 1000)).toBeNull();
  });
});

describe("units", () => {
  afterEach(() => setUnits("us"));
  it("leaves US strings unchanged", () => {
    setUnits("us");
    expect(cu("2–3 ft · 8 mph · 71°F")).toBe("2–3 ft · 8 mph · 71°F");
    expect(rangeNum(2, 3)).toBe("2–3");
  });
  it("converts ft/mph/°F to m/kt/°C", () => {
    setUnits("metric");
    expect(cu("2–3 ft")).toBe("0.6–0.9 m");
    expect(cu("4.5 ft @ 14s")).toBe("1.4 m @ 14s");
    expect(cu("6ft")).toBe("1.8m");
    expect(cu("10 mph")).toBe("9 kt");
    expect(cu("68°F")).toBe("20°C");
    expect(cu("left ftw")).toBe("left ftw");
    expect(rangeNum(3, 5)).toBe("0.9–1.5");
  });
  it("distance + haversine", () => {
    const d = haversineKm({ lat: 33.6, lon: -117.9 }, { lat: 33.6, lon: -118.0 });
    expect(d).toBeGreaterThan(9); expect(d).toBeLessThan(9.5);
    expect(fmtDist(10)).toBe("6.2 mi");
    setUnits("metric"); expect(fmtDist(10)).toBe("10 km");
  });
});

describe("compare", () => {
  const mk = (id: string, score: number): any => ({
    id, shortName: id.toUpperCase(), area: "OC", verdict: { level: "go", label: "Go", reasons: [] },
    now: { surfLo: 2, surfHi: 3, score, swellFt: 2, swellPeriod: 12, swellDir: 200, swell2Ft: score > 5 ? 1.5 : null, swell2Period: 15, swell2Dir: 190, windMph: 4, windCat: "offshore", windDetail: "offshore", tideFt: 2 },
    tideRising: true, rest: null, board: { pick: "thruster", reason: "" },
  });
  it("renders both spots, the secondary swell and a winner", () => {
    const h = compareStrip([mk("a", 4), mk("b", 7)]);
    expect(h).toContain("A"); expect(h).toContain("B");
    expect(h).toContain("1.5 ft @ 15s");
    expect(h).toContain("<b>B</b> looks better");
  });
  it("asks for a second spot with one selected and renders nothing for none", () => {
    expect(compareStrip([mk("a", 4)])).toContain("Pick a second spot");
    expect(compareStrip([])).toBe("");
  });
});
