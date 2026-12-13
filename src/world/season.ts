/**
 * Pure season helpers for ambient particles and seasonal copy.
 * Northern hemisphere only — the town is a coastal one and never pretends otherwise.
 */

export type Season = "spring" | "summer" | "autumn" | "winter";

export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];

export interface SeasonPalette {
  /** Primary mote color. */
  particle: string;
  /** Secondary mote color, for depth or a slower layer. */
  secondary: string;
  /** Rough 0.4–1.2 multiplier: autumn sheds most, summer dust least. */
  density: number;
}

const SEASON_LABELS: Record<Season, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
};

const SEASON_PALETTES: Record<Season, SeasonPalette> = {
  spring: { particle: "#f2b8c6", secondary: "#cfe3b0", density: 1 },
  summer: { particle: "#f4d58d", secondary: "#bfe3e0", density: 0.45 },
  autumn: { particle: "#d9834f", secondary: "#e8c07a", density: 1.15 },
  winter: { particle: "#dbe9f4", secondary: "#a8c2d8", density: 0.85 },
};

export function getSeason(date: Date = new Date()): Season {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  if (month >= 8 && month <= 10) return "autumn";
  return "winter";
}

export function seasonLabel(season: Season): string {
  return SEASON_LABELS[season];
}

export function seasonPalette(season: Season): SeasonPalette {
  // Copy so callers can tweak density or colors without touching the catalog.
  return { ...SEASON_PALETTES[season] };
}
