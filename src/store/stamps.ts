import { STAMPS } from "../data";
import type { Critter, GameState, StampInfo } from "../types";

export function evaluateStamps(
  state: GameState,
  activeCritter?: Critter | null
): StampInfo[] {
  const unlocked = new Set(state.unlockedStamps);

  const conditions: Record<string, boolean> = {
    "first-waddle": state.stats.totalSteps >= 15,
    foodie: state.stats.foodsFed >= 5,
    "big-spender": state.stats.itemsBought >= 5,
    "zine-artist":
      state.stats.sketchesSaved >= 1 || state.sketches.length >= 1,
    "paint-brush":
      state.critters.some((c) => c.paintBrush !== "classic") ||
      Boolean(activeCritter && activeCritter.paintBrush !== "classic"),
    "local-regular": state.stats.localsSpokenTo >= 3,
    "vinyl-hero": state.stats.highScores["berry-catch"] >= 150,
    "static-wizard": state.stats.highScores["bubble-pop"] >= 150,
    "attic-curator": state.denFurniture.length >= 3,
    "midnight-regular":
      state.stats.jellyClaims >= 1 ||
      state.critters.some((c) => c.level >= 3) ||
      Boolean(activeCritter && activeCritter.level >= 3),
    "street-patron": state.stats.tipsGiven >= 5,
  };

  const newlyUnlocked: StampInfo[] = [];
  for (const stamp of STAMPS) {
    if (!unlocked.has(stamp.id) && conditions[stamp.id]) {
      unlocked.add(stamp.id);
      newlyUnlocked.push(stamp);
    }
  }
  return newlyUnlocked;
}
