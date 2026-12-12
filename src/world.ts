import type {
  Critter,
  Hotspot,
  MinigameId,
  PlacedFurniture,
  RoomDef,
  RoomId,
  SpeciesId,
} from "./types";
import { ITEMS_BY_ID, NPC_CHATTER, NPC_NAMES, ROOMS, SPECIES } from "./data";
import { store } from "./store";
import { sfx } from "./audio";

export interface WorldCallbacks {
  onOpenShop: () => void;
  onOpenMinigame: (game: MinigameId) => void;
  onToggleDecorate: () => void;
  onRoomChanged: (room: RoomId) => void;
}

const CANVAS_W = 800;
const CANVAS_H = 520;
const CRITTER_HEIGHT = 84;
const PLAYER_SPEED = 190;
const NPC_SPEED = 95;
const SPEECH_DURATION = 4.5;
const EMOTE_DURATION = 2.6;

const ALL_SPECIES: SpeciesId[] = ["pebblin", "mochibun", "sproutling", "zappuff"];
const NPC_HAT_POOL: string[] = [
  "propeller-cap",
  "royal-crown",
  "wizard-hat",
  "cool-shades",
  "party-bow",
  "pirate-hat",
];

const NPC_REPLY_LINES: string[] = [
  "Waddle on!!",
  "Haha nice!",
  "Ooh cool!!",
  "Hiya friend!",
  "Let's play!",
  "So cozy here~",
  "Best day ever!",
  "Whoa awesome!",
];

const NPC_REPLY_EMOTES: string[] = ["👋", "😄", "✨", "❤️", "🎉", "⭐"];

interface SpeechBubble {
  text: string;
  timer: number;
  maxTimer: number;
}

interface FloatingEmote {
  icon: string;
  timer: number;
  maxTimer: number;
}

interface Actor {
  id: string;
  isPlayer: boolean;
  name: string;
  species: SpeciesId;
  hat: string | null;
  badgeColor: string;
  x: number;
  y: number;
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
  chatCooldown: number;
  pendingReply?: { delay: number; text?: string; emote?: string } | null;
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
  private npcs: Actor[] = [];
  private particles: Particle[] = [];
  private motes: AmbientMote[] = [];
  private ripples: ClickRipple[] = [];

  private imageCache = new Map<string, HTMLImageElement>();
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private running = false;

  private mouseX = -100;
  private mouseY = -100;
  private hoveredHotspot: Hotspot | null = null;
  private pendingHotspot: Hotspot | null = null;

  private decorateMode = false;
  private selectedFurnitureItemId: string | null = null;
  private draggingFurnitureUid: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private dragPreviewPos: { x: number; y: number } | null = null;

  private stepRecordAccum = 0;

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
      isPlayer: true,
      name: active?.name ?? "Buddy",
      species: active?.species ?? "pebblin",
      hat: active?.equippedHat ?? null,
      badgeColor: active?.badgeColor ?? "#FFD75E",
      x: room.spawn.x,
      y: room.spawn.y,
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
      chatCooldown: 0,
    };

    this.preloadAssets();
    this.populateRoomActors(this.roomId);
    this.initAmbientMotes(this.roomId);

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
    this.hoveredHotspot = null;
    this.draggingFurnitureUid = null;
    this.dragPreviewPos = null;

    if (roomId !== "den" && this.decorateMode) {
      this.decorateMode = false;
      this.selectedFurnitureItemId = null;
    }

    this.particles = [];
    this.ripples = [];
    this.populateRoomActors(roomId);
    this.initAmbientMotes(roomId);

    this.spawnBurst(this.player.x, this.player.y - 35, "#FFE066", "✨");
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
    };
    this.player.waveTimer = 0.65;
    sfx.pop();
    store.recordChat();

    // Nearby NPCs react warmly!
    const candidates = this.npcs
      .filter((n) => !n.pendingReply)
      .sort((a, b) => {
        const da = Math.hypot(a.x - this.player.x, a.y - this.player.y);
        const db = Math.hypot(b.x - this.player.x, b.y - this.player.y);
        return da - db;
      })
      .slice(0, 2);

    candidates.forEach((npc, idx) => {
      if (Math.random() < 0.78 || idx === 0) {
        const useSpeech = idx === 0 && Math.random() < 0.65;
        npc.pendingReply = {
          delay: randRange(0.55, 1.35) + idx * 0.35,
          text: useSpeech ? pickRandom(NPC_REPLY_LINES) : undefined,
          emote: useSpeech ? undefined : pickRandom(NPC_REPLY_EMOTES),
        };
      }
    });
  }

  public emote(icon: string): void {
    if (!icon) return;
    this.player.emote = {
      icon,
      timer: EMOTE_DURATION,
      maxTimer: EMOTE_DURATION,
    };
    this.triggerCritterJump();
    this.spawnBurst(this.player.x, this.player.y - 52, "#FFD166", icon);
    sfx.emote();
    store.recordEmote();

    // One nearby NPC waves or echoes back
    if (this.npcs.length > 0) {
      const nearest = [...this.npcs].sort(
        (a, b) =>
          Math.hypot(a.x - this.player.x, a.y - this.player.y) -
          Math.hypot(b.x - this.player.x, b.y - this.player.y)
      )[0];
      if (nearest && !nearest.pendingReply) {
        nearest.pendingReply = {
          delay: randRange(0.5, 1.15),
          emote: Math.random() < 0.5 ? icon : pickRandom(NPC_REPLY_EMOTES),
        };
      }
    }
  }

  public spawnBurst(x: number, y: number, color: string, icon?: string): void {
    const count = icon ? 14 : 16;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + randRange(-0.25, 0.25);
      const speed = randRange(55, 170);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randRange(35, 95),
        size: randRange(4, 9),
        color,
        life: randRange(0.55, 1.05),
        maxLife: 1.05,
        gravity: 260,
        icon: icon && i < 4 ? icon : undefined,
        rotation: randRange(0, Math.PI * 2),
        rotSpeed: randRange(-5, 5),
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
      this.player.jumpVel = -270;
      this.player.waveTimer = 0.5;
      for (let i = 0; i < 6; i++) {
        this.particles.push({
          x: this.player.x + randRange(-18, 18),
          y: this.player.y - 2,
          vx: randRange(-45, 45),
          vy: randRange(-30, -5),
          size: randRange(4, 7),
          color: "#FFF6D6",
          life: 0.45,
          maxLife: 0.45,
          gravity: 40,
          rotation: 0,
          rotSpeed: 0,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Assets & Room Setup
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

  private populateRoomActors(roomId: RoomId): void {
    this.npcs = [];
    if (roomId === "den") return;

    const room = ROOMS[roomId];
    const count = roomId === "plaza" ? 6 : 5;
    const usedNames = new Set<string>([this.player.name.toLowerCase()]);
    const shuffledNames = [...NPC_NAMES].sort(() => Math.random() - 0.5);

    const { minX, maxX, minY, maxY } = room.walkBounds;
    const padX = 36;
    const padY = 18;

    for (let i = 0; i < count; i++) {
      let name = shuffledNames.find((n) => !usedNames.has(n.toLowerCase()));
      if (!name) name = `Critter${i + 1}`;
      usedNames.add(name.toLowerCase());

      const species = ALL_SPECIES[i % ALL_SPECIES.length];
      const hat = Math.random() < 0.68 ? pickRandom(NPC_HAT_POOL) : null;

      // Spread NPCs across room nicely
      const bandW = (maxX - minX - padX * 2) / count;
      const x = clamp(
        minX + padX + bandW * (i + 0.5) + randRange(-bandW * 0.3, bandW * 0.3),
        minX + 20,
        maxX - 20
      );
      const y = randRange(minY + padY, maxY - padY);

      this.npcs.push({
        id: `npc-${roomId}-${i}`,
        isPlayer: false,
        name,
        species,
        hat,
        badgeColor: SPECIES[species]?.accentColor ?? "#7DD3FC",
        x,
        y,
        targetX: x,
        targetY: y,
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
        aiTimer: randRange(1.2, 5.0),
        chatCooldown: randRange(3.5, 11.0),
        pendingReply: null,
      });
    }
  }

  private initAmbientMotes(roomId: RoomId): void {
    this.motes = [];
    const count = roomId === "arcade" ? 22 : 18;
    const palette =
      roomId === "plaza"
        ? ["#FFF8C9", "#A5F3FC", "#FFFFFF"]
        : roomId === "cove"
          ? ["#E0F2FE", "#BAE6FD", "#FEF08A"]
          : roomId === "arcade"
            ? ["#F472B6", "#38BDF8", "#FACC15", "#A78BFA"]
            : ["#FEF3C7", "#FDE68A", "#FFFFFF"];

    for (let i = 0; i < count; i++) {
      this.motes.push({
        x: randRange(20, CANVAS_W - 20),
        y: randRange(20, CANVAS_H - 40),
        vx: randRange(-12, 12),
        vy: roomId === "cove" ? randRange(-18, -6) : randRange(-10, 8),
        size: randRange(2, 4.5),
        phase: randRange(0, Math.PI * 2),
        color: pickRandom(palette),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Input Handling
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
    // Check top-most (highest Y) first; rugs last
    const ordered = [...list].sort((a, b) => {
      const aRug = a.itemId === "cozy-rug" ? 0 : 1;
      const bRug = b.itemId === "cozy-rug" ? 0 : 1;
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

  private getFurnitureHitbox(item: PlacedFurniture): {
    halfW: number;
    height: number;
    bottomPad: number;
  } {
    switch (item.itemId) {
      case "cozy-rug":
        return { halfW: 62, height: 24, bottomPad: 24 };
      case "lava-lamp":
        return { halfW: 22, height: 68, bottomPad: 8 };
      case "potted-palm":
        return { halfW: 36, height: 82, bottomPad: 10 };
      case "beanbag":
        return { halfW: 36, height: 42, bottomPad: 10 };
      case "disco-ball":
        return { halfW: 28, height: 78, bottomPad: 6 };
      case "mini-arcade":
        return { halfW: 30, height: 74, bottomPad: 10 };
      case "plush-bed":
        return { halfW: 48, height: 42, bottomPad: 14 };
      case "fishbowl":
        return { halfW: 26, height: 52, bottomPad: 10 };
      default:
        return { halfW: 28, height: 52, bottomPad: 10 };
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    if (this.decorateMode && this.roomId === "den") {
      if (this.draggingFurnitureUid) {
        const room = this.getCurrentRoom();
        const nx = clamp(pt.x - this.dragOffsetX, room.walkBounds.minX, room.walkBounds.maxX);
        const ny = clamp(pt.y - this.dragOffsetY, room.walkBounds.minY - 30, room.walkBounds.maxY);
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

    const hs = this.findHotspotAt(pt.x, pt.y);
    this.hoveredHotspot = hs;
    this.canvas.style.cursor = hs ? "pointer" : "default";
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return; // Left-click only; right-click handled in contextmenu
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    const room = this.getCurrentRoom();

    // Decorate mode in Den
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
        const py = clamp(pt.y, room.walkBounds.minY - 25, room.walkBounds.maxY);
        const placed = store.placeFurniture(
          this.selectedFurnitureItemId,
          Math.round(px),
          Math.round(py)
        );
        if (placed) {
          this.spawnBurst(px, py - 18, "#7DD3FC", "✨");
          sfx.pop();
        }
        return;
      }
    }

    // Check hotspot click
    const hs = this.findHotspotAt(pt.x, pt.y);
    if (hs) {
      sfx.click();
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
        color: "#FACC15",
      });

      // If already right next to it, trigger immediately!
      if (Math.hypot(this.player.x - targetX, this.player.y - targetY) < 42) {
        this.pendingHotspot = null;
        this.executeHotspot(hs);
      }
      return;
    }

    // Otherwise click-to-walk in walkable floor
    const wx = clamp(pt.x, room.walkBounds.minX, room.walkBounds.maxX);
    const wy = clamp(pt.y, room.walkBounds.minY, room.walkBounds.maxY);
    this.player.targetX = wx;
    this.player.targetY = wy;
    this.pendingHotspot = null;
    this.ripples.push({
      x: wx,
      y: wy,
      life: 0.45,
      maxLife: 0.45,
      color: "#FFFFFF",
    });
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
      this.spawnBurst(rx, ry - 14, "#FDE047");
      sfx.pop();
    }
  }

  private handlePointerLeave(): void {
    this.mouseX = -100;
    this.mouseY = -100;
    this.hoveredHotspot = null;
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
    this.spawnBurst(furn.x, furn.y - 20, "#FCA5A5", "📦");
    sfx.pop();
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
      case "jelly": {
        const res = store.claimDailyJelly();
        this.triggerCritterJump();
        this.player.emote = { icon: "🍮", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(hs.x, hs.y - 10, "#F472B6", "✨");
        if (res.ok) sfx.coin();
        else sfx.pop();
        break;
      }
      case "dig": {
        const res = store.digTidepool();
        this.triggerCritterJump();
        this.player.emote = { icon: "🐚", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(hs.x, hs.y - 10, "#FACC15", "💎");
        if (res.ok) sfx.coin();
        else sfx.pop();
        break;
      }
      case "nap":
        store.napActiveCritter();
        this.player.emote = { icon: "💤", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
        this.spawnBurst(this.player.x, this.player.y - 45, "#A78BFA", "🌙");
        sfx.pet();
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Simulation Update
  // ---------------------------------------------------------------------------

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Sync player identity with store in case critter/hat changed
    const active = getActiveCritterFromStore();
    if (active) {
      this.player.id = active.id;
      this.player.name = active.name;
      this.player.species = active.species;
      this.player.hat = active.equippedHat;
      this.player.badgeColor = active.badgeColor;
    }

    // Update player movement & pending hotspot arrival
    this.updateActor(this.player, dt, PLAYER_SPEED);
    if (this.pendingHotspot && !this.player.isMoving) {
      const hs = this.pendingHotspot;
      this.pendingHotspot = null;
      this.executeHotspot(hs);
    }

    // Update NPCs
    const room = this.getCurrentRoom();
    for (const npc of this.npcs) {
      this.updateNpcAI(npc, room, dt);
      this.updateActor(npc, dt, NPC_SPEED);
    }

    // Update ambient motes
    for (const m of this.motes) {
      m.x += m.vx * dt + Math.sin(this.elapsedTime * 1.4 + m.phase) * 8 * dt;
      m.y += m.vy * dt;
      if (m.x < 10) m.x = CANVAS_W - 10;
      if (m.x > CANVAS_W - 10) m.x = 10;
      if (m.y < 10) m.y = CANVAS_H - 30;
      if (m.y > CANVAS_H - 20) m.y = 14;
    }

    // Plaza fountain droplets
    if (this.roomId === "plaza" && Math.random() < dt * 7) {
      this.particles.push({
        x: 400 + randRange(-26, 26),
        y: 258 + randRange(-8, 6),
        vx: randRange(-22, 22),
        vy: randRange(-65, -35),
        size: randRange(2.2, 4),
        color: "#BAE6FD",
        life: 0.55,
        maxLife: 0.55,
        gravity: 210,
        rotation: 0,
        rotSpeed: 0,
      });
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
      if (r.life <= 0) {
        this.ripples.splice(i, 1);
      }
    }
  }

  private updateActor(actor: Actor, dt: number, speed: number): void {
    const dx = actor.targetX - actor.x;
    const dy = actor.targetY - actor.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 4) {
      actor.isMoving = true;
      const step = Math.min(dist, speed * dt);
      actor.x += (dx / dist) * step;
      actor.y += (dy / dist) * step;

      if (Math.abs(dx) > 2) {
        actor.facing = dx >= 0 ? 1 : -1;
      }

      actor.walkPhase += dt * (actor.isPlayer ? 15.5 : 12.5);
      actor.dustTimer -= dt;
      if (actor.dustTimer <= 0) {
        actor.dustTimer = actor.isPlayer ? 0.16 : 0.34;
        this.particles.push({
          x: actor.x - actor.facing * 10 + randRange(-4, 4),
          y: actor.y - 2,
          vx: -actor.facing * randRange(8, 22),
          vy: randRange(-18, -5),
          size: randRange(3.5, 6.5),
          color: "rgba(255, 250, 235, 0.85)",
          life: 0.38,
          maxLife: 0.38,
          gravity: 10,
          rotation: 0,
          rotSpeed: 0,
        });
      }

      if (actor.isPlayer) {
        actor.stepTimer -= dt;
        if (actor.stepTimer <= 0) {
          actor.stepTimer = 0.27;
          sfx.step();
        }
        this.stepRecordAccum += step;
        if (this.stepRecordAccum >= 48) {
          this.stepRecordAccum = 0;
          store.recordStep();
        }
      }
    } else {
      actor.x = actor.targetX;
      actor.y = actor.targetY;
      actor.isMoving = false;
      // Ease walkPhase toward neutral
      actor.walkPhase *= 0.82;
    }

    // Vertical jump arc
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
      if (actor.speech.timer <= 0) {
        actor.speech = null;
      }
    }

    if (actor.emote) {
      actor.emote.timer -= dt;
      if (actor.emote.timer <= 0) {
        actor.emote = null;
      }
    }
  }

  private updateNpcAI(npc: Actor, room: RoomDef, dt: number): void {
    // Handle pending reaction to player
    if (npc.pendingReply) {
      npc.pendingReply.delay -= dt;
      if (npc.pendingReply.delay <= 0) {
        const reply = npc.pendingReply;
        npc.pendingReply = null;
        npc.facing = this.player.x >= npc.x ? 1 : -1;
        npc.waveTimer = 0.7;
        if (reply.text) {
          npc.speech = {
            text: reply.text,
            timer: SPEECH_DURATION,
            maxTimer: SPEECH_DURATION,
          };
        }
        if (reply.emote) {
          npc.emote = {
            icon: reply.emote,
            timer: EMOTE_DURATION,
            maxTimer: EMOTE_DURATION,
          };
          npc.jumpVel = -180;
        }
      }
    }

    npc.aiTimer -= dt;
    if (npc.aiState === "idle" && npc.aiTimer <= 0) {
      if (Math.random() < 0.75) {
        const { minX, maxX, minY, maxY } = room.walkBounds;
        npc.targetX = randRange(minX + 24, maxX - 24);
        npc.targetY = randRange(minY + 14, maxY - 14);
        npc.aiState = "walk";
        npc.aiTimer = randRange(2.5, 5.5);
      } else {
        // Stay and do a cute idle wave / hop
        npc.waveTimer = 0.6;
        if (Math.random() < 0.35) npc.jumpVel = -165;
        npc.aiTimer = randRange(2.0, 4.5);
      }
    } else if (npc.aiState === "walk" && (!npc.isMoving || npc.aiTimer <= 0)) {
      npc.aiState = "idle";
      npc.aiTimer = randRange(2.6, 6.2);
    }

    // Occasional ambient chatter
    npc.chatCooldown -= dt;
    if (npc.chatCooldown <= 0) {
      npc.chatCooldown = randRange(9.5, 19.0);
      const talkingCount = this.npcs.filter((n) => n.speech !== null).length;
      if (talkingCount < 2 && !npc.speech && NPC_CHATTER.length > 0) {
        npc.speech = {
          text: pickRandom(NPC_CHATTER),
          timer: SPEECH_DURATION,
          maxTimer: SPEECH_DURATION,
        };
        npc.waveTimer = 0.5;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    const room = this.getCurrentRoom();

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // 1. Room background
    this.drawRoomBackground(ctx, room);

    // 2. Room environmental details (water shimmer, glow, etc.)
    this.drawRoomAmbience(ctx, room);

    // 3. Decorate mode blueprint grid (in Den)
    if (this.decorateMode && this.roomId === "den") {
      this.drawDecorateGrid(ctx, room);
    }

    // 4. Floor click ripples
    this.drawRipples(ctx);

    // 5. Floor-layer furniture (rugs) in Den
    const denFurniture = this.roomId === "den" ? store.getState().denFurniture : [];
    for (const furn of denFurniture) {
      if (furn.itemId === "cozy-rug") {
        const pos = this.getFurnitureRenderPos(furn);
        this.drawFurnitureItem(ctx, furn.itemId, pos.x, pos.y, furn.uid === this.draggingFurnitureUid);
      }
    }

    // 6. Interactive hotspot badges (underneath actors slightly for natural depth, tooltips on top)
    this.drawHotspots(ctx, room);

    // 7. Depth-sorted actors & standing furniture
    type RenderItem =
      | { kind: "actor"; y: number; actor: Actor }
      | { kind: "furniture"; y: number; furn: PlacedFurniture; x: number };

    const drawList: RenderItem[] = [];
    drawList.push({ kind: "actor", y: this.player.y, actor: this.player });
    for (const npc of this.npcs) {
      drawList.push({ kind: "actor", y: npc.y, actor: npc });
    }
    for (const furn of denFurniture) {
      if (furn.itemId !== "cozy-rug") {
        const pos = this.getFurnitureRenderPos(furn);
        drawList.push({ kind: "furniture", y: pos.y, furn, x: pos.x });
      }
    }

    drawList.sort((a, b) => a.y - b.y);

    for (const entry of drawList) {
      if (entry.kind === "actor") {
        this.drawActor(ctx, entry.actor);
      } else {
        this.drawFurnitureItem(
          ctx,
          entry.furn.itemId,
          entry.x,
          entry.y,
          entry.furn.uid === this.draggingFurnitureUid
        );
      }
    }

    // 8. Decorate ghost preview
    if (
      this.decorateMode &&
      this.roomId === "den" &&
      this.selectedFurnitureItemId &&
      !this.draggingFurnitureUid &&
      this.mouseX >= 0 &&
      this.mouseY >= 0
    ) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      const gx = clamp(this.mouseX, room.walkBounds.minX, room.walkBounds.maxX);
      const gy = clamp(this.mouseY, room.walkBounds.minY - 25, room.walkBounds.maxY);
      this.drawFurnitureItem(ctx, this.selectedFurnitureItemId, gx, gy, false);
      ctx.restore();
    }

    // 9. Particles & ambient motes
    this.drawAmbientMotes(ctx);
    this.drawParticles(ctx);

    // 10. Speech bubbles & floating emotes (always crisp on top)
    for (const npc of this.npcs) {
      this.drawActorOverlays(ctx, npc);
    }
    this.drawActorOverlays(ctx, this.player);

    // 11. Hovered hotspot tooltip
    if (this.hoveredHotspot && !this.draggingFurnitureUid) {
      this.drawHotspotTooltip(ctx, this.hoveredHotspot);
    }

    // 12. Decorate mode helper banner
    if (this.decorateMode && this.roomId === "den") {
      this.drawDecorateBanner(ctx);
    }
  }

  private getFurnitureRenderPos(furn: PlacedFurniture): { x: number; y: number } {
    if (furn.uid === this.draggingFurnitureUid && this.dragPreviewPos) {
      return this.dragPreviewPos;
    }
    return { x: furn.x, y: furn.y };
  }

  private drawRoomBackground(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    const img = this.getReadyImage(room.bgImage);
    if (img) {
      ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
      return;
    }

    // Graceful stylized fallback gradient while image loads
    const [topColor, bottomColor] = room.fallbackGradient;
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Floor horizon
    const horizonY = room.walkBounds.minY - 24;
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(0, horizonY, CANVAS_W, CANVAS_H - horizonY);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(CANVAS_W, horizonY);
    ctx.stroke();
  }

  private drawRoomAmbience(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    const t = this.elapsedTime;
    ctx.save();

    if (room.id === "plaza") {
      // Sparkling fountain shimmer rings near center plaza
      for (let i = 0; i < 3; i++) {
        const phase = (t * 0.8 + i * 0.33) % 1;
        const rx = 24 + phase * 38;
        const ry = 8 + phase * 12;
        ctx.strokeStyle = `rgba(224, 247, 255, ${(1 - phase) * 0.45})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(400, 272, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (room.id === "cove") {
      // Animated sunlit water shimmer lines along the cove shoreline
      for (let i = 0; i < 5; i++) {
        const sx = 110 + i * 145 + Math.sin(t * 1.4 + i) * 18;
        const sy = 215 + (i % 2) * 18;
        const alpha = 0.25 + Math.sin(t * 2.5 + i * 1.3) * 0.15;
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx - 22, sy);
        ctx.lineTo(sx + 22, sy);
        ctx.stroke();
      }
    } else if (room.id === "arcade") {
      // Subtle pulsing neon floor glow
      const pulse = 0.08 + Math.sin(t * 3.2) * 0.04;
      const neonGrad = ctx.createRadialGradient(400, 340, 20, 400, 340, 320);
      neonGrad.addColorStop(0, `rgba(236, 72, 153, ${pulse})`);
      neonGrad.addColorStop(0.5, `rgba(56, 189, 248, ${pulse * 0.7})`);
      neonGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = neonGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    ctx.restore();
  }

  private drawDecorateGrid(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    const { minX, maxX, minY, maxY } = room.walkBounds;
    ctx.save();
    ctx.fillStyle = "rgba(30, 64, 175, 0.12)";
    ctx.fillRect(minX - 10, minY - 35, maxX - minX + 20, maxY - minY + 45);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    const step = 40;
    for (let x = minX; x <= maxX; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, minY - 35);
      ctx.lineTo(x, maxY + 10);
      ctx.stroke();
    }
    for (let y = minY - 35; y <= maxY + 10; y += step) {
      ctx.beginPath();
      ctx.moveTo(minX - 10, y);
      ctx.lineTo(maxX + 10, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDecorateBanner(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const itemName = this.selectedFurnitureItemId
      ? ITEMS_BY_ID[this.selectedFurnitureItemId]?.name ?? this.selectedFurnitureItemId
      : null;
    const msg = itemName
      ? `Placing: ${itemName} — Click floor to place • Drag to move • Right-click to stow`
      : "Decorate Mode — Pick furniture from sidebar, drag to move, or Right-click to stow";

    ctx.font = "bold 12px 'Trebuchet MS', 'Comic Sans MS', sans-serif";
    const textW = ctx.measureText(msg).width;
    const w = Math.min(CANVAS_W - 24, textW + 28);
    const x = (CANVAS_W - w) / 2;
    const y = 12;

    roundedRectPath(ctx, x, y, w, 28, 14);
    ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#FEF9C3";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(msg, CANVAS_W / 2, y + 14.5);
    ctx.restore();
  }

  private drawRipples(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const r of this.ripples) {
      const progress = 1 - r.life / r.maxLife;
      const radius = 8 + progress * 24;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - progress) * 0.75;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, radius, radius * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHotspots(ctx: CanvasRenderingContext2D, room: RoomDef): void {
    const t = this.elapsedTime;
    ctx.save();

    for (const hs of room.hotspots) {
      const isHovered = this.hoveredHotspot?.id === hs.id;
      const dim = this.decorateMode && hs.action.type !== "decorate";
      const pulse = Math.sin(t * 3.4 + hs.x * 0.02) * 0.5 + 0.5;
      const bob = Math.sin(t * 2.8 + hs.x * 0.03) * 3;
      const badgeR = isHovered ? 24 : 20;

      ctx.globalAlpha = dim ? 0.35 : 1;

      // Soft pulsing outer glow ring
      const haloR = badgeR + 6 + pulse * 8;
      const grad = ctx.createRadialGradient(hs.x, hs.y + bob, badgeR * 0.4, hs.x, hs.y + bob, haloR);
      grad.addColorStop(0, isHovered ? "rgba(250, 204, 21, 0.7)" : "rgba(125, 211, 252, 0.55)");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hs.x, hs.y + bob, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Badge disc
      ctx.beginPath();
      ctx.arc(hs.x, hs.y + bob, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = isHovered ? "#FEF08A" : "rgba(255, 255, 255, 0.92)";
      ctx.fill();
      ctx.lineWidth = isHovered ? 3 : 2.2;
      ctx.strokeStyle = isHovered ? "#CA8A04" : "#0284C7";
      ctx.stroke();

      // Icon
      ctx.font = `${isHovered ? 21 : 18}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hs.icon, hs.x, hs.y + bob + 1);
    }

    ctx.restore();
  }

  private drawHotspotTooltip(ctx: CanvasRenderingContext2D, hs: Hotspot): void {
    ctx.save();
    ctx.font = "bold 13px 'Trebuchet MS', 'Comic Sans MS', sans-serif";
    const text = hs.label;
    const textW = ctx.measureText(text).width;
    const padX = 12;
    const w = textW + padX * 2;
    const h = 26;
    const tx = clamp(hs.x - w / 2, 10, CANVAS_W - w - 10);
    const ty = clamp(hs.y - 54, 10, CANVAS_H - h - 10);

    // Shadow
    roundedRectPath(ctx, tx + 2, ty + 3, w, h, 10);
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fill();

    // Pill
    roundedRectPath(ctx, tx, ty, w, h, 10);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#451A03";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, tx + w / 2, ty + h / 2 + 0.5);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Critter & Hat Rendering
  // ---------------------------------------------------------------------------

  private drawActor(ctx: CanvasRenderingContext2D, actor: Actor): void {
    const t = this.elapsedTime;
    const hopY = actor.isMoving ? Math.abs(Math.sin(actor.walkPhase)) * 8.5 : 0;
    const idleBob = actor.isMoving ? 0 : Math.sin(t * 2.6 + actor.idleSeed) * 1.6;
    const waveTilt = actor.waveTimer > 0 ? Math.sin(t * 22) * 0.12 : 0;
    const walkTilt = actor.isMoving ? Math.sin(actor.walkPhase) * 0.09 : 0;
    const tilt = walkTilt + waveTilt;

    const totalLift = hopY - actor.jumpOffset + idleBob;
    const scaleX = actor.isMoving ? 1 + Math.sin(actor.walkPhase * 2) * 0.045 : 1;
    const scaleY = actor.isMoving ? 1 - Math.sin(actor.walkPhase * 2) * 0.045 : 1;

    // Ground shadow
    ctx.save();
    const shadowScale = clamp(1 - totalLift / 90, 0.55, 1.05);
    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 2, 26 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Critter body + hat in local space
    ctx.save();
    ctx.translate(actor.x, actor.y - totalLift);
    ctx.rotate(tilt);
    ctx.scale(actor.facing * scaleX, scaleY);

    const speciesInfo = SPECIES[actor.species];
    const spriteImg = speciesInfo ? this.getReadyImage(speciesInfo.sprite) : null;

    let drawH = CRITTER_HEIGHT;
    let drawW = CRITTER_HEIGHT;
    if (spriteImg) {
      const aspect = spriteImg.naturalWidth / spriteImg.naturalHeight;
      drawH = CRITTER_HEIGHT;
      drawW = drawH * aspect;
      ctx.drawImage(spriteImg, -drawW / 2, -drawH, drawW, drawH);
    } else {
      // Cute fallback chibi silhouette if sprite is still loading
      const bodyColor = speciesInfo?.accentColor ?? "#7DD3FC";
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -34, 27, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Eyes
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(-8, -40, 3.8, 0, Math.PI * 2);
      ctx.arc(8, -40, 3.8, 0, Math.PI * 2);
      ctx.fill();
      // Rosy cheeks
      ctx.fillStyle = "rgba(251, 113, 133, 0.55)";
      ctx.beginPath();
      ctx.ellipse(-14, -34, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(14, -34, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Procedurally drawn hat!
    if (actor.hat) {
      this.drawHat(ctx, actor.hat, actor.species, drawH);
    }

    ctx.restore();

    // Nameplate pill underneath
    this.drawNameplate(ctx, actor);
  }

  private drawHat(
    ctx: CanvasRenderingContext2D,
    hatId: string,
    species: SpeciesId,
    critterH: number
  ): void {
    const t = this.elapsedTime;
    // Fine-tuned anchor so hats perch nicely on each species' head
    const headTopY =
      species === "mochibun"
        ? -critterH * 0.78
        : species === "sproutling"
          ? -critterH * 0.84
          : species === "zappuff"
            ? -critterH * 0.86
            : -critterH * 0.85;

    ctx.save();

    switch (hatId) {
      case "propeller-cap": {
        const y = headTopY + 4;
        // Cap dome (colorful panels)
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#1E293B";
        ctx.beginPath();
        ctx.arc(0, y, 18, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = "#EF4444";
        ctx.fill();

        // Blue & yellow center wedges
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.arc(0, y, 18, -Math.PI * 0.72, -Math.PI * 0.28);
        ctx.closePath();
        ctx.fillStyle = "#3B82F6";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.arc(0, y, 18, -Math.PI * 0.28, 0);
        ctx.closePath();
        ctx.fillStyle = "#FACC15";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, y, 18, Math.PI, 0);
        ctx.closePath();
        ctx.stroke();

        // Visor brim
        ctx.fillStyle = "#22C55E";
        ctx.beginPath();
        ctx.ellipse(9, y + 1, 14, 4.5, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Stem + Spinning propeller!
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y - 18);
        ctx.lineTo(0, y - 24);
        ctx.stroke();

        const spinW = Math.max(3, Math.abs(Math.cos(t * 18)) * 18);
        ctx.fillStyle = "#FDE047";
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, y - 25, spinW, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#EF4444";
        ctx.beginPath();
        ctx.arc(0, y - 25, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "royal-crown": {
        const y = headTopY + 5;
        ctx.fillStyle = "#FACC15";
        ctx.strokeStyle = "#854D0E";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-17, y);
        ctx.lineTo(-19, y - 18);
        ctx.lineTo(-8, y - 9);
        ctx.lineTo(0, y - 22);
        ctx.lineTo(8, y - 9);
        ctx.lineTo(19, y - 18);
        ctx.lineTo(17, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Red velvet base band
        ctx.fillStyle = "#DC2626";
        ctx.fillRect(-16, y - 5, 32, 5);
        ctx.strokeRect(-16, y - 5, 32, 5);

        // Jewels
        const jewels: Array<[number, number, string]> = [
          [-10, y - 2.5, "#38BDF8"],
          [0, y - 2.5, "#F43F5E"],
          [10, y - 2.5, "#34D399"],
        ];
        for (const [jx, jy, col] of jewels) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(jx, jy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Crown tip pearls
        ctx.fillStyle = "#FEF9C3";
        for (const [px, py] of [
          [-19, y - 19],
          [0, y - 23],
          [19, y - 19],
        ]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "wizard-hat": {
        const y = headTopY + 5;
        // Wide brim
        ctx.fillStyle = "#312E81";
        ctx.strokeStyle = "#1E1B4B";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, y, 27, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Curved pointed cone
        ctx.beginPath();
        ctx.moveTo(-16, y - 1);
        ctx.quadraticCurveTo(-8, y - 28, 7, y - 36);
        ctx.quadraticCurveTo(10, y - 18, 16, y - 1);
        ctx.closePath();
        ctx.fillStyle = "#4338CA";
        ctx.fill();
        ctx.stroke();

        // Gold band
        ctx.strokeStyle = "#FACC15";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-15, y - 3);
        ctx.quadraticCurveTo(0, y + 1, 15, y - 3);
        ctx.stroke();

        // Glowing stars
        ctx.fillStyle = "#FEF08A";
        this.drawTinyStar(ctx, -4, y - 16, 4);
        this.drawTinyStar(ctx, 5, y - 24, 3);
        break;
      }

      case "cool-shades": {
        const eyeY = -critterH * 0.56;
        // Bridge & frame
        ctx.fillStyle = "#0F172A";
        ctx.strokeStyle = "#020617";
        ctx.lineWidth = 2;

        // Left lens
        roundedRectPath(ctx, -18, eyeY - 6, 15, 11, 3);
        ctx.fill();
        ctx.stroke();

        // Right lens
        roundedRectPath(ctx, 3, eyeY - 6, 15, 11, 3);
        ctx.fill();
        ctx.stroke();

        // Bridge
        ctx.beginPath();
        ctx.moveTo(-3, eyeY - 2);
        ctx.lineTo(3, eyeY - 2);
        ctx.stroke();

        // Crisp white lens reflections
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, eyeY - 3);
        ctx.lineTo(-9, eyeY + 2);
        ctx.moveTo(7, eyeY - 3);
        ctx.lineTo(12, eyeY + 2);
        ctx.stroke();
        break;
      }

      case "party-bow": {
        const y = headTopY + 3;
        ctx.translate(10, y);
        ctx.rotate(0.22);
        ctx.fillStyle = "#EC4899";
        ctx.strokeStyle = "#831843";
        ctx.lineWidth = 2;

        // Left & right ribbon loops
        ctx.beginPath();
        ctx.ellipse(-10, 0, 11, 7.5, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(10, 0, 11, 7.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Polka dots
        ctx.fillStyle = "#FCE7F3";
        ctx.beginPath();
        ctx.arc(-11, -1, 2, 0, Math.PI * 2);
        ctx.arc(11, -1, 2, 0, Math.PI * 2);
        ctx.fill();

        // Center knot
        ctx.fillStyle = "#F472B6";
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case "pirate-hat": {
        const y = headTopY + 5;
        ctx.fillStyle = "#1E293B";
        ctx.strokeStyle = "#FACC15";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-24, y);
        ctx.quadraticCurveTo(-18, y - 22, 0, y - 24);
        ctx.quadraticCurveTo(18, y - 22, 24, y);
        ctx.quadraticCurveTo(0, y - 5, -24, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Mini skull emblem
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(0, y - 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(-2.5, y - 13, 1.8, 1.8);
        ctx.fillRect(0.8, y - 13, 1.8, 1.8);
        break;
      }

      default: {
        const item = ITEMS_BY_ID[hatId];
        if (item?.icon) {
          ctx.font = "22px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(item.icon, 0, headTopY - 4);
        }
        break;
      }
    }

    ctx.restore();
  }

  private drawTinyStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  private drawNameplate(ctx: CanvasRenderingContext2D, actor: Actor): void {
    ctx.save();
    ctx.font = actor.isPlayer
      ? "bold 12px 'Trebuchet MS', 'Comic Sans MS', sans-serif"
      : "bold 11px 'Trebuchet MS', sans-serif";
    const textW = ctx.measureText(actor.name).width;
    const w = textW + 16;
    const h = 20;
    const x = actor.x - w / 2;
    const y = actor.y + 8;

    roundedRectPath(ctx, x, y, w, h, 10);
    if (actor.isPlayer) {
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, "#FFF7C2");
      grad.addColorStop(1, "#FACC15");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "#854D0E";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = "#422006";
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(51, 65, 85, 0.45)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = "#1E293B";
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(actor.name, actor.x, y + h / 2 + 0.5);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Speech Bubbles & Floating Emotes
  // ---------------------------------------------------------------------------

  private drawActorOverlays(ctx: CanvasRenderingContext2D, actor: Actor): void {
    if (actor.speech) {
      this.drawSpeechBubble(ctx, actor, actor.speech);
    }
    if (actor.emote) {
      this.drawFloatingEmote(ctx, actor, actor.emote);
    }
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    actor: Actor,
    speech: SpeechBubble
  ): void {
    ctx.save();
    const fade = speech.timer < 0.6 ? clamp(speech.timer / 0.6, 0, 1) : 1;
    const age = speech.maxTimer - speech.timer;
    const popScale = age < 0.14 ? 0.65 + (age / 0.14) * 0.35 : 1;

    ctx.globalAlpha = fade;
    ctx.font = "bold 12.5px 'Trebuchet MS', 'Comic Sans MS', sans-serif";

    // Word-wrap up to 3 lines
    const maxLineW = 164;
    const words = speech.text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxLineW && current) {
        lines.push(current);
        current = word;
        if (lines.length === 2) break;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineH = 16;
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), 34);
    const boxW = textW + 20;
    const boxH = lines.length * lineH + 14;

    const anchorX = actor.x;
    const anchorY = actor.y - CRITTER_HEIGHT - 22;
    const boxX = clamp(anchorX - boxW / 2, 10, CANVAS_W - boxW - 10);
    const boxY = clamp(anchorY - boxH, 10, CANVAS_H - boxH - 20);
    const tailX = clamp(anchorX, boxX + 14, boxX + boxW - 14);

    ctx.translate(tailX, boxY + boxH);
    ctx.scale(popScale, popScale);
    ctx.translate(-tailX, -(boxY + boxH));

    // Drop shadow
    roundedRectPath(ctx, boxX + 2, boxY + 3, boxW, boxH, 12);
    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.fill();

    // Comic white bubble
    roundedRectPath(ctx, boxX, boxY, boxW, boxH, 12);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Pointer tail
    ctx.beginPath();
    ctx.moveTo(tailX - 6, boxY + boxH - 1);
    ctx.lineTo(tailX, boxY + boxH + 9);
    ctx.lineTo(tailX + 6, boxY + boxH - 1);
    ctx.closePath();
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tailX - 6, boxY + boxH);
    ctx.lineTo(tailX, boxY + boxH + 9);
    ctx.lineTo(tailX + 6, boxY + boxH);
    ctx.stroke();

    // Text
    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, idx) => {
      ctx.fillText(line, boxX + boxW / 2, boxY + 14 + idx * lineH);
    });

    ctx.restore();
  }

  private drawFloatingEmote(
    ctx: CanvasRenderingContext2D,
    actor: Actor,
    emote: FloatingEmote
  ): void {
    ctx.save();
    const age = emote.maxTimer - emote.timer;
    const fade = emote.timer < 0.5 ? clamp(emote.timer / 0.5, 0, 1) : 1;
    const floatY = Math.sin(age * 5.5) * 4 - age * 8;
    const x = actor.x + (actor.speech ? 42 : 0);
    const y = actor.y - CRITTER_HEIGHT - 28 + floatY;

    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = "20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(emote.icon, x, y + 1);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Den Furniture Illustrations
  // ---------------------------------------------------------------------------

  private drawFurnitureItem(
    ctx: CanvasRenderingContext2D,
    itemId: string,
    x: number,
    y: number,
    isDragging: boolean
  ): void {
    const t = this.elapsedTime;
    ctx.save();
    ctx.translate(x, y);

    if (isDragging) {
      ctx.translate(0, -6);
      ctx.shadowColor = "rgba(250, 204, 21, 0.7)";
      ctx.shadowBlur = 14;
    }

    switch (itemId) {
      case "cozy-rug": {
        // Woven oval rug with fringe tassels
        ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
        ctx.beginPath();
        ctx.ellipse(0, 3, 62, 24, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fringe tassels
        ctx.strokeStyle = "#FEF3C7";
        ctx.lineWidth = 2;
        for (let i = -3; i <= 3; i++) {
          const fy = i * 5;
          ctx.beginPath();
          ctx.moveTo(-66, fy);
          ctx.lineTo(-56, fy);
          ctx.moveTo(56, fy);
          ctx.lineTo(66, fy);
          ctx.stroke();
        }

        // Concentric warm oval bands
        const rings: Array<[number, number, string]> = [
          [58, 22, "#B91C1C"],
          [48, 17, "#F59E0B"],
          [36, 13, "#FEF3C7"],
          [22, 8, "#0EA5E9"],
        ];
        for (const [rx, ry, col] of rings) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "#7F1D1D";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 58, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case "lava-lamp": {
        // Ambient glow
        const glow = ctx.createRadialGradient(0, -34, 4, 0, -34, 44);
        glow.addColorStop(0, "rgba(244, 114, 182, 0.45)");
        glow.addColorStop(1, "rgba(244, 114, 182, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -34, 44, 0, Math.PI * 2);
        ctx.fill();

        // Shadow
        ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
        ctx.beginPath();
        ctx.ellipse(0, 2, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Metallic base
        ctx.fillStyle = "#64748B";
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-15, 2);
        ctx.lineTo(-9, -14);
        ctx.lineTo(9, -14);
        ctx.lineTo(15, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glass body
        ctx.beginPath();
        ctx.moveTo(-9, -14);
        ctx.lineTo(-14, -36);
        ctx.lineTo(-7, -56);
        ctx.lineTo(7, -56);
        ctx.lineTo(14, -36);
        ctx.lineTo(9, -14);
        ctx.closePath();
        const glassGrad = ctx.createLinearGradient(0, -56, 0, -14);
        glassGrad.addColorStop(0, "#7C3AED");
        glassGrad.addColorStop(1, "#EC4899");
        ctx.fillStyle = glassGrad;
        ctx.fill();

        // Animated lava blobs clipped inside glass
        ctx.save();
        ctx.clip();
        const blobs = [
          { x: -3 + Math.sin(t * 1.1) * 3, y: -24 - ((Math.sin(t * 0.9) + 1) * 12), r: 6.5 },
          { x: 4 + Math.cos(t * 1.3) * 3, y: -46 + ((Math.cos(t * 0.8) + 1) * 11), r: 5.5 },
          { x: 0, y: -35 + Math.sin(t * 1.6) * 8, r: 4.5 },
        ];
        ctx.fillStyle = "#FDE047";
        for (const b of blobs) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Glass outline + highlight
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, -14);
        ctx.lineTo(-14, -36);
        ctx.lineTo(-7, -56);
        ctx.lineTo(7, -56);
        ctx.lineTo(14, -36);
        ctx.lineTo(9, -14);
        ctx.closePath();
        ctx.stroke();

        // Metallic cap
        ctx.fillStyle = "#94A3B8";
        ctx.beginPath();
        ctx.moveTo(-7, -56);
        ctx.lineTo(-4, -66);
        ctx.lineTo(4, -66);
        ctx.lineTo(7, -56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case "potted-palm": {
        ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
        ctx.beginPath();
        ctx.ellipse(0, 3, 22, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Terracotta pot
        ctx.fillStyle = "#C2410C";
        ctx.strokeStyle = "#431407";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, 2);
        ctx.lineTo(-18, -24);
        ctx.lineTo(18, -24);
        ctx.lineTo(14, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pot rim
        roundedRectPath(ctx, -20, -29, 40, 7, 3);
        ctx.fillStyle = "#EA580C";
        ctx.fill();
        ctx.stroke();

        // Trunk
        ctx.strokeStyle = "#78350F";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, -27);
        ctx.quadraticCurveTo(4, -44, 0, -58);
        ctx.stroke();

        // Swaying palm fronds
        const sway = Math.sin(t * 1.8) * 0.08;
        const fronds = [-2.5, -1.7, -0.8, 0.2, 0.9];
        for (const angle of fronds) {
          ctx.save();
          ctx.translate(0, -58);
          ctx.rotate(angle + sway);
          ctx.fillStyle = angle % 2 === 0 ? "#16A34A" : "#22C55E";
          ctx.strokeStyle = "#14532D";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(16, 0, 18, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      }

      case "beanbag": {
        ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
        ctx.beginPath();
        ctx.ellipse(0, 3, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(-10, -26, 6, 0, -16, 36);
        grad.addColorStop(0, "#A78BFA");
        grad.addColorStop(1, "#6D28D9");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "#3B0764";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-32, 0);
        ctx.bezierCurveTo(-36, -24, -18, -40, 0, -38);
        ctx.bezierCurveTo(22, -40, 36, -22, 32, 0);
        ctx.quadraticCurveTo(0, 10, -32, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cozy dimple crease
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-6, -22, 10, 0.2, 1.4);
        ctx.stroke();
        break;
      }

      case "disco-ball": {
        // String from ceiling
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -78);
        ctx.lineTo(0, -54);
        ctx.stroke();

        // Spinning sparkle beams
        const colors = ["#F472B6", "#38BDF8", "#FACC15", "#4ADE80"];
        for (let i = 0; i < 6; i++) {
          const ang = t * 1.6 + (i * Math.PI) / 3;
          const sx = Math.cos(ang) * 34;
          const sy = -36 + Math.sin(ang) * 18;
          ctx.fillStyle = colors[i % colors.length];
          this.drawTinyStar(ctx, sx, sy, 4 + Math.sin(t * 6 + i) * 1.5);
        }

        // Mirrored sphere
        const ballGrad = ctx.createRadialGradient(-6, -42, 3, 0, -36, 20);
        ballGrad.addColorStop(0, "#FFFFFF");
        ballGrad.addColorStop(0.5, "#CBD5E1");
        ballGrad.addColorStop(1, "#475569");
        ctx.fillStyle = ballGrad;
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -36, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Facet lines
        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 1;
        for (let row = -10; row <= 10; row += 7) {
          ctx.beginPath();
          ctx.moveTo(-17, -36 + row);
          ctx.lineTo(17, -36 + row);
          ctx.stroke();
        }
        break;
      }

      case "mini-arcade": {
        ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
        ctx.beginPath();
        ctx.ellipse(0, 3, 28, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cabinet body
        roundedRectPath(ctx, -24, -70, 48, 72, 6);
        ctx.fillStyle = "#1D4ED8";
        ctx.fill();
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Marquee
        roundedRectPath(ctx, -20, -66, 40, 12, 3);
        ctx.fillStyle = "#FACC15";
        ctx.fill();
        ctx.stroke();

        // CRT Screen with animated pixel blip
        roundedRectPath(ctx, -18, -50, 36, 24, 3);
        ctx.fillStyle = "#0F172A";
        ctx.fill();
        ctx.stroke();

        const px = Math.sin(t * 3.5) * 10;
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(px - 3, -42, 6, 6);
        ctx.fillStyle = "#F43F5E";
        ctx.fillRect(-px - 2, -35, 5, 4);

        // Control deck
        ctx.fillStyle = "#EF4444";
        ctx.beginPath();
        ctx.arc(-8, -20, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#22C55E";
        ctx.beginPath();
        ctx.arc(4, -20, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FACC15";
        ctx.beginPath();
        ctx.arc(11, -20, 2.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case "plush-bed": {
        ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
        ctx.beginPath();
        ctx.ellipse(0, 5, 48, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wooden frame
        roundedRectPath(ctx, -44, -22, 88, 26, 10);
        ctx.fillStyle = "#B45309";
        ctx.fill();
        ctx.strokeStyle = "#451A03";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Cozy quilted mattress
        roundedRectPath(ctx, -38, -28, 76, 24, 10);
        ctx.fillStyle = "#F472B6";
        ctx.fill();
        ctx.strokeStyle = "#831843";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Fluffy pillow
        ctx.fillStyle = "#FFFBEB";
        ctx.strokeStyle = "#94A3B8";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(-20, -24, 15, 9, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Little stars on blanket
        ctx.fillStyle = "#FEF08A";
        this.drawTinyStar(ctx, 8, -16, 4);
        this.drawTinyStar(ctx, 22, -14, 3.5);
        break;
      }

      case "fishbowl": {
        ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
        ctx.beginPath();
        ctx.ellipse(0, 3, 22, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wooden stand
        roundedRectPath(ctx, -18, -10, 36, 12, 4);
        ctx.fillStyle = "#92400E";
        ctx.fill();
        ctx.strokeStyle = "#451A03";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Glass bowl
        ctx.beginPath();
        ctx.arc(0, -30, 22, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
        ctx.fill();

        // Water inside bowl
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "rgba(56, 189, 248, 0.52)";
        ctx.fillRect(-24, -34, 48, 30);

        // Seaweed
        ctx.strokeStyle = "#16A34A";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-8, -8);
        ctx.quadraticCurveTo(-11 + Math.sin(t * 2) * 2, -18, -7, -26);
        ctx.stroke();

        // Tiny swimming goldfish!
        const fishX = Math.sin(t * 1.4) * 10;
        const fishDir = Math.cos(t * 1.4) >= 0 ? 1 : -1;
        const fishY = -24 + Math.sin(t * 3) * 2.5;
        ctx.save();
        ctx.translate(fishX, fishY);
        ctx.scale(fishDir, 1);
        ctx.fillStyle = "#FB923C";
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.5, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(-9, -3.5);
        ctx.lineTo(-9, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.restore();

        // Bowl outline & shine
        ctx.strokeStyle = "#0284C7";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -30, 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-8, -36, 9, Math.PI * 1.1, Math.PI * 1.5);
        ctx.stroke();
        break;
      }

      default: {
        const item = ITEMS_BY_ID[itemId];
        ctx.fillStyle = "rgba(15, 23, 42, 0.2)";
        ctx.beginPath();
        ctx.ellipse(0, 2, 22, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        roundedRectPath(ctx, -20, -40, 40, 40, 8);
        ctx.fillStyle = item?.color ?? "#FDE68A";
        ctx.fill();
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = "22px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item?.icon ?? "🪑", 0, -20);
        break;
      }
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Particles & Ambient Motes
  // ---------------------------------------------------------------------------

  private drawAmbientMotes(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const m of this.motes) {
      const alpha = 0.25 + (Math.sin(this.elapsedTime * 2.2 + m.phase) * 0.5 + 0.5) * 0.45;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.icon) {
        ctx.font = "16px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.icon, 0, 0);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
