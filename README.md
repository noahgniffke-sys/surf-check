# Surf Check 🌊

Live SoCal surf check for **45 spots** across five regions, with a chat-style "surf check" box.

| Region | Spots |
| --- | --- |
| LA / South Bay (7) | Malibu, Zuma, Venice Breakwater, El Porto, Manhattan Pier, Hermosa Pier, Redondo Breakwater |
| North OC (8) | Seal Beach Pier, Surfside, Anderson St, Bolsa Chica, HB Cliffs, Goldenwest, Huntington Pier, Tower 4 (HSB) |
| Newport (9) | River Jetty, 54th/56th St, 36th St, Blackies, 18th St, 17th St / Newport Point, The Wedge, Corona del Mar, Crystal Cove |
| South OC (14) | Rockpile, Thalia St, Brooks St, Salt Creek, The Strands, Doheny, San Clemente Pier, T-Street, Lasuen, Cottons, Upper & Lower Trestles, Church, San Onofre |
| North SD (7) | Oceanside Harbor, Oceanside Pier, Tamarack, Ponto, Swami's, Cardiff Reef, Black's |

Per spot: estimated surf height, primary swell (height / period / direction), wind (mph, compass bearing, offshore / cross-shore / onshore relative to the beach), tide (nearest NOAA station) with next high/low, sea + air temp, a **Go / Caution / Stay home** verdict with reasons, a **thruster vs 6'2" groveler** pick, today's top 3 surf windows, a 48h wave chart, a tide curve and a 7-day forecast. Newport Beach lifeguard hazard level, bulletins and tower flags are attached to the Newport spots. Auto-refreshes every 15 minutes.

Chat: `surf check` (my spots), `surf check all`, `surf check <spot>` (fuzzy + nicknames: `lowers`, `uppers`, `sano`, `old mans`, `creek`, `t-street`, `blackies`, `56th`, `cliffs`, `bolsa`, `seal`, `cdm`, `el porto`, `swamis`, `blacks`, `oside`…), regions (`surf check south oc`, `north sd`, `la`), cities (`laguna`), `best right now`, `groveler spots` / `thruster spots`.

### UI

* **My Spots**: star any spot (cards or detail header); favorites live in localStorage. The original six Newport/HB spots are starred by default.
* **Region pills** (All, ★ Favorites, Newport, North OC, South OC, LA / South Bay, North SD), board filter, sort, and a quick filter box ("Showing X of Y spots"; press `/` to focus).
* **Overview + focus layout**: the spot list scrolls on its own on desktop with a sticky detail panel; on mobile the detail opens under the card. Deep links like `/#lower-trestles`, plus a share button that copies the link.
* **Swell & wind compass dial**: coastline, beach facing, incoming swell and wind arrows.
* **Hour scrubber** for today; **charts** with axis labels, a "Now" line, night shading and tide high/low markers (hover, tap or arrow keys).
* **Light / dark mode** (follows the system until you pick) and a **Guide** popover explaining colors, scores, wind and boards.
* Accessibility: skip links, ARIA labels, `aria-pressed` toggles, roving-tabindex tabs, visible focus rings, 40px+ touch targets, reduced-motion support.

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
| Tide highs/lows | [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) stations 9410840 Santa Monica, 9410660 LA Outer Harbor, 9410580 Newport Bay Entrance, 9410230 La Jolla |
| Observed swell + water temp | [NDBC](https://www.ndbc.noaa.gov/) buoy 46253 San Pedro South (fallback 46222) |
| Lifeguard report | [City of Newport Beach surf report page](https://www.newportbeachca.gov/government/departments/fire-department/marine-operations-division/surf-report) + the lifeguards' public Watchtower feed behind [Safe Beach Day](https://safebeachday.com/county/newportbeach/) |

Notes: NWS requires a `User-Agent` header (set in `api/_lib/http.ts`). Open-Meteo's free tier is for non-commercial use (~10k calls/day); spots are deduped onto shared grid points (31 marine + 24 wind locations) fetched in parallel chunks of 25, so one refresh covers all 45 spots; the CDN caches responses for 15 min and the function memoizes for 10 min. Surfline is not used: its unofficial endpoints are bot-protected and it has no public API.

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
