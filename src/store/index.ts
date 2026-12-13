import { ITEMS_BY_ID, MIX_TRACKS, PAINT_BRUSHES, SPECIES } from "../data";
import type {
  Critter,
  FieldNote,
  FieldNoteKind,
  GameState,
  MinigameId,
  PaintBrushId,
  PlacedFurniture,
  PlayerProfile,
  RoomId,
  SpeciesId,
  ToastMessage,
  WeatherState,
  WorldPhoto,
  ZineSketch,
} from "../types";
import { applyWeatherTheme, randomWeather } from "../weather";
import {
  MAX_CRITTERS,
  MAX_FIELD_NOTES,
  MAX_SKETCHES,
  MAX_WORLD_PHOTOS,
  WEATHER_KINDS,
  clamp,
  clearPersistedState,
  createDefaultState,
  isValidBrush,
  isValidRoom,
  isValidWeatherKind,
  isValidWeatherSource,
  loadPersistedState,
  makeId,
  savePersistedState,
} from "./persistence";
import { evaluateStamps } from "./stamps";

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

const DRIVEIN_REELS: string[] = [
  "Reel #1: 'Rainchecks on 4th Street' — two insomniacs share headphones in an all-night diner.",
  "Reel #2: 'Static Over Cedar Point' — an indie band loses their tour van and records in a laundromat.",
  "Reel #3: 'October Polaroids' — grainy Super-8 footage of boardwalk arcades after closing time.",
  "Reel #4: 'Side B Forever' — a projectionist leaves love notes spliced between midnight trailers.",
  "Reel #5: 'The Last Payphone on Harbor Ave' — three friends wait out a storm with burnt coffee.",
];

const MINIGAME_NOTE_LABELS: Record<MinigameId, string> = {
  "berry-catch": "Vinyl Rescue",
  "bubble-pop": "Static Burst",
  "snowball-splat": "Wheatpaste Splat",
  "pier-cast": "Midnight Pier Cast",
  "spin-cycle": "Spin Cycle Sort",
  "constellation-trace": "Starlight Trace",
  "reel-focus": "16mm Reel Sync",
};

const MINIGAME_NOTE_ICONS: Record<MinigameId, string> = {
  "berry-catch": "vinyl",
  "bubble-pop": "arcade",
  "snowball-splat": "brush",
  "pier-cast": "moon",
  "spin-cycle": "bag",
  "constellation-trace": "star",
  "reel-focus": "play",
};

const MINIGAME_NOTE_PLACES: Record<MinigameId, RoomId> = {
  "berry-catch": "arcade",
  "bubble-pop": "arcade",
  "snowball-splat": "arcade",
  "pier-cast": "cove",
  "spin-cycle": "laundromat",
  "constellation-trace": "overlook",
  "reel-focus": "drivein",
};

const LOCAL_NOTE_COOLDOWN_MS = 6 * 60 * 60 * 1000;

type StateListener = (state: GameState) => void;
type ToastListener = (toast: ToastMessage) => void;
type WearableSlot = "hat" | "eyewear" | "top" | "neck";

function isWearableCategory(category: string): category is WearableSlot {
  return (
    category === "hat" ||
    category === "eyewear" ||
    category === "top" ||
    category === "neck"
  );
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export class GameStore {
  private state: GameState;
  private listeners = new Set<StateListener>();
  private toastListeners = new Set<ToastListener>();
  private lastPetAt = 0;
  private lastDigAt = 0;
  private lastWishAt = 0;
  private lastTeaAt = 0;
  private lastMovieAt = 0;
  private lastTipAt = 0;
  private movieReelIndex = 0;
  private lastLocalNoteAt = new Map<string, number>();

  constructor() {
    this.state = loadPersistedState();
    applyWeatherTheme(this.state.weather.kind);
  }

  private saveState(): void {
    savePersistedState(this.state);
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

  addFieldNote(
    kind: FieldNoteKind,
    text: string,
    icon: string,
    meta?: { place?: RoomId; critterId?: string }
  ): FieldNote | null {
    const clean = text.trim().slice(0, 160);
    if (!clean) return null;
    // Don't repeat the same line back-to-back.
    if (this.state.fieldNotes[0]?.text === clean) return null;

    const note: FieldNote = {
      id: makeId("note"),
      at: Date.now(),
      kind,
      icon,
      text: clean,
    };
    if (meta?.place) note.place = meta.place;
    if (meta?.critterId) note.critterId = meta.critterId;

    this.state.fieldNotes.unshift(note);
    if (this.state.fieldNotes.length > MAX_FIELD_NOTES) {
      this.state.fieldNotes.length = MAX_FIELD_NOTES;
    }
    return note;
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
      this.addFieldNote(
        "critter",
        `${critter.name} hit Level ${critter.level} after a long night.`,
        "star",
        { critterId: critter.id, place: "den" }
      );
      this.pushToast({
        title: `${critter.name} reached Level ${critter.level}`,
        body: `Your bond deepened. Bonus +${bonusGp} GP.`,
        icon: "✦",
        kind: "reward",
      });
    }
  }

  private checkStamps(): void {
    const newlyUnlocked = evaluateStamps(this.state, this.getActiveCritter());
    for (const stamp of newlyUnlocked) {
      this.state.unlockedStamps.push(stamp.id);
      this.state.gp += stamp.rewardGp;
      this.addFieldNote(
        "milestone",
        `Earned the ${stamp.name} stamp.`,
        "stamp"
      );
      this.pushToast({
        title: `Stamp Unlocked: ${stamp.name}`,
        body: `${stamp.description} (+${stamp.rewardGp} GP)`,
        icon: stamp.icon,
        kind: "stamp",
      });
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
      equippedTop: null,
      equippedNeck: this.state.critters.length === 0 ? "striped-scarf" : null,
      badgeColor: badgeColor?.trim() || info.accentColor,
    };

    this.state.critters.push(critter);
    this.state.activeCritterId = critter.id;
    this.addFieldNote(
      "critter",
      `${critter.name} moved into the attic.`,
      "heart",
      { critterId: critter.id, place: "den" }
    );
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

    if (isWearableCategory(item.category)) {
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

    if (isWearableCategory(item.category)) {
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
    } else if (slot === "top") {
      critter.equippedTop = itemId;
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
    if (!item || (item.category !== "furniture" && item.category !== "poster")) {
      return null;
    }

    const count = this.state.inventory[itemId] ?? 0;
    if (count <= 0) return null;

    this.state.inventory[itemId] = count - 1;
    if (this.state.inventory[itemId] <= 0) {
      delete this.state.inventory[itemId];
    }

    const placed: PlacedFurniture = {
      uid: makeId("furn"),
      itemId,
      x: clamp(Math.round(x), 48, 992),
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
    target.x = clamp(Math.round(x), 48, 992);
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

    this.addFieldNote(
      "zine",
      `Taped "${sketch.title}" to the attic wall.`,
      "sketchbook",
      { place: "den" }
    );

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

  addWorldPhoto(
    dataUrl: string,
    caption: string,
    room: RoomId
  ): WorldPhoto | null {
    if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;

    // Kept quiet on purpose: a polaroid is a memento, not a reward beat.
    const photo: WorldPhoto = {
      id: makeId("photo"),
      dataUrl,
      caption: caption.trim().slice(0, 60) || "Attic afternoon",
      createdAt: Date.now(),
      room: isValidRoom(room) ? room : this.state.currentRoom,
    };

    this.state.worldPhotos.unshift(photo);
    if (this.state.worldPhotos.length > MAX_WORLD_PHOTOS) {
      this.state.worldPhotos = this.state.worldPhotos.slice(
        0,
        MAX_WORLD_PHOTOS
      );
    }

    this.addFieldNote(
      "zine",
      "Taped a new polaroid to the attic wall.",
      "camera",
      { place: "den" }
    );

    this.emit();
    return photo;
  }

  deleteWorldPhoto(id: string): boolean {
    const idx = this.state.worldPhotos.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.state.worldPhotos.splice(idx, 1);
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

    this.addFieldNote(
      "town",
      "Nora's pier pie was still warm.",
      "coffee",
      { place: "cove" }
    );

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

  brewConservatoryTea(): { ok: boolean; gp: number; message: string } {
    const now = Date.now();
    const cooldownMs = 12_000;
    if (now - this.lastTeaAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - this.lastTeaAt)) / 1000);
      const message = `Let the cedar & chamomile steep for ${waitSec}s more.`;
      this.pushToast({
        title: "Moonlight Tea Fountain",
        body: message,
        icon: "🍵",
        kind: "info",
      });
      return { ok: false, gp: 0, message };
    }
    this.lastTeaAt = now;

    const gp = 8 + Math.floor(Math.random() * 7); // 8..14 GP
    this.state.gp += gp;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 20, 0, 100);
      critter.energy = clamp(critter.energy + 20, 0, 100);
      this.grantXp(critter, 14);
    }

    this.checkStamps();
    this.emit();

    const message = `Poured a warm mug from the porcelain fountain. (+${gp} GP)`;
    this.pushToast({
      title: "Moonlight Tea Fountain",
      body: message,
      icon: "🍵",
      kind: "reward",
    });

    return { ok: true, gp, message };
  }

  watchDriveInMovie(): { ok: boolean; gp: number; message: string } {
    const now = Date.now();
    const cooldownMs = 15_000;
    if (now - this.lastMovieAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - this.lastMovieAt)) / 1000);
      const message = `Mina's threading the next 16mm reel—check back in ${waitSec}s.`;
      this.pushToast({
        title: "Starlight Drive-In",
        body: message,
        icon: "🎞️",
        kind: "info",
      });
      return { ok: false, gp: 0, message };
    }
    this.lastMovieAt = now;

    const reelLine = DRIVEIN_REELS[this.movieReelIndex % DRIVEIN_REELS.length];
    this.movieReelIndex = (this.movieReelIndex + 1) % DRIVEIN_REELS.length;

    const gp = 10 + Math.floor(Math.random() * 7); // 10..16 GP
    this.state.gp += gp;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 24, 0, 100);
      critter.energy = clamp(critter.energy + 15, 0, 100);
      this.grantXp(critter, 16);
    }

    this.checkStamps();
    this.emit();

    const message = `${reelLine} (+${gp} GP)`;
    this.pushToast({
      title: "Midnight Reel",
      body: message,
      icon: "🎞️",
      kind: "reward",
    });

    return { ok: true, gp, message };
  }

  tipStreetMusician(
    musicianName: string,
    amount = 5
  ): { ok: boolean; message: string } {
    const cost = Math.max(1, Math.min(50, Math.floor(amount)));
    const now = Date.now();
    if (now - this.lastTipAt < 1200) {
      return { ok: false, message: "Give the last tip a second." };
    }
    if (this.state.gp < cost) {
      const msg = `Need ${cost} GP to tip ${musicianName}.`;
      this.pushToast({
        title: "Empty Pockets",
        body: msg,
        icon: "♪",
        kind: "warn",
      });
      return { ok: false, message: msg };
    }

    this.lastTipAt = now;
    this.state.gp -= cost;
    this.state.stats.tipsGiven += 1;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 6, 0, 100);
      this.grantXp(critter, 5);
    }

    if (this.state.stats.tipsGiven === 1) {
      this.addFieldNote(
        "town",
        `Dropped a few coins in ${musicianName}'s guitar case.`,
        "coin",
        { place: "plaza" }
      );
    }

    this.checkStamps();
    this.emit();

    const message = `${musicianName} nods into the next chord.`;
    this.pushToast({
      title: `Tipped ${musicianName} ${cost} GP`,
      body: message,
      icon: "♪",
      kind: "reward",
    });
    return { ok: true, message };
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

  recordLocalTalk(name?: string, line?: string): void {
    this.state.stats.localsSpokenTo += 1;
    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 4, 0, 100);
      this.grantXp(critter, 10);
    }

    if (name && line) {
      const now = Date.now();
      const lastAt = this.lastLocalNoteAt.get(name) ?? 0;
      if (now - lastAt >= LOCAL_NOTE_COOLDOWN_MS) {
        this.lastLocalNoteAt.set(name, now);
        this.addFieldNote("local", `${name}: ${line}`, "pen", {
          place: this.state.currentRoom,
        });
      }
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
      this.addFieldNote(
        "milestone",
        `New best at ${MINIGAME_NOTE_LABELS[game]}: ${cleanScore}.`,
        MINIGAME_NOTE_ICONS[game],
        { place: MINIGAME_NOTE_PLACES[game] }
      );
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
    clearPersistedState();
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
