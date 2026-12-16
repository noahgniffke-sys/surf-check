// Rasterises the California Surf Report app icon (wave + sun on a deep-sea gradient) to PNGs for the PWA manifest and
// iOS home screen. Pure Node (zlib only), runs before `vite build` so the binary icons never live in git.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const S = 0.8, T = 6.4; // keep the artwork inside the maskable safe zone
const tr = ([x, y]) => [T + x * S, T + y * S];
function cubic(p0, p1, p2, p3, n = 24) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
// M8 40 c8-14 20-22 34-18 -8 2-12 8-10 14 4-6 12-8 20-4 -8 0-12 6-12 12 H8 z
const wave = [[8, 40], ...cubic([8, 40], [16, 26], [28, 18], [42, 22]), ...cubic([42, 22], [34, 24], [30, 30], [32, 36]), ...cubic([32, 36], [36, 30], [44, 28], [52, 32]), ...cubic([52, 32], [44, 32], [40, 38], [40, 44]), [8, 44]].map(tr);
const sun = { c: tr([46, 16]), r: 6 * S };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TOP = hex("#0b2638"), BOT = hex("#06141f"), WAVE = hex("#38bdf8"), SUN = hex("#fbbf24");

function render(size) {
  const SS = 4, px = new Uint8Array(size * size * 3), k = 64 / size;
  for (let y = 0; y < size; y++) {
    const cover = new Float32Array(size), sunCov = new Float32Array(size);
    for (let sy = 0; sy < SS; sy++) {
      const vy = (y + (sy + 0.5) / SS) * k;
      const xs = [];
      for (let i = 0; i < wave.length; i++) {
        const [x1, y1] = wave[i], [x2, y2] = wave[(i + 1) % wave.length];
        if ((y1 <= vy) !== (y2 <= vy)) xs.push(x1 + ((vy - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let x = 0; x < size; x++) for (let sx = 0; sx < SS; sx++) {
        const vx = (x + (sx + 0.5) / SS) * k;
        let inside = false; for (const ix of xs) if (ix < vx) inside = !inside;
        if (inside) cover[x] += 1 / (SS * SS);
        if ((vx - sun.c[0]) ** 2 + (vy - sun.c[1]) ** 2 <= sun.r ** 2) sunCov[x] += 1 / (SS * SS);
      }
    }
    const g = y / (size - 1);
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        let v = TOP[c] + (BOT[c] - TOP[c]) * g;
        v = v + (SUN[c] - v) * sunCov[x];
        v = v + (WAVE[c] - v) * cover[x];
        px[(y * size + x) * 3 + c] = Math.round(v);
      }
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const px = render(size), raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; Buffer.from(px.buffer, y * size * 3, size * 3).copy(raw, y * (size * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });
for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]])
  writeFileSync(new URL("../public/" + name, import.meta.url), png(size));
console.log("icons: icon-192.png, icon-512.png, apple-touch-icon.png");
