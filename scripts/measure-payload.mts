import { buildSnapshot, leanSnapshot, MARINE_GRID, WIND_GRID } from "../api/_lib/build.js";
import { gzipSync, brotliCompressSync } from "node:zlib";
const t0 = Date.now();
const snap = await buildSnapshot();
const ms = Date.now() - t0;
const lean = JSON.stringify(leanSnapshot(snap)), full = JSON.stringify(snap);
const one = JSON.stringify({ spot: snap.spots.find((s) => s.id === "rincon") });
console.log("build ms", ms, "marine pts", MARINE_GRID.points.length, "wind pts", WIND_GRID.points.length);
console.log("lean raw", lean.length, "gz", gzipSync(lean).length, "br", brotliCompressSync(lean).length, "| full raw", full.length, "gz", gzipSync(full).length, "| one spot raw", one.length, "gz", gzipSync(one).length);
console.log("spots", snap.spots.length, "missing now", snap.spots.filter((s) => !s.now || s.now.swellFt == null || s.now.windMph == null).map((s) => s.id).join(","), "| no tides", snap.spots.filter((s) => !s.nextTides.length).map((s) => s.id).join(","));
console.log(snap.sources.map((s) => s.id + ":" + s.ok + " " + s.detail.slice(0, 80)).join("\n"));
for (const id of ["zippers", "cerritos", "k-38", "ocean-beach-sf", "steamer-lane", "rincon", "south-beach-cc"]) { const s = snap.spots.find((x) => x.id === id)!; console.log(id, s.now?.surfLo + "-" + s.now?.surfHi, "sw", s.now?.swellFt, s.now?.swellPeriod, s.now?.swellDir, "wind", s.now?.windMph, s.now?.windCat, "tide", s.now?.tideFt, s.tideStationName.slice(0, 30), JSON.stringify(s.nextTides.map((t) => t.type + t.ft)), s.verdict.label, s.now?.score); }
const lenBy = (k: string) => snap.spots.reduce((a, s: any) => a + JSON.stringify(s[k] ?? null).length, 0);
console.log("lean field sizes", ["aliases","notes","verdict","board","windows","rest","strip","nextTides","todayTides","now","lifeguard"].map((k) => k + "=" + lenBy(k)).join(" "));
