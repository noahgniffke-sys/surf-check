import type { Snapshot } from "../../api/_lib/types";

// Base URL lets a future native wrapper (Capacitor) point at the hosted API.
const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

export async function fetchSnapshot(fresh = false): Promise<Snapshot> {
  const r = await fetch(`${API_BASE}/api/conditions${fresh ? "?fresh=1" : ""}`);
  if (!r.ok) throw new Error(`API ${r.status}`);
  return r.json();
}
