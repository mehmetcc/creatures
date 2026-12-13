import type { SpeciesId } from "../types";

export interface SpeciesAnchors {
  headX: number;
  headY: number;
  headWidth: number;
  eyeX: number;
  eyeY: number;
  eyeSpan: number;
  neckX: number;
  neckY: number;
  neckWidth: number;
  backX: number;
  backY: number;
  feetY: number;
}

export const SPECIES_ANCHORS: Record<SpeciesId, SpeciesAnchors> = {
  pebblin: {
    headX: 0.52,
    headY: 0.27,
    headWidth: 0.28,
    eyeX: 0.55,
    eyeY: 0.38,
    eyeSpan: 0.21,
    neckX: 0.53,
    neckY: 0.51,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.58,
    feetY: 0.81,
  },
  mochibun: {
    headX: 0.54,
    headY: 0.25,
    headWidth: 0.26,
    eyeX: 0.57,
    eyeY: 0.37,
    eyeSpan: 0.22,
    neckX: 0.54,
    neckY: 0.51,
    neckWidth: 0.25,
    backX: 0.5,
    backY: 0.56,
    feetY: 0.85,
  },
  sproutling: {
    headX: 0.54,
    headY: 0.29,
    headWidth: 0.3,
    eyeX: 0.56,
    eyeY: 0.42,
    eyeSpan: 0.27,
    neckX: 0.54,
    neckY: 0.59,
    neckWidth: 0.3,
    backX: 0.5,
    backY: 0.63,
    feetY: 0.84,
  },
  zappuff: {
    headX: 0.58,
    headY: 0.3,
    headWidth: 0.28,
    eyeX: 0.61,
    eyeY: 0.42,
    eyeSpan: 0.22,
    neckX: 0.58,
    neckY: 0.55,
    neckWidth: 0.32,
    backX: 0.48,
    backY: 0.61,
    feetY: 0.81,
  },
  mothling: {
    headX: 0.506,
    headY: 0.3,
    headWidth: 0.28,
    eyeX: 0.522,
    eyeY: 0.466,
    eyeSpan: 0.25,
    neckX: 0.506,
    neckY: 0.575,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.62,
    feetY: 0.86,
  },
  scrawl: {
    headX: 0.512,
    headY: 0.22,
    headWidth: 0.28,
    eyeX: 0.522,
    eyeY: 0.397,
    eyeSpan: 0.24,
    neckX: 0.512,
    neckY: 0.544,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.6,
    feetY: 0.86,
  },
  static: {
    headX: 0.506,
    headY: 0.256,
    headWidth: 0.27,
    eyeX: 0.525,
    eyeY: 0.428,
    eyeSpan: 0.25,
    neckX: 0.506,
    neckY: 0.569,
    neckWidth: 0.27,
    backX: 0.48,
    backY: 0.62,
    feetY: 0.86,
  },
  vesper: {
    headX: 0.519,
    headY: 0.238,
    headWidth: 0.26,
    eyeX: 0.528,
    eyeY: 0.366,
    eyeSpan: 0.24,
    neckX: 0.512,
    neckY: 0.531,
    neckWidth: 0.25,
    backX: 0.48,
    backY: 0.6,
    feetY: 0.86,
  },
};
