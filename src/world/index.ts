import type {
  Hotspot,
  MinigameId,
  PlacedFurniture,
  RoomDef,
  RoomId,
  ShopId,
  WeatherKind,
} from "../types";
import { ROOMS, SPECIES } from "../data";
import { store } from "../store";
import { sfx } from "../audio";
import { preloadSpeciesImages } from "../renderer";
import {
  drawFurnitureItem,
  findFurnitureAt,
  isFloorRug,
  preloadFurnitureImages,
  renderDecorateBanner,
  renderFurnitureGhost,
} from "./furniture";
import {
  type AtmosphereState,
  CANVAS_H,
  CANVAS_W,
  PHOTO_POLAROID_CENTER_X,
  PHOTO_POLAROID_CENTER_Y,
  POLAROID_CENTER_X,
  POLAROID_CENTER_Y,
  initWeatherAndMotes,
  isOutdoorRoom,
  isPointInPhotoPolaroid,
  isPointInPolaroid,
  renderAmbientMotes,
  renderBackgroundWeatherWash,
  renderFilmVignette,
  renderHotspots,
  renderIndoorWindowTint,
  renderPinnedPhotoPolaroid,
  renderPinnedPolaroid,
  renderPuddleRipples,
  renderWeatherOverlay,
  updateWeatherAndMotes,
} from "./atmosphere";
import { buildPresenceContext, matchesAvailability, presenceKey } from "./localPresence";
import { getDayPhase } from "./dayPhase";
import { renderArcadeStage } from "./stageProps";
import { renderBuskerCase } from "./streetProps";
import {
  type Actor,
  type Particle,
  EMOTE_DURATION,
  LOCAL_REACT_EMOTES,
  SPEECH_DURATION,
  SQUAD_EMOTES,
  createPlayerActor,
  findActorAt,
  isActorLowNeed,
  populateRoomActors,
  renderActor,
  renderActorOverlays,
  syncDenSquadActors,
  syncPlayerFromStore,
  updateActors,
} from "./actors";
import {
  executeHotspot as runHotspot,
  interactWithActor as runActorInteraction,
  interactWithFurniture as runFurnitureInteraction,
  type InteractionContext,
} from "./interactions";

export interface WorldCallbacks {
  onOpenShop: (shopId: ShopId) => void;
  onOpenMinigame: (game: MinigameId) => void;
  onToggleDecorate: () => void;
  onOpenSketchpad: () => void;
  onRoomChanged: (room: RoomId) => void;
  onRoomTransition?: () => void;
  onOpenPhotos?: () => void;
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

export class WorldEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: WorldCallbacks;

  private roomId: RoomId = "plaza";
  private cameraX = 0;
  private player: Actor;
  private actors: Actor[] = []; // Local townsperson (public rooms) OR adopted squad (den)
  private particles: Particle[] = [];
  private ripples: ClickRipple[] = [];
  private atmosphere: AtmosphereState;

  private imageCache = new Map<string, HTMLImageElement>();
  private sketchImageCache = new Map<string, HTMLImageElement>();
  private photoImageCache = new Map<string, HTMLImageElement>();
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private running = false;

  private mouseX = -100;
  private mouseY = -100;
  private hoveredHotspot: Hotspot | null = null;
  private hoveredActor: Actor | null = null;
  private hoveredPolaroid = false;
  private hoveredPhotoPolaroid = false;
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
  private presenceTimer = 0;
  private currentPresenceKey = "";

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

    this.player = createPlayerActor(room);
    this.cameraX = clamp(
      this.player.x - CANVAS_W / 2,
      0,
      Math.max(0, room.worldWidth - CANVAS_W)
    );

    preloadSpeciesImages();
    preloadFurnitureImages();
    this.preloadAssets();
    const presence = buildPresenceContext(new Date(), state.weather.kind);
    this.currentPresenceKey = presenceKey(presence);
    this.actors = populateRoomActors(
      this.roomId,
      this.localDialogueIndices,
      presence
    );
    this.atmosphere = initWeatherAndMotes(this.roomId);
    this.syncAmbience();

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

  /** Capture the current stage frame for Photo mode. */
  public snapshotDataUrl(): string | null {
    try {
      // JPEG keeps the localStorage photo album well under quota.
      return this.canvas.toDataURL("image/jpeg", 0.82);
    } catch {
      return null;
    }
  }

  public setRoom(roomId: RoomId): void {
    if (!ROOMS[roomId]) return;
    const changed = this.roomId !== roomId;
    if (changed) {
      this.callbacks.onRoomTransition?.();
      sfx.roomTransition();
    }
    this.roomId = roomId;
    const room = this.getCurrentRoom();

    this.player.x = room.spawn.x;
    this.player.y = room.spawn.y;
    this.player.targetX = room.spawn.x;
    this.player.targetY = room.spawn.y;
    this.player.isMoving = false;
    this.cameraX = clamp(
      this.player.x - CANVAS_W / 2,
      0,
      Math.max(0, room.worldWidth - CANVAS_W)
    );
    this.pendingHotspot = null;
    this.pendingTalkActor = null;
    this.hoveredHotspot = null;
    this.hoveredActor = null;
    this.hoveredPolaroid = false;
    this.hoveredPhotoPolaroid = false;
    this.draggingFurnitureUid = null;
    this.dragPreviewPos = null;

    if (roomId !== "den" && this.decorateMode) {
      this.decorateMode = false;
      this.selectedFurnitureItemId = null;
    }

    this.particles = [];
    this.ripples = [];
    const presence = buildPresenceContext(
      new Date(),
      store.getState().weather.kind
    );
    this.currentPresenceKey = presenceKey(presence);
    this.actors = populateRoomActors(
      roomId,
      this.localDialogueIndices,
      presence
    );
    this.atmosphere = initWeatherAndMotes(roomId);

    this.spawnBurst(this.player.x, this.player.y - 34, "#f4eedf", "✦");
    store.setRoom(roomId);
    this.syncAmbience();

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
      const low = isActorLowNeed(this.player);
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
  // Assets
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

  // ---------------------------------------------------------------------------
  // Input & Hit-Testing
  // ---------------------------------------------------------------------------

  private getCanvasPoint(e: MouseEvent | PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / (rect.width || CANVAS_W);
    const scaleY = CANVAS_H / (rect.height || CANVAS_H);
    return {
      x: (e.clientX - rect.left) * scaleX + Math.round(this.cameraX),
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  private findHotspotAt(x: number, y: number): Hotspot | null {
    const room = this.getCurrentRoom();
    const presence = buildPresenceContext(
      new Date(),
      store.getState().weather.kind
    );
    for (let i = room.hotspots.length - 1; i >= 0; i--) {
      const hs = room.hotspots[i];
      if (!matchesAvailability(hs.when, presence, hs.id)) continue;
      const dist = Math.hypot(x - hs.x, y - hs.y);
      if (dist <= Math.max(hs.radius, 22) + 6) {
        return hs;
      }
    }
    return null;
  }

  private handlePointerMove(e: PointerEvent): void {
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    if (this.decorateMode && this.roomId === "den") {
      this.hoveredActor = null;
      this.hoveredPolaroid = false;
      this.hoveredPhotoPolaroid = false;
      if (this.draggingFurnitureUid) {
        const room = this.getCurrentRoom();
        const nx = clamp(pt.x - this.dragOffsetX, room.walkBounds.minX, room.walkBounds.maxX);
        const ny = clamp(pt.y - this.dragOffsetY, room.walkBounds.minY - 65, room.walkBounds.maxY);
        this.dragPreviewPos = { x: nx, y: ny };
        this.canvas.style.cursor = "grabbing";
        return;
      }
      const hitFurn = findFurnitureAt(pt.x, pt.y);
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

    this.hoveredPolaroid = isPointInPolaroid(this.roomId, pt.x, pt.y);
    this.hoveredPhotoPolaroid = isPointInPhotoPolaroid(
      this.roomId,
      pt.x,
      pt.y
    );
    this.hoveredActor =
      this.hoveredPolaroid || this.hoveredPhotoPolaroid
        ? null
        : findActorAt(this.actors, pt.x, pt.y);
    this.hoveredHotspot =
      this.hoveredPolaroid || this.hoveredPhotoPolaroid || this.hoveredActor
        ? null
        : this.findHotspotAt(pt.x, pt.y);

    this.canvas.style.cursor =
      this.hoveredPolaroid ||
      this.hoveredPhotoPolaroid ||
      this.hoveredActor ||
      this.hoveredHotspot
        ? "pointer"
        : "default";
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const pt = this.getCanvasPoint(e);
    this.mouseX = pt.x;
    this.mouseY = pt.y;

    const room = this.getCurrentRoom();

    // Decorate mode in Attic Studio
    if (this.decorateMode && this.roomId === "den") {
      const hitFurn = findFurnitureAt(pt.x, pt.y);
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
    if (isPointInPolaroid(this.roomId, pt.x, pt.y)) {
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

    // 1b. Pinned world-photo polaroid beside the sketch
    if (isPointInPhotoPolaroid(this.roomId, pt.x, pt.y)) {
      sfx.click();
      this.ripples.push({
        x: PHOTO_POLAROID_CENTER_X,
        y: PHOTO_POLAROID_CENTER_Y,
        life: 0.4,
        maxLife: 0.4,
        color: "#3c8c99",
      });
      this.callbacks.onOpenPhotos?.();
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
    const clickedActor = findActorAt(this.actors, pt.x, pt.y);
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
      const hitFurn = findFurnitureAt(pt.x, pt.y);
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

  private createInteractionContext(): InteractionContext {
    return {
      player: this.player,
      room: this.getCurrentRoom(),
      localDialogueIndices: this.localDialogueIndices,
      callbacks: this.callbacks,
      addRipple: (x, y, color, duration = 0.45) => {
        this.ripples.push({ x, y, life: duration, maxLife: duration, color });
      },
      spawnBurst: (x, y, color, icon) => this.spawnBurst(x, y, color, icon),
      say: (text) => this.say(text),
      triggerCritterJump: () => this.triggerCritterJump(),
      setRoom: (roomId) => this.setRoom(roomId),
    };
  }

  private interactWithFurniture(furn: PlacedFurniture): void {
    runFurnitureInteraction(this.createInteractionContext(), furn);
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
    this.hoveredPhotoPolaroid = false;
  }

  private handleContextMenu(e: MouseEvent): void {
    if (!this.decorateMode || this.roomId !== "den") return;
    e.preventDefault();
    const pt = this.getCanvasPoint(e);
    const hitFurn = findFurnitureAt(pt.x, pt.y);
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
    runActorInteraction(this.createInteractionContext(), target);
  }

  private executeHotspot(hs: Hotspot): void {
    runHotspot(this.createInteractionContext(), hs);
  }

  // ---------------------------------------------------------------------------
  // Simulation Update
  // ---------------------------------------------------------------------------

  private syncAmbience(): void {
    sfx.setAmbience(
      this.roomId,
      store.getState().weather.kind,
      getDayPhase()
    );
  }

  private refreshLocalPresence(): void {
    const presence = buildPresenceContext(
      new Date(),
      store.getState().weather.kind
    );
    const key = presenceKey(presence);
    if (key === this.currentPresenceKey) return;
    this.currentPresenceKey = key;
    this.syncAmbience();
    if (this.roomId === "den") return;

    this.actors = populateRoomActors(
      this.roomId,
      this.localDialogueIndices,
      presence
    );
    this.pendingTalkActor = null;
    this.hoveredActor = null;
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    this.presenceTimer += dt;
    if (this.presenceTimer >= 2) {
      this.presenceTimer = 0;
      this.refreshLocalPresence();
    }

    // Sync active critter state (paintBrush, 3 wearables, needs) from store
    syncPlayerFromStore(this.player);

    // Keep Den squad synced if critters were adopted or switched
    if (this.roomId === "den") {
      this.actors = syncDenSquadActors(this.roomId, this.actors);
    }

    const room = this.getCurrentRoom();
    this.stepRecordAccum = updateActors(
      this.player,
      this.actors,
      room,
      dt,
      this.particles,
      this.stepRecordAccum
    );

    // Smooth panoramic camera follow
    const maxCam = Math.max(0, room.worldWidth - CANVAS_W);
    const targetCam = clamp(this.player.x - CANVAS_W / 2, 0, maxCam);
    this.cameraX += (targetCam - this.cameraX) * Math.min(1, dt * 6.5);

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

    // Update dynamic 5-mode weather & ambient motes
    const weatherKind: WeatherKind = store.getState().weather.kind;
    updateWeatherAndMotes(this.atmosphere, this.getCurrentRoom(), weatherKind, dt, this.elapsedTime);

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

  // ---------------------------------------------------------------------------
  // Rendering Pipeline
  // ---------------------------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    const room = this.getCurrentRoom();
    const weatherKind: WeatherKind = store.getState().weather.kind;
    const isOutdoor = isOutdoorRoom(room.id);
    const camX = Math.round(this.cameraX);
    const maxCam = Math.max(0, room.worldWidth - CANVAS_W);

    // === WORLD-SPACE LAYERS ===
    ctx.save();
    ctx.translate(-camX, 0);

    // 1. Background illustration (or moody fallback gradient) + weather lighting wash
    this.renderBackground(ctx, room, weatherKind);

    // 2. Attic Studio pinned Zine Sketch Polaroid on wall
    if (this.roomId === "den") {
      renderPinnedPolaroid(ctx, this.hoveredPolaroid, this.sketchImageCache);
      renderPinnedPhotoPolaroid(
        ctx,
        this.hoveredPhotoPolaroid,
        this.photoImageCache
      );
    }

    // 2b. Location set dressing: TRIC stage and Record Row busker case
    if (this.roomId === "arcade") {
      renderArcadeStage(ctx, this.elapsedTime);
    }
    if (
      this.roomId === "plaza" &&
      this.actors.some((actor) => actor.localDef?.id === "rue-plaza")
    ) {
      renderBuskerCase(ctx, 700, 430, this.elapsedTime);
    }

    // 3. Floor rugs (persian-rug / cozy-rug) & puddle ripples
    if (this.roomId === "den") {
      this.renderDenFloorRugs(ctx);
    }
    if (isOutdoor && this.atmosphere.puddleRipples.length > 0) {
      renderPuddleRipples(ctx, this.atmosphere, weatherKind === "storm");
    }

    // 4. Click destination ripples
    this.renderClickRipples(ctx);

    // 5. Hand-inked room hotspot markers
    renderHotspots(ctx, room, this.hoveredHotspot, this.elapsedTime);

    // 6. Depth-sorted entities (furniture + player + local/squad actors)
    type Drawable = { y: number; draw: () => void };
    const drawables: Drawable[] = [];
    const hoveredActorId = this.hoveredActor?.id ?? null;

    if (this.roomId === "den") {
      const furnList = store.getState().denFurniture;
      for (const furn of furnList) {
        if (isFloorRug(furn.itemId)) continue;
        const isDragging = this.draggingFurnitureUid === furn.uid;
        const drawX = isDragging && this.dragPreviewPos ? this.dragPreviewPos.x : furn.x;
        const drawY = isDragging && this.dragPreviewPos ? this.dragPreviewPos.y : furn.y;
        drawables.push({
          y: drawY,
          draw: () =>
            drawFurnitureItem(
              ctx,
              furn.itemId,
              drawX,
              drawY,
              isDragging,
              this.decorateMode,
              this.elapsedTime
            ),
        });
      }
    }

    drawables.push({
      y: this.player.y,
      draw: () => renderActor(ctx, this.player, room, hoveredActorId, this.elapsedTime),
    });

    for (const actor of this.actors) {
      drawables.push({
        y: actor.y,
        draw: () => renderActor(ctx, actor, room, hoveredActorId, this.elapsedTime),
      });
    }

    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) {
      item.draw();
    }

    // 7. Decorate mode placement preview (world-space)
    if (this.decorateMode && this.roomId === "den") {
      renderFurnitureGhost(
        ctx,
        room,
        this.selectedFurnitureItemId,
        this.draggingFurnitureUid,
        this.mouseX,
        this.mouseY,
        this.elapsedTime
      );
    }

    // 8. Particles
    this.renderParticles(ctx);

    // 9. Speech / thought bubbles & floating emotes (clamped to visible viewport)
    for (const actor of this.actors) {
      renderActorOverlays(ctx, actor, camX, CANVAS_W, room);
    }
    renderActorOverlays(ctx, this.player, camX, CANVAS_W, room);

    ctx.restore();

    // === SCREEN-SPACE OVERLAYS ===
    // 10. Atmospheric weather (outdoor 5-mode weather + ambient bokeh/motes + indoor window-mood tint)
    if (isOutdoor) {
      renderWeatherOverlay(ctx, this.atmosphere, weatherKind, this.elapsedTime);
    } else {
      renderIndoorWindowTint(ctx, weatherKind);
    }
    renderAmbientMotes(ctx, this.atmosphere, this.elapsedTime);

    // 11. Analog film vignette
    renderFilmVignette(ctx, weatherKind);

    // 12. Studio decorate banner (centered on screen regardless of cameraX)
    if (this.decorateMode && this.roomId === "den") {
      renderDecorateBanner(ctx, CANVAS_W);
    }

    // 13. Subtle panoramic edge scroll indicators
    this.renderEdgeScrollIndicators(ctx, maxCam);
  }

  private renderEdgeScrollIndicators(ctx: CanvasRenderingContext2D, maxCam: number): void {
    if (maxCam <= 0) return;
    const showLeft = this.cameraX > 12;
    const showRight = this.cameraX < maxCam - 12;
    if (!showLeft && !showRight) return;

    const pulse = 0.54 + 0.22 * Math.sin(this.elapsedTime * 2.6);
    const drawChevron = (x: number, glyph: string) => {
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "rgba(24, 21, 29, 0.72)";
      ctx.strokeStyle = "rgba(244, 238, 223, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, CANVAS_H / 2, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f4eedf";
      ctx.font = "700 18px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(glyph, x, CANVAS_H / 2 - 1);
      ctx.restore();
    };

    if (showLeft) drawChevron(20, "‹");
    if (showRight) drawChevron(CANVAS_W - 20, "›");
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    room: RoomDef,
    weatherKind: WeatherKind
  ): void {
    const bg = this.getReadyImage(room.bgImage);
    if (bg) {
      ctx.save();
      if (weatherKind === "sunny") {
        ctx.filter = isOutdoorRoom(room.id)
          ? "brightness(1.26) saturate(1.1) sepia(0.05)"
          : "brightness(1.12) saturate(1.05)";
      }
      ctx.drawImage(bg, 0, 0, room.worldWidth, CANVAS_H);
      ctx.restore();
      renderBackgroundWeatherWash(ctx, room, weatherKind);
      return;
    }

    // Moody twilight fallback gradient if image is still loading
    const [topCol, botCol] = room.fallbackGradient;
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.55, botCol);
    grad.addColorStop(1, "#18151d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, room.worldWidth, CANVAS_H);

    // Subtle floor horizon band
    ctx.fillStyle = "rgba(24, 21, 29, 0.28)";
    ctx.fillRect(
      0,
      room.walkBounds.minY - 12,
      room.worldWidth,
      CANVAS_H - room.walkBounds.minY + 12
    );

    renderBackgroundWeatherWash(ctx, room, weatherKind);
  }

  private renderDenFloorRugs(ctx: CanvasRenderingContext2D): void {
    const furnList = store.getState().denFurniture;
    for (const furn of furnList) {
      if (!isFloorRug(furn.itemId)) continue;
      const isDragging = this.draggingFurnitureUid === furn.uid;
      const drawX = isDragging && this.dragPreviewPos ? this.dragPreviewPos.x : furn.x;
      const drawY = isDragging && this.dragPreviewPos ? this.dragPreviewPos.y : furn.y;
      drawFurnitureItem(
        ctx,
        furn.itemId,
        drawX,
        drawY,
        isDragging,
        this.decorateMode,
        this.elapsedTime
      );
    }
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
}
