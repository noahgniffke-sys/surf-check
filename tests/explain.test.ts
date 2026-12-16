import { describe, expect, it } from "vitest";
import { explainSpot, explainSection, explainSummary, periodExplain, sizeFeel } from "../src/lib/explain";
import type { HourPoint, SpotSnapshot } from "../api/_lib/types";

const HOUR = 3600_000;
const hour = (o: Partial<HourPoint>): HourPoint => ({
  t: 0, surfFt: 3, surfLo: 2, surfHi: 4, waveFt: 2, swellFt: 2, swellPeriod: 12, swellDir: 220, windMph: 3, gustMph: 5, windDir: 30,
  windCat: "offshore", windDetail: "offshore", airF: 65, seaF: 62, tideFt: 3, score: 7, daylight: true,
  swell2Ft: null, swell2Period: null, swell2Dir: null, chopFt: null, chopPeriod: null, chopDir: null, dominant: 1, ...o,
});
const spot = (o: Partial<SpotSnapshot> = {}, h: Partial<HourPoint> = {}): SpotSnapshot => {
  const now = hour(h);
  return {
    id: "test", name: "Test Beach", shortName: "Test", area: "OC", region: "newport", regionLabel: "Newport",
    lat: 33.6, lon: -117.9, facing: 210, aliases: [], tideStation: "x", tideStationName: "x",
    now, tideRising: true, nextTides: [], todayTides: [], verdict: { level: "go", label: "Go", reasons: [] },
    board: { pick: "thruster", label: "Thruster (3-fin)", reason: "" }, full: true, strip: [], rest: null,
    hours: [now, { ...now, t: HOUR, tideFt: (now.tideFt ?? 0) + 0.5 }], windows: [], daily: [], lifeguard: null, notes: [],
    camUrl: null, cdipMop: null, nearshore: null, tideRange: [1, 4], ...o,
  } as SpotSnapshot;
};
const row = (s: SpotSnapshot, key: string, opts = {}) => explainSpot(s, { units: "us", ...opts }).rows.find((r) => r.key === key)!.text.join(" ");

describe("explainer: waves", () => {
  it("translates size into body-height feel", () => {
    expect(sizeFeel(0.5)).toMatch(/flat/);
    expect(sizeFeel(3)).toMatch(/waist/);
    expect(sizeFeel(5)).toMatch(/head-high/);
    expect(sizeFeel(6.5)).toMatch(/overhead/);
  });
  it("explains long-period vs short-period swell", () => {
    expect(periodExplain(16)).toMatch(/long-range groundswell/);
    expect(periodExplain(16)).toMatch(/lulls/);
    expect(periodExplain(11)).toMatch(/mid-period/);
    expect(periodExplain(7)).toMatch(/short-period/);
    const long = row(spot({}, { swellPeriod: 17 }), "waves");
    expect(long).toContain("17-second"); expect(long).toContain("groundswell");
    expect(row(spot({}, { swellPeriod: 6 }), "waves")).toContain("short-period");
  });
  it("mentions secondary swell and wind chop when present", () => {
    const t = row(spot({}, { swell2Ft: 1.2, swell2Period: 15, swell2Dir: 190, chopFt: 0.8, chopPeriod: 4, chopDir: 270 }), "waves");
    expect(t).toMatch(/second swell \(1\.2 ft at 15 seconds from the south\)/);
    expect(t).toMatch(/wind chop of about 0\.8 ft/);
    expect(row(spot(), "waves")).not.toMatch(/A second swell|wind chop/);
  });
});

describe("explainer: wind", () => {
  it("explains offshore", () => {
    const t = row(spot({}, { windMph: 8, windCat: "offshore", windDetail: "offshore" }), "wind");
    expect(t).toContain("8 mph");
    expect(t).toMatch(/Offshore means the wind blows from the beach out toward the ocean/);
  });
  it("explains onshore", () => {
    const t = row(spot({}, { windMph: 14, windCat: "onshore", windDetail: "onshore" }), "wind");
    expect(t).toContain("14 mph");
    expect(t).toMatch(/Onshore means the wind blows in from the ocean/);
    expect(t).toMatch(/bumpy/);
  });
  it("calls very light wind glassy", () => {
    expect(row(spot({}, { windMph: 2 }), "wind")).toMatch(/glassy/);
  });
});

describe("explainer: tide", () => {
  it("inside the sweet spot", () => {
    expect(row(spot({ tideRising: true }, { tideFt: 2.5 }), "tide")).toMatch(/inside that range/);
  });
  it("below sweet spot and rising = moving toward it", () => {
    const t = row(spot({ tideRising: true }, { tideFt: 0.2 }), "tide");
    expect(t).toMatch(/0\.2 ft and rising/);
    expect(t).toMatch(/lower than that/);
    expect(t).toMatch(/moving toward the sweet spot/);
  });
  it("above sweet spot and rising = moving away", () => {
    const t = row(spot({ tideRising: true }, { tideFt: 5.5 }), "tide");
    expect(t).toMatch(/higher than that/);
    expect(t).toMatch(/moving further away/);
  });
  it("above sweet spot and falling = moving toward", () => {
    expect(row(spot({ tideRising: false }, { tideFt: 5.5 }), "tide")).toMatch(/falling, so it's moving toward/);
  });
  it("uses the next hour's tide for a scrubbed hour", () => {
    const s = spot({}, { tideFt: 4.5 });
    const t = row(s, "tide", { t: 0 });
    expect(t).toMatch(/4\.5 ft and rising/);
  });
});

describe("explainer: nearshore + bottom line", () => {
  it("explains CDIP when present and omits it otherwise", () => {
    const ns = { mop: "OC500", depthM: 10, lat: 33.6, lon: -118, t: 0, hsFt: 1.7, tpS: 20, dpDeg: 198, series: [], url: "" };
    const withNs = row(spot({ nearshore: ns }), "bottom");
    expect(withNs).toMatch(/CDIP nearshore number \(1\.7 ft at 20 seconds\)/);
    expect(withNs).toMatch(/just outside the lineup/);
    expect(row(spot(), "bottom")).not.toMatch(/CDIP/);
    expect(explainSpot(spot({ nearshore: ns }), { t: 0, units: "us" }).rows[3].text.join(" ")).not.toMatch(/CDIP/);
  });
  it("translates the verdict and board", () => {
    expect(row(spot(), "bottom")).toMatch(/Bottom line: Go/);
    expect(row(spot(), "bottom")).toMatch(/thruster/);
    const stay = spot({ verdict: { level: "stay", label: "Stay home", reasons: [] }, board: { pick: "groveler", label: "6'2\" Groveler", reason: "" } }, { surfFt: 0.5 });
    expect(row(stay, "bottom")).toMatch(/Stay out/);
    expect(row(stay, "bottom")).toMatch(/groveler/);
  });
});

describe("explainer: units + rendering", () => {
  it("US uses ft/mph, metric uses m/kt", () => {
    const s = spot({}, { windMph: 10, windCat: "onshore", windDetail: "onshore" });
    const us = explainSpot(s, { units: "us" }).rows.flatMap((r) => r.text).join(" ");
    expect(us).toMatch(/2–4 ft/); expect(us).toContain("10 mph");
    const m = explainSpot(s, { units: "metric" }).rows.flatMap((r) => r.text).join(" ");
    expect(m).toMatch(/0\.6–1\.2 m/); expect(m).toContain("9 kt");
    expect(m).not.toMatch(/\bft\b|mph/);
  });
  it("renders the section and chat summary", () => {
    const html = explainSection(spot(), null);
    expect(html).toContain("What this actually means");
    expect(html).toContain('id="explain"');
    expect((html.match(/class="ex-card/g) ?? []).length).toBe(4);
    expect(explainSummary(spot())).toContain("Plain-English summary");
  });
});
