import {
  ITEMS_BY_ID,
  MIX_TRACKS,
  PAINT_BRUSHES,
  ROOMS,
  SPECIES,
} from "../data";
import type {
  Critter,
  FieldNote,
  FieldNoteKind,
  GameState,
  GameStats,
  PaintBrushId,
  PlacedFurniture,
  PlayerProfile,
  RoomId,
  SpeciesId,
  WeatherKind,
  WeatherState,
  WorldPhoto,
  ZineSketch,
} from "../types";
import { randomWeather } from "../weather";

export const STORAGE_KEY = "creatures_save_v3";
export const SAVE_VERSION = 3;
export const MAX_CRITTERS = 6;
export const MAX_SKETCHES = 12;
export const MAX_FIELD_NOTES = 60;
export const MAX_WORLD_PHOTOS = 8;

export const FIELD_NOTE_KINDS: readonly FieldNoteKind[] = [
  "milestone",
  "local",
  "critter",
  "zine",
  "town",
];

export const WEATHER_KINDS: readonly WeatherKind[] = [
  "rain",
  "sunny",
  "clear",
  "overcast",
  "snow",
  "storm",
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isValidSpecies(value: unknown): value is SpeciesId {
  return typeof value === "string" && value in SPECIES;
}

export function isValidBrush(value: unknown): value is PaintBrushId {
  return typeof value === "string" && value in PAINT_BRUSHES;
}

export function isValidRoom(value: unknown): value is RoomId {
  return typeof value === "string" && value in ROOMS;
}

export function isValidWeatherKind(value: unknown): value is WeatherKind {
  return (
    typeof value === "string" &&
    (WEATHER_KINDS as readonly string[]).includes(value)
  );
}

export function isValidFieldNoteKind(value: unknown): value is FieldNoteKind {
  return (
    typeof value === "string" &&
    (FIELD_NOTE_KINDS as readonly string[]).includes(value)
  );
}

export function isValidWeatherSource(
  value: unknown
): value is WeatherState["source"] {
  return value === "random" || value === "manual" || value === "geo";
}

export function hydrateWeather(raw: unknown): WeatherState {
  if (!raw || typeof raw !== "object") {
    return { kind: randomWeather(), source: "random" };
  }
  const w = raw as Partial<WeatherState>;
  if (!isValidWeatherKind(w.kind)) {
    return { kind: randomWeather(), source: "random" };
  }
  const result: WeatherState = {
    kind: w.kind,
    source: isValidWeatherSource(w.source) ? w.source : "random",
  };
  if (typeof w.tempC === "number" && Number.isFinite(w.tempC)) {
    result.tempC = w.tempC;
  }
  if (typeof w.label === "string" && w.label.trim()) {
    result.label = w.label.trim().slice(0, 32);
  }
  return result;
}

export function createDefaultProfile(): PlayerProfile {
  return {
    handle: "xX_sketchbook_Xx",
    mood: "melancholic",
    bio: "people always leave. at least the vinyl stays.",
    favoriteBand: "The Cure / Jimmy Eat World",
  };
}

export function createDefaultStats(): GameStats {
  return {
    totalSteps: 0,
    foodsFed: 0,
    chatsSent: 0,
    emotesUsed: 0,
    itemsBought: 0,
    jellyClaims: 0,
    digsCount: 0,
    sketchesSaved: 0,
    localsSpokenTo: 0,
    tipsGiven: 0,
    highScores: {
      "berry-catch": 0,
      "bubble-pop": 0,
      "snowball-splat": 0,
      "pier-cast": 0,
      "spin-cycle": 0,
      "constellation-trace": 0,
      "reel-focus": 0,
    },
  };
}

export function createDefaultState(): GameState {
  return {
    version: SAVE_VERSION,
    gp: 200,
    profile: createDefaultProfile(),
    critters: [],
    activeCritterId: null,
    currentRoom: "den",
    inventory: {
      "iced-black-coffee": 2,
      "midnight-cherry-pie": 1,
      "potted-fern": 1,
      "book-stack": 1,
      "lava-lamp": 1,
    },
    ownedWearables: ["striped-scarf", "indie-beanie"],
    ownedBrushes: ["classic", "sketch"],
    denFurniture: [
      { uid: "starter_rug", itemId: "persian-rug", x: 520, y: 395 },
      { uid: "starter_turntable", itemId: "turntable", x: 245, y: 300 },
      { uid: "starter_bed", itemId: "canopy-bed", x: 785, y: 315 },
    ],
    sketches: [],
    activeSketchId: null,
    worldPhotos: [],
    fieldNotes: [],
    unlockedStamps: [],
    lastJellyDate: null,
    lastTickAt: Date.now(),
    muted: false,
    bgmEnabled: true,
    rainEnabled: true,
    currentTrack: 0,
    weather: { kind: randomWeather(), source: "random" },
    stats: createDefaultStats(),
  };
}

export function canUseStorage(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.localStorage !== "undefined"
    );
  } catch {
    return false;
  }
}

export function hydrateCritter(raw: unknown): Critter | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<Critter>;
  const species: SpeciesId = isValidSpecies(c.species) ? c.species : "pebblin";
  const name =
    typeof c.name === "string" && c.name.trim()
      ? c.name.trim().slice(0, 18)
      : SPECIES[species].name;

  return {
    id: typeof c.id === "string" && c.id ? c.id : makeId("critter"),
    name,
    species,
    adoptedAt: typeof c.adoptedAt === "number" ? c.adoptedAt : Date.now(),
    hunger:
      typeof c.hunger === "number" && Number.isFinite(c.hunger)
        ? clamp(Math.round(c.hunger), 0, 100)
        : 78,
    happiness:
      typeof c.happiness === "number" && Number.isFinite(c.happiness)
        ? clamp(Math.round(c.happiness), 0, 100)
        : 76,
    energy:
      typeof c.energy === "number" && Number.isFinite(c.energy)
        ? clamp(Math.round(c.energy), 0, 100)
        : 82,
    xp:
      typeof c.xp === "number" && Number.isFinite(c.xp)
        ? Math.max(0, Math.floor(c.xp))
        : 0,
    level:
      typeof c.level === "number" && Number.isFinite(c.level)
        ? Math.max(1, Math.floor(c.level))
        : 1,
    paintBrush: isValidBrush(c.paintBrush) ? c.paintBrush : "classic",
    equippedHat: typeof c.equippedHat === "string" ? c.equippedHat : null,
    equippedEyewear:
      typeof c.equippedEyewear === "string" ? c.equippedEyewear : null,
    equippedTop:
      typeof c.equippedTop === "string" &&
      ITEMS_BY_ID[c.equippedTop]?.category === "top"
        ? c.equippedTop
        : null,
    equippedNeck: typeof c.equippedNeck === "string" ? c.equippedNeck : null,
    badgeColor:
      typeof c.badgeColor === "string" && c.badgeColor
        ? c.badgeColor
        : SPECIES[species].accentColor,
  };
}

export function hydrateFurniture(raw: unknown): PlacedFurniture | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Partial<PlacedFurniture>;
  if (typeof f.itemId !== "string" || !ITEMS_BY_ID[f.itemId]) return null;
  return {
    uid: typeof f.uid === "string" && f.uid ? f.uid : makeId("furn"),
    itemId: f.itemId,
    x:
      typeof f.x === "number" && Number.isFinite(f.x)
        ? clamp(Math.round(f.x), 40, 1000)
        : 520,
    y:
      typeof f.y === "number" && Number.isFinite(f.y)
        ? clamp(Math.round(f.y), 140, 480)
        : 340,
  };
}

export function hydrateSketch(raw: unknown): ZineSketch | null {
  if (!raw || typeof raw !== "object") return null;
  const sk = raw as Partial<ZineSketch>;
  if (typeof sk.dataUrl !== "string" || !sk.dataUrl.startsWith("data:image/")) {
    return null;
  }
  return {
    id: typeof sk.id === "string" && sk.id ? sk.id : makeId("sketch"),
    title:
      typeof sk.title === "string" && sk.title.trim()
        ? sk.title.trim().slice(0, 32)
        : "Untitled Zine Page",
    dataUrl: sk.dataUrl,
    createdAt: typeof sk.createdAt === "number" ? sk.createdAt : Date.now(),
  };
}

export function hydrateWorldPhoto(raw: unknown): WorldPhoto | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<WorldPhoto>;
  if (typeof p.dataUrl !== "string" || !p.dataUrl.startsWith("data:image/")) {
    return null;
  }
  // A broken room id should not lose the photo; the den is the safe fallback.
  return {
    id: typeof p.id === "string" && p.id ? p.id : makeId("photo"),
    dataUrl: p.dataUrl,
    caption:
      typeof p.caption === "string" && p.caption.trim()
        ? p.caption.trim().slice(0, 60)
        : "Attic afternoon",
    createdAt:
      typeof p.createdAt === "number" && Number.isFinite(p.createdAt)
        ? p.createdAt
        : Date.now(),
    room: isValidRoom(p.room) ? p.room : "den",
  };
}

export function hydrateFieldNote(raw: unknown): FieldNote | null {
  if (!raw || typeof raw !== "object") return null;
  const n = raw as Partial<FieldNote>;
  if (typeof n.text !== "string" || !n.text.trim()) return null;

  const note: FieldNote = {
    id: typeof n.id === "string" && n.id ? n.id : makeId("note"),
    at:
      typeof n.at === "number" && Number.isFinite(n.at) ? n.at : Date.now(),
    kind: isValidFieldNoteKind(n.kind) ? n.kind : "town",
    icon: typeof n.icon === "string" && n.icon ? n.icon.slice(0, 24) : "pen",
    text: n.text.trim().slice(0, 160),
  };

  if (isValidRoom(n.place)) note.place = n.place;
  if (typeof n.critterId === "string" && n.critterId) {
    note.critterId = n.critterId;
  }
  return note;
}

export function loadPersistedState(): GameState {
  const fallback = createDefaultState();
  if (!canUseStorage()) return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (!parsed || typeof parsed !== "object") return fallback;

    const defaultProfile = createDefaultProfile();
    const rawProfile: Partial<PlayerProfile> =
      parsed.profile && typeof parsed.profile === "object"
        ? parsed.profile
        : {};
    const profile: PlayerProfile = {
      handle:
        typeof rawProfile.handle === "string" && rawProfile.handle.trim()
          ? rawProfile.handle.trim().slice(0, 24)
          : defaultProfile.handle,
      mood:
        typeof rawProfile.mood === "string" && rawProfile.mood.trim()
          ? rawProfile.mood.trim().slice(0, 20)
          : defaultProfile.mood,
      bio:
        typeof rawProfile.bio === "string"
          ? rawProfile.bio.slice(0, 120)
          : defaultProfile.bio,
      favoriteBand:
        typeof rawProfile.favoriteBand === "string"
          ? rawProfile.favoriteBand.slice(0, 48)
          : defaultProfile.favoriteBand,
    };

    const rawStats: Partial<GameStats> =
      parsed.stats && typeof parsed.stats === "object" ? parsed.stats : {};
    const mergedStats: GameStats = {
      ...createDefaultStats(),
      ...rawStats,
      highScores: {
        "berry-catch": Number(rawStats.highScores?.["berry-catch"] ?? 0) || 0,
        "bubble-pop": Number(rawStats.highScores?.["bubble-pop"] ?? 0) || 0,
        "snowball-splat":
          Number(rawStats.highScores?.["snowball-splat"] ?? 0) || 0,
        "pier-cast": Number(rawStats.highScores?.["pier-cast"] ?? 0) || 0,
        "spin-cycle": Number(rawStats.highScores?.["spin-cycle"] ?? 0) || 0,
        "constellation-trace":
          Number(rawStats.highScores?.["constellation-trace"] ?? 0) || 0,
        "reel-focus": Number(rawStats.highScores?.["reel-focus"] ?? 0) || 0,
      },
    };

    const critters: Critter[] = Array.isArray(parsed.critters)
      ? parsed.critters
          .map(hydrateCritter)
          .filter((c): c is Critter => c !== null)
          .slice(0, MAX_CRITTERS)
      : [];

    const activeCritterId =
      typeof parsed.activeCritterId === "string" &&
      critters.some((c) => c.id === parsed.activeCritterId)
        ? parsed.activeCritterId
        : critters[0]?.id ?? null;

    const ownedBrushesSet = new Set<PaintBrushId>(["classic"]);
    if (Array.isArray(parsed.ownedBrushes)) {
      for (const b of parsed.ownedBrushes) {
        if (isValidBrush(b)) ownedBrushesSet.add(b);
      }
    }

    const ownedWearables = Array.isArray(parsed.ownedWearables)
      ? Array.from(
          new Set(
            parsed.ownedWearables.filter(
              (id): id is string => typeof id === "string" && id in ITEMS_BY_ID
            )
          )
        )
      : [...fallback.ownedWearables];

    const inventory: Record<string, number> = {};
    if (parsed.inventory && typeof parsed.inventory === "object") {
      for (const [k, v] of Object.entries(parsed.inventory)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          inventory[k] = Math.floor(v);
        }
      }
    } else {
      Object.assign(inventory, fallback.inventory);
    }

    const denFurniture = Array.isArray(parsed.denFurniture)
      ? parsed.denFurniture
          .map(hydrateFurniture)
          .filter((f): f is PlacedFurniture => f !== null)
      : [];

    const sketches = Array.isArray(parsed.sketches)
      ? parsed.sketches
          .map(hydrateSketch)
          .filter((s): s is ZineSketch => s !== null)
          .slice(0, MAX_SKETCHES)
      : [];

    const activeSketchId =
      typeof parsed.activeSketchId === "string" &&
      sketches.some((s) => s.id === parsed.activeSketchId)
        ? parsed.activeSketchId
        : sketches[0]?.id ?? null;

    const fieldNotes = Array.isArray(parsed.fieldNotes)
      ? parsed.fieldNotes
          .map(hydrateFieldNote)
          .filter((n): n is FieldNote => n !== null)
          .sort((a, b) => b.at - a.at)
          .slice(0, MAX_FIELD_NOTES)
      : [];

    const worldPhotos: WorldPhoto[] = Array.isArray(parsed.worldPhotos)
      ? parsed.worldPhotos
          .map(hydrateWorldPhoto)
          .filter((p): p is WorldPhoto => p !== null)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, MAX_WORLD_PHOTOS)
      : [];

    const trackCount = MIX_TRACKS.length;
    const currentTrack =
      typeof parsed.currentTrack === "number" &&
      Number.isInteger(parsed.currentTrack) &&
      parsed.currentTrack >= 0 &&
      parsed.currentTrack < trackCount
        ? parsed.currentTrack
        : 0;

    return {
      version: SAVE_VERSION,
      gp:
        typeof parsed.gp === "number" && Number.isFinite(parsed.gp)
          ? Math.max(0, Math.floor(parsed.gp))
          : fallback.gp,
      profile,
      critters,
      activeCritterId,
      currentRoom: isValidRoom(parsed.currentRoom) ? parsed.currentRoom : "den",
      inventory,
      ownedWearables,
      ownedBrushes: Array.from(ownedBrushesSet),
      denFurniture,
      sketches,
      activeSketchId,
      worldPhotos,
      fieldNotes,
      unlockedStamps: Array.isArray(parsed.unlockedStamps)
        ? Array.from(
            new Set(
              parsed.unlockedStamps.filter(
                (id): id is string => typeof id === "string"
              )
            )
          )
        : [],
      lastJellyDate:
        typeof parsed.lastJellyDate === "string" ? parsed.lastJellyDate : null,
      lastTickAt:
        typeof parsed.lastTickAt === "number" &&
        Number.isFinite(parsed.lastTickAt)
          ? parsed.lastTickAt
          : Date.now(),
      muted: Boolean(parsed.muted),
      bgmEnabled:
        parsed.bgmEnabled !== undefined ? Boolean(parsed.bgmEnabled) : true,
      rainEnabled:
        parsed.rainEnabled !== undefined ? Boolean(parsed.rainEnabled) : true,
      currentTrack,
      weather: hydrateWeather(parsed.weather),
      stats: mergedStats,
    };
  } catch {
    return fallback;
  }
}

export function savePersistedState(state: GameState): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota or private-mode errors
  }
}

export function clearPersistedState(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
