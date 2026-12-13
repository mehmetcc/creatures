import type { SpeciesAnchors } from "../anchors";

export const INK = "#18141e";

export interface DrawGeom {
  S: number;
  ink: number;
  time: number;
  anchor: SpeciesAnchors;
  boxLeft: number;
  boxTop: number;
  px: (nx: number) => number;
  py: (ny: number) => number;
}

// ---------------------------------------------------------------------------
// LAYER 1: BACK ITEMS (behind creature sprite)
// ---------------------------------------------------------------------------

