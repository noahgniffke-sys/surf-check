export const COMPASS = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];

export function norm360(deg: number): number { return ((deg % 360) + 360) % 360; }

export function compass(deg: number | null | undefined): string {
  if (deg == null || Number.isNaN(deg)) return "–";
  return COMPASS[Math.round(norm360(deg) / 22.5) % 16];
}

export function compassToDeg(s: string | null | undefined): number | null {
  if (!s) return null;
  const i = COMPASS.indexOf(s.trim().toUpperCase());
  return i < 0 ? null : i * 22.5;
}

/** Smallest absolute angle between two bearings, 0..180 */
export function angDiff(a: number, b: number): number {
  const d = Math.abs(norm360(a - b));
  return d > 180 ? 360 - d : d;
}
