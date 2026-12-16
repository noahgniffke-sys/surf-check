# Surf Check 🌊

Noah's personal Orange County surf check. Live dashboard + chat-style "surf check" for six spots:
River Jetty, The Wedge, 18th St, 17th St / Newport Point, Tower 4 (Huntington State Beach) and Huntington Pier.

Per spot: estimated surf height, primary swell (height / period / direction), wind (mph, compass bearing, offshore / cross-shore / onshore relative to the beach), tide with next high/low, sea + air temp, a **Go / Caution / Stay home** verdict with reasons, a **thruster vs 6'2" groveler** pick, today's top 3 surf windows on a 24h timeline, a 48h wave sparkline, a tide graph and a 7-day forecast. Newport Beach lifeguard hazard level, bulletins and tower flags are shown in a banner. Auto-refreshes every 15 minutes.

Type `surf check` for every spot or `surf check <spot>` (fuzzy: `wedge`, `18th`, `17th`, `river jetty`, `tower 4`, `hb pier`…), plus `best right now` and `groveler spots` / `thruster spots`.

### UI

* **Overview + focus layout**: compact spot cards (verdict, score, surf, swell, color-coded wind, board, 24h bar) on the left; the selected spot's detail panel on the right (desktop) or inline under the card (mobile). Selection is kept in the URL hash (`/#wedge`).
* **Filters & sort**: area (Newport / Huntington), board (thruster / groveler), sort by best now, biggest or cleanest wind.
* **Hour scrubber**: hover or tap any hour of today to see surf, swell, wind, tide, score and board for that hour; "Back to now" resets. Arrow keys work too.
* **Tabs**: Overview & Windows, Tide & Swell (48h wave chart + tide curve with hover/tap tooltips, high/low table, buoy), 7-Day Forecast (tap a day for tides and temps).
* **Lifeguard pill** in the top bar expands to the full Newport lifeguard report; quick-prompt chips run the chat in one click.

## Architecture

```
api/                 Vercel serverless functions (Node, Web Request/Response)
  conditions.ts      GET /api/conditions[?spot=id]  -> full Snapshot JSON (CDN cache s-maxage=900)
  lifeguard.ts       GET /api/lifeguard             -> Newport lifeguard report (CDN cache s-maxage=900)
  _lib/
    spots.ts         spot config: lat/lon, beach-facing bearing, tide station, lifeguard towers
    sources.ts       data layer (one fetcher per public source)
    lifeguard.ts     Newport lifeguard scrape (city page + Watchtower feed)
    scoring.ts       pure, rule-based scoring (wind class, surf estimate, verdict, board, windows)
    build.ts         orchestration -> Snapshot (with in-memory 10 min memo)
    types.ts         shared data contract (Snapshot) used by the UI
src/                 Vite + vanilla TypeScript SPA (no framework)
  lib/               API client (VITE_API_BASE for native wrapper), chat command parser, formatting
  ui/                cards, SVG charts (sparkline, tide, timeline), chat answers
tests/               vitest unit tests for scoring + command parsing
```

The UI only talks to `/api/conditions`, so wrapping it later as a free iOS app (e.g. Capacitor) means: build the SPA, set `VITE_API_BASE=https://<this-deployment>`, and ship the `dist` folder.

## Data sources (all free, no API keys)

| Data | Source |
| --- | --- |
| Waves, swell height/period/direction, sea temp, 7-day | [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) |
| Wind speed/gusts/direction, air temp, 7-day | [Open-Meteo Forecast API](https://open-meteo.com/en/docs); fallback [NWS api.weather.gov](https://www.weather.gov/documentation/services-web-api) hourly forecast |
| Tide highs/lows | [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) station 9410580 (Newport Bay Entrance) |
| Observed swell + water temp | [NDBC](https://www.ndbc.noaa.gov/) buoy 46253 San Pedro South (fallback 46222) |
| Lifeguard report | [City of Newport Beach surf report page](https://www.newportbeachca.gov/government/departments/fire-department/marine-operations-division/surf-report) + the lifeguards' public Watchtower feed behind [Safe Beach Day](https://safebeachday.com/county/newportbeach/) |

Notes: NWS requires a `User-Agent` header (set in `api/_lib/http.ts`). Open-Meteo's free tier is for non-commercial use (~10k calls/day); the API makes 2 Open-Meteo calls per refresh for all spots and the CDN caches responses for 15 min. Surfline is not used: its unofficial endpoints are bot-protected and it has no public API.

## Rules (transparent on purpose)

* **Wind class**: angle between wind-from bearing and the beach's offshore bearing (facing + 180°): ≤60° offshore, ≥120° onshore, else cross-shore. <4 mph = light/glassy.
* **Surf estimate**: max(swell, 0.8 × combined sea) × period factor (0.7 @ <7s … 1.6 @ 16s+) × exposure (swell vs beach facing) × spot boost (Wedge ×1.6 on S swells). Shown as a range.
* **Score 0–10** = size (0.5 flat … 6–8.5 from 2.5 ft up to the spot max) + period (−1.5…+1) + wind (+1 light/offshore … −3.5 strong onshore) + tide (in/out of spot range).
* **Verdict**: Stay home if flat (<1 ft), way too big, blown out (onshore ≥15 mph), lifeguard "Extreme"/closed or score <3. Caution if small, overhead, short-period, bumpy, lifeguard "High Hazard", The Wedge, or score <5. Otherwise Go.
* **Board**: thruster when ≥3.5 ft, or ≥2.5 ft with ≥10 s period and clean wind; otherwise the 6'2" groveler.
* **Windows**: best 3 non-overlapping 2-hour daylight blocks by average hourly score.

## Develop

```bash
npm install
npm run dev:api   # API on :3001
npm run dev       # SPA on :5173 (proxies /api)
npm test          # unit tests
npm run check:api # live smoke test of every source
npm run preview   # build + serve dist and /api on :4173
```
