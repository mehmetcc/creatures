import type {
  Critter,
  Hotspot,
  LocalCharacterDef,
  MinigameId,
  PaintBrushId,
  PlacedFurniture,
  RoomDef,
  RoomId,
  SpeciesId,
} from "./types";
import { ITEMS_BY_ID, LOCAL_CHARACTERS, PAINT_BRUSHES, ROOMS, SPECIES } from "./data";
import { store } from "./store";
import { sfx } from "./audio";

export interface WorldCallbacks {
  onOpenShop: () => void;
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
  private puddleRipples: PuddleRipple[] = [];
  private ripples: ClickRipple[] = [];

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
    (Object.keys(ROOMS) as RoomId[]).forEach((id) => {
      this.loadImage(ROOMS[id].bgImage);
    });
    (Object.keys(SPECIES) as SpeciesId[]).forEach((id) => {
      this.loadImage(SPECIES[id].sprite);
    });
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

  private initWeatherAndMotes(roomId: RoomId): void {
    this.motes = [];
    this.raindrops = [];
    this.puddleRipples = [];

    const room = ROOMS[roomId];
    if (room.hasRain) {
      // Diagonal twilight rain streaks
      for (let i = 0; i < 58; i++) {
        this.raindrops.push({
          x: randRange(-60, CANVAS_W + 60),
          y: randRange(0, CANVAS_H),
          len: randRange(12, 24),
          speed: randRange(360, 520),
          alpha: randRange(0.14, 0.34),
        });
      }
      // Subtle twilight mist motes
      for (let i = 0; i < 12; i++) {
        this.motes.push({
          x: randRange(20, CANVAS_W - 20),
          y: randRange(30, CANVAS_H - 50),
          vx: randRange(-14, -4),
          vy: randRange(-6, 6),
          size: randRange(2, 4),
          phase: randRange(0, Math.PI * 2),
          color: roomId === "cove" ? "#99f6e4" : "#c7d2fe",
          isBokeh: false,
        });
      }
    } else if (roomId === "den") {
      // Warm fairy-light bokeh + soft floating attic dust motes
      const bokehColors = ["#fbbf24", "#fde68a", "#fb7185", "#f59e0b"];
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
      if (dist <= hs.radius + 10) {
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
    switch (item.itemId) {
      case "persian-rug":
      case "cozy-rug":
        return { halfW: 66, height: 24, bottomPad: 24 };
      case "turntable":
        return { halfW: 34, height: 56, bottomPad: 10 };
      case "poster-wall":
        return { halfW: 48, height: 68, bottomPad: 8 };
      case "lava-lamp":
        return { halfW: 20, height: 68, bottomPad: 8 };
      case "guitar-amp":
        return { halfW: 32, height: 54, bottomPad: 10 };
      case "canopy-bed":
        return { halfW: 54, height: 78, bottomPad: 14 };
      case "crt-tv":
        return { halfW: 34, height: 64, bottomPad: 10 };
      case "art-easel":
        return { halfW: 30, height: 78, bottomPad: 10 };
      default:
        return { halfW: 28, height: 52, bottomPad: 10 };
    }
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
        this.callbacks.onOpenShop();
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

    // Update twilight rain & puddle ripples
    if (room.hasRain) {
      for (const drop of this.raindrops) {
        drop.x -= drop.speed * 0.24 * dt;
        drop.y += drop.speed * dt;
        if (drop.y > CANVAS_H + 20 || drop.x < -70) {
          drop.x = randRange(-20, CANVAS_W + 90);
          drop.y = randRange(-40, -10);
        }
      }
      if (Math.random() < dt * 5.2 && this.puddleRipples.length < 14) {
        this.puddleRipples.push({
          x: randRange(room.walkBounds.minX + 10, room.walkBounds.maxX - 10),
          y: randRange(room.walkBounds.minY + 12, room.walkBounds.maxY - 8),
          radius: 2,
          maxRadius: randRange(12, 22),
          life: 0.75,
          maxLife: 0.75,
        });
      }
      for (let i = this.puddleRipples.length - 1; i >= 0; i--) {
        const pr = this.puddleRipples[i];
        pr.life -= dt;
        const progress = 1 - pr.life / pr.maxLife;
        pr.radius = 2 + (pr.maxRadius - 2) * progress;
        if (pr.life <= 0) this.puddleRipples.splice(i, 1);
      }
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

    // 1. Background illustration (or moody fallback gradient)
    this.renderBackground(ctx, room);

    // 2. Attic Studio pinned Zine Sketch Polaroid on wall
    if (this.roomId === "den") {
      this.renderPinnedPolaroid(ctx);
    }

    // 3. Floor rugs (persian-rug / cozy-rug) & puddle ripples
    if (this.roomId === "den") {
      this.renderDenFloorRugs(ctx);
    }
    if (room.hasRain) {
      this.renderPuddleRipples(ctx);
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

    // 9. Atmospheric weather (twilight rain streaks, bokeh, dust motes)
    if (room.hasRain) {
      this.renderRainStreaks(ctx);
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

  private renderBackground(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    const bg = this.getReadyImage(room.bgImage);
    if (bg) {
      ctx.drawImage(bg, 0, 0, CANVAS_W, CANVAS_H);
      // Subtle 2003 twilight tint wash for cohesive moody atmosphere
      ctx.save();
      ctx.fillStyle =
        room.id === "den"
          ? "rgba(24, 16, 28, 0.08)"
          : room.id === "arcade"
            ? "rgba(18, 12, 32, 0.14)"
            : "rgba(16, 20, 38, 0.14)";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.restore();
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

  private renderPuddleRipples(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const pr of this.puddleRipples) {
      const alpha = (pr.life / pr.maxLife) * 0.34;
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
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
      const bob = Math.sin(this.elapsedTime * 2.6 + hs.x * 0.03) * 2.2;
      const isTeal =
        hs.action.type === "minigame" ||
        hs.action.type === "shop" ||
        hs.action.type === "sketch";
      const accent = isTeal ? "#2dd4bf" : "#e11d48";

      ctx.save();

      // Subtle hand-inked ground ellipse target on hover
      if (hovered) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(hs.x, hs.y + 18, 26, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Crisp dark-ink pill badge
      const label = hs.label.toUpperCase();
      ctx.font = "700 10.5px ui-monospace, 'Courier New', monospace";
      const textW = ctx.measureText(label).width;
      const pillW = textW + 28;
      const pillH = 24;
      const px = clamp(hs.x - pillW / 2, 8, CANVAS_W - pillW - 8);
      const py = hs.y - 12 + bob;

      // Offset ink drop shadow
      ctx.fillStyle = "rgba(8, 6, 12, 0.55)";
      roundedRectPath(ctx, px + 2, py + 2.5, pillW, pillH, 12);
      ctx.fill();

      // Dark-ink fill + cream/accent border
      ctx.fillStyle = hovered ? "#221c2a" : "rgba(24, 21, 29, 0.9)";
      ctx.strokeStyle = hovered ? accent : "rgba(244, 238, 223, 0.72)";
      ctx.lineWidth = hovered ? 1.8 : 1.3;
      roundedRectPath(ctx, px, py, pillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      // Crimson / Teal accent dot
      const dotPulse = hovered ? 4.2 + Math.sin(this.elapsedTime * 7) * 0.8 : 3.3;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px + 12, py + pillH / 2, dotPulse, 0, Math.PI * 2);
      ctx.fill();

      // Cream label text
      ctx.fillStyle = "#f4eedf";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px + 20, py + pillH / 2 + 0.5);

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Critter, Paint Brush & 3-Slot Layered Wearables Rendering
  // ---------------------------------------------------------------------------

  private renderActor(ctx: CanvasRenderingContext2D, actor: Actor): void {
    const low = this.isActorLowNeed(actor);
    const speciesInfo = SPECIES[actor.species];
    const sprite = speciesInfo ? this.getReadyImage(speciesInfo.sprite) : null;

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

    // Motion / emotional squash, stretch, bob & droop
    let hopY = 0;
    let rot = 0;
    let scaleX = 1;
    let scaleY = 1;

    if (actor.isMoving) {
      const s = Math.sin(actor.walkPhase);
      hopY = -Math.abs(s) * (low ? 4.2 : 9.5);
      rot = s * (low ? 0.045 : 0.085);
      scaleX = 1 + Math.abs(s) * 0.05;
      scaleY = 1 - Math.abs(s) * 0.05;
    } else {
      const breathe = Math.sin(this.elapsedTime * (low ? 1.8 : 2.8) + actor.idleSeed);
      scaleX = 1 + breathe * 0.025;
      scaleY = 1 - breathe * 0.025;
      if (actor.waveTimer > 0) {
        rot = Math.sin(this.elapsedTime * 22) * 0.1;
      }
    }

    // Real emotional slump when hunger / happiness / energy < 35
    if (low) {
      scaleY *= 0.91;
      scaleX *= 1.06;
      rot += actor.facing * 0.055;
      hopY += 2.5;
    }

    const drawY = actor.y + actor.jumpOffset + hopY;

    ctx.save();
    ctx.translate(actor.x, drawY);
    ctx.rotate(rot);
    ctx.scale(actor.facing * scaleX, scaleY);

    // 1. Back-layer wearables (behind critter body)
    if (actor.neck === "bat-wings") {
      this.drawBatWingsBack(ctx, actor.idleSeed);
    } else if (actor.neck === "electric-guitar") {
      this.drawElectricGuitarBack(ctx);
    }

    // 2. Critter Sprite with Live Paint Brush CSS Filter
    const brushFilter = PAINT_BRUSHES[actor.paintBrush]?.cssFilter ?? "none";
    ctx.filter = brushFilter;

    if (sprite) {
      const aspect = sprite.naturalWidth / sprite.naturalHeight;
      const drawH = CRITTER_HEIGHT;
      const drawW = drawH * aspect;
      ctx.drawImage(sprite, -drawW / 2, -drawH + 6, drawW, drawH);
    } else {
      this.drawFallbackCritter(ctx, actor);
    }

    // ALWAYS reset filter immediately after drawing the critter sprite!
    ctx.filter = "none";

    // 3. Front Neck / Body wearables
    if (actor.neck) {
      this.drawNeckFront(ctx, actor.neck, actor.walkPhase, actor.isMoving);
    }

    // 4. Face / Eyewear wearables
    if (actor.eyewear) {
      this.drawEyewear(ctx, actor.eyewear, actor.idleSeed);
    }

    // 5. Head wearables (Hats)
    if (actor.hat) {
      this.drawHat(ctx, actor.hat);
    }

    ctx.restore();

    // Emotional low-need indicator floating above head (tiny raincloud or sleepy zZz)
    if (low) {
      this.renderLowNeedIndicator(ctx, actor, drawY);
    }

    // Moody nameplate
    this.renderNameplate(ctx, actor);
  }

  private drawFallbackCritter(ctx: CanvasRenderingContext2D, actor: Actor): void {
    const col = SPECIES[actor.species]?.accentColor ?? actor.badgeColor;
    ctx.fillStyle = col;
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -32, 26, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Simple hand-inked eyes
    ctx.fillStyle = "#18151d";
    ctx.beginPath();
    ctx.arc(-8, -38, 3.2, 0, Math.PI * 2);
    ctx.arc(8, -38, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- LAYER 1: BACK WEARABLES ---

  private drawBatWingsBack(ctx: CanvasRenderingContext2D, seed: number): void {
    const flap = Math.sin(this.elapsedTime * 4.4 + seed) * 0.14;
    ctx.save();
    ctx.translate(0, -36);

    for (const dir of [-1, 1] as const) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.rotate(-0.18 + flap);
      ctx.fillStyle = "#1e1a27";
      ctx.strokeStyle = "#0e0b14";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.quadraticCurveTo(32, -24, 46, -12);
      ctx.quadraticCurveTo(38, 0, 42, 10);
      ctx.quadraticCurveTo(30, 4, 28, 14);
      ctx.quadraticCurveTo(18, 6, 10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle wing bone line
      ctx.strokeStyle = "rgba(244, 238, 223, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(36, -8);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawElectricGuitarBack(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(0, -36);
    ctx.rotate(-0.62);

    // Neck & headstock peeking over shoulder
    ctx.fillStyle = "#d6c3a5";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.6;
    ctx.fillRect(-3.5, -52, 7, 36);
    ctx.strokeRect(-3.5, -52, 7, 36);

    // Headstock
    ctx.fillStyle = "#18151d";
    ctx.beginPath();
    ctx.moveTo(-4, -52);
    ctx.lineTo(5, -52);
    ctx.lineTo(7, -64);
    ctx.lineTo(-5, -60);
    ctx.closePath();
    ctx.fill();

    // Tuning pegs
    ctx.fillStyle = "#f4eedf";
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(5, -61 + i * 3, 2.5, 1.5);
    }

    // Crimson double-cutaway guitar body
    ctx.fillStyle = "#be123c";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 6, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream pickguard
    ctx.fillStyle = "#f4eedf";
    ctx.beginPath();
    ctx.ellipse(4, 6, 7, 11, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // --- LAYER 3: FRONT NECK / BODY WEARABLES ---

  private drawNeckFront(
    ctx: CanvasRenderingContext2D,
    neckId: string,
    walkPhase: number,
    isMoving: boolean
  ): void {
    ctx.save();
    switch (neckId) {
      case "electric-guitar": {
        // Diagonal black guitar strap across chest
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-14, -35);
        ctx.lineTo(15, -14);
        ctx.stroke();
        // Silver strap buckle
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-3, -27, 6, 5);
        break;
      }
      case "sketchbook-bag": {
        // Crossbody canvas tote strap
        ctx.strokeStyle = "#d6ccb8";
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-13, -34);
        ctx.lineTo(14, -14);
        ctx.stroke();
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-13, -34);
        ctx.lineTo(14, -14);
        ctx.stroke();

        // Canvas tote pouch + tucked sketchbook at hip
        ctx.translate(16, -15);
        ctx.rotate(0.15);
        ctx.fillStyle = "#e7dfd0";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.6;
        roundedRectPath(ctx, -8, -4, 16, 15, 2);
        ctx.fill();
        ctx.stroke();
        // Sketchbook corner & yellow pencil peeking out
        ctx.fillStyle = "#18151d";
        ctx.fillRect(-5, -9, 9, 6);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(4, -3);
        ctx.lineTo(7, -11);
        ctx.stroke();
        break;
      }
      case "striped-scarf": {
        const sway = isMoving ? Math.sin(walkPhase) * 3.5 : Math.sin(this.elapsedTime * 2.2) * 1.4;
        // Scarf wrap around neck
        ctx.fillStyle = "#18151d";
        ctx.strokeStyle = "#0e0b14";
        ctx.lineWidth = 1.5;
        roundedRectPath(ctx, -18, -32, 36, 9, 4.5);
        ctx.fill();
        ctx.stroke();
        // Cream stripes on wrap
        ctx.fillStyle = "#f4eedf";
        for (let sx = -12; sx <= 12; sx += 8) {
          ctx.fillRect(sx, -31.5, 3.2, 8);
        }
        // Hanging tail
        ctx.save();
        ctx.translate(9, -24);
        ctx.rotate(sway * 0.06);
        ctx.fillStyle = "#18151d";
        roundedRectPath(ctx, -4, 0, 8, 18, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f4eedf";
        ctx.fillRect(-3.5, 4, 7, 3);
        ctx.fillRect(-3.5, 11, 7, 3);
        ctx.restore();
        break;
      }
      case "studded-collar": {
        ctx.fillStyle = "#18151d";
        ctx.strokeStyle = "#0e0b14";
        ctx.lineWidth = 1.4;
        roundedRectPath(ctx, -16, -31, 32, 7, 3.5);
        ctx.fill();
        ctx.stroke();
        // Silver pyramid studs
        ctx.fillStyle = "#e2e8f0";
        for (const sx of [-10, -3.5, 3.5, 10]) {
          ctx.beginPath();
          ctx.moveTo(sx, -30);
          ctx.lineTo(sx + 2.4, -27.5);
          ctx.lineTo(sx, -25);
          ctx.lineTo(sx - 2.4, -27.5);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case "checkered-bandana": {
        ctx.beginPath();
        ctx.moveTo(-16, -30);
        ctx.lineTo(16, -30);
        ctx.lineTo(0, -13);
        ctx.closePath();
        ctx.fillStyle = "#18151d";
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "#f4eedf";
        const cell = 5;
        for (let gy = -30; gy < -12; gy += cell) {
          for (let gx = -16; gx < 16; gx += cell) {
            if ((Math.floor((gx + 20) / cell) + Math.floor((gy + 35) / cell)) % 2 === 0) {
              ctx.fillRect(gx, gy, cell, cell);
            }
          }
        }
        ctx.restore();
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-16, -30);
        ctx.lineTo(16, -30);
        ctx.lineTo(0, -13);
        ctx.closePath();
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }

  // --- LAYER 4: FACE / EYEWEAR WEARABLES ---

  private drawEyewear(ctx: CanvasRenderingContext2D, eyewearId: string, seed: number): void {
    ctx.save();
    switch (eyewearId) {
      case "horn-glasses": {
        ctx.translate(0, -47);
        ctx.strokeStyle = "#18151d";
        ctx.fillStyle = "rgba(244, 238, 223, 0.16)";
        ctx.lineWidth = 2.6;
        // Left & right thick frames
        roundedRectPath(ctx, -17, -6, 14, 11, 3);
        ctx.fill();
        ctx.stroke();
        roundedRectPath(ctx, 3, -6, 14, 11, 3);
        ctx.fill();
        ctx.stroke();
        // Bridge
        ctx.beginPath();
        ctx.moveTo(-3, -1);
        ctx.lineTo(3, -1);
        ctx.stroke();
        // Lens glare
        ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-14, -3);
        ctx.lineTo(-10, -3);
        ctx.moveTo(6, -3);
        ctx.lineTo(10, -3);
        ctx.stroke();
        break;
      }
      case "eyeliner-bandaid": {
        ctx.translate(0, -44);
        // Cute nose band-aid
        ctx.fillStyle = "#f1d7b8";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.2;
        roundedRectPath(ctx, -7, -2.5, 14, 5.5, 2.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#d9b58d";
        ctx.fillRect(-2.5, -1.5, 5, 3.5);

        // Dramatic inked star under right eye
        ctx.fillStyle = "#18151d";
        ctx.beginPath();
        const cx = 11;
        const cy = 2;
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 4.2 : 1.7;
          const a = (Math.PI * i) / 5 - Math.PI / 2;
          if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "rose-shades": {
        ctx.translate(0, -47);
        ctx.fillStyle = "rgba(190, 18, 60, 0.62)";
        ctx.strokeStyle = "#d4af37";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(-9.5, 0, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(9.5, 0, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Wire bridge
        ctx.beginPath();
        ctx.moveTo(-2.7, -1);
        ctx.lineTo(2.7, -1);
        ctx.stroke();
        // Warm highlight
        ctx.fillStyle = "rgba(255, 228, 230, 0.45)";
        ctx.beginPath();
        ctx.arc(-11.5, -2.2, 2, 0, Math.PI * 2);
        ctx.arc(7.5, -2.2, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "raincloud-aura": {
        const floatY = Math.sin(this.elapsedTime * 3.1 + seed) * 2.8;
        ctx.translate(16, -84 + floatY);
        // Tiny personal stormcloud
        ctx.fillStyle = "#475569";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(-7, 2, 6, 0, Math.PI * 2);
        ctx.arc(0, -1, 7.5, 0, Math.PI * 2);
        ctx.arc(8, 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Animated tiny falling droplets
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 3; i++) {
          const dropPhase = (this.elapsedTime * 2.4 + i * 0.33 + seed) % 1;
          const dx = -5 + i * 5;
          const dy = 7 + dropPhase * 12;
          ctx.globalAlpha = 1 - dropPhase;
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(dx - 1, dy + 3.5);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }
    }
    ctx.restore();
  }

  // --- LAYER 5: HEAD WEARABLES (HATS) ---

  private drawHat(ctx: CanvasRenderingContext2D, hatId: string): void {
    ctx.save();
    ctx.translate(0, -68);

    switch (hatId) {
      case "indie-beanie": {
        // Slouchy knit dome
        ctx.fillStyle = "#881337";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-19, 4);
        ctx.quadraticCurveTo(-20, -18, 2, -19);
        ctx.quadraticCurveTo(22, -18, 20, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Folded ribbed cuff
        ctx.fillStyle = "#4c0519";
        roundedRectPath(ctx, -20, -1, 40, 8, 4);
        ctx.fill();
        ctx.stroke();
        // Knit ribbing lines
        ctx.strokeStyle = "rgba(244, 238, 223, 0.28)";
        ctx.lineWidth = 1;
        for (let rx = -14; rx <= 14; rx += 5.5) {
          ctx.beginPath();
          ctx.moveTo(rx, -1);
          ctx.lineTo(rx, 6.5);
          ctx.stroke();
        }
        break;
      }
      case "punk-spikes": {
        const spikes = [
          { x: -16, y: 2, tx: -26, ty: -16 },
          { x: -8, y: -2, tx: -13, ty: -25 },
          { x: 0, y: -4, tx: 0, ty: -29 },
          { x: 8, y: -2, tx: 14, ty: -24 },
          { x: 16, y: 2, tx: 26, ty: -15 },
        ];
        for (const sp of spikes) {
          ctx.fillStyle = "#18151d";
          ctx.strokeStyle = "#0e0b14";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sp.x - 4.5, sp.y + 4);
          ctx.lineTo(sp.tx, sp.ty);
          ctx.lineTo(sp.x + 4.5, sp.y + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Crimson dyed spike tip
          ctx.fillStyle = "#e11d48";
          ctx.beginPath();
          ctx.moveTo((sp.x + sp.tx) * 0.5 - 1.8, (sp.y + sp.ty) * 0.5);
          ctx.lineTo(sp.tx, sp.ty);
          ctx.lineTo((sp.x + sp.tx) * 0.5 + 1.8, (sp.y + sp.ty) * 0.5);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case "artist-beret": {
        ctx.rotate(-0.16);
        ctx.fillStyle = "#2b2633";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(2, -4, 24, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Little stem on top
        ctx.beginPath();
        ctx.moveTo(2, -15);
        ctx.lineTo(4, -20);
        ctx.stroke();
        // Silver safety pin on the side
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-12, -3);
        ctx.lineTo(-3, -5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-13, -3, 1.8, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case "studio-headphones": {
        // Padded headband arching over head
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(0, 14, 24, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
        ctx.strokeStyle = "#52525b";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 14, 24, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();

        // Vintage over-ear cups
        for (const side of [-1, 1]) {
          ctx.fillStyle = "#27272a";
          ctx.strokeStyle = "#18151d";
          ctx.lineWidth = 1.8;
          roundedRectPath(ctx, side * 23 - 5, 11, 10, 18, 4.5);
          ctx.fill();
          ctx.stroke();
          // Crimson studio ring detail
          ctx.fillStyle = "#e11d48";
          ctx.fillRect(side * 23 - 1.5, 15, 3, 10);
        }
        break;
      }
      case "crooked-crown": {
        ctx.translate(4, -2);
        ctx.rotate(0.24);
        ctx.fillStyle = "#b48a3e";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-14, 4);
        ctx.lineTo(-16, -12);
        ctx.lineTo(-6, -4);
        ctx.lineTo(0, -15);
        ctx.lineTo(6, -4);
        ctx.lineTo(16, -12);
        ctx.lineTo(14, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Dark garnet gem
        ctx.fillStyle = "#9f1239";
        ctx.beginPath();
        ctx.arc(0, -2, 2.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "cat-ear-beanie": {
        ctx.fillStyle = "#1f1b26";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 1.8;
        // Pointed cat ears
        ctx.beginPath();
        ctx.moveTo(-18, 4);
        ctx.lineTo(-19, -15);
        ctx.lineTo(-6, -8);
        ctx.lineTo(6, -8);
        ctx.lineTo(19, -15);
        ctx.lineTo(18, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Inner crimson stitching
        ctx.fillStyle = "#e11d48";
        ctx.beginPath();
        ctx.moveTo(-16, -3);
        ctx.lineTo(-16, -11);
        ctx.lineTo(-10, -5);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(16, -3);
        ctx.lineTo(16, -11);
        ctx.lineTo(10, -5);
        ctx.closePath();
        ctx.fill();
        // Folded cuff
        ctx.fillStyle = "#2f2938";
        roundedRectPath(ctx, -19, -1, 38, 7, 3.5);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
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
  // Attic Studio Furniture Illustrations
  // ---------------------------------------------------------------------------

  private renderFurniture(
    ctx: CanvasRenderingContext2D,
    itemId: string,
    x: number,
    y: number,
    isDragging: boolean
  ): void {
    ctx.save();
    ctx.translate(x, y);
    if (isDragging) {
      ctx.globalAlpha = 0.85;
      ctx.scale(1.05, 1.05);
    }

    switch (itemId) {
      case "persian-rug":
      case "cozy-rug":
        this.drawPersianRug(ctx);
        break;
      case "turntable":
        this.drawTurntable(ctx);
        break;
      case "poster-wall":
        this.drawPosterWall(ctx);
        break;
      case "lava-lamp":
        this.drawLavaLamp(ctx);
        break;
      case "guitar-amp":
        this.drawGuitarAmp(ctx);
        break;
      case "canopy-bed":
        this.drawCanopyBed(ctx);
        break;
      case "crt-tv":
        this.drawCrtTv(ctx);
        break;
      case "art-easel":
        this.drawArtEasel(ctx);
        break;
      default: {
        // Fallback moody crate for unknown items
        const item = ITEMS_BY_ID[itemId];
        ctx.fillStyle = item?.color ?? "#3f384a";
        ctx.strokeStyle = "#18151d";
        ctx.lineWidth = 2;
        roundedRectPath(ctx, -20, -34, 40, 34, 4);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }

    // Decorate mode selection outline
    if (this.decorateMode) {
      ctx.strokeStyle = isDragging ? "#2dd4bf" : "rgba(244, 238, 223, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawPersianRug(ctx: CanvasRenderingContext2D): void {
    // Fringe tassels on left and right
    ctx.strokeStyle = "#e7dfd0";
    ctx.lineWidth = 1.4;
    for (let fy = -16; fy <= 16; fy += 4) {
      ctx.beginPath();
      ctx.moveTo(-64, fy);
      ctx.lineTo(-70, fy);
      ctx.moveTo(64, fy);
      ctx.lineTo(70, fy);
      ctx.stroke();
    }

    // Outer crimson woven body
    ctx.fillStyle = "#7f1d1d";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 2;
    roundedRectPath(ctx, -64, -22, 128, 44, 4);
    ctx.fill();
    ctx.stroke();

    // Ochre-gold inner border
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-57, -16, 114, 32);

    // Deep indigo center field
    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(-48, -11, 96, 22);

    // Geometric diamond medallion
    ctx.fillStyle = "#b91c1c";
    ctx.strokeStyle = "#f4eedf";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(20, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawTurntable(ctx: CanvasRenderingContext2D): void {
    // Shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.32)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 32, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Record crate stand
    ctx.fillStyle = "#452c1e";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 2;
    roundedRectPath(ctx, -28, -28, 56, 30, 3);
    ctx.fill();
    ctx.stroke();

    // Vinyl spines tucked inside crate
    const spines = ["#e11d48", "#f4eedf", "#2dd4bf", "#f59e0b", "#6366f1", "#f4eedf"];
    spines.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(-22 + i * 7.5, -24, 5, 22);
    });

    // Walnut turntable deck
    ctx.fillStyle = "#78350f";
    roundedRectPath(ctx, -30, -48, 60, 22, 3);
    ctx.fill();
    ctx.stroke();

    // Spinning vinyl record!
    ctx.save();
    ctx.translate(-5, -39);
    ctx.scale(1, 0.56);
    ctx.rotate(this.elapsedTime * 2.8);
    ctx.fillStyle = "#111015";
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(244, 238, 223, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0.3, 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 9, 3.4, 4.9);
    ctx.stroke();
    // Crimson center label
    ctx.fillStyle = "#e11d48";
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4eedf";
    ctx.beginPath();
    ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tonearm
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(21, -44);
    ctx.lineTo(14, -36);
    ctx.lineTo(6, -37);
    ctx.stroke();

    // Tiny floating music note wisp
    const notePhase = (this.elapsedTime * 0.6) % 1;
    ctx.save();
    ctx.globalAlpha = Math.sin(notePhase * Math.PI) * 0.85;
    ctx.fillStyle = "#f4eedf";
    ctx.font = "700 12px serif";
    ctx.fillText("♪", -6 + Math.sin(notePhase * 5) * 6, -54 - notePhase * 22);
    ctx.restore();
  }

  private drawPosterWall(ctx: CanvasRenderingContext2D): void {
    // 3 overlapping punk/indie gig flyers
    const flyers = [
      { x: -24, y: -40, w: 28, h: 36, rot: -0.09, bg: "#f4eedf", accent: "#e11d48", label: "GIG" },
      { x: 4, y: -48, w: 30, h: 38, rot: 0.06, bg: "#18151d", accent: "#2dd4bf", label: "ZINE" },
      { x: 24, y: -32, w: 26, h: 32, rot: -0.05, bg: "#be123c", accent: "#f4eedf", label: "'03" },
    ];

    for (const f of flyers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = "rgba(8, 6, 12, 0.35)";
      ctx.fillRect(-f.w / 2 + 2, -f.h / 2 + 2, f.w, f.h);

      ctx.fillStyle = f.bg;
      ctx.strokeStyle = "#18151d";
      ctx.lineWidth = 1.6;
      ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      ctx.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h);

      // Graphic star/lightning accent
      ctx.fillStyle = f.accent;
      ctx.fillRect(-f.w / 2 + 4, -f.h / 2 + 5, f.w - 8, 8);
      ctx.font = "900 8px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(f.label, 0, 7);

      // Masking tape at top
      ctx.fillStyle = "rgba(235, 220, 178, 0.75)";
      ctx.fillRect(-7, -f.h / 2 - 3, 14, 5);
      ctx.restore();
    }
  }

  private drawLavaLamp(ctx: CanvasRenderingContext2D): void {
    // Warm ambient glow halo
    const glow = ctx.createRadialGradient(0, -38, 4, 0, -38, 42);
    glow.addColorStop(0, "rgba(244, 63, 94, 0.32)");
    glow.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -38, 42, 0, Math.PI * 2);
    ctx.fill();

    // Base
    ctx.fillStyle = "#27272a";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.lineTo(-9, -15);
    ctx.lineTo(9, -15);
    ctx.lineTo(14, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glass tube
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(-13, -38);
    ctx.lineTo(-7, -56);
    ctx.lineTo(7, -56);
    ctx.lineTo(13, -38);
    ctx.lineTo(9, -15);
    ctx.closePath();
    ctx.fillStyle = "#3b0764";
    ctx.fill();
    ctx.clip();

    // Animated glowing lava blobs
    const b1 = -26 + Math.sin(this.elapsedTime * 1.4) * 14;
    const b2 = -42 + Math.cos(this.elapsedTime * 1.1) * 11;
    const b3 = -34 + Math.sin(this.elapsedTime * 1.9 + 1.4) * 9;
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(-2, b1, 7, 0, Math.PI * 2);
    ctx.arc(3, b2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fb923c";
    ctx.beginPath();
    ctx.arc(-1, b3, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Glass outline & cap
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(-13, -38);
    ctx.lineTo(-7, -56);
    ctx.lineTo(7, -56);
    ctx.lineTo(13, -38);
    ctx.lineTo(9, -15);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = "#27272a";
    ctx.beginPath();
    ctx.moveTo(-7, -56);
    ctx.lineTo(-4, -66);
    ctx.lineTo(4, -66);
    ctx.lineTo(7, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawGuitarAmp(ctx: CanvasRenderingContext2D): void {
    // Shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing soundwave rings!
    const pulse = (this.elapsedTime * 0.9) % 1;
    ctx.save();
    ctx.strokeStyle = `rgba(45, 212, 191, ${((1 - pulse) * 0.45).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -22, 14 + pulse * 26, -Math.PI * 0.8, Math.PI * 0.8);
    ctx.stroke();
    ctx.restore();

    // Scuffed black amp cabinet
    ctx.fillStyle = "#18151d";
    ctx.strokeStyle = "#09070d";
    ctx.lineWidth = 2;
    roundedRectPath(ctx, -26, -48, 52, 50, 4);
    ctx.fill();
    ctx.stroke();

    // Woven speaker grille
    ctx.fillStyle = "#2b2633";
    ctx.fillRect(-21, -34, 42, 31);
    ctx.strokeStyle = "rgba(244, 238, 223, 0.16)";
    ctx.lineWidth = 1;
    for (let gx = -18; gx <= 18; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, -34);
      ctx.lineTo(gx, -3);
      ctx.stroke();
    }

    // Brass control panel + glowing red power LED
    ctx.fillStyle = "#b48a3e";
    ctx.fillRect(-21, -44, 42, 7);
    ctx.fillStyle = "#18151d";
    for (let kx = -14; kx <= 8; kx += 7) {
      ctx.beginPath();
      ctx.arc(kx, -40.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Red power LED
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(16, -40.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawCanopyBed(ctx: CanvasRenderingContext2D): void {
    // Shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 6, 52, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wrought-iron canopy posts
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-46, 4);
    ctx.lineTo(-46, -72);
    ctx.lineTo(46, -72);
    ctx.lineTo(46, 4);
    ctx.stroke();

    // Draped sheer indigo canopy fabric
    ctx.fillStyle = "rgba(49, 46, 129, 0.42)";
    ctx.beginPath();
    ctx.moveTo(-46, -72);
    ctx.quadraticCurveTo(0, -58, 46, -72);
    ctx.lineTo(46, -28);
    ctx.quadraticCurveTo(36, -45, 34, -64);
    ctx.quadraticCurveTo(0, -54, -34, -64);
    ctx.quadraticCurveTo(-36, -45, -46, -28);
    ctx.closePath();
    ctx.fill();

    // Twinkling warm fairy lights across top bar
    for (let i = 0; i < 7; i++) {
      const lx = -38 + i * 12.6;
      const ly = -70 + Math.sin((i / 6) * Math.PI) * 5;
      const tw = 0.55 + 0.45 * Math.sin(this.elapsedTime * 3.5 + i * 1.2);
      ctx.fillStyle = `rgba(253, 224, 71, ${tw.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mattress & burgundy quilt
    ctx.fillStyle = "#f4eedf";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.8;
    roundedRectPath(ctx, -44, -22, 88, 24, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#881337";
    roundedRectPath(ctx, -20, -22, 64, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Stacked pillows
    ctx.fillStyle = "#e7dfd0";
    roundedRectPath(ctx, -40, -31, 22, 12, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#312e81";
    roundedRectPath(ctx, -28, -28, 16, 10, 4);
    ctx.fill();
    ctx.stroke();
  }

  private drawCrtTv(ctx: CanvasRenderingContext2D): void {
    // Shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rabbit-ear antennas
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -50);
    ctx.lineTo(-18, -66);
    ctx.moveTo(4, -50);
    ctx.lineTo(18, -64);
    ctx.stroke();

    // VCR deck base
    ctx.fillStyle = "#18151d";
    ctx.strokeStyle = "#09070d";
    ctx.lineWidth = 1.8;
    roundedRectPath(ctx, -26, -12, 52, 14, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2dd4bf";
    ctx.fillRect(10, -7, 8, 3);

    // Chunky CRT body
    ctx.fillStyle = "#3f3f46";
    roundedRectPath(ctx, -28, -52, 56, 42, 6);
    ctx.fill();
    ctx.stroke();

    // Glowing CRT screen
    ctx.fillStyle = "#1e1b4b";
    roundedRectPath(ctx, -22, -46, 36, 30, 4);
    ctx.fill();

    // Subtle animated static scanlines
    ctx.save();
    ctx.beginPath();
    roundedRectPath(ctx, -22, -46, 36, 30, 4);
    ctx.clip();
    const scanY = -46 + ((this.elapsedTime * 28) % 30);
    ctx.fillStyle = "rgba(125, 211, 252, 0.25)";
    ctx.fillRect(-22, scanY, 36, 4);
    ctx.fillStyle = "rgba(244, 238, 223, 0.12)";
    for (let sy = -44; sy < -16; sy += 4) {
      ctx.fillRect(-22, sy, 36, 1);
    }
    ctx.restore();

    // Dials on right side
    ctx.fillStyle = "#18151d";
    ctx.beginPath();
    ctx.arc(20, -38, 3.2, 0, Math.PI * 2);
    ctx.arc(20, -28, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawArtEasel(ctx: CanvasRenderingContext2D): void {
    // Shadow
    ctx.fillStyle = "rgba(10, 8, 16, 0.3)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden A-frame legs
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -74);
    ctx.lineTo(-20, 4);
    ctx.moveTo(0, -74);
    ctx.lineTo(20, 4);
    ctx.moveTo(0, -74);
    ctx.lineTo(0, -2);
    ctx.stroke();

    // Canvas ledge
    ctx.fillStyle = "#92400e";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-22, -26, 44, 5);
    ctx.strokeRect(-22, -26, 44, 5);

    // Stretched canvas with moody abstract painting
    ctx.fillStyle = "#f4eedf";
    ctx.fillRect(-19, -64, 38, 38);
    ctx.strokeRect(-19, -64, 38, 38);

    // Abstract crimson/charcoal brush strokes
    ctx.fillStyle = "#18151d";
    ctx.beginPath();
    ctx.arc(-5, -48, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.quadraticCurveTo(0, -56, 13, -34);
    ctx.stroke();
    ctx.strokeStyle = "#2dd4bf";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-10, -56);
    ctx.lineTo(12, -46);
    ctx.stroke();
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

  private renderRainStreaks(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    for (const drop of this.raindrops) {
      ctx.strokeStyle = `rgba(199, 210, 254, ${drop.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.24, drop.y + drop.len);
      ctx.stroke();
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
