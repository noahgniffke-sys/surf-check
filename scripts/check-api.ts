// Smoke test: build a live snapshot and print a summary. Usage: npm run check:api
import { buildSnapshot } from "../api/_lib/build.js";
const snap = await buildSnapshot();
for (const s of snap.sources) console.log(`${s.ok ? "OK  " : "FAIL"} ${s.name}: ${s.detail}`);
for (const s of snap.spots) console.log(`${s.verdict.label.padEnd(9)} ${s.name.padEnd(34)} ${s.now ? `${s.now.surfLo}-${s.now.surfHi}ft ${s.now.swellPeriod}s wind ${s.now.windMph}mph ${s.now.windDetail} tide ${s.now.tideFt}` : "no data"} | ${s.board.label} | hours=${s.hours.length} days=${s.daily.length} windows=${s.windows.length}`);
console.log("lifeguard:", snap.lifeguard?.hazard, snap.lifeguard?.notes.slice(0, 3), snap.lifeguard?.error ?? "");
console.log("buoy:", snap.buoy);
