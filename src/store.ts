import {
  ITEMS_BY_ID,
  MIX_TRACKS,
  PAINT_BRUSHES,
  ROOMS,
  SPECIES,
  STAMPS,
} from "./data";
import type {
  Critter,
  GameState,
  GameStats,
  MinigameId,
  PaintBrushId,
  PlacedFurniture,
  PlayerProfile,
  RoomId,
  SpeciesId,
  ToastMessage,
  WeatherKind,
  WeatherState,
  ZineSketch,
} from "./types";
import { applyWeatherTheme, randomWeather } from "./weather";

const STORAGE_KEY = "creatures_save_v3";
const SAVE_VERSION = 3;
const MAX_CRITTERS = 6;
const MAX_SKETCHES = 12;

const WISH_FORTUNES: string[] = [
  "A song you forgot the name of will find you on the radio tonight.",
  "Someone in this town still has your borrowed cassette. They like side B.",
  "Keep the sketchbook open. The messy page is the honest one.",
  "Rain's clearing by dawn. Coffee's still better in the dark.",
  "The next thrift jacket you try on has a lucky coin in the lining.",
  "Your best work is still taped to the inside of your head. Put it on paper.",
  "A porch light stays on for you somewhere past Record Row.",
  "Not everyone leaves. Some people just sit quietly on the pier.",
];

type StateListener = (state: GameState) => void;
type ToastListener = (toast: ToastMessage) => void;
type WearableSlot = "hat" | "eyewear" | "neck";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isValidSpecies(value: unknown): value is SpeciesId {
  return typeof value === "string" && value in SPECIES;
}

function isValidBrush(value: unknown): value is PaintBrushId {
  return typeof value === "string" && value in PAINT_BRUSHES;
}

const WEATHER_KINDS: readonly WeatherKind[] = [
  "rain",
  "clear",
  "overcast",
  "snow",
  "storm",
];

function isValidRoom(value: unknown): value is RoomId {
  return typeof value === "string" && value in ROOMS;
}

function isValidWeatherKind(value: unknown): value is WeatherKind {
  return (
    typeof value === "string" &&
    (WEATHER_KINDS as readonly string[]).includes(value)
  );
}

function isValidWeatherSource(
  value: unknown
): value is WeatherState["source"] {
  return value === "random" || value === "manual" || value === "geo";
}

function hydrateWeather(raw: unknown): WeatherState {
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

function createDefaultProfile(): PlayerProfile {
  return {
    handle: "xX_sketchbook_Xx",
    mood: "melancholic",
    bio: "people always leave. at least the vinyl stays.",
    favoriteBand: "The Cure / Jimmy Eat World",
  };
}

function createDefaultStats(): GameStats {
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
    highScores: {
      "berry-catch": 0,
      "bubble-pop": 0,
      "snowball-splat": 0,
    },
  };
}

function createDefaultState(): GameState {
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
      { uid: "starter_rug", itemId: "persian-rug", x: 400, y: 395 },
      { uid: "starter_turntable", itemId: "turntable", x: 205, y: 295 },
      { uid: "starter_bed", itemId: "canopy-bed", x: 615, y: 310 },
    ],
    sketches: [],
    activeSketchId: null,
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

function canUseStorage(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.localStorage !== "undefined"
    );
  } catch {
    return false;
  }
}

function hydrateCritter(raw: unknown): Critter | null {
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
    equippedNeck: typeof c.equippedNeck === "string" ? c.equippedNeck : null,
    badgeColor:
      typeof c.badgeColor === "string" && c.badgeColor
        ? c.badgeColor
        : SPECIES[species].accentColor,
  };
}

function hydrateFurniture(raw: unknown): PlacedFurniture | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Partial<PlacedFurniture>;
  if (typeof f.itemId !== "string" || !ITEMS_BY_ID[f.itemId]) return null;
  return {
    uid: typeof f.uid === "string" && f.uid ? f.uid : makeId("furn"),
    itemId: f.itemId,
    x:
      typeof f.x === "number" && Number.isFinite(f.x)
        ? clamp(Math.round(f.x), 40, 760)
        : 400,
    y:
      typeof f.y === "number" && Number.isFinite(f.y)
        ? clamp(Math.round(f.y), 140, 480)
        : 340,
  };
}

function hydrateSketch(raw: unknown): ZineSketch | null {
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

export class GameStore {
  private state: GameState;
  private listeners = new Set<StateListener>();
  private toastListeners = new Set<ToastListener>();
  private lastPetAt = 0;
  private lastDigAt = 0;
  private lastWishAt = 0;

  constructor() {
    this.state = this.loadState();
    applyWeatherTheme(this.state.weather.kind);
  }

  private loadState(): GameState {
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
        currentRoom: isValidRoom(parsed.currentRoom)
          ? parsed.currentRoom
          : "den",
        inventory,
        ownedWearables,
        ownedBrushes: Array.from(ownedBrushesSet),
        denFurniture,
        sketches,
        activeSketchId,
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
          typeof parsed.lastJellyDate === "string"
            ? parsed.lastJellyDate
            : null,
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

  private saveState(): void {
    if (!canUseStorage()) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Gracefully ignore storage quota or private-mode errors
    }
  }

  private emit(): void {
    this.saveState();
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  getState(): GameState {
    return this.state;
  }

  getActiveCritter(): Critter | null {
    if (!this.state.activeCritterId) {
      return this.state.critters[0] ?? null;
    }
    return (
      this.state.critters.find((c) => c.id === this.state.activeCritterId) ??
      this.state.critters[0] ??
      null
    );
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onToast(listener: ToastListener): () => void {
    this.toastListeners.add(listener);
    return () => {
      this.toastListeners.delete(listener);
    };
  }

  pushToast(toast: Omit<ToastMessage, "id"> & { id?: string }): void {
    const fullToast: ToastMessage = {
      id: toast.id ?? makeId("toast"),
      title: toast.title,
      body: toast.body,
      icon: toast.icon,
      kind: toast.kind,
    };
    for (const listener of this.toastListeners) {
      listener(fullToast);
    }
  }

  private grantXp(critter: Critter, amount: number): void {
    if (amount <= 0) return;
    critter.xp += amount;
    let leveledUp = false;
    while (critter.xp >= critter.level * 100) {
      critter.xp -= critter.level * 100;
      critter.level += 1;
      leveledUp = true;
    }
    if (leveledUp) {
      const bonusGp = 25;
      this.state.gp += bonusGp;
      this.pushToast({
        title: `${critter.name} reached Level ${critter.level}`,
        body: `Your bond deepened. Bonus +${bonusGp} GP.`,
        icon: "✦",
        kind: "reward",
      });
    }
  }

  private checkStamps(): void {
    const s = this.state;
    const unlocked = new Set(s.unlockedStamps);

    const conditions: Record<string, boolean> = {
      "first-waddle": s.stats.totalSteps >= 15,
      foodie: s.stats.foodsFed >= 5,
      "big-spender": s.stats.itemsBought >= 5,
      "zine-artist": s.stats.sketchesSaved >= 1 || s.sketches.length >= 1,
      "paint-brush": s.critters.some((c) => c.paintBrush !== "classic"),
      "local-regular": s.stats.localsSpokenTo >= 3,
      "vinyl-hero": s.stats.highScores["berry-catch"] >= 150,
      "static-wizard": s.stats.highScores["bubble-pop"] >= 150,
      "attic-curator": s.denFurniture.length >= 3,
      "midnight-regular":
        s.stats.jellyClaims >= 1 || s.critters.some((c) => c.level >= 3),
    };

    for (const stamp of STAMPS) {
      if (!unlocked.has(stamp.id) && conditions[stamp.id]) {
        unlocked.add(stamp.id);
        s.unlockedStamps.push(stamp.id);
        s.gp += stamp.rewardGp;
        this.pushToast({
          title: `Stamp Unlocked: ${stamp.name}`,
          body: `${stamp.description} (+${stamp.rewardGp} GP)`,
          icon: stamp.icon,
          kind: "stamp",
        });
      }
    }
  }

  adoptCritter(
    name: string,
    species: SpeciesId,
    badgeColor?: string
  ): Critter | null {
    if (this.state.critters.length >= MAX_CRITTERS) {
      this.pushToast({
        title: "Attic Roster Full",
        body: `You can adopt up to ${MAX_CRITTERS} creatures.`,
        icon: "🕯️",
        kind: "warn",
      });
      return null;
    }

    const info = SPECIES[species] ?? SPECIES.pebblin;
    const cleanName = name.trim().slice(0, 18) || info.name;

    const critter: Critter = {
      id: makeId("critter"),
      name: cleanName,
      species: info.id,
      adoptedAt: Date.now(),
      hunger: 82,
      happiness: 78,
      energy: 86,
      xp: 0,
      level: 1,
      paintBrush: "classic",
      equippedHat: null,
      equippedEyewear: null,
      equippedNeck: this.state.critters.length === 0 ? "striped-scarf" : null,
      badgeColor: badgeColor?.trim() || info.accentColor,
    };

    this.state.critters.push(critter);
    this.state.activeCritterId = critter.id;
    this.emit();

    this.pushToast({
      title: `${critter.name} joined your attic`,
      body: `"${info.signatureQuote}"`,
      icon: "🖤",
      kind: "info",
    });

    return critter;
  }

  setActiveCritter(id: string): boolean {
    const found = this.state.critters.find((c) => c.id === id);
    if (!found) return false;
    this.state.activeCritterId = found.id;
    this.emit();
    return true;
  }

  setRoom(room: RoomId): void {
    if (!isValidRoom(room) || this.state.currentRoom === room) return;
    this.state.currentRoom = room;
    this.emit();
  }

  addGp(amount: number, reason?: string): void {
    const delta = Math.floor(amount);
    if (!Number.isFinite(delta) || delta === 0) return;
    this.state.gp = Math.max(0, this.state.gp + delta);
    if (reason && delta > 0) {
      this.pushToast({
        title: `+${delta} GP`,
        body: reason,
        icon: "🪙",
        kind: "reward",
      });
    }
    this.emit();
  }

  buyItem(itemId: string): { ok: boolean; message: string } {
    const item = ITEMS_BY_ID[itemId];
    if (!item) {
      return { ok: false, message: "Item not found in shop catalog." };
    }

    if (
      item.category === "hat" ||
      item.category === "eyewear" ||
      item.category === "neck"
    ) {
      if (this.state.ownedWearables.includes(item.id)) {
        return { ok: false, message: `You already own ${item.name}.` };
      }
    }

    if (item.category === "brush") {
      if (!item.brushId) {
        return { ok: false, message: "That brush looks dried out." };
      }
      if (this.state.ownedBrushes.includes(item.brushId)) {
        return { ok: false, message: `You already unlocked ${item.name}.` };
      }
    }

    if (this.state.gp < item.price) {
      const msg = `Need ${item.price} GP (you have ${this.state.gp} GP).`;
      this.pushToast({
        title: "Short on GP",
        body: msg,
        icon: "🪙",
        kind: "warn",
      });
      return { ok: false, message: msg };
    }

    this.state.gp -= item.price;
    this.state.stats.itemsBought += 1;

    if (
      item.category === "hat" ||
      item.category === "eyewear" ||
      item.category === "neck"
    ) {
      this.state.ownedWearables.push(item.id);
    } else if (item.category === "brush" && item.brushId) {
      this.state.ownedBrushes.push(item.brushId);
    } else {
      this.state.inventory[item.id] = (this.state.inventory[item.id] ?? 0) + 1;
    }

    this.checkStamps();
    this.emit();

    const msg = `Picked up ${item.name} for ${item.price} GP.`;
    this.pushToast({
      title: `Bought ${item.name}`,
      body:
        item.category === "brush"
          ? "Apply it from your Paint Brush kit in the Closet."
          : msg,
      icon: item.icon,
      kind: "info",
    });

    return { ok: true, message: msg };
  }

  feedActiveCritter(itemId: string): {
    ok: boolean;
    message: string;
    favorite?: boolean;
  } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first." };
    }

    const item = ITEMS_BY_ID[itemId];
    if (!item || item.category !== "food") {
      return { ok: false, message: "That isn't edible." };
    }

    const count = this.state.inventory[itemId] ?? 0;
    if (count <= 0) {
      return { ok: false, message: `You're out of ${item.name}.` };
    }

    this.state.inventory[itemId] = count - 1;
    if (this.state.inventory[itemId] <= 0) {
      delete this.state.inventory[itemId];
    }

    const info = SPECIES[critter.species];
    const isFav = info.favoriteFood === item.id;
    const hungerGain = item.hunger ?? 18;
    const happyGain = (item.happiness ?? 12) + (isFav ? 12 : 0);
    const energyGain = item.energy ?? 8;

    critter.hunger = clamp(critter.hunger + hungerGain, 0, 100);
    critter.happiness = clamp(critter.happiness + happyGain, 0, 100);
    critter.energy = clamp(critter.energy + energyGain, 0, 100);

    this.state.stats.foodsFed += 1;
    this.grantXp(critter, isFav ? 28 : 16);
    this.checkStamps();
    this.emit();

    const msg = isFav
      ? `${critter.name} loved their favorite: ${item.name}!`
      : `Shared ${item.name} with ${critter.name}.`;
    this.pushToast({
      title: isFav ? "Favorite Snack!" : `Fed ${critter.name}`,
      body: msg,
      icon: item.icon,
      kind: isFav ? "reward" : "info",
    });

    return { ok: true, message: msg, favorite: isFav };
  }

  petActiveCritter(): { ok: boolean; message: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "No active critter to check in on." };
    }

    const now = Date.now();
    if (now - this.lastPetAt < 3500) {
      return {
        ok: false,
        message: `${critter.name} is pretending not to enjoy the attention.`,
      };
    }
    this.lastPetAt = now;

    critter.happiness = clamp(critter.happiness + 9, 0, 100);
    this.grantXp(critter, 6);
    this.checkStamps();
    this.emit();

    return {
      ok: true,
      message: `${critter.name} leaned into the headpat (just a little).`,
    };
  }

  napActiveCritter(): { ok: boolean; message: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first." };
    }

    critter.energy = 100;
    critter.happiness = clamp(critter.happiness + 10, 0, 100);
    this.grantXp(critter, 10);
    this.checkStamps();
    this.emit();

    const msg = `${critter.name} crashed out to side B and woke up at 100% energy.`;
    this.pushToast({
      title: "Attic Power Nap",
      body: msg,
      icon: "💤",
      kind: "info",
    });

    return { ok: true, message: msg };
  }

  equipWearable(slot: WearableSlot, itemId: string | null): boolean {
    const critter = this.getActiveCritter();
    if (!critter) return false;

    if (itemId !== null) {
      const item = ITEMS_BY_ID[itemId];
      if (!item || item.category !== slot) return false;
      if (!this.state.ownedWearables.includes(itemId)) return false;
    }

    if (slot === "hat") {
      critter.equippedHat = itemId;
    } else if (slot === "eyewear") {
      critter.equippedEyewear = itemId;
    } else {
      critter.equippedNeck = itemId;
    }

    this.emit();
    return true;
  }

  applyPaintBrush(brushId: PaintBrushId): { ok: boolean; message: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first." };
    }

    if (!isValidBrush(brushId)) {
      return { ok: false, message: "Unknown paint brush." };
    }

    if (!this.state.ownedBrushes.includes(brushId)) {
      return {
        ok: false,
        message: "Pick up this Paint Brush at Velvet & Ink Thrift first.",
      };
    }

    critter.paintBrush = brushId;
    const brush = PAINT_BRUSHES[brushId];
    this.grantXp(critter, brushId === "classic" ? 0 : 18);
    this.checkStamps();
    this.emit();

    const msg = `${critter.name} is now styled in ${brush.name}.`;
    this.pushToast({
      title: "Paint Brush Applied",
      body: msg,
      icon: "🎨",
      kind: "reward",
    });

    return { ok: true, message: msg };
  }

  placeFurniture(itemId: string, x: number, y: number): PlacedFurniture | null {
    const item = ITEMS_BY_ID[itemId];
    if (!item || item.category !== "furniture") return null;

    const count = this.state.inventory[itemId] ?? 0;
    if (count <= 0) return null;

    this.state.inventory[itemId] = count - 1;
    if (this.state.inventory[itemId] <= 0) {
      delete this.state.inventory[itemId];
    }

    const placed: PlacedFurniture = {
      uid: makeId("furn"),
      itemId,
      x: clamp(Math.round(x), 48, 752),
      y: clamp(Math.round(y), 140, 480),
    };

    this.state.denFurniture.push(placed);
    this.checkStamps();
    this.emit();
    return placed;
  }

  moveFurniture(uid: string, x: number, y: number): boolean {
    const target = this.state.denFurniture.find((f) => f.uid === uid);
    if (!target) return false;
    target.x = clamp(Math.round(x), 48, 752);
    target.y = clamp(Math.round(y), 140, 480);
    this.emit();
    return true;
  }

  removeFurniture(uid: string): boolean {
    const idx = this.state.denFurniture.findIndex((f) => f.uid === uid);
    if (idx === -1) return false;
    const [removed] = this.state.denFurniture.splice(idx, 1);
    this.state.inventory[removed.itemId] =
      (this.state.inventory[removed.itemId] ?? 0) + 1;
    this.emit();
    return true;
  }

  saveSketch(title: string, dataUrl: string): ZineSketch | null {
    if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;

    const cleanTitle = title.trim().slice(0, 32) || "2AM Attic Sketch";
    const sketch: ZineSketch = {
      id: makeId("sketch"),
      title: cleanTitle,
      dataUrl,
      createdAt: Date.now(),
    };

    this.state.sketches.unshift(sketch);
    if (this.state.sketches.length > MAX_SKETCHES) {
      this.state.sketches = this.state.sketches.slice(0, MAX_SKETCHES);
    }

    this.state.activeSketchId = sketch.id;
    this.state.stats.sketchesSaved += 1;

    const critter = this.getActiveCritter();
    if (critter) {
      this.grantXp(critter, 20);
    }

    this.checkStamps();
    this.emit();

    this.pushToast({
      title: "Pinned to Attic Wall",
      body: `Saved "${sketch.title}" to your zine archive.`,
      icon: "✒️",
      kind: "reward",
    });

    return sketch;
  }

  setActiveSketch(id: string | null): boolean {
    if (id === null) {
      this.state.activeSketchId = null;
      this.emit();
      return true;
    }
    const found = this.state.sketches.find((s) => s.id === id);
    if (!found) return false;
    this.state.activeSketchId = found.id;
    this.emit();
    return true;
  }

  deleteSketch(id: string): boolean {
    const idx = this.state.sketches.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.state.sketches.splice(idx, 1);
    if (this.state.activeSketchId === id) {
      this.state.activeSketchId = this.state.sketches[0]?.id ?? null;
    }
    this.emit();
    return true;
  }

  updateProfile(patch: Partial<PlayerProfile>): void {
    const current = this.state.profile;
    this.state.profile = {
      handle:
        typeof patch.handle === "string" && patch.handle.trim()
          ? patch.handle.trim().slice(0, 24)
          : current.handle,
      mood:
        typeof patch.mood === "string" && patch.mood.trim()
          ? patch.mood.trim().slice(0, 20)
          : current.mood,
      bio:
        typeof patch.bio === "string" ? patch.bio.slice(0, 120) : current.bio,
      favoriteBand:
        typeof patch.favoriteBand === "string"
          ? patch.favoriteBand.slice(0, 48)
          : current.favoriteBand,
    };
    this.emit();
  }

  claimDailyJelly(): { ok: boolean; message: string; itemId?: string } {
    const today = getTodayDateString();
    if (this.state.lastJellyDate === today) {
      const msg = "Already grabbed today's free slice at Midnight Pier.";
      this.pushToast({
        title: "Pie Tin Empty",
        body: msg,
        icon: "🥧",
        kind: "warn",
      });
      return { ok: false, message: msg };
    }

    const rewardItemId = "midnight-cherry-pie";
    this.state.lastJellyDate = today;
    this.state.inventory[rewardItemId] =
      (this.state.inventory[rewardItemId] ?? 0) + 1;
    this.state.stats.jellyClaims += 1;

    this.checkStamps();
    this.emit();

    const msg = "Scored a free slice of Midnight Cherry Pie from the pier table!";
    this.pushToast({
      title: "Midnight Pier Freebie",
      body: msg,
      icon: "🥧",
      kind: "reward",
    });

    return { ok: true, message: msg, itemId: rewardItemId };
  }

  digTidepool(): { ok: boolean; gpFound: number; message: string } {
    const now = Date.now();
    const cooldownMs = 5000;
    if (now - this.lastDigAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - this.lastDigAt)) / 1000);
      return {
        ok: false,
        gpFound: 0,
        message: `Let the tide settle for ${waitSec}s before digging again.`,
      };
    }
    this.lastDigAt = now;

    const roll = Math.random();
    let gpFound = 8;
    let findLabel = "a rusted guitar pick";

    if (roll > 0.88) {
      gpFound = 35;
      findLabel = "a rare first-press 7-inch single";
    } else if (roll > 0.6) {
      gpFound = 20;
      findLabel = "a soggy 2002 heartbreak mixtape";
    } else if (roll > 0.25) {
      gpFound = 12;
      findLabel = "a handful of sea glass & arcade tokens";
    }

    this.state.gp += gpFound;
    this.state.stats.digsCount += 1;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.energy = clamp(critter.energy - 3, 0, 100);
      this.grantXp(critter, 8);
    }

    this.checkStamps();
    this.emit();

    const msg = `Unearthed ${findLabel}! (+${gpFound} GP)`;
    this.pushToast({
      title: "Driftwood Dig",
      body: msg,
      icon: "📼",
      kind: "reward",
    });

    return { ok: true, gpFound, message: msg };
  }

  makeWish(): { gp: number; message: string } {
    const now = Date.now();
    const cooldownMs = 10_000;
    if (now - this.lastWishAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - this.lastWishAt)) / 1000);
      const msg = `Let the town lights settle for ${waitSec}s before wishing again.`;
      this.pushToast({
        title: "Water Tower",
        body: msg,
        icon: "✦",
        kind: "info",
      });
      return { gp: 0, message: msg };
    }
    this.lastWishAt = now;

    const fortune =
      WISH_FORTUNES[Math.floor(Math.random() * WISH_FORTUNES.length)];
    const gp = 6 + Math.floor(Math.random() * 10); // 6..15 GP

    this.state.gp += gp;
    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 6, 0, 100);
      this.grantXp(critter, 8);
    }

    this.checkStamps();
    this.emit();

    const message = `${fortune} (+${gp} GP)`;
    this.pushToast({
      title: "Wish on Town Lights",
      body: message,
      icon: "✦",
      kind: "reward",
    });

    return { gp, message };
  }

  recordStep(): void {
    this.state.stats.totalSteps += 1;
    if (this.state.stats.totalSteps === 15) {
      this.checkStamps();
    }
    this.emit();
  }

  recordChat(): void {
    this.state.stats.chatsSent += 1;
    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 2, 0, 100);
    }
    this.checkStamps();
    this.emit();
  }

  recordEmote(): void {
    this.state.stats.emotesUsed += 1;
    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 2, 0, 100);
    }
    this.checkStamps();
    this.emit();
  }

  recordLocalTalk(): void {
    this.state.stats.localsSpokenTo += 1;
    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 4, 0, 100);
      this.grantXp(critter, 10);
    }
    this.checkStamps();
    this.emit();
  }

  recordMinigameResult(
    game: MinigameId,
    score: number,
    gpEarned: number
  ): void {
    const cleanScore = Math.max(0, Math.floor(score));
    const cleanGp = Math.max(0, Math.floor(gpEarned));

    const prevBest = this.state.stats.highScores[game] ?? 0;
    const isNewRecord = cleanScore > prevBest;
    if (isNewRecord) {
      this.state.stats.highScores[game] = cleanScore;
    }

    this.state.gp += cleanGp;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.energy = clamp(critter.energy - 8, 0, 100);
      critter.happiness = clamp(critter.happiness + 8, 0, 100);
      this.grantXp(critter, Math.min(45, Math.max(10, Math.floor(cleanScore / 6))));
    }

    this.checkStamps();
    this.emit();

    this.pushToast({
      title: isNewRecord ? `New High Score: ${cleanScore}!` : `Set Complete: ${cleanScore}`,
      body: `Earned +${cleanGp} GP at TRIC Club.`,
      icon: "🎸",
      kind: "reward",
    });
  }

  toggleMute(): boolean {
    this.state.muted = !this.state.muted;
    this.emit();
    return this.state.muted;
  }

  toggleBgm(): boolean {
    this.state.bgmEnabled = !this.state.bgmEnabled;
    this.emit();
    return this.state.bgmEnabled;
  }

  toggleRain(): boolean {
    this.state.rainEnabled = !this.state.rainEnabled;
    this.emit();
    return this.state.rainEnabled;
  }

  setTrack(index: number): number {
    const count = MIX_TRACKS.length;
    const safeIndex = ((Math.floor(index) % count) + count) % count;
    this.state.currentTrack = safeIndex;
    this.emit();
    return safeIndex;
  }

  setWeather(weather: WeatherState): void {
    if (!isValidWeatherKind(weather.kind)) return;
    this.state.weather = {
      kind: weather.kind,
      source: isValidWeatherSource(weather.source) ? weather.source : "manual",
      ...(typeof weather.tempC === "number" && Number.isFinite(weather.tempC)
        ? { tempC: weather.tempC }
        : {}),
      ...(typeof weather.label === "string" && weather.label.trim()
        ? { label: weather.label.trim().slice(0, 32) }
        : {}),
    };
    applyWeatherTheme(this.state.weather.kind);
    this.emit();
  }

  randomizeWeather(): void {
    const current = this.state.weather.kind;
    const candidates = WEATHER_KINDS.filter((k) => k !== current);
    const kind =
      candidates[Math.floor(Math.random() * candidates.length)] ??
      randomWeather();
    this.state.weather = { kind, source: "random" };
    applyWeatherTheme(kind);
    this.emit();
  }

  resetSave(): void {
    this.state = createDefaultState();
    applyWeatherTheme(this.state.weather.kind);
    if (canUseStorage()) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    this.emit();
  }

  tickNeeds(): void {
    const now = Date.now();
    const elapsedMs = now - this.state.lastTickAt;
    if (elapsedMs < 30_000) return;

    const minutes = Math.min(20, elapsedMs / 60_000);
    this.state.lastTickAt = now;

    if (this.state.critters.length === 0) {
      this.saveState();
      return;
    }

    for (const critter of this.state.critters) {
      critter.hunger = clamp(
        Math.round(critter.hunger - minutes * 1.1),
        5,
        100
      );
      critter.energy = clamp(
        Math.round(critter.energy - minutes * 0.7),
        10,
        100
      );
      const moodDrain = critter.hunger < 25 ? 1.4 : 0.5;
      critter.happiness = clamp(
        Math.round(critter.happiness - minutes * moodDrain),
        10,
        100
      );
    }

    this.emit();
  }
}

export const store = new GameStore();
