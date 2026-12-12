import type {
  Critter,
  GameState,
  MinigameId,
  SpeciesId,
  SpeciesInfo,
} from "./types";
import { SPECIES } from "./data";
import { store } from "./store";
import { sfx } from "./audio";

export interface MinigameResult {
  game: MinigameId;
  score: number;
  gpEarned: number;
  isNewHigh: boolean;
}

const LOGICAL_WIDTH = 640;
const LOGICAL_HEIGHT = 420;
const GAME_DURATION = 35;
const OUTLINE = "#22192E";
const FONT_STACK =
  '"Fredoka", "Trebuchet MS", "Comic Sans MS", system-ui, sans-serif';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: "circle" | "star" | "ring" | "confetti";
  rotation: number;
  vRot: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface BerryItem {
  id: number;
  kind: "starberry" | "fizzberry" | "starfruit" | "boot" | "anvil";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  wobblePhase: number;
}

interface BubbleItem {
  id: number;
  kind: "normal" | "rainbow" | "clock" | "urchin";
  baseX: number;
  x: number;
  y: number;
  vy: number;
  radius: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
  age: number;
  hue: number;
}

interface GalleryTarget {
  id: number;
  kind: "bullseye" | "crab" | "duck";
  lane: 0 | 1 | 2;
  x: number;
  y: number;
  vx: number;
  radius: number;
  popProgress: number; // 0..1
  state: "rising" | "active" | "lowering" | "hit";
  timer: number;
  maxActiveTime: number;
  hitTimer: number;
  bobPhase: number;
}

interface SnowballShot {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number;
  duration: number;
  arcHeight: number;
}

interface SplatDecal {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  seed: number;
}

interface StoreAccess {
  getState?: () => GameState;
  state?: GameState;
  getActiveCritter?: () => Critter | null;
}

interface OptionalSfx {
  pop?: (pitch?: number) => void;
  coin?: () => void;
  happy?: () => void;
  fanfare?: () => void;
  click?: () => void;
  whoosh?: () => void;
  sparkle?: () => void;
}

function readGameState(): GameState | null {
  const s = store as unknown as StoreAccess;
  if (typeof s.getState === "function") {
    return s.getState();
  }
  if (s.state) {
    return s.state;
  }
  return null;
}

function getActiveCritter(): Critter | null {
  const s = store as unknown as StoreAccess;
  if (typeof s.getActiveCritter === "function") {
    return s.getActiveCritter();
  }
  const state = readGameState();
  if (!state || !state.activeCritterId) return state?.critters[0] ?? null;
  return (
    state.critters.find((c) => c.id === state.activeCritterId) ??
    state.critters[0] ??
    null
  );
}

function lookupSpecies(speciesId: SpeciesId): SpeciesInfo | undefined {
  const raw: unknown = SPECIES;
  if (Array.isArray(raw)) {
    return (raw as SpeciesInfo[]).find((sp) => sp.id === speciesId);
  }
  if (raw && typeof raw === "object") {
    return (raw as Record<string, SpeciesInfo>)[speciesId];
  }
  return undefined;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function comboMultiplier(combo: number): number {
  if (combo >= 12) return 4;
  if (combo >= 7) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export class MinigameHost {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onFinish: (result: MinigameResult) => void;

  private activeGame: MinigameId | null = null;
  private running = false;
  private finished = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  // Shared game state
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private displayedScore = 0;
  private scoreBounce = 0;
  private combo = 0;
  private comboTimer = 0;
  private lives = 3;
  private maxLives = 3;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private bannerTimer = 0.9;
  private finalResult: MinigameResult | null = null;
  private gameOverTime = 0;
  private nextEntityId = 1;

  // Shared FX
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];

  // Input state
  private pointerX = LOGICAL_WIDTH / 2;
  private pointerY = LOGICAL_HEIGHT / 2;
  private keysPressed = new Set<string>();
  private usingKeyboard = false;

  // Critter sprite cache
  private critterImg: HTMLImageElement | null = null;
  private critterImgLoaded = false;
  private critterColor = "#FF8A5B";
  private critterName = "Critter";

  // Web Audio context for pitch-scaled combo pops
  private toneCtx: AudioContext | null = null;

  // Berry Catch state
  private playerX = LOGICAL_WIDTH / 2;
  private playerVx = 0;
  private basketSquash = 0;
  private playerHurtTimer = 0;
  private berries: BerryItem[] = [];
  private berrySpawnTimer = 0;
  private cloudOffset = 0;

  // Bubble Pop state
  private bubbles: BubbleItem[] = [];
  private bubbleSpawnTimer = 0;

  // Snowball Splat state
  private targets: GalleryTarget[] = [];
  private targetSpawnTimer = 0;
  private snowballs: SnowballShot[] = [];
  private splats: SplatDecal[] = [];
  private throwCooldown = 0;

  // Bound event listeners for clean teardown
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onFinish: (result: MinigameResult) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("MinigameHost: Could not acquire 2D rendering context.");
    }
    this.ctx = context;
    this.onFinish = onFinish;

    this.handlePointerMoveBound = (e) => this.onPointerMove(e);
    this.handlePointerDownBound = (e) => this.onPointerDown(e);
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);

    this.configureCanvas();
  }

  private configureCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = LOGICAL_WIDTH * dpr;
    this.canvas.height = LOGICAL_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(game: MinigameId): void {
    this.stop();
    this.configureCanvas();

    this.activeGame = game;
    this.running = true;
    this.finished = false;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.displayedScore = 0;
    this.scoreBounce = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.lives = 3;
    this.maxLives = 3;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
    this.bannerTimer = 0.95;
    this.finalResult = null;
    this.gameOverTime = 0;
    this.particles = [];
    this.popups = [];
    this.keysPressed.clear();
    this.usingKeyboard = false;

    this.pointerX = LOGICAL_WIDTH / 2;
    this.pointerY = LOGICAL_HEIGHT / 2;

    // Reset game-specific states
    this.playerX = LOGICAL_WIDTH / 2;
    this.playerVx = 0;
    this.basketSquash = 0;
    this.playerHurtTimer = 0;
    this.berries = [];
    this.berrySpawnTimer = 0.3;
    this.cloudOffset = 0;

    this.bubbles = [];
    this.bubbleSpawnTimer = 0.15;

    this.targets = [];
    this.targetSpawnTimer = 0.25;
    this.snowballs = [];
    this.splats = [];
    this.throwCooldown = 0;

    this.loadActiveCritterSprite();

    // Seed initial entities so the screen is immediately lively
    if (game === "bubble-pop") {
      for (let i = 0; i < 6; i++) {
        this.spawnBubble(randRange(LOGICAL_HEIGHT * 0.55, LOGICAL_HEIGHT + 10));
      }
    } else if (game === "snowball-splat") {
      this.spawnGalleryTarget(0);
      this.spawnGalleryTarget(2);
    }

    this.canvas.style.cursor =
      game === "snowball-splat" || game === "bubble-pop"
        ? "crosshair"
        : "pointer";

    this.attachEvents();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachEvents();
    this.keysPressed.clear();
    this.canvas.style.cursor = "default";
  }

  private attachEvents(): void {
    this.canvas.addEventListener("pointermove", this.handlePointerMoveBound);
    this.canvas.addEventListener("pointerdown", this.handlePointerDownBound);
    window.addEventListener("keydown", this.handleKeyDownBound);
    window.addEventListener("keyup", this.handleKeyUpBound);
  }

  private detachEvents(): void {
    this.canvas.removeEventListener("pointermove", this.handlePointerMoveBound);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDownBound);
    window.removeEventListener("keydown", this.handleKeyDownBound);
    window.removeEventListener("keyup", this.handleKeyUpBound);
  }

  private loadActiveCritterSprite(): void {
    this.critterImg = null;
    this.critterImgLoaded = false;
    this.critterColor = "#FF8A5B";
    this.critterName = "Critter";

    const critter = getActiveCritter();
    if (!critter) return;

    this.critterName = critter.name;
    this.critterColor = critter.badgeColor || "#FF8A5B";

    const info = lookupSpecies(critter.species);
    if (info) {
      this.critterColor = info.accentColor || this.critterColor;
      if (info.sprite) {
        const img = new Image();
        img.onload = () => {
          this.critterImg = img;
          this.critterImgLoaded = true;
        };
        img.onerror = () => {
          this.critterImgLoaded = false;
        };
        img.src = info.sprite;
      }
    }
  }

  private canvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2 };
    }
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  private onPointerMove(e: PointerEvent): void {
    const pt = this.canvasCoords(e);
    this.pointerX = clamp(pt.x, 0, LOGICAL_WIDTH);
    this.pointerY = clamp(pt.y, 0, LOGICAL_HEIGHT);
    this.usingKeyboard = false;
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.running || this.finished || !this.activeGame) return;
    const pt = this.canvasCoords(e);
    this.pointerX = clamp(pt.x, 0, LOGICAL_WIDTH);
    this.pointerY = clamp(pt.y, 0, LOGICAL_HEIGHT);
    this.usingKeyboard = false;

    if (this.activeGame === "bubble-pop") {
      this.handleBubbleClick(this.pointerX, this.pointerY);
    } else if (this.activeGame === "snowball-splat") {
      this.launchSnowball(this.pointerX, this.pointerY);
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.running || this.finished) return;
    const key = e.key.toLowerCase();
    if (
      key === "arrowleft" ||
      key === "arrowright" ||
      key === "arrowup" ||
      key === "arrowdown" ||
      key === " "
    ) {
      e.preventDefault();
    }
    this.keysPressed.add(key);

    if (
      key === "arrowleft" ||
      key === "arrowright" ||
      key === "a" ||
      key === "d"
    ) {
      this.usingKeyboard = true;
    }

    if (key === " " || key === "enter") {
      if (this.activeGame === "snowball-splat") {
        this.launchSnowball(this.pointerX, this.pointerY);
      } else if (this.activeGame === "bubble-pop") {
        this.handleBubbleClick(this.pointerX, this.pointerY);
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.key.toLowerCase());
  }

  // ==================== AUDIO HELPERS ====================

  private playOptionalSfx(name: keyof OptionalSfx, fallbackTone?: () => void): void {
    const ext = sfx as unknown as OptionalSfx;
    const fn = ext[name];
    if (typeof fn === "function") {
      try {
        fn();
        return;
      } catch {
        // fall through
      }
    }
    if (fallbackTone) {
      fallbackTone();
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration = 0.1,
    type: OscillatorType = "sine",
    gainPeak = 0.12
  ): void {
    const state = readGameState();
    if (state?.muted) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.toneCtx) {
        this.toneCtx = new AudioCtx();
      }
      if (this.toneCtx.state === "suspended") {
        void this.toneCtx.resume();
      }
      const now = this.toneCtx.currentTime;
      const osc = this.toneCtx.createOscillator();
      const gain = this.toneCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        now + duration
      );
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.toneCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors on locked browsers
    }
  }

  private playPopSound(comboCount: number): void {
    const basePitch = 340 + Math.min(comboCount, 14) * 42;
    this.playTone(basePitch, basePitch * 1.55, 0.09, "sine", 0.14);
  }

  private playCatchSound(bonus = false): void {
    if (bonus) {
      this.playOptionalSfx("sparkle", () => {
        this.playTone(580, 980, 0.16, "triangle", 0.14);
      });
    } else {
      this.playOptionalSfx("coin", () => {
        this.playTone(520, 760, 0.09, "triangle", 0.12);
      });
    }
  }

  private playThrowSound(): void {
    this.playOptionalSfx("whoosh", () => {
      this.playTone(320, 150, 0.08, "sine", 0.07);
    });
  }

  // ==================== FX HELPERS ====================

  private triggerShake(intensity: number, duration = 0.24): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private triggerFlash(color: string, alpha = 0.28): void {
    this.flashColor = color;
    this.flashAlpha = alpha;
  }

  private addScore(points: number, x: number, y: number, color = "#FFF275", label?: string): void {
    this.score = Math.max(0, this.score + points);
    this.scoreBounce = 1;
    const text = label ?? (points >= 0 ? `+${points}!` : `${points}`);
    this.spawnPopup(x, y, text, color, points >= 40 ? 1.25 : 1.0);
  }

  private spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    this.popups.push({
      x: clamp(x, 45, LOGICAL_WIDTH - 45),
      y: clamp(y, 70, LOGICAL_HEIGHT - 25),
      vy: -58,
      text,
      color,
      scale,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    colors: string[],
    count = 14,
    shape: Particle["shape"] = "circle",
    speed = 160,
    gravity = 240
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + randRange(-0.25, 0.25);
      const spd = randRange(speed * 0.45, speed * 1.15);
      const maxLife = randRange(0.35, 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (gravity > 0 ? 40 : 0),
        size: randRange(4, 9),
        color: colors[i % colors.length],
        alpha: 1,
        life: maxLife,
        maxLife,
        gravity,
        shape,
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-7, 7),
      });
    }
  }

  private spawnSplashRing(x: number, y: number, color: string, size = 18): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      color,
      alpha: 0.95,
      life: 0.36,
      maxLife: 0.36,
      gravity: 0,
      shape: "ring",
      rotation: 0,
      vRot: 0,
    });
  }

  private spawnConfetti(): void {
    const colors = [
      "#FF5964",
      "#FFE74C",
      "#35A7FF",
      "#52E396",
      "#FF8AE2",
      "#FFA630",
    ];
    for (let i = 0; i < 60; i++) {
      const maxLife = randRange(1.6, 3.0);
      this.particles.push({
        x: randRange(40, LOGICAL_WIDTH - 40),
        y: randRange(-30, 80),
        vx: randRange(-120, 120),
        vy: randRange(-80, 90),
        size: randRange(5, 9),
        color: colors[i % colors.length],
        alpha: 1,
        life: maxLife,
        maxLife,
        gravity: 165,
        shape: "confetti",
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-9, 9),
      });
    }
  }

  // ==================== MAIN LOOP ====================

  private loop(timestamp: number): void {
    if (!this.running) return;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);
    this.render();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Smooth score ticker
    if (this.displayedScore < this.score) {
      this.displayedScore = Math.min(
        this.score,
        this.displayedScore + Math.max(1, Math.ceil((this.score - this.displayedScore) * 12 * dt))
      );
    } else if (this.displayedScore > this.score) {
      this.displayedScore = this.score;
    }

    if (this.scoreBounce > 0) {
      this.scoreBounce = Math.max(0, this.scoreBounce - dt * 5);
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    this.updateParticles(dt);
    this.updatePopups(dt);

    if (this.finished) {
      this.gameOverTime += dt;
      return;
    }

    // Countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finishGame();
      return;
    }

    if (this.activeGame === "berry-catch") {
      this.updateBerryCatch(dt);
    } else if (this.activeGame === "bubble-pop") {
      this.updateBubblePop(dt);
    } else if (this.activeGame === "snowball-splat") {
      this.updateSnowballSplat(dt);
    }
  }

  private updateParticles(dt: number): void {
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
      p.rotation += p.vRot * dt;
      if (p.shape === "ring") {
        p.size += 140 * dt;
      }
      p.alpha = clamp(p.life / p.maxLife, 0, 1);
    }
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
    }
  }

  private finishGame(): void {
    if (this.finished || !this.activeGame) return;
    this.finished = true;
    this.gameOverTime = 0;

    const game = this.activeGame;
    const gpEarned =
      game === "bubble-pop"
        ? Math.max(15, Math.floor(this.score * 0.4))
        : Math.max(15, Math.floor(this.score * 0.45));

    const prevState = readGameState();
    const prevHigh = prevState?.stats?.highScores?.[game] ?? 0;
    const isNewHigh = this.score > prevHigh && this.score > 0;

    store.recordMinigameResult(game, this.score, gpEarned);

    const result: MinigameResult = {
      game,
      score: this.score,
      gpEarned,
      isNewHigh,
    };
    this.finalResult = result;

    this.spawnConfetti();
    this.playOptionalSfx("fanfare", () => {
      this.playTone(523, 784, 0.22, "triangle", 0.14);
    });

    this.onFinish(result);
  }

  // ==================== MINIGAME 1: BERRY CATCH ====================

  private updateBerryCatch(dt: number): void {
    this.cloudOffset = (this.cloudOffset + dt * 16) % (LOGICAL_WIDTH + 160);
    if (this.basketSquash > 0) {
      this.basketSquash = Math.max(0, this.basketSquash - dt * 6);
    }
    if (this.playerHurtTimer > 0) {
      this.playerHurtTimer = Math.max(0, this.playerHurtTimer - dt);
    }

    // Player horizontal movement (mouse or keyboard)
    const prevX = this.playerX;
    const moveSpeed = 450;
    const left =
      this.keysPressed.has("arrowleft") || this.keysPressed.has("a");
    const right =
      this.keysPressed.has("arrowright") || this.keysPressed.has("d");

    if (left || right) {
      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      this.playerX += dir * moveSpeed * dt;
    } else if (!this.usingKeyboard) {
      this.playerX += (this.pointerX - this.playerX) * Math.min(1, dt * 18);
    }
    this.playerX = clamp(this.playerX, 52, LOGICAL_WIDTH - 52);
    this.playerVx = (this.playerX - prevX) / Math.max(dt, 0.001);

    // Difficulty escalation over 35s
    const progress = clamp((GAME_DURATION - this.timeLeft) / GAME_DURATION, 0, 1);
    const spawnInterval = 0.72 - progress * 0.34;
    const speedBoost = 1 + progress * 0.55;

    this.berrySpawnTimer -= dt;
    if (this.berrySpawnTimer <= 0) {
      this.spawnBerryItem(speedBoost);
      this.berrySpawnTimer = spawnInterval * randRange(0.8, 1.15);
    }

    // Basket catch hitbox
    const basketY = LOGICAL_HEIGHT - 68;
    const basketHalfW = 46;

    for (let i = this.berries.length - 1; i >= 0; i--) {
      const item = this.berries[i];
      item.y += item.vy * dt;
      item.x += item.vx * dt;
      item.rotation += item.vRot * dt;

      // Gentle sparkle trail for golden starfruit & fizzberry
      if (item.kind === "starfruit" && Math.random() < 0.35) {
        this.particles.push({
          x: item.x + randRange(-10, 10),
          y: item.y + randRange(-10, 10),
          vx: randRange(-18, 18),
          vy: randRange(-30, 10),
          size: randRange(3, 6),
          color: "#FFF275",
          alpha: 1,
          life: 0.35,
          maxLife: 0.35,
          gravity: 0,
          shape: "star",
          rotation: randRange(0, Math.PI),
          vRot: 4,
        });
      }

      // Check basket catch
      const inX = Math.abs(item.x - this.playerX) <= basketHalfW + item.radius * 0.55;
      const inY =
        item.y + item.radius * 0.6 >= basketY - 12 &&
        item.y - item.radius * 0.5 <= basketY + 24;

      if (inX && inY) {
        this.berries.splice(i, 1);
        this.handleBerryCatch(item);
        continue;
      }

      // Missed off bottom
      if (item.y > LOGICAL_HEIGHT + 40) {
        if (item.kind !== "boot" && item.kind !== "anvil") {
          if (this.combo >= 3) {
            this.spawnPopup(item.x, LOGICAL_HEIGHT - 30, "Combo Lost!", "#FFD166", 0.85);
          }
          this.combo = 0;
        }
        this.berries.splice(i, 1);
      }
    }
  }

  private spawnBerryItem(speedBoost: number): void {
    const roll = Math.random();
    let kind: BerryItem["kind"];
    let radius = 18;
    let baseVy = 165;

    if (roll < 0.09) {
      kind = "starfruit";
      radius = 20;
      baseVy = 215;
    } else if (roll < 0.34) {
      kind = "fizzberry";
      radius = 17;
      baseVy = 195;
    } else if (roll < 0.74) {
      kind = "starberry";
      radius = 18;
      baseVy = 165;
    } else if (roll < 0.88) {
      kind = "boot";
      radius = 21;
      baseVy = 175;
    } else {
      kind = "anvil";
      radius = 22;
      baseVy = 235;
    }

    this.berries.push({
      id: this.nextEntityId++,
      kind,
      x: randRange(46, LOGICAL_WIDTH - 46),
      y: -30,
      vx: randRange(-18, 18),
      vy: baseVy * speedBoost * randRange(0.92, 1.1),
      radius,
      rotation: randRange(-0.3, 0.3),
      vRot: kind === "anvil" ? randRange(-1.2, 1.2) : randRange(-2.5, 2.5),
      wobblePhase: randRange(0, Math.PI * 2),
    });
  }

  private handleBerryCatch(item: BerryItem): void {
    const basketY = LOGICAL_HEIGHT - 74;

    if (item.kind === "boot" || item.kind === "anvil") {
      this.lives = Math.max(0, this.lives - 1);
      this.combo = 0;
      this.playerHurtTimer = 0.65;
      this.triggerShake(10, 0.32);
      this.triggerFlash("#FF3B5C", 0.32);
      sfx.bad();
      this.spawnBurst(
        item.x,
        basketY,
        item.kind === "anvil"
          ? ["#6B7280", "#9CA3AF", "#FDE047"]
          : ["#8D6E63", "#7CB342", "#BCAAA4"],
        16,
        "circle",
        190
      );
      this.spawnPopup(
        item.x,
        basketY - 22,
        item.kind === "anvil" ? "CLANG! -1 ♥" : "YUCK! -1 ♥",
        "#FF5964",
        1.15
      );
      if (this.lives <= 0) {
        this.finishGame();
      }
      return;
    }

    this.combo += 1;
    const mult = comboMultiplier(this.combo);
    this.basketSquash = 1;

    let basePts = 10;
    let colors = ["#FF4D6D", "#FF8FA3", "#72EFDD"];
    let textColor = "#FFF275";
    let isStarfruit = false;

    if (item.kind === "fizzberry") {
      basePts = 20;
      colors = ["#38BDF8", "#7DD3FC", "#FFFFFF"];
      textColor = "#7DD3FC";
    } else if (item.kind === "starfruit") {
      basePts = 50;
      colors = ["#FFE74C", "#FFA630", "#FFFFFF", "#FFF59D"];
      textColor = "#FFE74C";
      isStarfruit = true;
    }

    const totalPts = basePts * mult;
    const label = mult > 1 ? `+${totalPts}! x${mult}` : `+${totalPts}!`;
    this.addScore(totalPts, item.x, basketY - 18, textColor, label);
    this.playCatchSound(isStarfruit);

    this.spawnBurst(
      item.x,
      basketY,
      colors,
      isStarfruit ? 24 : 12,
      isStarfruit ? "star" : "circle",
      isStarfruit ? 230 : 150
    );

    if (isStarfruit) {
      this.spawnSplashRing(item.x, basketY, "#FFE74C", 22);
      this.triggerFlash("#FFE74C", 0.16);
    }
  }

  // ==================== MINIGAME 2: BUBBLE POP ====================

  private updateBubblePop(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    // Keyboard reticle control for accessibility
    const reticleSpd = 380;
    if (this.keysPressed.has("arrowleft") || this.keysPressed.has("a")) {
      this.pointerX = clamp(this.pointerX - reticleSpd * dt, 20, LOGICAL_WIDTH - 20);
    }
    if (this.keysPressed.has("arrowright") || this.keysPressed.has("d")) {
      this.pointerX = clamp(this.pointerX + reticleSpd * dt, 20, LOGICAL_WIDTH - 20);
    }
    if (this.keysPressed.has("arrowup") || this.keysPressed.has("w")) {
      this.pointerY = clamp(this.pointerY - reticleSpd * dt, 60, LOGICAL_HEIGHT - 20);
    }
    if (this.keysPressed.has("arrowdown") || this.keysPressed.has("s")) {
      this.pointerY = clamp(this.pointerY + reticleSpd * dt, 60, LOGICAL_HEIGHT - 20);
    }

    const progress = clamp((GAME_DURATION - this.timeLeft) / GAME_DURATION, 0, 1);
    const spawnInterval = 0.56 - progress * 0.22;

    this.bubbleSpawnTimer -= dt;
    if (this.bubbleSpawnTimer <= 0 && this.bubbles.length < 18) {
      this.spawnBubble(LOGICAL_HEIGHT + 36);
      this.bubbleSpawnTimer = spawnInterval * randRange(0.7, 1.2);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      b.y -= b.vy * dt;
      b.x = clamp(
        b.baseX + Math.sin(b.age * b.wobbleFreq + b.phase) * b.wobbleAmp,
        b.radius + 10,
        LOGICAL_WIDTH - b.radius - 10
      );
      if (b.kind === "rainbow") {
        b.hue = (b.hue + dt * 240) % 360;
      }
      if (b.y < 36 - b.radius) {
        this.bubbles.splice(i, 1);
      }
    }
  }

  private spawnBubble(startY: number): void {
    const roll = Math.random();
    let kind: BubbleItem["kind"] = "normal";
    let radius = randRange(25, 34);
    let vy = randRange(65, 108);

    if (roll < 0.11) {
      kind = "rainbow";
      radius = randRange(18, 22);
      vy = randRange(125, 165);
    } else if (roll < 0.19) {
      kind = "clock";
      radius = 26;
      vy = randRange(82, 118);
    } else if (roll < 0.34) {
      kind = "urchin";
      radius = 25;
      vy = randRange(70, 105);
    }

    const paletteHues = [195, 330, 145, 275, 32, 175];
    this.bubbles.push({
      id: this.nextEntityId++,
      kind,
      baseX: randRange(52, LOGICAL_WIDTH - 52),
      x: 0,
      y: startY,
      vy,
      radius,
      wobbleAmp: randRange(14, 34),
      wobbleFreq: randRange(1.8, 3.3),
      phase: randRange(0, Math.PI * 2),
      age: 0,
      hue: paletteHues[Math.floor(Math.random() * paletteHues.length)],
    });
  }

  private handleBubbleClick(x: number, y: number): void {
    // Check topmost (newest) bubble first
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      const dx = x - b.x;
      const dy = y - b.y;
      const hitRadius = b.radius + 7; // forgiving touch hitbox
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        this.bubbles.splice(i, 1);
        this.popBubble(b);
        return;
      }
    }

    // Subtle water ripple on empty click
    this.spawnSplashRing(x, y, "rgba(255,255,255,0.65)", 8);
  }

  private popBubble(b: BubbleItem): void {
    if (b.kind === "urchin") {
      this.combo = 0;
      this.comboTimer = 0;
      this.score = Math.max(0, this.score - 25);
      this.triggerShake(9, 0.28);
      this.triggerFlash("#FF3B5C", 0.26);
      sfx.bad();
      this.spawnBurst(
        b.x,
        b.y,
        ["#7E22CE", "#EF4444", "#F472B6"],
        16,
        "circle",
        180,
        110
      );
      this.spawnPopup(b.x, b.y - 10, "-25! SPIKY!", "#FF5964", 1.15);
      return;
    }

    this.combo += 1;
    this.comboTimer = 1.3;
    const mult = comboMultiplier(this.combo);
    this.playPopSound(this.combo);

    if (b.kind === "clock") {
      this.timeLeft = Math.min(GAME_DURATION + 10, this.timeLeft + 3);
      const pts = 15 * mult;
      this.addScore(pts, b.x, b.y - 10, "#FFE74C", `+3s! +${pts}`);
      this.spawnSplashRing(b.x, b.y, "#FFE74C", b.radius * 0.9);
      this.spawnBurst(
        b.x,
        b.y,
        ["#FFE74C", "#38BDF8", "#FFFFFF"],
        16,
        "star",
        175,
        80
      );
      return;
    }

    if (b.kind === "rainbow") {
      const pts = 35 * mult;
      this.addScore(
        pts,
        b.x,
        b.y - 10,
        "#FFF275",
        mult > 1 ? `+${pts}! x${mult}` : `+${pts}! ★`
      );
      this.spawnSplashRing(b.x, b.y, "#FF8AE2", b.radius);
      this.spawnSplashRing(b.x, b.y, "#52E396", b.radius * 0.5);
      this.spawnBurst(
        b.x,
        b.y,
        ["#FF5964", "#FFE74C", "#52E396", "#35A7FF", "#FF8AE2"],
        22,
        "star",
        210,
        90
      );
      return;
    }

    // Normal bubble
    const pts = 10 * mult;
    const bubbleColor = `hsl(${b.hue}, 92%, 68%)`;
    this.addScore(
      pts,
      b.x,
      b.y - 8,
      mult >= 3 ? "#FFE74C" : "#FFFFFF",
      mult > 1 ? `+${pts}! x${mult}` : `+${pts}!`
    );
    this.spawnSplashRing(b.x, b.y, bubbleColor, b.radius * 0.85);
    this.spawnBurst(
      b.x,
      b.y,
      [bubbleColor, "#FFFFFF", `hsl(${(b.hue + 25) % 360}, 95%, 80%)`],
      11,
      "circle",
      145,
      110
    );
  }

  // ==================== MINIGAME 3: SNOWBALL SPLAT ====================

  private laneY(lane: 0 | 1 | 2): number {
    if (lane === 0) return 164; // back
    if (lane === 1) return 234; // middle
    return 308; // front
  }

  private laneScale(lane: 0 | 1 | 2): number {
    if (lane === 0) return 0.78;
    if (lane === 1) return 0.96;
    return 1.15;
  }

  private updateSnowballSplat(dt: number): void {
    if (this.throwCooldown > 0) {
      this.throwCooldown = Math.max(0, this.throwCooldown - dt);
    }

    // Keyboard aiming support
    const aimSpeed = 400;
    if (this.keysPressed.has("arrowleft") || this.keysPressed.has("a")) {
      this.pointerX = clamp(this.pointerX - aimSpeed * dt, 30, LOGICAL_WIDTH - 30);
    }
    if (this.keysPressed.has("arrowright") || this.keysPressed.has("d")) {
      this.pointerX = clamp(this.pointerX + aimSpeed * dt, 30, LOGICAL_WIDTH - 30);
    }
    if (this.keysPressed.has("arrowup") || this.keysPressed.has("w")) {
      this.pointerY = clamp(this.pointerY - aimSpeed * dt, 90, LOGICAL_HEIGHT - 60);
    }
    if (this.keysPressed.has("arrowdown") || this.keysPressed.has("s")) {
      this.pointerY = clamp(this.pointerY + aimSpeed * dt, 90, LOGICAL_HEIGHT - 60);
    }

    const progress = clamp((GAME_DURATION - this.timeLeft) / GAME_DURATION, 0, 1);
    const spawnInterval = 0.88 - progress * 0.34;

    this.targetSpawnTimer -= dt;
    if (this.targetSpawnTimer <= 0 && this.targets.length < 8) {
      const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      this.spawnGalleryTarget(lane);
      this.targetSpawnTimer = spawnInterval * randRange(0.75, 1.15);
    }

    // Update targets
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.bobPhase += dt * 5;
      t.x += t.vx * dt;

      if (t.state === "rising") {
        t.popProgress = Math.min(1, t.popProgress + dt * 5.2);
        if (t.popProgress >= 1) t.state = "active";
      } else if (t.state === "active") {
        t.timer += dt;
        if (t.timer >= t.maxActiveTime) {
          t.state = "lowering";
        }
      } else if (t.state === "lowering") {
        t.popProgress = Math.max(0, t.popProgress - dt * 4.5);
        if (t.popProgress <= 0) {
          this.targets.splice(i, 1);
          continue;
        }
      } else if (t.state === "hit") {
        t.hitTimer += dt;
        t.popProgress = Math.max(0, 1 - t.hitTimer * 4);
        if (t.hitTimer >= 0.32) {
          this.targets.splice(i, 1);
          continue;
        }
      }

      // Bounce or exit horizontally
      if (t.kind === "duck") {
        if (t.x < -50 || t.x > LOGICAL_WIDTH + 50) {
          this.targets.splice(i, 1);
        }
      } else {
        if (t.x < 56) {
          t.x = 56;
          t.vx = Math.abs(t.vx);
        } else if (t.x > LOGICAL_WIDTH - 56) {
          t.x = LOGICAL_WIDTH - 56;
          t.vx = -Math.abs(t.vx);
        }
      }
    }

    // Update flying snowballs
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const sb = this.snowballs[i];
      sb.t += dt / sb.duration;
      if (sb.t >= 1) {
        this.resolveSnowballImpact(sb.targetX, sb.targetY);
        this.snowballs.splice(i, 1);
      }
    }

    // Update splat decals
    for (let i = this.splats.length - 1; i >= 0; i--) {
      this.splats[i].life -= dt;
      if (this.splats[i].life <= 0) {
        this.splats.splice(i, 1);
      }
    }
  }

  private spawnGalleryTarget(lane: 0 | 1 | 2): void {
    const scale = this.laneScale(lane);
    const y = this.laneY(lane);
    const roll = Math.random();

    let kind: GalleryTarget["kind"] = "bullseye";
    let radius = 28 * scale;
    let vx = randRange(-45, 45);
    let x = randRange(75, LOGICAL_WIDTH - 75);
    let maxActiveTime = randRange(2.4, 3.6);

    if (roll < 0.16) {
      kind = "duck";
      radius = 24 * scale;
      const fromLeft = Math.random() < 0.5;
      x = fromLeft ? -24 : LOGICAL_WIDTH + 24;
      vx = (fromLeft ? 1 : -1) * randRange(170, 235);
      maxActiveTime = 5.0;
    } else if (roll < 0.54) {
      kind = "crab";
      radius = 27 * scale;
      vx = (Math.random() < 0.5 ? -1 : 1) * randRange(75, 130);
      maxActiveTime = randRange(2.6, 3.8);
    }

    this.targets.push({
      id: this.nextEntityId++,
      kind,
      lane,
      x,
      y,
      vx,
      radius,
      popProgress: kind === "duck" ? 1 : 0,
      state: kind === "duck" ? "active" : "rising",
      timer: 0,
      maxActiveTime,
      hitTimer: 0,
      bobPhase: randRange(0, Math.PI * 2),
    });
  }

  private launchSnowball(targetX: number, targetY: number): void {
    if (this.throwCooldown > 0) return;
    this.throwCooldown = 0.14;

    const clampedY = clamp(targetY, 72, LOGICAL_HEIGHT - 36);
    const dist = Math.hypot(
      targetX - LOGICAL_WIDTH / 2,
      clampedY - (LOGICAL_HEIGHT + 16)
    );
    const duration = clamp(0.22 + dist / 1450, 0.24, 0.38);

    this.snowballs.push({
      startX: LOGICAL_WIDTH / 2 + randRange(-18, 18),
      startY: LOGICAL_HEIGHT + 14,
      targetX,
      targetY: clampedY,
      t: 0,
      duration,
      arcHeight: clamp(dist * 0.28, 55, 125),
    });
    this.playThrowSound();
  }

  private resolveSnowballImpact(x: number, y: number): void {
    sfx.splat();

    // Frosty splat burst & decal
    this.spawnBurst(
      x,
      y,
      ["#FFFFFF", "#E0F7FA", "#BAE6FD", "#7DD3FC"],
      14,
      "circle",
      155,
      210
    );
    this.spawnSplashRing(x, y, "#E0F7FA", 16);
    this.splats.push({
      x,
      y,
      radius: randRange(14, 20),
      life: 1.4,
      maxLife: 1.4,
      seed: Math.random() * 100,
    });

    // Check front-to-back targets (lane 2 -> 1 -> 0)
    const sorted = [...this.targets].sort((a, b) => b.lane - a.lane);
    for (const t of sorted) {
      if (t.state === "hit" || t.popProgress < 0.35) continue;
      const targetCenterY = t.y - t.radius * 0.85 * t.popProgress;
      const dx = x - t.x;
      const dy = y - targetCenterY;
      const hitRad = t.radius + 15;
      if (dx * dx + dy * dy <= hitRad * hitRad) {
        t.state = "hit";
        t.hitTimer = 0;

        this.combo += 1;
        const mult = comboMultiplier(this.combo);
        let basePts = 15;
        let color = "#FFFFFF";
        let prefix = "";

        if (t.kind === "crab") {
          basePts = 25;
          color = "#FFA69E";
        } else if (t.kind === "duck") {
          basePts = 60;
          color = "#FFE74C";
          prefix = "QUACK! ";
          this.triggerShake(6, 0.2);
          this.triggerFlash("#FFE74C", 0.16);
          this.spawnBurst(
            t.x,
            targetCenterY,
            ["#FFE74C", "#FFA630", "#FFFFFF"],
            22,
            "star",
            220,
            160
          );
        }

        const totalPts = basePts * mult;
        const label =
          mult > 1
            ? `${prefix}+${totalPts}! x${mult}`
            : `${prefix}+${totalPts}!`;
        this.addScore(totalPts, t.x, targetCenterY - 16, color, label);
        return;
      }
    }

    // Missed all targets -> reset streak
    this.combo = 0;
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // Screen shake offset
    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.3);
      ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
    }

    if (this.activeGame === "berry-catch") {
      this.renderBerryCatch(ctx);
    } else if (this.activeGame === "bubble-pop") {
      this.renderBubblePop(ctx);
    } else if (this.activeGame === "snowball-splat") {
      this.renderSnowballSplat(ctx);
    }

    // Shared particles & popups
    this.renderParticles(ctx);
    this.renderPopups(ctx);

    // Screen flash
    if (this.flashAlpha > 0 && this.flashColor) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.globalAlpha = 1;
    }

    // Top HUD
    this.renderHud(ctx);

    // Opening "GO!" banner
    if (this.bannerTimer > 0 && !this.finished) {
      this.renderStartBanner(ctx);
    }

    // Game Over Overlay
    if (this.finished && this.finalResult) {
      this.renderGameOver(ctx, this.finalResult);
    }

    ctx.restore();
  }

  // -------------------- BERRY CATCH RENDER --------------------

  private renderBerryCatch(ctx: CanvasRenderingContext2D): void {
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#4CC9F0");
    sky.addColorStop(0.62, "#A8EDEA");
    sky.addColorStop(1, "#FEF9C3");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Sunburst top-right
    ctx.save();
    ctx.fillStyle = "rgba(255, 245, 157, 0.45)";
    ctx.beginPath();
    ctx.arc(560, 82, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFE74C";
    ctx.beginPath();
    ctx.arc(560, 82, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Puffy Flash clouds
    this.drawCloud(ctx, ((90 + this.cloudOffset) % (LOGICAL_WIDTH + 160)) - 80, 96, 1);
    this.drawCloud(ctx, ((340 + this.cloudOffset * 0.7) % (LOGICAL_WIDTH + 160)) - 80, 128, 0.8);
    this.drawCloud(ctx, ((520 + this.cloudOffset * 0.5) % (LOGICAL_WIDTH + 160)) - 80, 82, 0.7);

    // Rolling hills
    ctx.fillStyle = "#7AE582";
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT);
    ctx.quadraticCurveTo(160, 265, 340, 325);
    ctx.quadraticCurveTo(500, 275, LOGICAL_WIDTH, 320);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#2E7D32";
    ctx.stroke();

    // Wooden orchard fence
    ctx.fillStyle = "#D99B66";
    ctx.strokeStyle = "#6D4C41";
    ctx.lineWidth = 2;
    ctx.fillRect(0, 326, LOGICAL_WIDTH, 8);
    ctx.strokeRect(0, 326, LOGICAL_WIDTH, 8);
    for (let x = 22; x < LOGICAL_WIDTH; x += 58) {
      ctx.fillRect(x, 308, 12, 42);
      ctx.strokeRect(x, 308, 12, 42);
    }

    // Foreground meadow grass
    const grass = ctx.createLinearGradient(0, 344, 0, LOGICAL_HEIGHT);
    grass.addColorStop(0, "#52D17A");
    grass.addColorStop(1, "#2DA44E");
    ctx.fillStyle = grass;
    ctx.fillRect(0, 344, LOGICAL_WIDTH, LOGICAL_HEIGHT - 344);
    ctx.strokeStyle = "#1E6F3A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 344);
    ctx.lineTo(LOGICAL_WIDTH, 344);
    ctx.stroke();

    // Falling berries & hazards
    for (const item of this.berries) {
      this.drawBerryItem(ctx, item);
    }

    // Player critter + woven basket
    this.drawCritterBasket(ctx);
  }

  private drawCloud(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(22, -8, 26, 0, Math.PI * 2);
    ctx.arc(46, 0, 20, 0, Math.PI * 2);
    ctx.arc(24, 6, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBerryItem(ctx: CanvasRenderingContext2D, item: BerryItem): void {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rotation);
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;

    if (item.kind === "starberry") {
      // Plump red starberry
      ctx.fillStyle = "#FF3B5C";
      ctx.beginPath();
      ctx.ellipse(0, 3, 16, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Gloss
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.ellipse(-6, -2, 4, 7, -0.4, 0, Math.PI * 2);
      ctx.fill();
      // Seeds
      ctx.fillStyle = "#FFE74C";
      for (const [sx, sy] of [
        [-4, 7],
        [4, 4],
        [1, 12],
        [7, 10],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      // Star leaf cap
      ctx.fillStyle = "#4ADE80";
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.lineTo(5, -12);
      ctx.lineTo(13, -13);
      ctx.lineTo(6, -7);
      ctx.lineTo(0, -10);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-13, -13);
      ctx.lineTo(-5, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (item.kind === "fizzberry") {
      // Electric blue fizzberry
      ctx.fillStyle = "#22B8CF";
      ctx.beginPath();
      ctx.arc(0, 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Inner highlight
      ctx.fillStyle = "#A5F3FC";
      ctx.beginPath();
      ctx.arc(-5, -4, 5, 0, Math.PI * 2);
      ctx.fill();
      // Fizzy crown bubbles
      ctx.fillStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, -16, 4, 0, Math.PI * 2);
      ctx.arc(5, -19, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (item.kind === "starfruit") {
      // Glowing golden starfruit
      ctx.fillStyle = "rgba(255, 231, 76, 0.35)";
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFD60A";
      this.traceStar(ctx, 0, 0, 5, 21, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFF9C4";
      this.traceStar(ctx, -2, -2, 5, 10, 5);
      ctx.fill();
    } else if (item.kind === "boot") {
      // Soggy boot
      ctx.fillStyle = "#795548";
      ctx.beginPath();
      ctx.roundRect(-10, -18, 16, 26, 4);
      ctx.roundRect(-10, 2, 27, 13, 6);
      ctx.fill();
      ctx.stroke();
      // Mossy patch
      ctx.fillStyle = "#84CC16";
      ctx.beginPath();
      ctx.arc(-2, -6, 4, 0, Math.PI * 2);
      ctx.fill();
      // Stink squiggle
      ctx.strokeStyle = "#A3E635";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -22);
      ctx.quadraticCurveTo(-8, -26, -3, -30);
      ctx.moveTo(4, -21);
      ctx.quadraticCurveTo(8, -26, 3, -30);
      ctx.stroke();
    } else {
      // Heavy cartoon anvil
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.moveTo(-22, -10);
      ctx.lineTo(18, -10);
      ctx.lineTo(14, 0);
      ctx.lineTo(19, 12);
      ctx.lineTo(-17, 12);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Metallic highlight
      ctx.fillStyle = "#CBD5E1";
      ctx.fillRect(-15, -7, 26, 4);
    }

    ctx.restore();
  }

  private drawCritterBasket(ctx: CanvasRenderingContext2D): void {
    const x = this.playerX;
    const baseY = LOGICAL_HEIGHT - 44;
    const tilt = clamp(this.playerVx * 0.00025, -0.14, 0.14);
    const sx = 1 + this.basketSquash * 0.16;
    const sy = 1 - this.basketSquash * 0.14;
    const hurtFlash =
      this.playerHurtTimer > 0 && Math.floor(this.playerHurtTimer * 18) % 2 === 0;

    ctx.save();
    ctx.translate(x, baseY);

    // Ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 22, 46, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(tilt);
    ctx.scale(sx, sy);

    // Draw critter peeking behind/under basket
    if (this.critterImgLoaded && this.critterImg) {
      ctx.save();
      if (hurtFlash) ctx.globalAlpha = 0.55;
      ctx.drawImage(this.critterImg, -30, -56, 60, 60);
      ctx.restore();
    } else {
      // Cute procedural fallback critter
      ctx.fillStyle = hurtFlash ? "#FF5964" : this.critterColor;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      // Ears
      ctx.beginPath();
      ctx.ellipse(-15, -46, 8, 13, -0.25, 0, Math.PI * 2);
      ctx.ellipse(15, -46, 8, 13, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round body
      ctx.beginPath();
      ctx.arc(0, -24, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(-8, -28, 3.5, 0, Math.PI * 2);
      ctx.arc(8, -28, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-9, -29, 1.3, 0, Math.PI * 2);
      ctx.arc(7, -29, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // Cheeks
      ctx.fillStyle = "rgba(255, 107, 139, 0.65)";
      ctx.beginPath();
      ctx.arc(-14, -22, 4, 0, Math.PI * 2);
      ctx.arc(14, -22, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Woven wicker basket held in front
    ctx.fillStyle = hurtFlash ? "#FF8A80" : "#E6A15C";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-44, -26);
    ctx.lineTo(44, -26);
    ctx.lineTo(34, 10);
    ctx.quadraticCurveTo(0, 18, -34, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisscross weave lines
    ctx.strokeStyle = "#9C5B25";
    ctx.lineWidth = 2;
    for (let wx = -28; wx <= 28; wx += 14) {
      ctx.beginPath();
      ctx.moveTo(wx, -22);
      ctx.lineTo(wx * 0.78, 10);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-39, -12);
    ctx.lineTo(39, -12);
    ctx.moveTo(-36, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();

    // Chunky braided rim
    ctx.fillStyle = "#F4BC78";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-48, -32, 96, 12, 6);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // -------------------- BUBBLE POP RENDER --------------------

  private renderBubblePop(ctx: CanvasRenderingContext2D): void {
    // Deep turquoise-to-aqua tidepool gradient
    const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bg.addColorStop(0, "#00B4D8");
    bg.addColorStop(0.55, "#0077B6");
    bg.addColorStop(1, "#023E8A");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Animated caustic light rays
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const sway = Math.sin(this.elapsed * 0.9 + i * 1.4) * 24;
      const rx = 70 + i * 130 + sway;
      const grad = ctx.createLinearGradient(rx, 0, rx + 30, LOGICAL_HEIGHT * 0.85);
      grad.addColorStop(0, "rgba(180, 248, 255, 0.22)");
      grad.addColorStop(1, "rgba(180, 248, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rx - 22, 0);
      ctx.lineTo(rx + 28, 0);
      ctx.lineTo(rx + 78, LOGICAL_HEIGHT * 0.9);
      ctx.lineTo(rx - 52, LOGICAL_HEIGHT * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Swaying kelp fronds
    this.drawKelp(ctx, 48, 125, 0);
    this.drawKelp(ctx, 94, 95, 1.5);
    this.drawKelp(ctx, 560, 130, 0.8);
    this.drawKelp(ctx, 602, 88, 2.1);

    // Sandy tidepool floor
    ctx.fillStyle = "#F4D58D";
    ctx.strokeStyle = "#C99E4C";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT);
    ctx.lineTo(0, 384);
    ctx.quadraticCurveTo(180, 366, 350, 386);
    ctx.quadraticCurveTo(510, 400, LOGICAL_WIDTH, 376);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute coral silhouettes
    ctx.fillStyle = "#FF6B8B";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(160, 386, 16, Math.PI, 0);
    ctx.arc(178, 388, 12, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFA630";
    ctx.beginPath();
    ctx.arc(470, 390, 15, Math.PI, 0);
    ctx.arc(488, 392, 11, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Draw bubbles
    for (const b of this.bubbles) {
      this.drawBubble(ctx, b);
    }
  }

  private drawKelp(
    ctx: CanvasRenderingContext2D,
    x: number,
    height: number,
    phase: number
  ): void {
    ctx.save();
    ctx.strokeStyle = "#2EC4B6";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, LOGICAL_HEIGHT - 20);
    const sway = Math.sin(this.elapsed * 2 + phase) * 16;
    ctx.quadraticCurveTo(
      x + sway,
      LOGICAL_HEIGHT - 20 - height * 0.5,
      x - sway * 0.6,
      LOGICAL_HEIGHT - 20 - height
    );
    ctx.stroke();
    ctx.restore();
  }

  private drawBubble(ctx: CanvasRenderingContext2D, b: BubbleItem): void {
    ctx.save();
    ctx.translate(b.x, b.y);

    if (b.kind === "urchin") {
      // Spiky purple-crimson sea urchin
      const spikes = 12;
      ctx.fillStyle = "#6B21A8";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes + this.elapsed * 0.8;
        const r = i % 2 === 0 ? b.radius + 7 : b.radius - 4;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner body
      ctx.fillStyle = "#9333EA";
      ctx.beginPath();
      ctx.arc(0, 0, b.radius - 6, 0, Math.PI * 2);
      ctx.fill();

      // Grumpy cartoon eyes
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-6, -1, 4.5, 0, Math.PI * 2);
      ctx.arc(6, -1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(-6, 0, 2.2, 0, Math.PI * 2);
      ctx.arc(6, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Angry brows
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-11, -7);
      ctx.lineTo(-2, -4);
      ctx.moveTo(11, -7);
      ctx.lineTo(2, -4);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // Glossy translucent bubble (normal / rainbow / clock)
    const baseHue = b.kind === "clock" ? 48 : b.hue;
    const grad = ctx.createRadialGradient(
      -b.radius * 0.3,
      -b.radius * 0.3,
      b.radius * 0.1,
      0,
      0,
      b.radius
    );
    grad.addColorStop(0, "rgba(255, 255, 255, 0.88)");
    grad.addColorStop(0.55, `hsla(${baseHue}, 92%, 68%, 0.58)`);
    grad.addColorStop(1, `hsla(${(baseHue + 35) % 360}, 95%, 52%, 0.85)`);

    ctx.fillStyle = grad;
    ctx.strokeStyle = b.kind === "rainbow" ? "#FFFFFF" : OUTLINE;
    ctx.lineWidth = b.kind === "rainbow" ? 3 : 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular crescent shine
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.beginPath();
    ctx.ellipse(
      -b.radius * 0.34,
      -b.radius * 0.34,
      b.radius * 0.28,
      b.radius * 0.14,
      -0.75,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Clock face inside Clock Bubble
    if (b.kind === "clock") {
      ctx.fillStyle = "#FFFBEB";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 1, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Hands
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, -7);
      ctx.moveTo(0, 1);
      ctx.lineTo(6, 4);
      ctx.stroke();
    } else if (b.kind === "rainbow") {
      // Center sparkle
      ctx.fillStyle = "#FFFFFF";
      this.traceStar(ctx, 0, 0, 4, 7, 2.5);
      ctx.fill();
    }

    ctx.restore();
  }

  // -------------------- SNOWBALL SPLAT RENDER --------------------

  private renderSnowballSplat(ctx: CanvasRenderingContext2D): void {
    // Crisp winter sky backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#38BDF8");
    sky.addColorStop(0.55, "#BAE6FD");
    sky.addColorStop(1, "#E0F2FE");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Distant snowy peaks
    ctx.fillStyle = "#E2E8F0";
    ctx.beginPath();
    ctx.moveTo(0, 180);
    ctx.lineTo(110, 96);
    ctx.lineTo(220, 165);
    ctx.lineTo(350, 88);
    ctx.lineTo(480, 168);
    ctx.lineTo(590, 102);
    ctx.lineTo(LOGICAL_WIDTH, 165);
    ctx.lineTo(LOGICAL_WIDTH, 210);
    ctx.lineTo(0, 210);
    ctx.closePath();
    ctx.fill();

    // Draw 3 lanes back-to-front: targets behind each wooden rail!
    for (let lane = 0 as 0 | 1 | 2; lane <= 2; lane = (lane + 1) as 0 | 1 | 2) {
      // Targets in this lane
      for (const t of this.targets) {
        if (t.lane === lane) {
          this.drawGalleryTarget(ctx, t);
        }
      }
      // Wooden rail for this lane
      this.drawWoodenRail(ctx, this.laneY(lane), lane);
    }

    // Snow splat decals
    for (const s of this.splats) {
      const alpha = clamp(s.life / s.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.translate(s.x, s.y);
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#7DD3FC";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI * 2) / 8 + s.seed;
        const r = s.radius * (i % 2 === 0 ? 1.15 : 0.68);
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Foreground wooden carnival counter & snowball pile
    ctx.fillStyle = "#9A5B2C";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.fillRect(0, LOGICAL_HEIGHT - 38, LOGICAL_WIDTH, 40);
    ctx.strokeRect(-2, LOGICAL_HEIGHT - 38, LOGICAL_WIDTH + 4, 42);

    // Pile of snowballs at bottom center
    for (const [bx, by, br] of [
      [LOGICAL_WIDTH / 2 - 22, LOGICAL_HEIGHT - 14, 15],
      [LOGICAL_WIDTH / 2 + 22, LOGICAL_HEIGHT - 14, 15],
      [LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 18, 17],
      [LOGICAL_WIDTH / 2 - 11, LOGICAL_HEIGHT - 28, 14],
      [LOGICAL_WIDTH / 2 + 12, LOGICAL_HEIGHT - 28, 14],
    ]) {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Striped carnival awning at top (below HUD bar)
    const stripeW = 40;
    for (let x = 0; x < LOGICAL_WIDTH; x += stripeW) {
      const isRed = Math.floor(x / stripeW) % 2 === 0;
      ctx.fillStyle = isRed ? "#EF4444" : "#FFFBEB";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, 48);
      ctx.lineTo(x + stripeW, 48);
      ctx.lineTo(x + stripeW, 70);
      ctx.arc(x + stripeW / 2, 70, stripeW / 2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Arcing snowballs in 3D perspective
    for (const sb of this.snowballs) {
      const t = clamp(sb.t, 0, 1);
      const gx = sb.startX + (sb.targetX - sb.startX) * t;
      const gy = sb.startY + (sb.targetY - sb.startY) * t;
      const arc = Math.sin(t * Math.PI) * sb.arcHeight;
      const curY = gy - arc;
      const radius = 22 * (1 - t) + 10 * t;

      // Ground shadow
      ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
      ctx.beginPath();
      ctx.ellipse(gx, gy, radius * 0.9, radius * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Snowball
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(gx, curY, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Icy highlight
      ctx.fillStyle = "#BAE6FD";
      ctx.beginPath();
      ctx.arc(gx - radius * 0.25, curY + radius * 0.25, radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Aiming crosshair reticle
    if (!this.finished) {
      ctx.save();
      ctx.translate(this.pointerX, this.pointerY);
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.moveTo(-21, 0);
      ctx.lineTo(-9, 0);
      ctx.moveTo(9, 0);
      ctx.lineTo(21, 0);
      ctx.moveTo(0, -21);
      ctx.lineTo(0, -9);
      ctx.moveTo(0, 9);
      ctx.lineTo(0, 21);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawWoodenRail(
    ctx: CanvasRenderingContext2D,
    y: number,
    lane: number
  ): void {
    const h = 18 + lane * 4;
    const colors = ["#C27B43", "#B56A33", "#9F5826"];
    ctx.fillStyle = colors[lane] || "#B56A33";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.fillRect(-4, y, LOGICAL_WIDTH + 8, h);
    ctx.strokeRect(-4, y, LOGICAL_WIDTH + 8, h);

    // Snow trim on top edge of rail
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, y - 3, LOGICAL_WIDTH, 6);
  }

  private drawGalleryTarget(
    ctx: CanvasRenderingContext2D,
    t: GalleryTarget
  ): void {
    const popOffset = t.radius * 0.9 * t.popProgress;
    const cy = t.y - popOffset + Math.sin(t.bobPhase) * 2.5;

    ctx.save();
    // Clip so targets emerge cleanly from behind the wooden rail
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, t.y + 2);
    ctx.clip();

    ctx.translate(t.x, cy);
    if (t.state === "hit") {
      ctx.rotate(t.hitTimer * 8);
      ctx.scale(1.15, 0.75);
    }

    // Wooden stick mount
    ctx.fillStyle = "#D4A373";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.5;
    ctx.fillRect(-4, t.radius * 0.4, 8, t.radius * 1.4);
    ctx.strokeRect(-4, t.radius * 0.4, 8, t.radius * 1.4);

    if (t.kind === "bullseye") {
      const rings: [number, string][] = [
        [1, "#EF4444"],
        [0.72, "#FFFFFF"],
        [0.45, "#EF4444"],
        [0.2, "#FFE74C"],
      ];
      for (const [ratio, col] of rings) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, t.radius * ratio, 0, Math.PI * 2);
        ctx.fill();
        if (ratio === 1) {
          ctx.strokeStyle = OUTLINE;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    } else if (t.kind === "crab") {
      const r = t.radius;
      // Claws
      ctx.fillStyle = "#FF595E";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      const wave = Math.sin(t.bobPhase * 2) * 0.25;
      ctx.save();
      ctx.translate(-r * 0.85, -r * 0.35);
      ctx.rotate(-0.4 + wave);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0.4, Math.PI * 1.85);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(r * 0.85, -r * 0.35);
      ctx.rotate(0.4 - wave);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, -Math.PI * 0.85, Math.PI * 0.6);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Shell body
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.92, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cool shades
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(-r * 0.55, -r * 0.28, r * 0.46, r * 0.28);
      ctx.fillRect(r * 0.09, -r * 0.28, r * 0.46, r * 0.28);
      ctx.fillRect(-r * 0.12, -r * 0.2, r * 0.24, r * 0.08);
    } else {
      // Speedy Golden Rubber Duck!
      const r = t.radius;
      const facing = t.vx >= 0 ? 1 : -1;
      ctx.scale(facing, 1);

      ctx.fillStyle = "#FFD60A";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      // Body
      ctx.beginPath();
      ctx.ellipse(-2, r * 0.2, r * 0.88, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.arc(r * 0.38, -r * 0.36, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Orange beak
      ctx.fillStyle = "#FB8500";
      ctx.beginPath();
      ctx.ellipse(r * 0.86, -r * 0.32, r * 0.32, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eye
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(r * 0.52, -r * 0.44, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Gloss
      ctx.fillStyle = "#FFF9C4";
      ctx.beginPath();
      ctx.ellipse(-4, r * 0.06, r * 0.35, r * 0.14, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // -------------------- SHARED OVERLAYS & HUD --------------------

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.shape === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === "star") {
        ctx.fillStyle = p.color;
        this.traceStar(ctx, 0, 0, 5, p.size, p.size * 0.45);
        ctx.fill();
      } else if (p.shape === "confetti") {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.4 + 0.6 * p.alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderPopups(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const pop of this.popups) {
      const alpha = clamp(pop.life / (pop.maxLife * 0.4), 0, 1);
      const popIn = Math.min(1, (pop.maxLife - pop.life) * 12);
      const scale = pop.scale * (0.7 + 0.3 * popIn);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.font = `900 20px ${FONT_STACK}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = OUTLINE;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    // Top bar container
    ctx.save();
    ctx.fillStyle = "rgba(22, 33, 62, 0.88)";
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(10, 8, LOGICAL_WIDTH - 20, 42, 14);
    ctx.fill();
    ctx.stroke();

    // Left: Score
    const scoreScale = 1 + this.scoreBounce * 0.16;
    ctx.save();
    ctx.translate(28, 29);
    ctx.scale(scoreScale, scoreScale);
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFE74C";
    ctx.fillText(`SCORE: ${this.displayedScore}`, 0, 0);
    ctx.restore();

    // Center: Timer + (Lives if Berry Catch)
    const urgent = this.timeLeft <= 5 && !this.finished;
    const pulse = urgent ? 1 + Math.sin(this.elapsed * 14) * 0.1 : 1;
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, 29);
    ctx.scale(pulse, pulse);
    ctx.font = `800 19px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = urgent ? "#FF5964" : "#FFFFFF";
    const secs = Math.ceil(this.timeLeft);
    const timeText = `⏱ ${secs}s`;
    if (this.activeGame === "berry-catch") {
      ctx.fillText(timeText, -44, 0);
      // Chunky hearts
      for (let i = 0; i < this.maxLives; i++) {
        ctx.fillStyle = i < this.lives ? "#FF4D6D" : "#475569";
        ctx.font = `800 18px ${FONT_STACK}`;
        ctx.fillText("♥", 18 + i * 22, 0);
      }
    } else {
      ctx.fillText(timeText, 0, 0);
    }
    ctx.restore();

    // Right: Combo pill
    const mult = comboMultiplier(this.combo);
    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.font = `800 16px ${FONT_STACK}`;
    if (this.combo >= 2) {
      ctx.fillStyle = mult >= 3 ? "#FFE74C" : "#52E396";
      ctx.fillText(`COMBO ${this.combo} (x${mult})`, LOGICAL_WIDTH - 24, 29);
    } else {
      ctx.fillStyle = "#94A3B8";
      ctx.fillText(this.gameTitleShort(), LOGICAL_WIDTH - 24, 29);
    }
    ctx.restore();

    ctx.restore();
  }

  private gameTitleShort(): string {
    if (this.activeGame === "berry-catch") return "BERRY CATCH";
    if (this.activeGame === "bubble-pop") return "BUBBLE POP";
    return "SNOWBALL SPLAT";
  }

  private renderStartBanner(ctx: CanvasRenderingContext2D): void {
    const label = this.bannerTimer > 0.42 ? "READY!" : "GO!!";
    const scale = 1 + Math.sin(this.bannerTimer * Math.PI * 2) * 0.12;
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
    ctx.scale(scale, scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 54px ${FONT_STACK}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = label === "GO!!" ? "#52E396" : "#FFE74C";
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  private renderGameOver(
    ctx: CanvasRenderingContext2D,
    result: MinigameResult
  ): void {
    // Dim backdrop
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.62)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Pop-in plaque
    const pop = Math.min(1, this.gameOverTime * 5);
    const scale = 0.8 + 0.2 * pop;
    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 8);
    ctx.scale(scale, scale);

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.roundRect(-200, -130, 400, 268, 24);
    ctx.fill();

    // Cream carnival card
    ctx.fillStyle = "#FFFBEB";
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-204, -138, 408, 268, 24);
    ctx.fill();
    ctx.stroke();

    // Header ribbon
    ctx.fillStyle = "#3B82F6";
    ctx.beginPath();
    ctx.roundRect(-155, -160, 310, 46, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 24px ${FONT_STACK}`;
    ctx.fillStyle = "#FFFFFF";
    const headline =
      this.activeGame === "berry-catch" && this.lives <= 0
        ? "OUT OF LIVES!"
        : "TIME'S UP!";
    ctx.fillText(headline, 0, -137);

    // Stars (1-3 based on score)
    const stars = result.score >= 450 ? 3 : result.score >= 200 ? 2 : 1;
    for (let i = 0; i < 3; i++) {
      const sx = (i - 1) * 46;
      const sy = -76;
      ctx.fillStyle = i < stars ? "#FFD60A" : "#CBD5E1";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      this.traceStar(ctx, sx, sy, 5, 18, 8);
      ctx.fill();
      ctx.stroke();
    }

    // Score & GP
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.fillStyle = "#1E293B";
    ctx.fillText(`SCORE: ${result.score}`, 0, -24);

    // GP Earned pill
    ctx.fillStyle = "#FEF08A";
    ctx.strokeStyle = "#CA8A04";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-115, 8, 230, 42, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = `900 21px ${FONT_STACK}`;
    ctx.fillStyle = "#92400E";
    ctx.fillText(`+${result.gpEarned} GOLDEN PEBBLES!`, 0, 29);

    // New High Score ribbon
    if (result.isNewHigh) {
      const pulse = 1 + Math.sin(this.elapsed * 7) * 0.05;
      ctx.save();
      ctx.translate(0, 82);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#FF5964";
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-124, -18, 248, 36, 12);
      ctx.fill();
      ctx.stroke();
      ctx.font = `900 17px ${FONT_STACK}`;
      ctx.fillStyle = "#FFE74C";
      ctx.fillText("★ NEW HIGH SCORE! ★", 0, 1);
      ctx.restore();
    } else {
      ctx.font = `700 15px ${FONT_STACK}`;
      ctx.fillStyle = "#64748B";
      ctx.fillText(
        `Great job, ${this.critterName}!`,
        0,
        84
      );
    }

    ctx.restore();
  }

  private traceStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    points: number,
    outerR: number,
    innerR: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
