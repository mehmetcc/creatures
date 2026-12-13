import type { WeatherKind } from "../types";
import type { DayPhase } from "../world/dayPhase";
import type { Season } from "../world/season";

/**
 * Ambient town chatter. Pure functions, no DOM and no store: the UI asks for a
 * line, this module answers in the town's voice and remembers the last pick so
 * the same sentence does not land twice in a row.
 */

/** Never emitted; only exists so an empty pool cannot crash the thought bar. */
const FALLBACK_THOUGHT = "The town's quiet. Take it in.";
const FALLBACK_GREETING = "Hey.";

const THOUGHT_POOLS: Record<WeatherKind, readonly string[]> = {
  rain: [
    "Rain again. The awning is carrying the whole conversation.",
    "Coat's still damp from Tuesday. At this point it's a lifestyle.",
    "Gutter water keeps a beat I could almost write words to.",
    "Three people, two umbrellas. Somebody's getting a new friend.",
    "The pier smells like wet rope and old cassette shells.",
  ],
  sunny: [
    "Sun's out. Nothing's drying on the line but everyone's trying.",
    "Whole block looks freshly photocopied in this light.",
    "Seagulls are loud, the pavement's warm, the day's handled.",
    "Warm enough that the concrete is finally off duty.",
    "Somebody's radio is winning the whole street.",
  ],
  clear: [
    "Sky's clean enough to see the ferry before you hear it.",
    "Not a cloud in the way of anything.",
    "Air's got that rinsed-off feeling after a grey week.",
    "You can count the masts from the overlook tonight.",
    "Nothing overhead but gulls and old contrails.",
  ],
  overcast: [
    "Grey sky, no commitment. My favorite kind of weather.",
    "The light's flat but the town photographs honest.",
    "Clouds like a pulled-down shade over the whole block.",
    "Nobody's in a hurry. Nothing's drying anyway.",
    "Good day for the laundromat and a bad paperback.",
  ],
  snow: [
    "Snow's sticking to the boards. Walk like you mean it.",
    "Town's gone quiet in that specific snow way.",
    "Someone drew a heart in the frost on the payphone.",
    "Boots by the radiator, gloves on the vent. Winter routine.",
    "It's not much snow. It's enough to change the sound.",
  ],
  storm: [
    "Stay off the pier till this passes. The boards get mean.",
    "Power's flickering down the block. Somebody found candles.",
    "That last crack shook the windows in the laundromat.",
    "Storm's doing the talking tonight. I'm just listening.",
    "Tape the windows and put the kettle on. Old routine.",
  ],
};

// Sunny and clear read differently by hour: noon light is not midnight light,
// and "sunny at 1AM" deserves its own dry answer.
const PHASE_THOUGHTS: Partial<
  Record<WeatherKind, Record<DayPhase, readonly string[]>>
> = {
  sunny: {
    dawn: [
      "Sun's barely up and the seagulls already have opinions.",
      "Light this early is basically a free filter.",
    ],
    day: [
      "Sun's high and the shade under the awning is prime real estate.",
      "Squint a little. The block is overexposed in a good way.",
    ],
    golden: [
      "Golden hour on a Tuesday. Somebody upstairs has taste.",
      "Everything's the color of an old paper bag right now.",
    ],
    night: [
      "Sunny and midnight. Sure. I'll allow it.",
      "No sun, but the sign says sunny. Who am I to argue.",
    ],
  },
  clear: {
    dawn: ["Sky's rinsed clean. You can see the ferry from here."],
    day: ["Clear enough to count the boats. Nobody's counting."],
    golden: ["Nothing but light and a couple of gulls doing nothing."],
    night: [
      "Stars out past the water tower. Bring a jacket.",
      "Clear sky, cold boards, nobody else on the pier.",
    ],
  },
};

const NPC_GREETINGS: Record<WeatherKind, readonly string[]> = {
  rain: ["You picked a wet one.", "Careful on the boards, they're slick."],
  sunny: ["Whole town's outside today.", "Find some shade before noon."],
  clear: ["Sky's showing off tonight.", "Watch your step, it cooled off fast."],
  overcast: ["Grey suits this street.", "No hurry. The day's not going anywhere."],
  snow: ["Boots off at the door, please.", "Quieter than usual, isn't it."],
  storm: ["Stay off the pier till this passes.", "Power's out down the block."],
};

const PHASE_GREETINGS: Record<DayPhase, readonly string[]> = {
  dawn: ["You're up early.", "Coffee's not ready yet. Give it a minute."],
  day: ["Afternoon to you.", "Good light for walking, if you're heading out."],
  golden: ["Light's good right now.", "Get a look at the water before it goes grey."],
  night: ["Late one, huh.", "Everything's closed except the good places."],
};

// Last index per pool, so a repeat only happens when a pool has one entry.
const lastPicked = new Map<string, number>();

function pickFrom(key: string, pool: readonly string[], fallback: string): string {
  if (pool.length === 0) return fallback;
  let index = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && index === lastPicked.get(key)) {
    index = (index + 1) % pool.length;
  }
  lastPicked.set(key, index);
  return pool[index];
}

const SEASON_THOUGHTS: Record<Season, readonly string[]> = {
  spring: [
    "The gutters are full of petals. Nobody's sweeping yet.",
    "Someone opened the shop windows. The street smells like rain and lilac.",
    "First warm day, and everyone forgot how to dress for it.",
    "Green pushing through the cracks on Record Row. Good.",
  ],
  summer: [
    "Sun's been on the bricks since noon. Even the records are sweating.",
    "The pier is all tinny radios and sunscreen. Not bad.",
    "Heat lightning later, maybe. For now, lemonade on the seawall.",
    "Long light, short shifts. The town stays out late.",
  ],
  autumn: [
    "Leaves coming down on Record Row. Someone's already raking them into piles.",
    "The thrift store smells like wool again. That's how you know.",
    "Back-to-school flyers taped to the light poles, curling at the corners.",
    "First cold morning. The coffee line doubled.",
  ],
  winter: [
    "First snow on the water tower. The whole town went quiet to watch.",
    "Boots by the radiator. Gloves on the vent. Winter routine.",
    "The pier is gray water and one stubborn gull.",
    "Somebody strung lights across the shop windows. Earlier every year.",
  ],
};

/** A short ambient line for the thought bar, tuned to sky and hour. */
export function pickThoughtLine(weather: WeatherKind, phase: DayPhase): string {
  const phasePool = PHASE_THOUGHTS[weather]?.[phase];
  if (phasePool && Math.random() < 0.6) {
    return pickFrom(`thought:${weather}:${phase}`, phasePool, FALLBACK_THOUGHT);
  }
  return pickFrom(`thought:${weather}`, THOUGHT_POOLS[weather], FALLBACK_THOUGHT);
}

/**
 * A townsperson's greeting, or null when they are busy, mid-thought, or simply
 * not in the mood. Phase lines surface occasionally so the hour reads in speech.
 */
export function pickNpcGreeting(weather: WeatherKind, phase: DayPhase): string | null {
  if (Math.random() < 0.32) return null;
  if (Math.random() < 0.3) {
    return pickFrom(`greeting:phase:${phase}`, PHASE_GREETINGS[phase], FALLBACK_GREETING);
  }
  return pickFrom(`greeting:${weather}`, NPC_GREETINGS[weather], FALLBACK_GREETING);
}

/** Seasonal calendar line for the thought bar: buds, heat, leaves, first snow. */
export function pickSeasonLine(season: Season): string {
  return pickFrom(`season:${season}`, SEASON_THOUGHTS[season], FALLBACK_THOUGHT);
}
