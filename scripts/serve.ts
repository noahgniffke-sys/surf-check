// Local preview server: serves dist/ and the /api functions (same handlers Vercel runs).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import * as conditions from "../api/conditions.js";
import * as lifeguard from "../api/lifeguard.js";
import * as spot from "../api/spot.js";

const apiOnly = process.argv.includes("--api-only");
const port = Number(process.env.PORT ?? (apiOnly ? 3001 : 4173));
const routes: Record<string, (r: Request) => Promise<Response>> = { "/api/conditions": conditions.GET, "/api/lifeguard": () => lifeguard.GET(), "/api/spot": spot.GET };
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const handler = routes[url.pathname];
  if (handler) {
    const r = await handler(new Request(url));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
    return;
  }
  if (apiOnly) { res.writeHead(404); res.end(); return; }
  const path = join("dist", url.pathname === "/" ? "index.html" : url.pathname);
  try {
    const buf = await readFile(path);
    res.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" });
    res.end(buf);
  } catch {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(await readFile("dist/index.html"));
  }
}).listen(port, () => console.log(`surf-check ${apiOnly ? "api" : "preview"} on http://localhost:${port}`));
