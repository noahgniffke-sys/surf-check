import { defineConfig } from "vite";

// In dev, run `npm run dev:api` (port 3001) next to `npm run dev`; /api is proxied there.
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:3001" } },
  build: { outDir: "dist", target: "es2020" },
});
