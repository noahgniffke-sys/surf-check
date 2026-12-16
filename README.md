# California Surf Report 🌊

Free, public, live surf check for **130 spots along the entire California + Baja California coast** – Crescent City to Cabo San Lucas – with a chat-style "surf report" box ("surf check" commands still work). No login: https://surf-check-jade.vercel.app

| Region | Spots |
| --- | --- |
| NorCal / SF Bay (13) | South Beach (Crescent City), Moonstone, Camel Rock, Humboldt Jetty, Shelter Cove, Caspar, Bolinas, Stinson, Ocean Beach SF, Rockaway, Linda Mar, Montara, Mavericks |
| Santa Cruz / Monterey (14) | Waddell, Four Mile, Natural Bridges, Mitchell's, Steamer Lane, Cowell's, 26th Ave, Pleasure Point, The Hook, Capitola, Manresa, Moss Landing, Asilomar, Carmel |
| Central Coast (9) | Sand Dollar, Cayucos, Morro Rock, Hazards, Avila, Pismo Pier, Oceano, Surf Beach, Jalama |
| Santa Barbara / Ventura (12) | El Capitán, Coal Oil Point, Campus Point, Leadbetter, Sandspit, Hammond's, Rincon, Mondo's, Emma Wood, C-Street, Silver Strand, County Line |
| LA / South Bay (11) | Leo Carrillo, Zuma, Malibu, Topanga, Sunset, Venice, El Porto, Manhattan, Hermosa, Redondo, Torrance / Haggerty's |
| North OC (8) | Seal Beach, Surfside, Anderson St, Bolsa Chica, HB Cliffs, Goldenwest, HB Pier, Tower 4 |
| Newport (9) | River Jetty, 54th/56th, 36th, Blackies, 18th St, Newport Point, The Wedge, Corona del Mar, Crystal Cove |
| South OC (14) | Rockpile, Thalia, Brooks, Salt Creek, Strands, Doheny, San Clemente Pier, T-Street, Lasuen, Cottons, Uppers, Lowers, Church, San Onofre |
| San Diego (15) | Oceanside Harbor & Pier, Tamarack, Ponto, Swami's, Cardiff, Del Mar, Black's, La Jolla Shores, Windansea, Tourmaline, PB, OB Pier, Sunset Cliffs, Imperial Beach |
| Baja Norte (13) | Rosarito, Calafia, Popotla, K-38, Las Gaviotas, Puerto Nuevo, La Fonda, Salsipuedes, San Miguel, 3 M's / Stacks, Playa Hermosa, Cuatro Casas, Punta Baja |
| Baja Sur (12) | Punta Abreojos, Scorpion Bay, Punta Conejo, La Pastora, San Pedrito, Cerritos, Monumentos, Acapulquito, Zippers, Costa Azul, Shipwrecks, Nine Palms |

Per spot: estimated surf height, **primary + secondary swell and wind chop** (the more energetic train drives the estimate), a **CDIP 10 m nearshore** reading (Scripps MOP model, 104 CA spots), wind relative to the beach, wind relative to the beach, tide, sea + air temp, a **Go / Caution / Stay home** verdict, a **thruster vs 6'2" groveler** pick, today's best windows, 48h wave + tide charts and a 7-day forecast. Newport Beach lifeguard hazard level and tower flags are attached to the Newport spots.

Chat: `surf report` / `surf check` (my spots), `surf report all`, `surf check <spot>` – the prefixes `surf report`, `california surf report`, `surf check` and `check` all work – with nicknames (`lowers`, `lane`, `pleasure point`, `obsf`, `rincon`, `c-street`, `windansea`, `k38`, `san miguel`, `scorpion bay`, `zippers`, `cerritos`…), regions and zones (`norcal`, `santa cruz`, `central coast`, `sb`, `ventura`, `socal`, `oc`, `san diego`, `baja`, `baja norte`, `baja sur`, `cabo`), `best right now`, `groveler spots`.

### UI

* **🗺 Map view** (List/Map toggle, Leaflet + Esri Canvas light/dark tiles that follow the theme): all spots as pins colored by verdict (green Go, amber Caution, red Stay), favorite stars, selected ring, hover tooltip, click to open.
* **📍 Near me**: sorts by distance from your location and shows mi/km on each card (falls back gracefully when location is blocked).
* **⇄ Compare** two spots side by side: surf, score, primary/secondary swell, wind, tide, best window, board and verdict.
* **Units**: US (ft · mph · °F) or metric (m · kt · °C), remembered per device.
* **Live Cam ↗** links on spots with a verified public cam; **tide sweet spot** per break.
* Installable **PWA** (192/512 icons, apple-touch-icon, standalone).

* **Area pills** (All, ★ Mine, NorCal, Central, SoCal, OC, Baja) on one row plus a region dropdown for the 11 regions, board filter, sort, and an instant filter box ("Showing X of Y spots"; `/` focuses it).
* **My Spots**: star any spot; stored in localStorage. Noah's original six Newport/HB spots are starred by default.
* **Lean list + on-demand detail**: the list loads one small payload; the selected spot's 48h curves and 7-day forecast load from `/api/spot?id=` and are cached client-side (switching back is instant; hovering a card prefetches).
* Swell & wind compass dial, hour scrubber, charts with axis labels / "Now" line / night shading / tide markers, light & dark mode, Guide popover, share links (`/#rincon`), accessible controls.

## Architecture

```
api/                 Vercel serverless functions (Node, Web Request/Response)
  conditions.ts      GET /api/conditions            -> lean Snapshot for all spots (~25 KB gzipped)
  spot.ts            GET /api/spot?id=<id>          -> full detail for one spot (48h hours + 7-day + CDIP nearshore)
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
| Tide highs/lows | [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) – 12 stations: Crescent City, North Spit, Arena Cove, San Francisco, Monterey, Port San Luis, Santa Barbara, Santa Monica, LA Outer Harbor, Newport, La Jolla, San Diego (also the labeled reference for Baja Norte). Baja Sur has no NOAA station: highs/lows come from Open-Meteo's modeled sea level and are labeled as such. |
| Observed swell + water temp | [NDBC](https://www.ndbc.noaa.gov/) buoy 46253 San Pedro South (fallback 46222) |
| Lifeguard report | [City of Newport Beach surf report page](https://www.newportbeachca.gov/government/departments/fire-department/marine-operations-division/surf-report) + the lifeguards' public Watchtower feed behind [Safe Beach Day](https://safebeachday.com/county/newportbeach/) |

Notes: NWS requires a `User-Agent` header (set in `api/_lib/http.ts`). Open-Meteo's free tier is ~10k location-calls/day: spots are clustered onto shared coastal grid points (49 marine at ~0.15°, 35 wind at ~0.25°), fetched as 2 + 2 parallel requests. Upstream refreshes happen at most every 20 min per instance (≤ ~6k calls/day worst case) and the CDN caches responses for 15 min. Times are shown in Pacific time (Baja Sur is 1 h ahead in winter). Surfline is not used: no public API.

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
