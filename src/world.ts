import type {
  Critter,
  Hotspot,
  LocalCharacterDef,
  MinigameId,
  PaintBrushId,
  PlacedFurniture,
  RoomDef,
  RoomId,
  ShopId,
  SpeciesId,
  WeatherKind,
} from "./types";
import { ITEMS_BY_ID, LOCAL_CHARACTERS, ROOMS, SPECIES } from "./data";
import { store } from "./store";
import { sfx } from "./audio";
import { drawCritterAt, preloadSpeciesImages } from "./critterRenderer";

export interface WorldCallbacks {
  onOpenShop: (shopId: ShopId) => void;
  onOpenMinigame: (game: MinigameId) => void;
  onToggleDecorate: () => void;
  onOpenSketchpad: () => void;
  onRoomChanged: (room: RoomId) => void;
}

const CANVAS_W = 800;
const CANVAS_H = 520;
const CRITTER_HEIGHT = 84;
const PLAYER_SPEED = 192;
const LOCAL_SPEED = 58;
const SQUAD_SPEED = 72;
const SPEECH_DURATION = 5.2;
const THOUGHT_DURATION = 4.4;
const EMOTE_DURATION = 2.6;

// Attic Studio pinned Zine Sketch Polaroid placement
const POLAROID_CENTER_X = 205;
const POLAROID_CENTER_Y = 120;
const POLAROID_W = 96;
const POLAROID_H = 86;

interface FurnitureSpriteSpec {
  src: string;
  width: number;
  height: number;
  isRug?: boolean;
}

const FURNITURE_SPECS: Record<string, FurnitureSpriteSpec> = {
  "persian-rug": {
    src: "/creatures/assets/furniture/persian-rug.svg",
    width: 190,
    height: 95,
    isRug: true,
  },
  "canopy-bed": {
    src: "/creatures/assets/furniture/canopy-bed.svg",
    width: 148,
    height: 110,
  },
  turntable: {
    src: "/creatures/assets/furniture/turntable.svg",
    width: 96,
    height: 90,
  },
  "art-easel": {
    src: "/creatures/assets/furniture/art-easel.svg",
    width: 82,
    height: 104,
  },
  "guitar-amp": {
    src: "/creatures/assets/furniture/guitar-amp.svg",
    width: 82,
    height: 78,
  },
  "crt-tv": {
    src: "/creatures/assets/furniture/crt-tv.svg",
    width: 92,
    height: 88,
  },
  "lava-lamp": {
    src: "/creatures/assets/furniture/lava-lamp.svg",
    width: 68,
    height: 96,
  },
  "poster-wall": {
    src: "/creatures/assets/furniture/poster-wall.svg",
    width: 128,
    height: 88,
  },
  "potted-fern": {
    src: "/creatures/assets/furniture/potted-fern.svg",
    width: 78,
    height: 94,
  },
  "book-stack": {
    src: "/creatures/assets/furniture/book-stack.svg",
    width: 76,
    height: 72,
  },
};

function getFurnitureSpec(itemId: string): FurnitureSpriteSpec | null {
  if (itemId === "cozy-rug") return FURNITURE_SPECS["persian-rug"];
  return FURNITURE_SPECS[itemId] ?? null;
}

const HUNGRY_THOUGHTS: readonly string[] = [
  "stomach feels like an empty cassette...",
  "could really go for a midnight diner snack...",
  "running on fumes and indie rock.",
  "feed me before I write a sad poem...",
];

const TIRED_THOUGHTS: readonly string[] = [
  "my eyes feel like CRT static...",
  "need a nap on the attic rug...",
  "too late for coffee, too early to sleep...",
  "*yawns in lo-fi*",
];

const SAD_THOUGHTS: readonly string[] = [
  "nobody understands my mixtape...",
  "staring at the ceiling kinda night.",
  "could use a good song or a pat...",
  "rain matches my mood right now...",
];

const SQUAD_VIBES: readonly string[] = [
  "*spins a scratched record*",
  "rain sounds good from the attic...",
  "*doodles in sketchbook margins*",
  "this B-side hits different.",
  "making coffee in a chipped mug...",
  "*hums an acoustic riff*",
  "save me a page in the zine.",
  "best studio in the cove.",
];

const SQUAD_EMOTES: readonly string[] = ["🎵", "☕", "✏️", "🌙", "🖤", "✨"];
const LOCAL_REACT_EMOTES: readonly string[] = ["🖤", "🎧", "☕", "✨", "🌙"];

interface SpeechBubble {
  text: string;
  timer: number;
  maxTimer: number;
  isThought?: boolean;
}

interface FloatingEmote {
  icon: string;
  timer: number;
  maxTimer: number;
}

type ActorKind = "player" | "local" | "squad";

interface Actor {
  id: string;
  kind: ActorKind;
  name: string;
  roleTag: string | null;
  species: SpeciesId;
  paintBrush: PaintBrushId;
  hat: string | null;
  eyewear: string | null;
  neck: string | null;
  badgeColor: string;
  hunger: number;
  happiness: number;
  energy: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  walkPhase: number;
  isMoving: boolean;
  stepTimer: number;
  dustTimer: number;
  jumpOffset: number;
  jumpVel: number;
  idleSeed: number;
  waveTimer: number;
  speech: SpeechBubble | null;
  emote: FloatingEmote | null;
  aiState: "idle" | "walk";
  aiTimer: number;
  vibeCooldown: number;
  thoughtCooldown: number;
  pendingReply?: { delay: number; text?: string; emote?: string } | null;
  localDef?: LocalCharacterDef;
  dialogueIndex: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  icon?: string;
  rotation: number;
  rotSpeed: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
  isBokeh: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
}

interface FogBank {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speedX: number;
  alpha: number;
  phase: number;
}

interface FireflyMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  pulseSpeed: number;
  color: string;
}

interface PuddleRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface ClickRipple {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getActiveCritterFromStore(): Critter | null {
  const state = store.getState();
  if (!state.critters.length) return null;
  return (
    state.critters.find((c) => c.id === state.activeCritterId) ??
    state.critters[0] ??
    null
  );
}

function getLocalCharactersList(): LocalCharacterDef[] {
  if (Array.isArray(LOCAL_CHARACTERS)) {
    return LOCAL_CHARACTERS;
  }
  return Object.values(LOCAL_CHARACTERS as Record<string, LocalCharacterDef>);
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export class WorldEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: WorldCallbacks;

  private roomId: RoomId = "plaza";
  private player: Actor;
  private actors: Actor[] = []; // Local townsperson (public rooms) OR adopted squad (den)
  private particles: Particle[] = [];
  private motes: AmbientMote[] = [];
  private raindrops: RainDrop[] = [];
  private snowflakes: SnowFlake[] = [];
  private fogBanks: FogBank[] = [];
  private fireflies: FireflyMote[] = [];
  private puddleRipples: PuddleRipple[] = [];
  private ripples: ClickRipple[] = [];
  private lightningTimer = 9.5;
  private lightningAlpha = 0;

  private imageCache = new Map<string, HTMLImageElement>();
  private sketchImageCache = new Map<string, HTMLImageElement>();
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private running = false;

  private mouseX = -100;
  private mouseY = -100;
  private hoveredHotspot: Hotspot | null = null;
  private hoveredActor: Actor | null = null;
  private hoveredPolaroid = false;
  private pendingHotspot: Hotspot | null = null;
  private pendingTalkActor: Actor | null = null;

  private decorateMode = false;
  private selectedFurnitureItemId: string | null = null;
  private draggingFurnitureUid: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private dragPreviewPos: { x: number; y: number } | null = null;

  private stepRecordAccum = 0;
  private localDialogueIndices = new Map<string, number>();

  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerLeave: () => void;
  private boundContextMenu: (e: MouseEvent) => void;

  constructor(canvas: HTMLCanvasElement, callbacks: WorldCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not initialize 2D canvas context for WorldEngine.");
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;

    const state = store.getState();
    this.roomId = ROOMS[state.currentRoom] ? state.currentRoom : "plaza";
    const room = this.getCurrentRoom();
    const active = getActiveCritterFromStore();

    this.player = {
      id: active?.id ?? "player",
      kind: "player",
      name: active?.name ?? "Buddy",
      roleTag: null,
      species: active?.species ?? "pebblin",
      paintBrush: active?.paintBrush ?? "classic",
      hat: active?.equippedHat ?? null,
      eyewear: active?.equippedEyewear ?? null,
      neck: active?.equippedNeck ?? null,
      badgeColor: active?.badgeColor ?? "#e11d48",
      hunger: active?.hunger ?? 85,
      happiness: active?.happiness ?? 85,
      energy: active?.energy ?? 85,
      x: room.spawn.x,
      y: room.spawn.y,
      homeX: room.spawn.x,
      homeY: room.spawn.y,
      targetX: room.spawn.x,
      targetY: room.spawn.y,
      facing: 1,
      walkPhase: 0,
      isMoving: false,
      stepTimer: 0,
      dustTimer: 0,
      jumpOffset: 0,
      jumpVel: 0,
      idleSeed: 0.4,
      waveTimer: 0,
      speech: null,
      emote: null,
      aiState: "idle",
      aiTimer: 0,
      vibeCooldown: 0,
      thoughtCooldown: randRange(9, 16),
      dialogueIndex: 0,
    };

    preloadSpeciesImages();
    this.preloadAssets();
    this.populateRoomActors(this.roomId);
    this.initWeatherAndMotes(this.roomId);

    this.boundPointerMove = (e) => this.handlePointerMove(e);
    this.boundPointerDown = (e) => this.handlePointerDown(e);
    this.boundPointerUp = (e) => this.handlePointerUp(e);
    this.boundPointerLeave = () => this.handlePointerLeave();
    this.boundContextMenu = (e) => this.handleContextMenu(e);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();

    this.canvas.addEventListener("pointermove", this.boundPointerMove);
    this.canvas.addEventListener("pointerdown", this.boundPointerDown);
    window.addEventListener("pointerup", this.boundPointerUp);
    this.canvas.addEventListener("pointerleave", this.boundPointerLeave);
    this.canvas.addEventListener("contextmenu", this.boundContextMenu);

    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.canvas.removeEventListener("pointermove", this.boundPointerMove);
    this.canvas.removeEventListener("pointerdown", this.boundPointerDown);
    window.removeEventListener("pointerup", this.boundPointerUp);
    this.canvas.removeEventListener("pointerleave", this.boundPointerLeave);
    this.canvas.removeEventListener("contextmenu", this.boundContextMenu);
  }

  public setRoom(roomId: RoomId): void {
    if (!ROOMS[roomId]) return;
    const changed = this.roomId !== roomId;
    this.roomId = roomId;
    const room = this.getCurrentRoom();

    this.player.x = room.spawn.x;
    this.player.y = room.spawn.y;
    this.player.targetX = room.spawn.x;
    this.player.targetY = room.spawn.y;
    this.player.isMoving = false;
    this.pendingHotspot = null;
    this.pendingTalkActor = null;
    this.hoveredHotspot = null;
    this.hoveredActor = null;
    this.hoveredPolaroid = false;
    this.draggingFurnitureUid = null;
    this.dragPreviewPos = null;

    if (roomId !== "den" && this.decorateMode) {
      this.decorateMode = false;
      this.selectedFurnitureItemId = null;
    }

    this.particles = [];
    this.ripples = [];
    this.puddleRipples = [];
    this.populateRoomActors(roomId);
    this.initWeatherAndMotes(roomId);

    this.spawnBurst(this.player.x, this.player.y - 34, "#f4eedf", "✦");
    store.setRoom(roomId);

    if (changed) {
      this.callbacks.onRoomChanged(roomId);
    }
  }

  public say(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.player.speech = {
      text: trimmed.slice(0, 96),
      timer: SPEECH_DURATION,
      maxTimer: SPEECH_DURATION,
      isThought: false,
    };
    this.player.waveTimer = 0.65;
    sfx.pop();
    store.recordChat();

    // Subtle reaction from local townsperson or studio roommate
    if (this.actors.length > 0) {
      const nearest = [...this.actors].sort(
        (a, b) =>
          Math.hypot(a.x - this.player.x, a.y - this.player.y) -
          Math.hypot(b.x - this.player.x, b.y - this.player.y)
      )[0];
      if (nearest && !nearest.pendingReply) {
        nearest.pendingReply = {
          delay: randRange(0.55, 1.15),
          emote: pickRandom(nearest.kind === "local" ? LOCAL_REACT_EMOTES : SQUAD_EMOTES),
        };
      }
    }
  }

  public emote(icon: string): void {
    if (!icon) return;
    this.player.emote = {
      icon,
      timer: EMOTE_DURATION,
      maxTimer: EMOTE_DURATION,
    };
    this.triggerCritterJump();
    this.spawnBurst(this.player.x, this.player.y - 52, "#e11d48", icon);
    sfx.emote();
    store.recordEmote();

    if (this.actors.length > 0) {
      const nearest = [...this.actors].sort(
        (a, b) =>
          Math.hypot(a.x - this.player.x, a.y - this.player.y) -
          Math.hypot(b.x - this.player.x, b.y - this.player.y)
      )[0];
      if (nearest && !nearest.pendingReply) {
        nearest.pendingReply = {
          delay: randRange(0.5, 1.0),
          emote: Math.random() < 0.45 ? icon : pickRandom(LOCAL_REACT_EMOTES),
        };
      }
    }
  }

  public spawnBurst(x: number, y: number, color: string, icon?: string): void {
    const count = icon ? 12 : 14;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + randRange(-0.25, 0.25);
      const speed = randRange(48, 150);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randRange(30, 82),
        size: randRange(3.5, 7.5),
        color,
        life: randRange(0.5, 0.95),
        maxLife: 0.95,
        gravity: 240,
        icon: icon && i < 4 ? icon : undefined,
        rotation: randRange(0, Math.PI * 2),
        rotSpeed: randRange(-4.5, 4.5),
      });
    }
  }

  public setDecorateMode(active: boolean, selectedItemId?: string | null): void {
    this.decorateMode = active && this.roomId === "den";
    if (selectedItemId !== undefined) {
      this.selectedFurnitureItemId = selectedItemId;
    } else if (!this.decorateMode) {
      this.selectedFurnitureItemId = null;
    }
    this.draggingFurnitureUid = null;
    this.dragPreviewPos = null;
  }

  public setSelectedFurnitureItem(itemId: string | null): void {
    this.selectedFurnitureItemId = itemId;
  }

  public triggerCritterJump(): void {
    if (this.player.jumpOffset > -4) {
      const low = this.isActorLowNeed(this.player);
      this.player.jumpVel = low ? -195 : -275;
      this.player.waveTimer = 0.5;
      for (let i = 0; i < 6; i++) {
        this.particles.push({
          x: this.player.x + randRange(-16, 16),
          y: this.player.y - 2,
          vx: randRange(-40, 40),
          vy: randRange(-26, -4),
          size: randRange(3.5, 6),
          color: "#f4eedf",
          life: 0.42,
          maxLife: 0.42,
          gravity: 40,
          rotation: 0,
          rotSpeed: 0,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Assets, Weather & Room Population
  // ---------------------------------------------------------------------------

  private getCurrentRoom(): RoomDef {
    return ROOMS[this.roomId];
  }

  private preloadAssets(): void {
    for (const room of Object.values(ROOMS)) {
      this.loadImage(room.bgImage);
    }
    for (const sp of Object.values(SPECIES)) {
      this.loadImage(sp.sprite);
    }
    for (const spec of Object.values(FURNITURE_SPECS)) {
      this.loadImage(spec.src);
    }
    for (const item of Object.values(ITEMS_BY_ID)) {
      if (item.sprite) {
        this.loadImage(item.sprite);
      }
    }
  }

  private loadImage(src: string): HTMLImageElement {
    const cached = this.imageCache.get(src);
    if (cached) return cached;
    const img = new Image();
    img.src = src;
    this.imageCache.set(src, img);
    return img;
  }

  private getReadyImage(src: string): HTMLImageElement | null {
    const img = this.loadImage(src);
    if (img.complete && img.naturalWidth > 0) return img;
    return null;
  }

  private getSketchImage(sketchId: string, dataUrl: string): HTMLImageElement | null {
    const key = `${sketchId}:${dataUrl.length}:${dataUrl.slice(-24)}`;
    let img = this.sketchImageCache.get(key);
    if (!img) {
      img = new Image();
      img.src = dataUrl;
      this.sketchImageCache.set(key, img);
    }
    if (img.complete && img.naturalWidth > 0) return img;
    return null;
  }

  private populateRoomActors(roomId: RoomId): void {
    this.actors = [];

    if (roomId === "den") {
      this.syncDenSquadActors();
      return;
    }

    // Public rooms: ONLY the room's named story townsperson(s) from LOCAL_CHARACTERS
    const locals = getLocalCharactersList().filter((loc) => loc.room === roomId);
    for (const loc of locals) {
      const savedIdx = this.localDialogueIndices.get(loc.id) ?? 0;
      this.actors.push({
        id: loc.id,
        kind: "local",
        name: loc.name,
        roleTag: `LOCAL • ${loc.role}`,
        species: loc.species,
        paintBrush: loc.paintBrush ?? "classic",
        hat: loc.hat,
        eyewear: loc.eyewear,
        neck: loc.neck,
        badgeColor: SPECIES[loc.species]?.accentColor ?? "#2dd4bf",
        hunger: 85,
        happiness: 85,
        energy: 85,
        x: loc.x,
        y: loc.y,
        homeX: loc.x,
        homeY: loc.y,
        targetX: loc.x,
        targetY: loc.y,
        facing: loc.x > CANVAS_W * 0.5 ? -1 : 1,
        walkPhase: randRange(0, Math.PI * 2),
        isMoving: false,
        stepTimer: 0,
        dustTimer: 0,
        jumpOffset: 0,
        jumpVel: 0,
        idleSeed: randRange(0, Math.PI * 2),
        waveTimer: 0,
        speech: null,
        emote: null,
        aiState: "idle",
        aiTimer: randRange(2.2, 5.5),
        vibeCooldown: 999,
        thoughtCooldown: 999,
        pendingReply: null,
        localDef: loc,
        dialogueIndex: savedIdx,
      });
    }
  }

  private syncDenSquadActors(): void {
    if (this.roomId !== "den") return;
    const state = store.getState();
    const activeId = getActiveCritterFromStore()?.id ?? null;
    const roommates = state.critters.filter((c) => c.id !== activeId);
    const room = this.getCurrentRoom();
    const { minX, maxX, minY, maxY } = room.walkBounds;

    const existingMap = new Map(this.actors.filter((a) => a.kind === "squad").map((a) => [a.id, a]));
    const nextActors: Actor[] = [];

    roommates.forEach((critter, idx) => {
      const existing = existingMap.get(critter.id);
      if (existing) {
        existing.name = critter.name;
        existing.species = critter.species;
        existing.paintBrush = critter.paintBrush ?? "classic";
        existing.hat = critter.equippedHat;
        existing.eyewear = critter.equippedEyewear;
        existing.neck = critter.equippedNeck;
        existing.badgeColor = critter.badgeColor;
        existing.hunger = critter.hunger;
        existing.happiness = critter.happiness;
        existing.energy = critter.energy;
        existing.roleTag = `LV.${critter.level}`;
        nextActors.push(existing);
      } else {
        const bandW = (maxX - minX - 100) / Math.max(1, roommates.length);
        const sx = clamp(
          minX + 50 + bandW * (idx + 0.5) + randRange(-28, 28),
          minX + 30,
          maxX - 30
        );
        const sy = randRange(minY + 35, maxY - 25);
        nextActors.push({
          id: critter.id,
          kind: "squad",
          name: critter.name,
          roleTag: `LV.${critter.level}`,
          species: critter.species,
          paintBrush: critter.paintBrush ?? "classic",
          hat: critter.equippedHat,
          eyewear: critter.equippedEyewear,
          neck: critter.equippedNeck,
          badgeColor: critter.badgeColor,
          hunger: critter.hunger,
          happiness: critter.happiness,
          energy: critter.energy,
          x: sx,
          y: sy,
          homeX: sx,
          homeY: sy,
          targetX: sx,
          targetY: sy,
          facing: Math.random() < 0.5 ? 1 : -1,
          walkPhase: randRange(0, Math.PI * 2),
          isMoving: false,
          stepTimer: 0,
          dustTimer: 0,
          jumpOffset: 0,
          jumpVel: 0,
          idleSeed: randRange(0, Math.PI * 2),
          waveTimer: 0,
          speech: null,
          emote: null,
          aiState: "idle",
          aiTimer: randRange(2.0, 6.5),
          vibeCooldown: randRange(7, 16),
          thoughtCooldown: randRange(12, 22),
          pendingReply: null,
          dialogueIndex: 0,
        });
      }
    });

    this.actors = nextActors;
  }

  private isOutdoorRoom(roomId: RoomId): boolean {
    return roomId === "plaza" || roomId === "cove" || roomId === "overlook";
  }

  private initWeatherAndMotes(roomId: RoomId): void {
    this.motes = [];
    this.raindrops = [];
    this.snowflakes = [];
    this.fogBanks = [];
    this.fireflies = [];
    this.puddleRipples = [];
    this.lightningTimer = randRange(7, 13);
    this.lightningAlpha = 0;

    if (this.isOutdoorRoom(roomId)) {
      // Rain & Storm pool (rain uses first 60, storm uses all 96)
      for (let i = 0; i < 96; i++) {
        this.raindrops.push({
          x: randRange(-80, CANVAS_W + 100),
          y: randRange(0, CANVAS_H),
          len: randRange(12, 25),
          speed: randRange(360, 540),
          alpha: randRange(0.14, 0.34),
        });
      }

      // Snowflakes pool (varying sizes & gentle sway)
      for (let i = 0; i < 68; i++) {
        const radius = randRange(1.3, 3.8);
        this.snowflakes.push({
          x: randRange(0, CANVAS_W),
          y: randRange(0, CANVAS_H),
          radius,
          speedY: 22 + radius * 11 + randRange(-5, 8),
          swayAmp: randRange(10, 28),
          swayFreq: randRange(0.65, 1.45),
          phase: randRange(0, Math.PI * 2),
          alpha: randRange(0.38, 0.85),
        });
      }

      // Overcast drifting translucent fog banks across upper/mid scene
      for (let i = 0; i < 9; i++) {
        this.fogBanks.push({
          x: randRange(-140, CANVAS_W + 140),
          y: randRange(45, 315),
          rx: randRange(150, 270),
          ry: randRange(42, 82),
          speedX: randRange(6, 16) * (i % 2 === 0 ? 1 : -0.7),
          alpha: randRange(0.07, 0.14),
          phase: randRange(0, Math.PI * 2),
        });
      }

      // Clear golden dusk fireflies & starlight motes
      const fireflyColors = ["#fde68a", "#fbbf24", "#fda4af", "#fef3c7", "#99f6e4"];
      for (let i = 0; i < 28; i++) {
        this.fireflies.push({
          x: randRange(24, CANVAS_W - 24),
          y: randRange(36, CANVAS_H - 55),
          vx: randRange(-11, 11),
          vy: randRange(-8, 6),
          radius: randRange(1.6, 3.4),
          phase: randRange(0, Math.PI * 2),
          pulseSpeed: randRange(1.6, 3.2),
          color: pickRandom(fireflyColors),
        });
      }

      // Subtle room-specific ambient motes
      for (let i = 0; i < 12; i++) {
        this.motes.push({
          x: randRange(20, CANVAS_W - 20),
          y: randRange(30, CANVAS_H - 50),
          vx: randRange(-10, -3),
          vy: randRange(-5, 5),
          size: randRange(1.8, 3.6),
          phase: randRange(0, Math.PI * 2),
          color:
            roomId === "cove"
              ? "#99f6e4"
              : roomId === "overlook"
                ? "#fde68a"
                : "#c7d2fe",
          isBokeh: false,
        });
      }
    } else if (roomId === "den" || roomId === "shop" || roomId === "thrift") {
      // Warm fairy-light / amber lamp bokeh + soft floating indoor dust motes
      const bokehColors =
        roomId === "thrift"
          ? ["#e879f9", "#fbbf24", "#fb7185", "#c084fc"]
          : ["#fbbf24", "#fde68a", "#fb7185", "#f59e0b"];
      for (let i = 0; i < 10; i++) {
        this.motes.push({
          x: randRange(40, CANVAS_W - 40),
          y: randRange(24, 185),
          vx: randRange(-3, 3),
          vy: randRange(-2, 2),
          size: randRange(7, 15),
          phase: randRange(0, Math.PI * 2),
          color: pickRandom(bokehColors),
          isBokeh: true,
        });
      }
      for (let i = 0; i < 18; i++) {
        this.motes.push({
          x: randRange(20, CANVAS_W - 20),
          y: randRange(40, CANVAS_H - 35),
          vx: randRange(-7, 7),
          vy: randRange(-8, 4),
          size: randRange(1.5, 3.2),
          phase: randRange(0, Math.PI * 2),
          color: "#f4eedf",
          isBokeh: false,
        });
      }
    } else {
      // Arcade: moody neon bokeh + drifting motes
      const neonColors = ["#f43f5e", "#2dd4bf", "#a78bfa", "#fbbf24"];
      for (let i = 0; i < 11; i++) {
        this.motes.push({
          x: randRange(40, CANVAS_W - 40),
          y: randRange(24, 210),
          vx: randRange(-4, 4),
          vy: randRange(-3, 3),
          size: randRange(8, 16),
          phase: randRange(0, Math.PI * 2),
          color: pickRandom(neonColors),
          isBokeh: true,
        });
      }
      for (let i = 0; i < 16; i++) {
        this.motes.push({
          x: randRange(20, CANVAS_W - 20),
          y: randRange(30, CANVAS_H - 35),
          vx: randRange(-9, 9),
          vy: randRange(-9, 5),
          size: randRange(1.6, 3.2),
          phase: randRange(0, Math.PI * 2),
          color: pickRandom(neonColors),
          isBokeh: false,
        });
      }
    }
  }

  private isActorLowNeed(actor: Actor): boolean {
    return actor.hunger < 35 || actor.happiness < 35 || actor.energy < 35;
  }

  // ---------------------------------------------------------------------------
  // Input & Hit-Testing
  // ---------------------------------------------------------------------------

  private getCanvasPoint(e: MouseEvent | PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / (rect.width || CANVAS_W);
    const scaleY = CANVAS_H / (rect.height || CANVAS_H);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  private hasActiveSketchInDen(): boolean {
    if (this.roomId !== "den") return false;
    const state = store.getState();
    if (!state.activeSketchId) return false;
    return state.sketches.some((s) => s.id === state.activeSketchId);
  }

  private isPointInPolaroid(x: number, y: number): boolean {
    if (!this.hasActiveSketchInDen()) return false;
    return (
      x >= POLAROID_CENTER_X - POLAROID_W / 2 - 6 &&
      x <= POLAROID_CENTER_X + POLAROID_W / 2 + 6 &&
      y >= POLAROID_CENTER_Y - POLAROID_H / 2 - 8 &&
      y <= POLAROID_CENTER_Y + POLAROID_H / 2 + 6
    );
  }

  private findActorAt(x: number, y: number): Actor | null {
    // Check front-most actors first
    const sorted = [...this.actors].sort((a, b) => b.y - a.y);
    for (const actor of sorted) {
      const dx = x - actor.x;
      const dy = y - (actor.y - CRITTER_HEIGHT * 0.45);
      if (Math.abs(dx) <= 38 && Math.abs(dy) <= 46) {
        return actor;
      }
    }
    return null;
  }

  private findHotspotAt(x: number, y: number): Hotspot | null {
    const room = this.getCurrentRoom();
    for (let i = room.hotspots.length - 1; i >= 0; i--) {
      const hs = room.hotspots[i];
      const dist = Math.hypot(x - hs.x, y - hs.y);
      if (dist <= Math.max(hs.radius, 22) + 6) {
        return hs;
      }
    }
    return null;
  }

  private findFurnitureAt(x: number, y: number): PlacedFurniture | null {
    if (this.roomId !== "den") return null;
    const list = store.getState().denFurniture;
    const ordered = [...list].sort((a, b) => {
      const aRug = this.isFloorRug(a.itemId) ? 0 : 1;
      const bRug = this.isFloorRug(b.itemId) ? 0 : 1;
      if (aRug !== bRug) return bRug - aRug;
      return b.y - a.y;
    });
    for (const item of ordered) {
      const hit = this.getFurnitureHitbox(item);
      if (
        x >= item.x - hit.halfW &&
        x <= item.x + hit.halfW &&
        y >= item.y - hit.height &&
        y <= item.y + hit.bottomPad
      ) {
        return item;
      }
    }
    return null;
  }

  private isFloorRug(itemId: string): boolean {
    return itemId === "persian-rug" || itemId === "cozy-rug";
  }

  private getFurnitureHitbox(item: PlacedFurniture): {
    halfW: number;
    height: number;
    bottomPad: number;
  } {
    const spec = getFurnitureSpec(item.itemId);
    if (spec) {
      if (spec.isRug) {
        return {
          halfW: Math.round(spec.width * 0.46),
          height: Math.round(spec.height * 0.5),
          bottomPad: Math.round(spec.height * 0.45),
        };
      }
      return {
        halfW: Math.round(spec.width * 0.44),
        height: Math.round(spec.height * 0.92),
        bottomPad: 10,
      };
    }
    return { halfW: 32, height: 64, bottomPad: 10 };
  }

  private handlePointerMove(e: PointerEvent): void {
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    if (this.decorateMode && this.roomId === "den") {
      this.hoveredActor = null;
      this.hoveredPolaroid = false;
      if (this.draggingFurnitureUid) {
        const room = this.getCurrentRoom();
        const nx = clamp(pt.x - this.dragOffsetX, room.walkBounds.minX, room.walkBounds.maxX);
        const ny = clamp(pt.y - this.dragOffsetY, room.walkBounds.minY - 65, room.walkBounds.maxY);
        this.dragPreviewPos = { x: nx, y: ny };
        this.canvas.style.cursor = "grabbing";
        return;
      }
      const hitFurn = this.findFurnitureAt(pt.x, pt.y);
      if (hitFurn) {
        this.canvas.style.cursor = "grab";
      } else if (this.selectedFurnitureItemId) {
        this.canvas.style.cursor = "crosshair";
      } else {
        this.canvas.style.cursor = "default";
      }
      this.hoveredHotspot = this.findHotspotAt(pt.x, pt.y);
      return;
    }

    this.hoveredPolaroid = this.isPointInPolaroid(pt.x, pt.y);
    this.hoveredActor = this.hoveredPolaroid ? null : this.findActorAt(pt.x, pt.y);
    this.hoveredHotspot =
      this.hoveredPolaroid || this.hoveredActor ? null : this.findHotspotAt(pt.x, pt.y);

    this.canvas.style.cursor =
      this.hoveredPolaroid || this.hoveredActor || this.hoveredHotspot ? "pointer" : "default";
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    const room = this.getCurrentRoom();

    // Decorate mode in Attic Studio
    if (this.decorateMode && this.roomId === "den") {
      const hitFurn = this.findFurnitureAt(pt.x, pt.y);
      if (hitFurn) {
        if (e.shiftKey) {
          this.removeFurnitureWithFx(hitFurn);
          return;
        }
        this.draggingFurnitureUid = hitFurn.uid;
        this.dragOffsetX = pt.x - hitFurn.x;
        this.dragOffsetY = pt.y - hitFurn.y;
        this.dragPreviewPos = { x: hitFurn.x, y: hitFurn.y };
        sfx.click();
        return;
      }

      if (this.selectedFurnitureItemId) {
        const px = clamp(pt.x, room.walkBounds.minX, room.walkBounds.maxX);
        const py = clamp(pt.y, room.walkBounds.minY - 65, room.walkBounds.maxY);
        const placed = store.placeFurniture(
          this.selectedFurnitureItemId,
          Math.round(px),
          Math.round(py)
        );
        if (placed) {
          this.spawnBurst(px, py - 18, "#f4eedf", "✦");
          sfx.pop();
        }
        return;
      }
    }

    // 1. Pinned Zine Sketch Polaroid on Attic Studio wall
    if (this.isPointInPolaroid(pt.x, pt.y)) {
      sfx.click();
      this.ripples.push({
        x: POLAROID_CENTER_X,
        y: POLAROID_CENTER_Y,
        life: 0.4,
        maxLife: 0.4,
        color: "#e11d48",
      });
      this.callbacks.onOpenSketchpad();
      return;
    }

    // 1b. Direct On-Canvas Petting: click your active critter to nuzzle & pet them!
    if (Math.hypot(pt.x - this.player.x, pt.y - (this.player.y - 36)) < 40) {
      store.petActiveCritter();
      sfx.pet();
      this.triggerCritterJump();
      this.spawnBurst(this.player.x, this.player.y - 54, "#e11d48", "♥");
      this.say(
        Math.random() < 0.5
          ? "okay fine, head scratches are pretty great."
          : "purring to the sound of vinyl crackle~"
      );
      return;
    }

    // 2. Click on a Local Townsperson (or Squad Roommate in Den)
    const clickedActor = this.findActorAt(pt.x, pt.y);
    if (clickedActor) {
      sfx.click();
      this.pendingHotspot = null;
      const side = this.player.x <= clickedActor.x ? -1 : 1;
      const destX = clamp(clickedActor.x + side * 56, room.walkBounds.minX, room.walkBounds.maxX);
      const destY = clamp(clickedActor.y + 8, room.walkBounds.minY, room.walkBounds.maxY);
      this.player.targetX = destX;
      this.player.targetY = destY;
      this.pendingTalkActor = clickedActor;
      this.ripples.push({
        x: clickedActor.x,
        y: clickedActor.y,
        life: 0.45,
        maxLife: 0.45,
        color: "#2dd4bf",
      });

      if (Math.hypot(this.player.x - clickedActor.x, this.player.y - clickedActor.y) < 82) {
        this.pendingTalkActor = null;
        this.player.targetX = this.player.x;
        this.player.targetY = this.player.y;
        this.interactWithActor(clickedActor);
      }
      return;
    }

    // 2b. Interactive Base Furniture in Attic Studio (when not decorating!)
    if (this.roomId === "den" && !this.decorateMode) {
      const hitFurn = this.findFurnitureAt(pt.x, pt.y);
      if (hitFurn) {
        this.interactWithFurniture(hitFurn);
        return;
      }
    }

    // 3. Click on a Room Hotspot
    const hs = this.findHotspotAt(pt.x, pt.y);
    if (hs) {
      sfx.click();
      this.pendingTalkActor = null;
      const targetX = clamp(hs.x, room.walkBounds.minX, room.walkBounds.maxX);
      const targetY = clamp(hs.y + 18, room.walkBounds.minY, room.walkBounds.maxY);
      this.player.targetX = targetX;
      this.player.targetY = targetY;
      this.pendingHotspot = hs;
      this.ripples.push({
        x: hs.x,
        y: hs.y,
        life: 0.45,
        maxLife: 0.45,
        color: "#e11d48",
      });

      if (Math.hypot(this.player.x - targetX, this.player.y - targetY) < 44) {
        this.pendingHotspot = null;
        this.executeHotspot(hs);
      }
      return;
    }

    // 4. Otherwise click-to-walk on the floor
    const wx = clamp(pt.x, room.walkBounds.minX, room.walkBounds.maxX);
    const wy = clamp(pt.y, room.walkBounds.minY, room.walkBounds.maxY);
    this.player.targetX = wx;
    this.player.targetY = wy;
    this.pendingHotspot = null;
    this.pendingTalkActor = null;
    this.ripples.push({
      x: wx,
      y: wy,
      life: 0.42,
      maxLife: 0.42,
      color: "#f4eedf",
    });
  }

  private interactWithFurniture(furn: PlacedFurniture): void {
    const room = this.getCurrentRoom();
    this.player.targetX = clamp(furn.x, room.walkBounds.minX, room.walkBounds.maxX);
    this.player.targetY = clamp(furn.y + 24, room.walkBounds.minY, room.walkBounds.maxY);
    this.ripples.push({
      x: furn.x,
      y: furn.y,
      life: 0.45,
      maxLife: 0.45,
      color: "#d4a23e",
    });

    switch (furn.itemId) {
      case "turntable": {
        const nextTrack = (store.getState().currentTrack + 1) % 3;
        store.setTrack(nextTrack);
        sfx.setTrack(nextTrack);
        sfx.click();
        store.petActiveCritter();
        this.spawnBurst(furn.x, furn.y - 24, "#3c8c99", "♪");
        this.say("dropped the needle on a fresh side of the mixtape~");
        break;
      }
      case "canopy-bed": {
        store.napActiveCritter();
        sfx.pet();
        this.spawnBurst(furn.x, furn.y - 24, "#d4a23e", "✦");
        this.say("curled up under the fairy lights for a dreamy nap...");
        break;
      }
      case "art-easel": {
        sfx.click();
        this.callbacks.onOpenSketchpad();
        break;
      }
      case "guitar-amp": {
        sfx.stamp();
        store.petActiveCritter();
        this.triggerCritterJump();
        this.spawnBurst(furn.x, furn.y - 26, "#b8324a", "⚡");
        this.say("*warm fuzzy indie chord rattles the attic window*");
        break;
      }
      case "crt-tv": {
        sfx.pop();
        store.petActiveCritter();
        this.spawnBurst(furn.x, furn.y - 22, "#3c8c99", "✦");
        this.say("rewinding a grainy 90s indie VHS at midnight...");
        break;
      }
      case "lava-lamp": {
        sfx.pop();
        store.petActiveCritter();
        this.spawnBurst(furn.x, furn.y - 28, "#b8324a", "♥");
        this.say("hypnotized by the glowing wax blobs...");
        break;
      }
      case "potted-fern": {
        sfx.pop();
        store.petActiveCritter();
        this.spawnBurst(furn.x, furn.y - 36, "#4ade80", "🌿");
        this.say("misted the fern leaves with cold rainwater~");
        break;
      }
      case "book-stack": {
        sfx.click();
        store.petActiveCritter();
        this.spawnBurst(furn.x, furn.y - 32, "#f4eedf", "✦");
        this.say("found a dog-eared poem tucked between pages 42 and 43...");
        break;
      }
      default: {
        sfx.click();
        this.spawnBurst(furn.x, furn.y - 16, "#f4eedf", "✦");
        this.say("this attic really feels like ours.");
        break;
      }
    }
  }

  private handlePointerUp(_e: PointerEvent): void {
    if (!this.draggingFurnitureUid) return;
    const uid = this.draggingFurnitureUid;
    const pos = this.dragPreviewPos;
    this.draggingFurnitureUid = null;
    this.dragPreviewPos = null;

    if (pos) {
      const rx = Math.round(pos.x);
      const ry = Math.round(pos.y);
      store.moveFurniture(uid, rx, ry);
      this.spawnBurst(rx, ry - 14, "#f4eedf");
      sfx.pop();
    }
  }

  private handlePointerLeave(): void {
    this.mouseX = -100;
    this.mouseY = -100;
    this.hoveredHotspot = null;
    this.hoveredActor = null;
    this.hoveredPolaroid = false;
  }

  private handleContextMenu(e: MouseEvent): void {
    if (!this.decorateMode || this.roomId !== "den") return;
    e.preventDefault();
    const pt = this.getCanvasPoint(e);
    const hitFurn = this.findFurnitureAt(pt.x, pt.y);
    if (hitFurn) {
      this.removeFurnitureWithFx(hitFurn);
    }
  }

  private removeFurnitureWithFx(furn: PlacedFurniture): void {
    store.removeFurniture(furn.uid);
    this.spawnBurst(furn.x, furn.y - 20, "#f43f5e", "📦");
    sfx.pop();
  }

  private interactWithActor(target: Actor): void {
    // Face each other
    this.player.facing = target.x >= this.player.x ? 1 : -1;
    target.facing = this.player.x >= target.x ? 1 : -1;
    target.isMoving = false;
    target.targetX = target.x;
    target.targetY = target.y;
    target.aiState = "idle";
    target.aiTimer = randRange(4.0, 7.0);
    target.waveTimer = 0.7;

    if (target.kind === "local" && target.localDef) {
      const lines = target.localDef.lines;
      const line =
        lines.length > 0
          ? lines[target.dialogueIndex % lines.length]
          : "rain's been good for the records tonight.";
      target.dialogueIndex = (target.dialogueIndex + 1) % Math.max(1, lines.length);
      this.localDialogueIndices.set(target.localDef.id, target.dialogueIndex);

      target.speech = {
        text: line,
        timer: SPEECH_DURATION + 1.0,
        maxTimer: SPEECH_DURATION + 1.0,
        isThought: false,
      };
      this.spawnBurst(target.x, target.y - 54, "#2dd4bf", "✦");
      sfx.pop();
      store.recordLocalTalk();
      if (target.localDef.shopId) {
        sfx.door();
        this.callbacks.onOpenShop(target.localDef.shopId);
      }
    } else if (target.kind === "squad") {
      target.jumpVel = -220;
      target.speech = {
        text: pickRandom(SQUAD_VIBES),
        timer: SPEECH_DURATION,
        maxTimer: SPEECH_DURATION,
        isThought: false,
      };
      target.emote = {
        icon: pickRandom(SQUAD_EMOTES),
        timer: EMOTE_DURATION,
        maxTimer: EMOTE_DURATION,
      };
      this.spawnBurst(target.x, target.y - 48, "#f43f5e", "🖤");
      sfx.pet();
    }
  }

  private executeHotspot(hs: Hotspot): void {
    const action = hs.action;
    switch (action.type) {
      case "room":
        sfx.door();
        this.setRoom(action.target);
        break;
      case "shop":
        sfx.door();
        this.callbacks.onOpenShop(action.shopId);
        break;
      case "minigame":
        sfx.click();
        this.callbacks.onOpenMinigame(action.game);
        break;
      case "decorate":
        sfx.click();
        this.callbacks.onToggleDecorate();
        break;
      case "sketch":
        sfx.click();
        this.callbacks.onOpenSketchpad();
        break;
      case "jelly": {
        const res = store.claimDailyJelly();
        this.triggerCritterJump();
        this.player.emote = { icon: "🍮", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(hs.x, hs.y - 10, "#f43f5e", "✦");
        if (res.ok) sfx.coin();
        else sfx.pop();
        break;
      }
      case "dig": {
        const res = store.digTidepool();
        this.triggerCritterJump();
        this.player.emote = { icon: "🐚", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(hs.x, hs.y - 10, "#2dd4bf", "✦");
        if (res.ok) sfx.coin();
        else sfx.pop();
        break;
      }
      case "nap":
        store.napActiveCritter();
        this.player.emote = { icon: "💤", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(this.player.x, this.player.y - 45, "#a78bfa", "🌙");
        sfx.pet();
        break;
      case "wish": {
        const res = store.makeWish();
        this.triggerCritterJump();
        this.player.emote = { icon: "✦", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(hs.x, hs.y - 16, "#fbbf24", "✦");
        this.spawnBurst(this.player.x, this.player.y - 48, "#fde68a", "✦");
        sfx.emote();
        const fortune =
          typeof res === "string"
            ? res
            : res && typeof res === "object" && "message" in res && typeof res.message === "string"
              ? res.message
              : "you wished on a quiet satellite drifting over the cove...";
        this.player.speech = {
          text: fortune.slice(0, 110),
          timer: SPEECH_DURATION + 1.2,
          maxTimer: SPEECH_DURATION + 1.2,
          isThought: false,
        };
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Simulation Update
  // ---------------------------------------------------------------------------

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Sync active critter state (paintBrush, 3 wearables, needs) from store
    const active = getActiveCritterFromStore();
    if (active) {
      this.player.id = active.id;
      this.player.name = active.name;
      this.player.species = active.species;
      this.player.paintBrush = active.paintBrush ?? "classic";
      this.player.hat = active.equippedHat;
      this.player.eyewear = active.equippedEyewear;
      this.player.neck = active.equippedNeck;
      this.player.badgeColor = active.badgeColor;
      this.player.hunger = active.hunger;
      this.player.happiness = active.happiness;
      this.player.energy = active.energy;
    }

    // Keep Den squad synced if critters were adopted or switched
    if (this.roomId === "den") {
      this.syncDenSquadActors();
    }

    // Emotional speed modifier for player
    const playerLow = this.isActorLowNeed(this.player);
    const playerThriving =
      this.player.hunger >= 70 && this.player.happiness >= 70 && this.player.energy >= 70;
    const playerSpeed = playerLow
      ? PLAYER_SPEED * 0.68
      : playerThriving
        ? PLAYER_SPEED * 1.06
        : PLAYER_SPEED;

    this.updateActor(this.player, dt, playerSpeed);

    // Occasional moody thought bubble when active critter has a low need
    if (playerLow && !this.player.speech && !this.player.isMoving) {
      this.player.thoughtCooldown -= dt;
      if (this.player.thoughtCooldown <= 0) {
        this.player.thoughtCooldown = randRange(15, 24);
        const pool =
          this.player.energy < 35
            ? TIRED_THOUGHTS
            : this.player.hunger < 35
              ? HUNGRY_THOUGHTS
              : SAD_THOUGHTS;
        this.player.speech = {
          text: pickRandom(pool),
          timer: THOUGHT_DURATION,
          maxTimer: THOUGHT_DURATION,
          isThought: true,
        };
      }
    }

    // Check pending arrivals
    if (this.pendingHotspot && !this.player.isMoving) {
      const hs = this.pendingHotspot;
      this.pendingHotspot = null;
      this.executeHotspot(hs);
    }
    if (this.pendingTalkActor && !this.player.isMoving) {
      const target = this.pendingTalkActor;
      this.pendingTalkActor = null;
      this.interactWithActor(target);
    }

    // Update Local Townsperson / Den Squad
    const room = this.getCurrentRoom();
    for (const actor of this.actors) {
      this.updateNpcActorAI(actor, room, dt);
      const speed =
        actor.kind === "local"
          ? LOCAL_SPEED
          : this.isActorLowNeed(actor)
            ? SQUAD_SPEED * 0.7
            : SQUAD_SPEED;
      this.updateActor(actor, dt, speed);
    }

    // Update dynamic 5-mode outdoor weather
    const weatherKind: WeatherKind = store.getState().weather.kind;
    if (this.isOutdoorRoom(this.roomId)) {
      if (weatherKind === "rain" || weatherKind === "storm") {
        const isStorm = weatherKind === "storm";
        const activeCount = isStorm ? this.raindrops.length : Math.min(60, this.raindrops.length);
        const speedMult = isStorm ? 1.38 : 1.0;
        const slant = isStorm ? 0.34 : 0.24;

        for (let i = 0; i < activeCount; i++) {
          const drop = this.raindrops[i];
          const spd = drop.speed * speedMult;
          drop.x -= spd * slant * dt;
          drop.y += spd * dt;
          if (drop.y > CANVAS_H + 24 || drop.x < -90) {
            drop.x = randRange(-20, CANVAS_W + 130);
            drop.y = randRange(-45, -10);
          }
        }

        const rippleRate = isStorm ? 9.5 : 5.2;
        const maxRipples = isStorm ? 22 : 14;
        const rippleLife = isStorm ? 0.56 : 0.75;
        if (Math.random() < dt * rippleRate && this.puddleRipples.length < maxRipples) {
          this.puddleRipples.push({
            x: randRange(room.walkBounds.minX + 10, room.walkBounds.maxX - 10),
            y: randRange(room.walkBounds.minY + 12, room.walkBounds.maxY - 8),
            radius: 2,
            maxRadius: randRange(12, isStorm ? 25 : 22),
            life: rippleLife,
            maxLife: rippleLife,
          });
        }

        if (isStorm) {
          if (this.lightningAlpha > 0) {
            this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 0.55);
          }
          this.lightningTimer -= dt;
          if (this.lightningTimer <= 0) {
            this.lightningAlpha = 0.16;
            this.lightningTimer = randRange(7, 13);
          }
        } else {
          this.lightningAlpha = 0;
        }
      } else {
        this.lightningAlpha = 0;
      }

      if (weatherKind === "snow") {
        for (const flake of this.snowflakes) {
          flake.y += flake.speedY * dt;
          flake.x +=
            Math.sin(this.elapsedTime * flake.swayFreq + flake.phase) * flake.swayAmp * dt -
            6 * dt;
          if (flake.y > CANVAS_H + 10) {
            flake.y = randRange(-18, -4);
            flake.x = randRange(-10, CANVAS_W + 10);
          }
          if (flake.x < -14) flake.x = CANVAS_W + 12;
          if (flake.x > CANVAS_W + 14) flake.x = -12;
        }
      } else if (weatherKind === "overcast") {
        for (const bank of this.fogBanks) {
          bank.x += bank.speedX * dt;
          if (bank.speedX > 0 && bank.x - bank.rx > CANVAS_W + 40) {
            bank.x = -bank.rx - 40;
          } else if (bank.speedX < 0 && bank.x + bank.rx < -40) {
            bank.x = CANVAS_W + bank.rx + 40;
          }
        }
      } else if (weatherKind === "clear") {
        for (const fly of this.fireflies) {
          fly.x += (fly.vx + Math.sin(this.elapsedTime * 0.9 + fly.phase) * 9) * dt;
          fly.y += (fly.vy + Math.cos(this.elapsedTime * 1.1 + fly.phase) * 7) * dt;
          if (fly.x < 14) fly.x = CANVAS_W - 14;
          if (fly.x > CANVAS_W - 14) fly.x = 14;
          if (fly.y < 24) fly.y = CANVAS_H - 45;
          if (fly.y > CANVAS_H - 40) fly.y = 28;
        }
      }

      // Always finish fading out any active puddle ripples cleanly
      for (let i = this.puddleRipples.length - 1; i >= 0; i--) {
        const pr = this.puddleRipples[i];
        pr.life -= dt;
        const progress = 1 - pr.life / pr.maxLife;
        pr.radius = 2 + (pr.maxRadius - 2) * progress;
        if (pr.life <= 0) this.puddleRipples.splice(i, 1);
      }
    } else {
      this.lightningAlpha = 0;
    }

    // Update ambient bokeh & dust motes
    for (const m of this.motes) {
      m.x += m.vx * dt + Math.sin(this.elapsedTime * 1.1 + m.phase) * (m.isBokeh ? 4 : 7) * dt;
      m.y += m.vy * dt;
      if (m.x < 10) m.x = CANVAS_W - 10;
      if (m.x > CANVAS_W - 10) m.x = 10;
      if (m.y < 12) m.y = m.isBokeh ? 190 : CANVAS_H - 30;
      if (m.y > (m.isBokeh ? 220 : CANVAS_H - 20)) m.y = 16;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotSpeed * dt;
    }

    // Update click ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      if (r.life <= 0) this.ripples.splice(i, 1);
    }
  }

  private updateActor(actor: Actor, dt: number, speed: number): void {
    const dx = actor.targetX - actor.x;
    const dy = actor.targetY - actor.y;
    const dist = Math.hypot(dx, dy);
    const low = this.isActorLowNeed(actor);

    if (dist > 3) {
      actor.isMoving = true;
      const move = Math.min(dist, speed * dt);
      actor.x += (dx / dist) * move;
      actor.y += (dy / dist) * move;
      if (Math.abs(dx) > 1.5) {
        actor.facing = dx > 0 ? 1 : -1;
      }
      actor.walkPhase += dt * (low ? 7.5 : 11.5);

      if (actor.kind === "player") {
        actor.stepTimer -= dt;
        if (actor.stepTimer <= 0) {
          sfx.step();
          actor.stepTimer = low ? 0.42 : 0.3;
        }
        this.stepRecordAccum += move;
        if (this.stepRecordAccum >= 26) {
          this.stepRecordAccum -= 26;
          store.recordStep();
        }
      }

      actor.dustTimer -= dt;
      if (actor.dustTimer <= 0) {
        actor.dustTimer = 0.19;
        this.particles.push({
          x: actor.x + randRange(-8, 8),
          y: actor.y - 2,
          vx: -actor.facing * randRange(8, 22),
          vy: randRange(-14, -4),
          size: randRange(3, 5.5),
          color: "rgba(244, 238, 223, 0.55)",
          life: 0.34,
          maxLife: 0.34,
          gravity: 16,
          rotation: 0,
          rotSpeed: 0,
        });
      }
    } else {
      actor.isMoving = false;
      actor.x = actor.targetX;
      actor.y = actor.targetY;
    }

    // Jump arc physics
    if (actor.jumpOffset < 0 || actor.jumpVel !== 0) {
      actor.jumpOffset += actor.jumpVel * dt;
      actor.jumpVel += 780 * dt;
      if (actor.jumpOffset >= 0) {
        actor.jumpOffset = 0;
        actor.jumpVel = 0;
      }
    }

    if (actor.waveTimer > 0) {
      actor.waveTimer = Math.max(0, actor.waveTimer - dt);
    }

    if (actor.speech) {
      actor.speech.timer -= dt;
      if (actor.speech.timer <= 0) actor.speech = null;
    }

    if (actor.emote) {
      actor.emote.timer -= dt;
      if (actor.emote.timer <= 0) actor.emote = null;
    }

    if (actor.pendingReply) {
      actor.pendingReply.delay -= dt;
      if (actor.pendingReply.delay <= 0) {
        const reply = actor.pendingReply;
        actor.pendingReply = null;
        if (reply.text) {
          actor.speech = {
            text: reply.text,
            timer: SPEECH_DURATION,
            maxTimer: SPEECH_DURATION,
          };
          actor.waveTimer = 0.5;
        }
        if (reply.emote) {
          actor.emote = {
            icon: reply.emote,
            timer: EMOTE_DURATION,
            maxTimer: EMOTE_DURATION,
          };
          actor.waveTimer = 0.5;
        }
      }
    }
  }

  private updateNpcActorAI(actor: Actor, room: RoomDef, dt: number): void {
    actor.aiTimer -= dt;
    if (actor.aiState === "idle") {
      if (actor.aiTimer <= 0) {
        actor.aiState = "walk";
        if (actor.kind === "local") {
          // Gentle pacing right around their local spot
          const tx = clamp(
            actor.homeX + randRange(-38, 38),
            room.walkBounds.minX + 16,
            room.walkBounds.maxX - 16
          );
          const ty = clamp(
            actor.homeY + randRange(-14, 14),
            room.walkBounds.minY + 12,
            room.walkBounds.maxY - 12
          );
          actor.targetX = tx;
          actor.targetY = ty;
          actor.aiTimer = randRange(3.2, 6.2);
        } else {
          // Squad critter lounging/wandering in the Attic Studio
          const tx = clamp(
            actor.x + randRange(-120, 120),
            room.walkBounds.minX + 26,
            room.walkBounds.maxX - 26
          );
          const ty = clamp(
            actor.y + randRange(-55, 55),
            room.walkBounds.minY + 18,
            room.walkBounds.maxY - 16
          );
          actor.targetX = tx;
          actor.targetY = ty;
          actor.aiTimer = randRange(3.0, 6.5);
        }
      }
    } else if (!actor.isMoving || actor.aiTimer <= 0) {
      actor.aiState = "idle";
      actor.aiTimer = actor.kind === "local" ? randRange(3.5, 8.0) : randRange(4.0, 9.5);
    }

    // Studio squad occasional quiet vibe / sigh
    if (actor.kind === "squad") {
      actor.vibeCooldown -= dt;
      if (actor.vibeCooldown <= 0 && !actor.speech && !actor.emote) {
        actor.vibeCooldown = randRange(12, 24);
        if (Math.random() < 0.55) {
          actor.speech = {
            text: pickRandom(SQUAD_VIBES),
            timer: THOUGHT_DURATION,
            maxTimer: THOUGHT_DURATION,
            isThought: true,
          };
        } else {
          actor.emote = {
            icon: pickRandom(SQUAD_EMOTES),
            timer: EMOTE_DURATION,
            maxTimer: EMOTE_DURATION,
          };
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering Pipeline
  // ---------------------------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    const room = this.getCurrentRoom();
    const weatherKind: WeatherKind = store.getState().weather.kind;
    const isOutdoor = this.isOutdoorRoom(room.id);

    // 1. Background illustration (or moody fallback gradient) + weather lighting wash
    this.renderBackground(ctx, room, weatherKind);

    // 2. Attic Studio pinned Zine Sketch Polaroid on wall
    if (this.roomId === "den") {
      this.renderPinnedPolaroid(ctx);
    }

    // 3. Floor rugs (persian-rug / cozy-rug) & puddle ripples
    if (this.roomId === "den") {
      this.renderDenFloorRugs(ctx);
    }
    if (isOutdoor && this.puddleRipples.length > 0) {
      this.renderPuddleRipples(ctx, weatherKind === "storm");
    }

    // 4. Click destination ripples
    this.renderClickRipples(ctx);

    // 5. Hand-inked room hotspot markers
    this.renderHotspots(ctx, room);

    // 6. Depth-sorted entities (furniture + player + local/squad actors)
    type Drawable = { y: number; draw: () => void };
    const drawables: Drawable[] = [];

    if (this.roomId === "den") {
      const furnList = store.getState().denFurniture;
      for (const furn of furnList) {
        if (this.isFloorRug(furn.itemId)) continue;
        const isDragging = this.draggingFurnitureUid === furn.uid;
        const drawX = isDragging && this.dragPreviewPos ? this.dragPreviewPos.x : furn.x;
        const drawY = isDragging && this.dragPreviewPos ? this.dragPreviewPos.y : furn.y;
        drawables.push({
          y: drawY,
          draw: () => this.renderFurniture(ctx, furn.itemId, drawX, drawY, isDragging),
        });
      }
    }

    drawables.push({
      y: this.player.y,
      draw: () => this.renderActor(ctx, this.player),
    });

    for (const actor of this.actors) {
      drawables.push({
        y: actor.y,
        draw: () => this.renderActor(ctx, actor),
      });
    }

    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) {
      item.draw();
    }

    // 7. Decorate mode placement preview & studio banner
    if (this.decorateMode && this.roomId === "den") {
      this.renderDecorateOverlay(ctx);
    }

    // 8. Particles
    this.renderParticles(ctx);

    // 9. Atmospheric weather (outdoor 5-mode weather + ambient bokeh/motes + indoor window-mood tint)
    if (isOutdoor) {
      this.renderOutdoorWeather(ctx, weatherKind);
    } else {
      this.renderIndoorWindowTint(ctx, weatherKind);
    }
    this.renderAmbientMotes(ctx);

    // 10. Analog film vignette
    this.renderAnalogVignette(ctx);

    // 11. Speech / thought bubbles & floating emotes (top-most, never obscured)
    for (const actor of this.actors) {
      this.renderActorOverlays(ctx, actor);
    }
    this.renderActorOverlays(ctx, this.player);
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    room: RoomDef,
    weatherKind: WeatherKind
  ): void {
    const bg = this.getReadyImage(room.bgImage);
    if (bg) {
      ctx.drawImage(bg, 0, 0, CANVAS_W, CANVAS_H);
      this.renderBackgroundWeatherWash(ctx, room, weatherKind);
      return;
    }

    // Moody twilight fallback gradient if image is still loading
    const [topCol, botCol] = room.fallbackGradient;
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.55, botCol);
    grad.addColorStop(1, "#18151d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle floor horizon band
    ctx.fillStyle = "rgba(24, 21, 29, 0.28)";
    ctx.fillRect(0, room.walkBounds.minY - 12, CANVAS_W, CANVAS_H - room.walkBounds.minY + 12);

    this.renderBackgroundWeatherWash(ctx, room, weatherKind);
  }

  private renderBackgroundWeatherWash(
    ctx: CanvasRenderingContext2D,
    room: RoomDef,
    weatherKind: WeatherKind
  ): void {
    ctx.save();
    if (this.isOutdoorRoom(room.id)) {
      if (weatherKind === "rain") {
        // Cool slate-indigo twilight wash
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "rgba(24, 34, 66, 0.24)");
        grad.addColorStop(1, "rgba(15, 23, 42, 0.16)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      } else if (weatherKind === "clear") {
        // Warm amber-rose golden dusk atmospheric glow
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "rgba(251, 146, 60, 0.15)");
        grad.addColorStop(0.45, "rgba(244, 114, 152, 0.11)");
        grad.addColorStop(1, "rgba(42, 24, 38, 0.1)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      } else if (weatherKind === "overcast") {
        // Cool desaturated silver-sage misty wash
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "rgba(148, 163, 158, 0.2)");
        grad.addColorStop(0.6, "rgba(116, 130, 128, 0.14)");
        grad.addColorStop(1, "rgba(38, 44, 48, 0.14)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      } else if (weatherKind === "snow") {
        // Crisp pale-blue midnight winter wash
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "rgba(147, 197, 253, 0.16)");
        grad.addColorStop(0.55, "rgba(59, 102, 168, 0.12)");
        grad.addColorStop(1, "rgba(18, 28, 52, 0.18)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      } else if (weatherKind === "storm") {
        // Deep plum-charcoal twilight wash
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
        grad.addColorStop(0, "rgba(28, 14, 44, 0.34)");
        grad.addColorStop(0.6, "rgba(20, 14, 32, 0.26)");
        grad.addColorStop(1, "rgba(12, 10, 22, 0.32)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    } else {
      // Base cozy indoor wash
      ctx.fillStyle =
        room.id === "arcade" ? "rgba(18, 12, 32, 0.14)" : "rgba(24, 16, 28, 0.08)";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
    ctx.restore();
  }

  private renderPinnedPolaroid(ctx: CanvasRenderingContext2D): void {
    const state = store.getState();
    const sketch = state.activeSketchId
      ? state.sketches.find((s) => s.id === state.activeSketchId) ?? null
      : null;
    if (!sketch) return;

    const img = this.getSketchImage(sketch.id, sketch.dataUrl);
    const hovered = this.hoveredPolaroid;

    ctx.save();
    ctx.translate(POLAROID_CENTER_X, POLAROID_CENTER_Y);
    ctx.rotate(-0.065);
    if (hovered) {
      ctx.scale(1.05, 1.05);
    }

    const hw = POLAROID_W / 2;
    const hh = POLAROID_H / 2;

    // Soft wall drop shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.45)";
    roundedRectPath(ctx, -hw + 4, -hh + 5, POLAROID_W, POLAROID_H, 3);
    ctx.fill();

    // Polaroid paper frame
    ctx.fillStyle = "#f4eedf";
    ctx.strokeStyle = hovered ? "#e11d48" : "#18151d";
    ctx.lineWidth = hovered ? 2.2 : 1.6;
    roundedRectPath(ctx, -hw, -hh, POLAROID_W, POLAROID_H, 3);
    ctx.fill();
    ctx.stroke();

    // Inner photo window
    const padX = 6;
    const padTop = 6;
    const photoW = POLAROID_W - padX * 2;
    const photoH = POLAROID_H - 24;
    ctx.fillStyle = "#faf7f0";
    ctx.fillRect(-hw + padX, -hh + padTop, photoW, photoH);

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw + padX, -hh + padTop, photoW, photoH);
      ctx.clip();
      ctx.drawImage(img, -hw + padX, -hh + padTop, photoW, photoH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#3f384a";
      ctx.font = "italic 10px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("zine sketch", 0, -4);
    }

    ctx.strokeStyle = "rgba(24, 21, 29, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-hw + padX, -hh + padTop, photoW, photoH);

    // Handwritten caption underneath
    const caption =
      sketch.title.length > 15 ? `${sketch.title.slice(0, 14)}…` : sketch.title || "untitled zine";
    ctx.fillStyle = "#18151d";
    ctx.font = "italic 600 9.5px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, 0, hh - 9);

    // Translucent masking tape strip holding it to the wall
    ctx.save();
    ctx.translate(2, -hh - 1);
    ctx.rotate(0.09);
    ctx.fillStyle = "rgba(235, 220, 178, 0.72)";
    ctx.strokeStyle = "rgba(24, 21, 29, 0.22)";
    ctx.lineWidth = 0.8;
    ctx.fillRect(-19, -6, 38, 12);
    ctx.strokeRect(-19, -6, 38, 12);
    ctx.restore();

    if (hovered) {
      ctx.fillStyle = "#18151d";
      roundedRectPath(ctx, -38, hh + 5, 76, 16, 8);
      ctx.fill();
      ctx.fillStyle = "#f4eedf";
      ctx.font = "700 8.5px ui-monospace, monospace";
      ctx.fillText("OPEN SKETCH", 0, hh + 13);
    }

    ctx.restore();
  }

  private renderDenFloorRugs(ctx: CanvasRenderingContext2D): void {
    const furnList = store.getState().denFurniture;
    for (const furn of furnList) {
      if (!this.isFloorRug(furn.itemId)) continue;
      const isDragging = this.draggingFurnitureUid === furn.uid;
      const drawX = isDragging && this.dragPreviewPos ? this.dragPreviewPos.x : furn.x;
      const drawY = isDragging && this.dragPreviewPos ? this.dragPreviewPos.y : furn.y;
      this.renderFurniture(ctx, furn.itemId, drawX, drawY, isDragging);
    }
  }

  private renderPuddleRipples(ctx: CanvasRenderingContext2D, isStorm = false): void {
    ctx.save();
    for (const pr of this.puddleRipples) {
      const alpha = (pr.life / pr.maxLife) * (isStorm ? 0.42 : 0.34);
      ctx.strokeStyle = isStorm
        ? `rgba(196, 212, 254, ${alpha.toFixed(3)})`
        : `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.lineWidth = isStorm ? 1.35 : 1.2;
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, pr.radius, pr.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderClickRipples(ctx: CanvasRenderingContext2D): void {
    for (const r of this.ripples) {
      const t = 1 - r.life / r.maxLife;
      const radius = 8 + t * 26;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.72;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, radius, radius * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderHotspots(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    for (const hs of room.hotspots) {
      const hovered = this.hoveredHotspot?.id === hs.id;
      const bob = Math.sin(this.elapsedTime * 2.4 + hs.x * 0.03) * 2.0;
      const isTeal =
        hs.action.type === "minigame" ||
        hs.action.type === "shop" ||
        hs.action.type === "sketch";
      const isGold = hs.action.type === "wish" || hs.action.type === "jelly";
      const accent = isGold ? "#fbbf24" : isTeal ? "#2dd4bf" : "#e11d48";
      const pinX = hs.x;
      const pinY = hs.y + bob;
      const pinRadius = hovered ? 15.5 : 14;

      ctx.save();

      // Subtle hand-inked ground ellipse target on hover
      if (hovered) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(hs.x, hs.y + 20, 22, 8.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Warm ambient glow behind circular pin
      const pulse = 0.65 + 0.35 * Math.sin(this.elapsedTime * 3.0 + hs.x * 0.04);
      const glowRadius = hovered ? 28 : 22;
      const glow = ctx.createRadialGradient(pinX, pinY, 3, pinX, pinY, glowRadius);
      glow.addColorStop(
        0,
        hovered
          ? "rgba(251, 191, 36, 0.42)"
          : `rgba(251, 191, 36, ${(0.22 * pulse).toFixed(3)})`
      );
      glow.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pinX, pinY, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Offset ink drop shadow
      ctx.fillStyle = "rgba(8, 6, 12, 0.55)";
      ctx.beginPath();
      ctx.arc(pinX + 1.8, pinY + 2.2, pinRadius, 0, Math.PI * 2);
      ctx.fill();

      // Hand-inked circular pin
      ctx.fillStyle = hovered ? "#221c2a" : "rgba(24, 21, 29, 0.88)";
      ctx.strokeStyle = hovered ? accent : "rgba(244, 238, 223, 0.78)";
      ctx.lineWidth = hovered ? 2 : 1.5;
      ctx.beginPath();
      ctx.arc(pinX, pinY, pinRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle inner warm ring
      ctx.strokeStyle = hovered ? "rgba(244, 238, 223, 0.28)" : "rgba(251, 191, 36, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pinX, pinY, pinRadius - 3, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp symbol centered in pin
      ctx.fillStyle = "#f4eedf";
      ctx.font = "600 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hs.icon || "✦", pinX, pinY + 0.5);

      // Expand text label pill ONLY when hovered
      if (hovered) {
        const label = hs.label.toUpperCase();
        ctx.font = "700 10.5px ui-monospace, 'Courier New', monospace";
        const textW = ctx.measureText(label).width;
        const pillW = textW + 24;
        const pillH = 22;
        const px = clamp(pinX - pillW / 2, 8, CANVAS_W - pillW - 8);
        const py = clamp(pinY - pinRadius - pillH - 6, 8, CANVAS_H - pillH - 8);

        ctx.fillStyle = "rgba(8, 6, 12, 0.6)";
        roundedRectPath(ctx, px + 2, py + 2, pillW, pillH, 11);
        ctx.fill();

        ctx.fillStyle = "rgba(24, 21, 29, 0.94)";
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        roundedRectPath(ctx, px, py, pillW, pillH, 11);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(px + 9.5, py + pillH / 2, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f4eedf";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px + 17, py + pillH / 2 + 0.5);
      }

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Critter Rendering (Shared Anatomical Renderer)
  // ---------------------------------------------------------------------------

  private renderActor(ctx: CanvasRenderingContext2D, actor: Actor): void {
    const low = this.isActorLowNeed(actor);

    // Ground shadow
    const shadowScale = clamp(1 + actor.jumpOffset / 120, 0.55, 1.05);
    ctx.save();
    ctx.fillStyle = "rgba(10, 8, 16, 0.36)";
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 3, 28 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle hover ring for clickable locals / squad
    if (this.hoveredActor?.id === actor.id) {
      ctx.strokeStyle = actor.kind === "local" ? "#2dd4bf" : "#e11d48";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 3, 34, 12.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Motion / emotional squash, stretch, bob & tilt
    let hopY = 0;
    let walkTilt = 0;
    let squashX = 1;
    let squashY = 1;

    if (actor.isMoving) {
      const s = Math.sin(actor.walkPhase);
      hopY = -Math.abs(s) * (low ? 4.2 : 9.5);
      walkTilt = s * (low ? 0.045 : 0.085);
      squashX = 1 + Math.abs(s) * 0.05;
      squashY = 1 - Math.abs(s) * 0.05;
    } else {
      const breathe = Math.sin(this.elapsedTime * (low ? 1.8 : 2.8) + actor.idleSeed);
      squashX = 1 + breathe * 0.025;
      squashY = 1 - breathe * 0.025;
      if (actor.waveTimer > 0) {
        walkTilt = Math.sin(this.elapsedTime * 22) * 0.1;
      }
    }

    if (low) {
      hopY += 2.5;
    }

    const drawY = actor.y + actor.jumpOffset + hopY;

    ctx.save();
    ctx.translate(actor.x, drawY);
    drawCritterAt(ctx, {
      species: actor.species,
      paintBrush: actor.paintBrush,
      hat: actor.hat,
      eyewear: actor.eyewear,
      neck: actor.neck,
      x: 0,
      y: 0,
      drawSize: 96,
      facing: actor.facing,
      time: this.elapsedTime,
      slump: low ? 0.55 : 0,
      tilt: walkTilt,
      squashX,
      squashY,
    });
    ctx.restore();

    // Emotional low-need indicator floating above head (tiny raincloud or sleepy zZz)
    if (low) {
      this.renderLowNeedIndicator(ctx, actor, drawY);
    }

    // Moody nameplate
    this.renderNameplate(ctx, actor);
  }

  private renderLowNeedIndicator(ctx: CanvasRenderingContext2D, actor: Actor, drawY: number): void {
    const topY = drawY - CRITTER_HEIGHT - 12;
    ctx.save();

    if (actor.energy < 35) {
      // Animated drifting sleepy zZz
      ctx.font = "italic 700 12px Georgia, serif";
      ctx.fillStyle = "#c4b5fd";
      ctx.strokeStyle = "#18151d";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const phase = (this.elapsedTime * 0.75 + i * 0.33 + actor.idleSeed) % 1;
        const zx = actor.x + 14 + phase * 16;
        const zy = topY - phase * 22;
        ctx.globalAlpha = Math.sin(phase * Math.PI);
        const ch = i === 1 ? "Z" : "z";
        ctx.strokeText(ch, zx, zy);
        ctx.fillText(ch, zx, zy);
      }
    } else {
      // Animated tiny grey emotional raincloud
      const bob = Math.sin(this.elapsedTime * 2.8 + actor.idleSeed) * 2.5;
      const cx = actor.x;
      const cy = topY - 6 + bob;
      ctx.fillStyle = "#64748b";
      ctx.strokeStyle = "#18151d";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx - 8, cy + 2, 6, 0, Math.PI * 2);
      ctx.arc(cx, cy - 1, 7.5, 0, Math.PI * 2);
      ctx.arc(cx + 8, cy + 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 3; i++) {
        const p = (this.elapsedTime * 2.2 + i * 0.33) % 1;
        const dx = cx - 5 + i * 5;
        const dy = cy + 7 + p * 10;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx - 1, dy + 3.5);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private renderNameplate(ctx: CanvasRenderingContext2D, actor: Actor): void {
    ctx.save();
    ctx.font = "700 11px ui-monospace, 'Courier New', monospace";
    const nameW = ctx.measureText(actor.name).width;
    const pillW = Math.max(54, nameW + 22);
    const pillH = 20;
    const px = actor.x - pillW / 2;
    const py = actor.y + 11;

    ctx.fillStyle = "rgba(24, 21, 29, 0.88)";
    ctx.strokeStyle =
      actor.kind === "player"
        ? "rgba(244, 238, 223, 0.75)"
        : actor.kind === "local"
          ? "rgba(45, 212, 191, 0.65)"
          : "rgba(244, 238, 223, 0.45)";
    ctx.lineWidth = 1.2;
    roundedRectPath(ctx, px, py, pillW, pillH, 10);
    ctx.fill();
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = actor.badgeColor;
    ctx.beginPath();
    ctx.arc(px + 9, py + pillH / 2, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Name
    ctx.fillStyle = "#f4eedf";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(actor.name, px + 16, py + pillH / 2 + 0.5);

    // Subtle moody role tag underneath for locals ("LOCAL • <role>") or squad ("LV.X")
    if (actor.roleTag) {
      ctx.font = "700 8.5px ui-monospace, 'Courier New', monospace";
      const tagText = actor.roleTag.toUpperCase();
      const tagW = ctx.measureText(tagText).width + 12;
      const tx = actor.x - tagW / 2;
      const ty = py + pillH + 3;
      ctx.fillStyle = "rgba(24, 21, 29, 0.76)";
      roundedRectPath(ctx, tx, ty, tagW, 14, 7);
      ctx.fill();
      ctx.fillStyle = actor.kind === "local" ? "#2dd4bf" : "#d6cfc2";
      ctx.textAlign = "center";
      ctx.fillText(tagText, actor.x, ty + 7.5);
    }

    ctx.restore();
  }

  private renderActorOverlays(ctx: CanvasRenderingContext2D, actor: Actor): void {
    const headY = actor.y + actor.jumpOffset - CRITTER_HEIGHT - 16;

    // Floating Emote
    if (actor.emote) {
      const progress = 1 - actor.emote.timer / actor.emote.maxTimer;
      const alpha = progress > 0.75 ? (1 - progress) / 0.25 : 1;
      const floatY = headY - 8 - progress * 22;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = "#18151d";
      ctx.strokeStyle = "#f4eedf";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(actor.x, floatY, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = "16px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(actor.emote.icon, actor.x, floatY + 1);
      ctx.restore();
    }

    // Speech or Thought Bubble (zine / comic-ink style)
    if (actor.speech) {
      const sp = actor.speech;
      const alpha = sp.timer < 0.45 ? sp.timer / 0.45 : 1;
      const isThought = Boolean(sp.isThought);

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = isThought
        ? "italic 600 11.5px Georgia, serif"
        : "600 12px Georgia, 'Times New Roman', serif";

      // Word-wrap to max 195px
      const words = sp.text.split(/\s+/);
      const lines: string[] = [];
      let current = "";
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > 188 && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);

      const lineH = 15.5;
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 46);
      const boxW = maxLineW + 22;
      const boxH = lines.length * lineH + 14;
      const bx = clamp(actor.x - boxW / 2, 10, CANVAS_W - boxW - 10);
      const by = Math.max(10, headY - boxH - (actor.emote ? 28 : 8));

      // Offset ink drop shadow
      ctx.fillStyle = "rgba(12, 9, 18, 0.55)";
      roundedRectPath(ctx, bx + 2.5, by + 2.5, boxW, boxH, isThought ? 14 : 8);
      ctx.fill();

      // Bubble body
      ctx.fillStyle = isThought ? "#ebe6f4" : "#f4eedf";
      ctx.strokeStyle = "#18151d";
      ctx.lineWidth = 1.8;
      roundedRectPath(ctx, bx, by, boxW, boxH, isThought ? 14 : 8);
      ctx.fill();
      ctx.stroke();

      // Tail or thought dots
      const tailX = clamp(actor.x, bx + 14, bx + boxW - 14);
      if (isThought) {
        ctx.fillStyle = "#ebe6f4";
        ctx.beginPath();
        ctx.arc(tailX, by + boxH + 4, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tailX - 2, by + boxH + 10, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = "#f4eedf";
        ctx.beginPath();
        ctx.moveTo(tailX - 6, by + boxH - 1);
        ctx.lineTo(tailX, by + boxH + 8);
        ctx.lineTo(tailX + 6, by + boxH - 1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tailX - 6, by + boxH);
        ctx.lineTo(tailX, by + boxH + 8);
        ctx.lineTo(tailX + 6, by + boxH);
        ctx.stroke();
      }

      // Text
      ctx.fillStyle = "#18151d";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      lines.forEach((line, idx) => {
        ctx.fillText(line, bx + boxW / 2, by + 13 + idx * lineH);
      });

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Attic Studio Furniture Sprites (Hand-Inked SVGs + Subtle Animated Accents)
  // ---------------------------------------------------------------------------

  private renderFurniture(
    ctx: CanvasRenderingContext2D,
    itemId: string,
    x: number,
    y: number,
    isDragging: boolean
  ): void {
    const spec = getFurnitureSpec(itemId);
    const item = ITEMS_BY_ID[itemId];
    const spriteSrc = spec?.src ?? item?.sprite ?? `/creatures/assets/furniture/${itemId}.svg`;
    const sprite = this.getReadyImage(spriteSrc);
    const drawW = spec?.width ?? 80;
    const drawH = spec?.height ?? 80;
    const isRug = Boolean(spec?.isRug || this.isFloorRug(itemId));

    ctx.save();
    ctx.translate(x, y);
    if (isDragging) {
      ctx.globalAlpha = 0.85;
      ctx.scale(1.05, 1.05);
    }

    // Subtle pulsing amber glow behind glowing props (lava-lamp, guitar-amp, crt-tv)
    if (itemId === "lava-lamp" || itemId === "guitar-amp" || itemId === "crt-tv") {
      this.drawFurnitureAmbientGlow(ctx, itemId, drawH);
    }

    if (sprite) {
      if (isRug) {
        // Floor rugs centered smoothly on the ground anchor
        ctx.drawImage(sprite, -drawW / 2, -drawH * 0.52, drawW, drawH);
      } else {
        // Standing props anchored cleanly at bottom-center (x, y)
        ctx.drawImage(sprite, -drawW / 2, -drawH + 6, drawW, drawH);
      }
    } else {
      // Minimal graceful fallback while SVG is loading
      this.drawFurnitureLoadingFallback(ctx, item?.color ?? "#3f384a", drawW, drawH, isRug);
    }

    // Gentle floating musical note above turntable when BGM is playing
    if (itemId === "turntable") {
      const state = store.getState();
      if (state.bgmEnabled && !state.muted) {
        this.drawTurntableMusicNote(ctx, drawH);
      }
    }

    // Decorate mode selection outline
    if (this.decorateMode) {
      ctx.strokeStyle = isDragging ? "#2dd4bf" : "rgba(244, 238, 223, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 2, Math.min(46, drawW * 0.34), isRug ? 16 : 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawFurnitureAmbientGlow(
    ctx: CanvasRenderingContext2D,
    itemId: string,
    drawH: number
  ): void {
    const pulse = 0.72 + 0.28 * Math.sin(this.elapsedTime * 2.6 + (itemId === "crt-tv" ? 1.2 : 0));
    const glowY =
      itemId === "lava-lamp"
        ? -drawH * 0.54
        : itemId === "guitar-amp"
          ? -drawH * 0.68
          : -drawH * 0.5;
    const radius = itemId === "lava-lamp" ? 44 : 38;
    const innerAlpha = (itemId === "lava-lamp" ? 0.28 : 0.2) * pulse;

    const grad = ctx.createRadialGradient(0, glowY, 4, 0, glowY, radius);
    grad.addColorStop(0, `rgba(251, 191, 36, ${innerAlpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(245, 158, 11, ${(innerAlpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, "rgba(245, 158, 11, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, glowY, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawTurntableMusicNote(ctx: CanvasRenderingContext2D, drawH: number): void {
    for (let i = 0; i < 2; i++) {
      const phase = (this.elapsedTime * 0.48 + i * 0.5) % 1;
      const alpha = Math.sin(phase * Math.PI) * 0.82;
      const nx = (i === 0 ? -10 : 12) + Math.sin(phase * 5.2 + i) * 6;
      const ny = -drawH - 2 - phase * 24;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = i === 0 ? "#fde68a" : "#f4eedf";
      ctx.font = "700 13px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(i === 0 ? "♪" : "♫", nx, ny);
      ctx.restore();
    }
  }

  private drawFurnitureLoadingFallback(
    ctx: CanvasRenderingContext2D,
    color: string,
    drawW: number,
    drawH: number,
    isRug: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = "rgba(10, 8, 16, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 2, drawW * 0.36, isRug ? drawH * 0.28 : 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.72;
    ctx.fillStyle = color;
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.6;
    if (isRug) {
      roundedRectPath(ctx, -drawW * 0.42, -drawH * 0.36, drawW * 0.84, drawH * 0.72, 6);
    } else {
      const fw = Math.min(54, drawW * 0.62);
      const fh = Math.min(54, drawH * 0.6);
      roundedRectPath(ctx, -fw / 2, -fh, fw, fh, 6);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Decorate Overlay, Particles & Atmospheric Effects
  // ---------------------------------------------------------------------------

  private renderDecorateOverlay(ctx: CanvasRenderingContext2D): void {
    const room = this.getCurrentRoom();

    if (this.selectedFurnitureItemId && !this.draggingFurnitureUid && this.mouseX > 0) {
      const px = clamp(this.mouseX, room.walkBounds.minX, room.walkBounds.maxX);
      const py = clamp(this.mouseY, room.walkBounds.minY - 65, room.walkBounds.maxY);
      ctx.save();
      ctx.globalAlpha = 0.65;
      this.renderFurniture(ctx, this.selectedFurnitureItemId, px, py, false);
      ctx.restore();
    }

    // Subtle hand-inked banner at top of Attic Studio
    ctx.save();
    ctx.fillStyle = "rgba(24, 21, 29, 0.9)";
    ctx.strokeStyle = "#2dd4bf";
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, CANVAS_W / 2 - 210, 12, 420, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4eedf";
    ctx.font = "700 11px ui-monospace, 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "STUDIO DECORATE • CLICK TO PLACE • DRAG TO MOVE • RIGHT-CLICK TO PACK",
      CANVAS_W / 2,
      26
    );
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (p.icon) {
        ctx.font = `${Math.round(p.size * 2.2)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = p.color;
        ctx.fillText(p.icon, 0, 0);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderOutdoorWeather(
    ctx: CanvasRenderingContext2D,
    weatherKind: WeatherKind
  ): void {
    switch (weatherKind) {
      case "rain":
        this.renderRainStreaks(ctx, false);
        break;
      case "storm":
        this.renderRainStreaks(ctx, true);
        this.renderLightningFlash(ctx);
        break;
      case "snow":
        this.renderSnowflakes(ctx);
        break;
      case "overcast":
        this.renderFogBanks(ctx);
        break;
      case "clear":
        this.renderGoldenDuskGlow(ctx);
        this.renderFireflies(ctx);
        break;
    }
  }

  private renderIndoorWindowTint(
    ctx: CanvasRenderingContext2D,
    weatherKind: WeatherKind
  ): void {
    ctx.save();
    let tint = "rgba(56, 82, 130, 0.08)";
    switch (weatherKind) {
      case "clear":
        // Warm golden dusk glow filtering through indoor windows
        tint = "rgba(251, 180, 96, 0.075)";
        break;
      case "rain":
        // Cozy cool blue-slate rainy window mood
        tint = "rgba(56, 82, 132, 0.09)";
        break;
      case "snow":
        // Crisp pale winter blue ambient light
        tint = "rgba(147, 197, 253, 0.075)";
        break;
      case "storm":
        // Moody plum twilight tint
        tint = "rgba(54, 24, 78, 0.12)";
        break;
      case "overcast":
        // Soft desaturated silver-sage mist tint
        tint = "rgba(148, 163, 158, 0.08)";
        break;
    }
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, tint);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  private renderRainStreaks(ctx: CanvasRenderingContext2D, isStorm: boolean): void {
    ctx.save();
    ctx.lineWidth = isStorm ? 1.3 : 1.1;
    ctx.lineCap = "round";
    const count = isStorm ? this.raindrops.length : Math.min(60, this.raindrops.length);
    const slant = isStorm ? 0.34 : 0.24;
    const lenMult = isStorm ? 1.25 : 1.0;

    for (let i = 0; i < count; i++) {
      const drop = this.raindrops[i];
      const len = drop.len * lenMult;
      const alpha = isStorm ? Math.min(0.46, drop.alpha * 1.25) : drop.alpha;
      ctx.strokeStyle = isStorm
        ? `rgba(210, 220, 254, ${alpha.toFixed(3)})`
        : `rgba(199, 210, 254, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - len * slant, drop.y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderLightningFlash(ctx: CanvasRenderingContext2D): void {
    if (this.lightningAlpha <= 0.002) return;
    ctx.save();
    const grad = ctx.createRadialGradient(
      CANVAS_W * 0.52,
      CANVAS_H * 0.14,
      20,
      CANVAS_W * 0.52,
      CANVAS_H * 0.28,
      CANVAS_W * 0.78
    );
    grad.addColorStop(0, `rgba(232, 236, 255, ${this.lightningAlpha.toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(196, 181, 253, ${(this.lightningAlpha * 0.55).toFixed(3)})`);
    grad.addColorStop(1, "rgba(196, 181, 253, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  private renderSnowflakes(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const flake of this.snowflakes) {
      const twinkle = 0.78 + 0.22 * Math.sin(this.elapsedTime * 2.1 + flake.phase);
      const alpha = flake.alpha * twinkle;
      if (flake.radius > 2.6) {
        const glow = ctx.createRadialGradient(
          flake.x,
          flake.y,
          0,
          flake.x,
          flake.y,
          flake.radius * 2.1
        );
        glow.addColorStop(0, `rgba(240, 249, 255, ${alpha.toFixed(3)})`);
        glow.addColorStop(0.55, `rgba(219, 234, 254, ${(alpha * 0.45).toFixed(3)})`);
        glow.addColorStop(1, "rgba(219, 234, 254, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(239, 246, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderFogBanks(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const bank of this.fogBanks) {
      const breathe = 0.85 + 0.15 * Math.sin(this.elapsedTime * 0.6 + bank.phase);
      const alpha = bank.alpha * breathe;
      ctx.save();
      ctx.translate(bank.x, bank.y);
      ctx.scale(1, bank.ry / bank.rx);
      const grad = ctx.createRadialGradient(0, 0, bank.rx * 0.1, 0, 0, bank.rx);
      grad.addColorStop(0, `rgba(214, 224, 220, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(184, 198, 194, ${(alpha * 0.5).toFixed(3)})`);
      grad.addColorStop(1, "rgba(184, 198, 194, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, bank.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private renderGoldenDuskGlow(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const grad = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.12,
      20,
      CANVAS_W * 0.5,
      CANVAS_H * 0.25,
      CANVAS_W * 0.72
    );
    grad.addColorStop(0, "rgba(253, 186, 116, 0.13)");
    grad.addColorStop(0.5, "rgba(251, 113, 133, 0.06)");
    grad.addColorStop(1, "rgba(251, 113, 133, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  private renderFireflies(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const fly of this.fireflies) {
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(this.elapsedTime * fly.pulseSpeed + fly.phase));
      const haloR = fly.radius * 4.2;
      const grad = ctx.createRadialGradient(fly.x, fly.y, 0, fly.x, fly.y, haloR);
      grad.addColorStop(0, fly.color);
      grad.addColorStop(0.4, fly.color);
      grad.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.globalAlpha = pulse * 0.36;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fly.x, fly.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = pulse * 0.9;
      ctx.fillStyle = "#fffbeb";
      ctx.beginPath();
      ctx.arc(fly.x, fly.y, fly.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderAmbientMotes(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const m of this.motes) {
      const twinkle = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsedTime * 2.2 + m.phase));
      if (m.isBokeh) {
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.size);
        grad.addColorStop(0, m.color);
        grad.addColorStop(1, "rgba(24, 21, 29, 0)");
        ctx.globalAlpha = twinkle * 0.24;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = twinkle * 0.5;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderAnalogVignette(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const grad = ctx.createRadialGradient(
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_W * 0.3,
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_W * 0.68
    );
    grad.addColorStop(0, "rgba(18, 13, 28, 0)");
    grad.addColorStop(0.7, "rgba(18, 13, 28, 0.14)");
    grad.addColorStop(1, "rgba(12, 9, 20, 0.42)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }
}
