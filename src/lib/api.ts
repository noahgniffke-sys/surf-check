import type { Snapshot, SpotSnapshot } from "../../api/_lib/types";

// Base URL lets a future native wrapper (Capacitor) point at the hosted API.
const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

/** Lean list of every spot (no hourly curves / 14-day forecast). */
export async function fetchSnapshot(fresh = false): Promise<Snapshot> {
  const r = await fetch(`${API_BASE}/api/conditions${fresh ? "?fresh=1" : ""}`);
  if (!r.ok) throw new Error(`API ${r.status}`);
  return r.json();
}

/** Full detail for one spot (48h curves, tides, 14-day forecast). */
export async function fetchSpot(id: string): Promise<{ generatedAt: number; dayStart: number; spot: SpotSnapshot }> {
  const r = await fetch(`${API_BASE}/api/spot?id=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error(`API ${r.status}`);
  return r.json();
}
