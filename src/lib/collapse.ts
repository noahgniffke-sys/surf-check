/**
 * Mobile "tap again to minimize" logic (pure, unit-tested).
 * Stacked = single-column layout below 1100px, where the detail panel opens inline under a spot card or below the map.
 * On wide (side-by-side) screens the detail pane always stays visible.
 */
export interface ToggleInput {
  stacked: boolean;
  /** The tapped spot is the currently selected one. */
  sameSpot: boolean;
  /** The detail panel is currently open (not minimized). */
  detailOpen: boolean;
}

/** Should tapping this spot card / map pin minimize the detail instead of (re)selecting it? */
export function tapMinimizes(i: ToggleInput): boolean {
  return i.stacked && i.sameSpot && i.detailOpen;
}

/** Should choosing this spot (re)open a minimized detail? Yes on any fresh selection or re-tap while minimized. */
export function tapExpands(i: ToggleInput): boolean {
  return !tapMinimizes(i);
}
