import { describe, expect, it } from "vitest";
import { buildForecast14, mergeMarine, overlapFactor, parseMarine, type MarineSeries, type WindSeries } from "../api/_lib/forecast14";
import { SPOTS } from "../api/_lib/spots";
import { startOfLocalDay, localToEpoch, localDateKey, HOUR } from "../api/_lib/time";
import { parseCommand } from "../src/lib/command";
import { forecast14Tab, twoWeekOutlook, chatForecast } from "../src/lib/forecastView";
import { setUnits } from "../src/lib/format";

const spot = SPOTS.find((s) => s.id === "wedge")!;
const dayStart = startOfLocalDay(Date.now());
const pad = (n: number) => String(n).padStart(2, "0");

/** Build an Open-Meteo-like metric marine payload: `hours` hourly steps from local midnight, value fn(i) or null. */
function marinePayload(days: number, fn: (i: number) => number | null, swellScale = 1) {
  const time: string[] = [];
  const start = localDateKey(dayStart);
  const t0 = localToEpoch(start + "T00:00");
  for (let i = 0; i < days * 24; i++) {
    const d = new Date(t0 + i * HOUR);
    // local time string
    const key = localDateKey(t0 + i * HOUR);
    const hr = Math.round(((t0 + i * HOUR) - localToEpoch(key + "T00:00")) / HOUR);
    time.push(key + "T" + pad(hr) + ":00");
    void d;
  }
  const vals = time.map((_, i) => fn(i));
  return { hourly: {
    time,
    wave_height: vals, swell_wave_height: vals.map((v) => (v == null ? null : v * swellScale)), swell_wave_period: vals.map((v) => (v == null ? null : 13)), swell_wave_direction: vals.map((v) => (v == null ? null : 200)),
    secondary_swell_wave_height: vals.map((v) => (v == null ? null : 0.2)), secondary_swell_wave_period: vals.map((v) => (v == null ? null : 9)), secondary_swell_wave_direction: vals.map((v) => (v == null ? null : 260)),
    wind_wave_height: vals.map((v) => (v == null ? null : 0.1)), wind_wave_period: vals.map((v) => (v == null ? null : 4)), wind_wave_direction: vals.map((v) => (v == null ? null : 270)),
    sea_level_height_msl: time.map(() => null),
  } };
}
function windPayload(days: number): WindSeries {
  const time: number[] = [];
  for (let i = 0; i < days * 24; i++) time.push(dayStart + i * HOUR);
  return { time, wind: time.map(() => 4), gust: time.map(() => 6), dir: time.map(() => 40), air: time.map(() => 18) };
}

// default model: 9 full days + part of day 10, then null
const def = parseMarine(marinePayload(16, (i) => (i < 9 * 24 + 12 ? 0.9 : null)));
// GFS: all 16 days, half the height of default
const gfs = parseMarine(marinePayload(16, () => 0.45));
const wind = windPayload(16);
const tides = Array.from({ length: 32 }, (_, i) => ({ t: dayStart + i * 6 * HOUR, ft: i % 2 ? 0.5 : 4.5, type: (i % 2 ? "L" : "H") as "L" | "H" }));

describe("14-day forecast builder", () => {
  const fc = buildForecast14(spot, { def, gfs, wind, tides, dayStart, now: dayStart + 10 * HOUR });
  it("returns 14 days", () => {
    expect(fc.days.length).toBe(14);
    expect(fc.days.every((d) => d.available)).toBe(true);
  });
  it("labels week 1 vs week 2 / long-range", () => {
    expect(fc.days.slice(0, 7).every((d) => d.week === 1 && !d.longRange)).toBe(true);
    expect(fc.days.slice(7).every((d) => d.week === 2 && d.longRange)).toBe(true);
  });
  it("uses the default marine model first, then GFS Wave", () => {
    expect(fc.days[0].source).toBe("marine");
    expect(fc.days[8].source).toBe("marine");
    expect(fc.gfsFromDay).toBe(9);
    expect(fc.days[9].source).toBe("mixed");
    expect(fc.days[13].source).toBe("gfs");
  });
  it("scales GFS heights to the default model over the overlap (factor ~2)", () => {
    expect(overlapFactor(def, gfs)).toBeCloseTo(2, 1);
    expect(fc.gfsFactor).toBeCloseTo(2, 1);
    // scaled GFS day should be comparable with default-model days of the same raw swell
    expect(fc.days[12].surfHi).toBe(fc.days[2].surfHi);
  });
  it("never invents days when both models are null", () => {
    const gfsShort = parseMarine(marinePayload(16, (i) => (i < 12 * 24 ? 0.45 : null)));
    const f2 = buildForecast14(spot, { def, gfs: gfsShort, wind, tides, dayStart, now: dayStart });
    expect(f2.days[11].available).toBe(true);
    expect(f2.days[12].available).toBe(false);
    expect(f2.days[13].available).toBe(false);
    const html = forecast14Tab({ shortName: "Wedge", daily: [], forecast14: f2 } as any, null);
    expect(html).toContain("No model data for this day");
  });
  it("treats a land-masked GFS cell (all zeros) as missing", () => {
    const zero = parseMarine(marinePayload(16, () => 0));
    const m = mergeMarine(def, zero, 1);
    expect([...m.values()].some((x) => x.source === "gfs")).toBe(false);
  });
  it("marks best upcoming days", () => {
    expect(fc.bestDates.length).toBeGreaterThan(0);
    expect(fc.days.filter((d) => d.best).map((d) => d.date)).toEqual(fc.bestDates);
  });
  it("attaches tide highs/lows per day", () => {
    expect(fc.days[1].tides.length).toBeGreaterThan(0);
  });
});

describe("plain-English 2-week outlook + rendering", () => {
  const fc = buildForecast14(spot, { def, gfs, wind, tides, dayStart, now: dayStart + 10 * HOUR });
  it("covers best day, biggest surf, clean mornings and the long-range caveat", () => {
    const t = twoWeekOutlook({ shortName: "Wedge" }, fc).map((o) => o.text).join(" ");
    expect(t).toMatch(/Best days? overall/);
    expect(t).toMatch(/Biggest surf/);
    expect(t).toMatch(/Cleanest mornings/);
    expect(t).toMatch(/Days 8–14 are a long-range outlook/);
    expect(t).toMatch(/GFS Wave/);
  });
  it("renders the tab with chart, 14 cards and outlook", () => {
    const html = forecast14Tab({ shortName: "Wedge", daily: [], forecast14: fc } as any, null);
    expect((html.match(/class="day fc-day/g) ?? []).length).toBe(14);
    expect(html).toContain("fc-chart");
    expect(html).toContain("This week · Higher confidence");
    expect(html).toContain("Next week · Long-range outlook");
    expect(html).toContain("What the next 2 weeks look like");
    expect((chatForecast({ id: "wedge", shortName: "Wedge", forecast14: fc } as any).match(/cf-row/g) ?? []).length).toBe(14);
  });
  it("formats US vs metric", () => {
    setUnits("us");
    const us = twoWeekOutlook({ shortName: "Wedge" }, fc).map((o) => o.text).join(" ");
    expect(us).toMatch(/\d–\d ft/);
    const usHtml = forecast14Tab({ shortName: "Wedge", daily: [], forecast14: fc } as any, null);
    expect(usHtml).toContain("Surf (ft)");
    setUnits("metric");
    const m = twoWeekOutlook({ shortName: "Wedge" }, fc).map((o) => o.text).join(" ");
    expect(m).toMatch(/\d\.\d–\d\.\d m/);
    expect(m).not.toMatch(/\d ft\b/);
    const mHtml = forecast14Tab({ shortName: "Wedge", daily: [], forecast14: fc } as any, null);
    expect(mHtml).toContain("Surf (m)");
    expect(mHtml).not.toMatch(/<b>[\d–]+<\/b> ft/);
    setUnits("us");
  });
});

describe("chat forecast parsing", () => {
  const spots = SPOTS.map((s) => ({ id: s.id, name: s.name, shortName: s.shortName, aliases: s.aliases, area: s.area, region: s.region }));
  const p = (q: string) => parseCommand(q, spots);
  it("recognises forecast queries", () => {
    for (const q of ["forecast wedge", "14 day forecast wedge", "14-day forecast wedge", "2 week forecast wedge", "Forecast: The Wedge"]) {
      const c = p(q); expect([q, c.kind, c.kind === "forecast" ? c.spotId : null]).toEqual([q, "forecast", "wedge"]);
    }
    const c = p("next 2 weeks lowers"); expect(c.kind === "forecast" && c.spotId).toBe("lower-trestles");
    const r = p("forecast rincon"); expect(r.kind === "forecast" && r.spotId).toBe("rincon");
  });
  it("forecast without a spot targets the selected spot", () => {
    const c = p("14 day forecast"); expect(c.kind === "forecast" && c.spotId).toBe(null);
  });
  it("does not break existing surf report commands", () => {
    expect(p("surf report wedge").kind).toBe("spot");
    expect(p("surf check").kind).toBe("mine");
  });
});
