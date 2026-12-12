import { ITEMS_BY_ID, SPECIES, STAMPS } from "./data";
import type {
  Critter,
  GameState,
  GameStats,
  MinigameId,
  PlacedFurniture,
  RoomId,
  SpeciesId,
  ToastMessage,
} from "./types";

const STORAGE_KEY = "crittercove_save_v1";
const SAVE_VERSION = 1;

type StateListener = (state: GameState) => void;
type ToastListener = (toast: ToastMessage) => void;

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

function createDefaultStats(): GameStats {
  return {
    totalSteps: 0,
    foodsFed: 0,
    chatsSent: 0,
    emotesUsed: 0,
    itemsBought: 0,
    jellyClaims: 0,
    digsCount: 0,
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
    gp: 150,
    critters: [],
    activeCritterId: null,
    currentRoom: "plaza",
    inventory: {
      "starberry-tart": 2,
      "cozy-rug": 1,
      "plush-bed": 1,
    },
    ownedHats: [],
    denFurniture: [],
    unlockedStamps: [],
    lastJellyDate: null,
    lastTickAt: Date.now(),
    muted: false,
    bgmEnabled: true,
    stats: createDefaultStats(),
  };
}

function canUseStorage(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  } catch {
    return false;
  }
}

export class GameStore {
  private state: GameState;
  private listeners = new Set<StateListener>();
  private toastListeners = new Set<ToastListener>();

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): GameState {
    const fallback = createDefaultState();
    if (!canUseStorage()) return fallback;

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;

      const parsed = JSON.parse(raw) as Partial<GameState>;
      if (!parsed || typeof parsed !== "object") return fallback;

      const mergedStats: GameStats = {
        ...createDefaultStats(),
        ...(parsed.stats ?? {}),
        highScores: {
          "berry-catch": parsed.stats?.highScores?.["berry-catch"] ?? 0,
          "bubble-pop": parsed.stats?.highScores?.["bubble-pop"] ?? 0,
          "snowball-splat": parsed.stats?.highScores?.["snowball-splat"] ?? 0,
        },
      };

      const critters = Array.isArray(parsed.critters) ? parsed.critters : [];
      const activeCritterId =
        parsed.activeCritterId && critters.some((c) => c.id === parsed.activeCritterId)
          ? parsed.activeCritterId
          : critters[0]?.id ?? null;

      return {
        ...fallback,
        ...parsed,
        version: SAVE_VERSION,
        gp: typeof parsed.gp === "number" && Number.isFinite(parsed.gp) ? Math.max(0, Math.floor(parsed.gp)) : fallback.gp,
        critters,
        activeCritterId,
        currentRoom: parsed.currentRoom ?? "plaza",
        inventory:
          parsed.inventory && typeof parsed.inventory === "object"
            ? { ...parsed.inventory }
            : { ...fallback.inventory },
        ownedHats: Array.isArray(parsed.ownedHats) ? [...parsed.ownedHats] : [],
        denFurniture: Array.isArray(parsed.denFurniture) ? [...parsed.denFurniture] : [],
        unlockedStamps: Array.isArray(parsed.unlockedStamps) ? [...parsed.unlockedStamps] : [],
        lastJellyDate: typeof parsed.lastJellyDate === "string" ? parsed.lastJellyDate : null,
        lastTickAt: typeof parsed.lastTickAt === "number" ? parsed.lastTickAt : Date.now(),
        muted: Boolean(parsed.muted),
        bgmEnabled: parsed.bgmEnabled !== undefined ? Boolean(parsed.bgmEnabled) : true,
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
      const bonusGp = 20;
      this.state.gp += bonusGp;
      this.pushToast({
        title: `${critter.name} reached Level ${critter.level}!`,
        body: `Your bond grew stronger! Bonus +${bonusGp} GP.`,
        icon: "⭐",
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
      "social-butterfly": s.stats.chatsSent + s.stats.emotesUsed >= 5,
      "berry-pro": s.stats.highScores["berry-catch"] >= 150,
      "bubble-wiz": s.stats.highScores["bubble-pop"] >= 150,
      sharpshooter: s.stats.highScores["snowball-splat"] >= 150,
      "interior-designer": s.denFurniture.length >= 3,
      "jelly-taster": s.stats.jellyClaims >= 1,
      "best-friend": s.critters.some(
        (c) =>
          c.level >= 3 ||
          (c.happiness >= 95 && c.hunger >= 95 && s.stats.foodsFed >= 1)
      ),
    };

    for (const stamp of STAMPS) {
      if (!unlocked.has(stamp.id) && conditions[stamp.id]) {
        unlocked.add(stamp.id);
        s.unlockedStamps.push(stamp.id);
        s.gp += stamp.rewardGp;
        this.pushToast({
          title: `Stamp Unlocked: ${stamp.name}!`,
          body: `${stamp.description} (+${stamp.rewardGp} GP)`,
          icon: stamp.icon,
          kind: "stamp",
        });
      }
    }
  }

  adoptCritter(name: string, species: SpeciesId, badgeColor?: string): Critter {
    const info = SPECIES[species];
    const cleanName = name.trim().slice(0, 18) || info.name;

    const critter: Critter = {
      id: makeId("critter"),
      name: cleanName,
      species,
      adoptedAt: Date.now(),
      hunger: 88,
      happiness: 92,
      energy: 95,
      xp: 0,
      level: 1,
      equippedHat: null,
      badgeColor: badgeColor || info.accentColor,
    };

    this.state.critters.push(critter);
    this.state.activeCritterId = critter.id;
    this.state.lastTickAt = Date.now();

    this.pushToast({
      title: `Welcome home, ${critter.name}!`,
      body: `Your ${info.name} is ready to explore Critter Cove!`,
      icon: "🎉",
      kind: "reward",
    });

    this.checkStamps();
    this.emit();
    return critter;
  }

  setActiveCritter(critterId: string): void {
    if (!this.state.critters.some((c) => c.id === critterId)) return;
    this.state.activeCritterId = critterId;
    this.emit();
  }

  setRoom(room: RoomId): void {
    if (this.state.currentRoom === room) return;
    this.state.currentRoom = room;
    this.emit();
  }

  addGp(amount: number, reason?: string): void {
    const delta = Math.floor(amount);
    if (!Number.isFinite(delta) || delta === 0) return;
    this.state.gp = Math.max(0, this.state.gp + delta);
    if (reason && delta > 0) {
      this.pushToast({
        title: `+${delta} GP!`,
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
      return { ok: false, message: "Barnaby couldn't find that item." };
    }

    if (item.category === "hat" && this.state.ownedHats.includes(item.id)) {
      return { ok: false, message: `You already own the ${item.name}!` };
    }

    if (this.state.gp < item.price) {
      return {
        ok: false,
        message: `Need ${item.price - this.state.gp} more GP for ${item.name}.`,
      };
    }

    this.state.gp -= item.price;
    this.state.stats.itemsBought += 1;

    if (item.category === "hat") {
      this.state.ownedHats.push(item.id);
    } else {
      this.state.inventory[item.id] = (this.state.inventory[item.id] ?? 0) + 1;
    }

    this.pushToast({
      title: `Bought ${item.name}!`,
      body:
        item.category === "hat"
          ? "Added to your Hat Wardrobe!"
          : item.category === "furniture"
            ? "Ready to place in your Critter Den!"
            : "Added to your Backpack!",
      icon: item.icon,
      kind: "reward",
    });

    this.checkStamps();
    this.emit();
    return { ok: true, message: `Bought ${item.name}!` };
  }

  feedActiveCritter(itemId: string): { ok: boolean; message: string; favorite?: boolean } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first!" };
    }

    const item = ITEMS_BY_ID[itemId];
    if (!item || item.category !== "food") {
      return { ok: false, message: "That doesn't look edible!" };
    }

    const count = this.state.inventory[itemId] ?? 0;
    if (count <= 0) {
      return { ok: false, message: `You're out of ${item.name}!` };
    }

    if (count === 1) {
      delete this.state.inventory[itemId];
    } else {
      this.state.inventory[itemId] = count - 1;
    }

    const speciesInfo = SPECIES[critter.species];
    const isFavorite = speciesInfo.favoriteFood === item.id;

    critter.hunger = clamp(critter.hunger + (item.hunger ?? 15), 0, 100);
    critter.happiness = clamp(
      critter.happiness + (item.happiness ?? 10) + (isFavorite ? 12 : 0),
      0,
      100
    );
    critter.energy = clamp(critter.energy + (item.energy ?? 5), 0, 100);

    this.state.stats.foodsFed += 1;
    this.grantXp(critter, isFavorite ? 24 : 15);

    const msg = isFavorite
      ? `${critter.name} LOVED their favorite ${item.name}! Bonus Happiness & XP!`
      : `${critter.name} happily munched the ${item.name}!`;

    this.pushToast({
      title: isFavorite ? "Favorite Treat!" : "Yum!",
      body: msg,
      icon: item.icon,
      kind: isFavorite ? "reward" : "info",
    });

    this.checkStamps();
    this.emit();
    return { ok: true, message: msg, favorite: isFavorite };
  }

  petActiveCritter(): { ok: boolean; xpGained: number } {
    const critter = this.getActiveCritter();
    if (!critter) return { ok: false, xpGained: 0 };

    critter.happiness = clamp(critter.happiness + 8, 0, 100);
    const xpGained = 5;
    this.grantXp(critter, xpGained);

    this.checkStamps();
    this.emit();
    return { ok: true, xpGained };
  }

  napActiveCritter(): { ok: boolean; message: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first!" };
    }

    critter.energy = 100;
    critter.happiness = clamp(critter.happiness + 10, 0, 100);
    this.grantXp(critter, 6);

    const message = `${critter.name} took a cozy power nap and woke up at 100% Energy!`;
    this.pushToast({
      title: "Cozy Power Nap!",
      body: message,
      icon: "💤",
      kind: "info",
    });

    this.checkStamps();
    this.emit();
    return { ok: true, message };
  }

  equipHat(hatId: string | null): { ok: boolean; message: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first!" };
    }

    if (hatId === null) {
      critter.equippedHat = null;
      this.emit();
      return { ok: true, message: `Took off ${critter.name}'s hat.` };
    }

    if (!this.state.ownedHats.includes(hatId)) {
      return { ok: false, message: "You don't own that hat yet!" };
    }

    const item = ITEMS_BY_ID[hatId];
    critter.equippedHat = hatId;
    this.emit();
    return {
      ok: true,
      message: `${critter.name} put on the ${item?.name ?? "hat"}!`,
    };
  }

  placeFurniture(itemId: string, x: number, y: number): PlacedFurniture | null {
    const item = ITEMS_BY_ID[itemId];
    if (!item || item.category !== "furniture") return null;

    const count = this.state.inventory[itemId] ?? 0;
    if (count <= 0) return null;

    if (count === 1) {
      delete this.state.inventory[itemId];
    } else {
      this.state.inventory[itemId] = count - 1;
    }

    const placed: PlacedFurniture = {
      uid: makeId("furn"),
      itemId,
      x: clamp(Math.round(x), 45, 755),
      y: clamp(Math.round(y), 140, 490),
    };

    this.state.denFurniture.push(placed);
    this.checkStamps();
    this.emit();
    return placed;
  }

  moveFurniture(uid: string, x: number, y: number): void {
    const target = this.state.denFurniture.find((f) => f.uid === uid);
    if (!target) return;
    target.x = clamp(Math.round(x), 45, 755);
    target.y = clamp(Math.round(y), 140, 490);
    this.emit();
  }

  removeFurniture(uid: string): void {
    const idx = this.state.denFurniture.findIndex((f) => f.uid === uid);
    if (idx === -1) return;
    const [removed] = this.state.denFurniture.splice(idx, 1);
    this.state.inventory[removed.itemId] = (this.state.inventory[removed.itemId] ?? 0) + 1;
    this.emit();
  }

  claimDailyJelly(): { ok: boolean; message: string; alreadyClaimed?: boolean } {
    const today = getTodayDateString();
    if (this.state.lastJellyDate === today) {
      const msg = "You already grabbed today's Giant Jelly slice! Come back tomorrow.";
      this.pushToast({
        title: "Giant Jelly",
        body: msg,
        icon: "🍮",
        kind: "info",
      });
      return { ok: false, alreadyClaimed: true, message: msg };
    }

    this.state.lastJellyDate = today;
    this.state.inventory["jelly-cube"] = (this.state.inventory["jelly-cube"] ?? 0) + 1;
    this.state.stats.jellyClaims += 1;

    const msg = "You scooped a fresh Wobbly Rainbow Jelly into your backpack!";
    this.pushToast({
      title: "Daily Giant Jelly!",
      body: msg,
      icon: "🍮",
      kind: "reward",
    });

    this.checkStamps();
    this.emit();
    return { ok: true, message: msg };
  }

  digTidepool(): { ok: boolean; message: string; gpFound?: number; itemFound?: string } {
    const critter = this.getActiveCritter();
    if (!critter) {
      return { ok: false, message: "Adopt a critter first!" };
    }

    if (critter.energy < 6) {
      const msg = `${critter.name} is too sleepy to dig! Take a quick nap in the Critter Den.`;
      this.pushToast({
        title: "Need Energy!",
        body: msg,
        icon: "💤",
        kind: "warn",
      });
      return { ok: false, message: msg };
    }

    critter.energy = clamp(critter.energy - 6, 0, 100);
    this.state.stats.digsCount += 1;
    this.grantXp(critter, 6);

    const roll = Math.random();
    let gpFound = 0;
    let itemFound: string | undefined;
    let message = "";

    if (roll < 0.15) {
      gpFound = 35;
      this.state.gp += gpFound;
      message = "Whoa! You unearthed a Sparkling Cove Pearl worth +35 GP!";
    } else if (roll < 0.4) {
      const snackPool = ["kelp-soda", "starberry-tart", "golden-fishcake"];
      itemFound = snackPool[Math.floor(Math.random() * snackPool.length)];
      this.state.inventory[itemFound] = (this.state.inventory[itemFound] ?? 0) + 1;
      gpFound = 5;
      this.state.gp += gpFound;
      const itemName = ITEMS_BY_ID[itemFound]?.name ?? "snack";
      message = `Treasure picnic! Found a ${itemName} and +5 GP!`;
    } else if (roll < 0.85) {
      gpFound = 10 + Math.floor(Math.random() * 15);
      this.state.gp += gpFound;
      message = `Dug up a handful of shiny tidepool shells (+${gpFound} GP)!`;
    } else {
      gpFound = 4;
      this.state.gp += gpFound;
      message = "Pulled up a soggy pirate boot... Barnaby still gave you +4 GP for it!";
    }

    this.pushToast({
      title: "Tidepool Dig!",
      body: message,
      icon: "🐚",
      kind: "reward",
    });

    this.checkStamps();
    this.emit();
    return { ok: true, message, gpFound, itemFound };
  }

  recordStep(count = 1): void {
    const steps = Math.max(1, Math.floor(count));
    this.state.stats.totalSteps += steps;
    this.checkStamps();
    this.emit();
  }

  recordChat(): void {
    this.state.stats.chatsSent += 1;
    this.checkStamps();
    this.emit();
  }

  recordEmote(): void {
    this.state.stats.emotesUsed += 1;
    this.checkStamps();
    this.emit();
  }

  recordMinigameResult(
    game: MinigameId,
    score: number,
    gpEarned: number
  ): { isNewHighScore: boolean } {
    const cleanScore = Math.max(0, Math.floor(score));
    const cleanGp = Math.max(0, Math.floor(gpEarned));

    const prevBest = this.state.stats.highScores[game] ?? 0;
    const isNewHighScore = cleanScore > prevBest;
    if (isNewHighScore) {
      this.state.stats.highScores[game] = cleanScore;
    }

    this.state.gp += cleanGp;

    const critter = this.getActiveCritter();
    if (critter) {
      critter.happiness = clamp(critter.happiness + 8, 0, 100);
      critter.energy = clamp(critter.energy - 5, 10, 100);
      this.grantXp(critter, Math.max(8, Math.floor(cleanScore / 15)));
    }

    this.pushToast({
      title: isNewHighScore ? "New High Score!" : "Arcade Payout!",
      body: `Scored ${cleanScore} and earned +${cleanGp} GP!`,
      icon: isNewHighScore ? "🏆" : "🪙",
      kind: "reward",
    });

    this.checkStamps();
    this.emit();
    return { isNewHighScore };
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

  resetSave(): void {
    this.state = createDefaultState();
    if (canUseStorage()) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  tickNeeds(now = Date.now()): void {
    const elapsedMs = now - this.state.lastTickAt;
    const elapsedMinutes = elapsedMs / 60000;

    // Only tick if at least 15 seconds have passed
    if (elapsedMinutes < 0.25) return;

    // Cap offline decay at 4 hours so returning players stay cozy
    const cappedMinutes = Math.min(elapsedMinutes, 240);
    let changed = false;

    for (const critter of this.state.critters) {
      const prevHunger = critter.hunger;
      const prevEnergy = critter.energy;
      const prevHappiness = critter.happiness;

      // Gentle cozy decay rates with forgiving floors
      const nextHunger = Math.max(25, critter.hunger - cappedMinutes * 0.35);
      const nextEnergy = Math.max(25, critter.energy - cappedMinutes * 0.25);
      const happyRate = nextHunger < 35 ? 0.28 : 0.16;
      const nextHappiness = Math.max(30, critter.happiness - cappedMinutes * happyRate);

      critter.hunger = Math.round(nextHunger * 10) / 10;
      critter.energy = Math.round(nextEnergy * 10) / 10;
      critter.happiness = Math.round(nextHappiness * 10) / 10;

      if (
        critter.hunger !== prevHunger ||
        critter.energy !== prevEnergy ||
        critter.happiness !== prevHappiness
      ) {
        changed = true;
      }
    }

    this.state.lastTickAt = now;
    if (changed) {
      this.emit();
    } else {
      this.saveState();
    }
  }
}

export const store = new GameStore();
