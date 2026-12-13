/**
 * Pure day-phase helpers for lighting, thought copy, and NPC greetings.
 * No DOM, no store, no canvas access — callers decide how to apply the grade.
 */

export type DayPhase = "dawn" | "day" | "golden" | "night";

export const DAY_PHASES: readonly DayPhase[] = ["dawn", "day", "golden", "night"];

export interface DayPhaseGrade {
  /** Pre-multiplied rgba() string so it can go straight into an addColorStop. */
  tint: string;
  /** The same alpha as a scalar, for callers compositing their own gradient. */
  tintAlpha: number;
  /** 0..1, how much daylight the phase implies. */
  sunStrength: number;
}

const PHASE_LABELS: Record<DayPhase, string> = {
  dawn: "Dawn",
  day: "Daylight",
  golden: "Golden hour",
  night: "Night",
};

interface PhaseGradeSpec {
  rgb: readonly [number, number, number];
  tintAlpha: number;
  sunStrength: number;
}

// Kept subtle on purpose: these layer over existing room art and weather tints,
// so anything above ~0.2 alpha starts to look like a filter rather than light.
const PHASE_GRADES: Record<DayPhase, PhaseGradeSpec> = {
  dawn: { rgb: [244, 168, 158], tintAlpha: 0.12, sunStrength: 0.35 },
  day: { rgb: [154, 198, 232], tintAlpha: 0.1, sunStrength: 1 },
  golden: { rgb: [244, 178, 98], tintAlpha: 0.14, sunStrength: 0.62 },
  night: { rgb: [54, 58, 124], tintAlpha: 0.18, sunStrength: 0.06 },
};

/**
 * Dawn runs 05:00–07:59, day 08:00–16:59, golden hour 17:00–19:59,
 * and everything else is night. Local clock time, because the town runs on it.
 */
export function getDayPhase(date: Date = new Date()): DayPhase {
  const hour = date.getHours();
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "golden";
  return "night";
}

export function dayPhaseLabel(phase: DayPhase): string {
  return PHASE_LABELS[phase];
}

export function dayPhaseGrade(phase: DayPhase): DayPhaseGrade {
  const spec = PHASE_GRADES[phase];
  const [r, g, b] = spec.rgb;
  return {
    tint: `rgba(${r}, ${g}, ${b}, ${spec.tintAlpha})`,
    tintAlpha: spec.tintAlpha,
    sunStrength: spec.sunStrength,
  };
}
