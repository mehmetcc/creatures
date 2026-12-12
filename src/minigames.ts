import type {
  Critter,
  GameState,
  MinigameId,
  PaintBrushId,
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

// 2003 Peyton Sawyer / indie-punk / photocopied zine palette
const PALETTE = {
  ink: "#0D0B10",
  charcoal: "#15131A",
  charcoalMid: "#211E28",
  charcoalLight: "#302B38",
  burgundy: "#8C1D35",
  crimson: "#D93654",
  magenta: "#E84A8A",
  tealDark: "#1E4B52",
  teal: "#48A9A6",
  cyan: "#6ED4CE",
  cream: "#EFE6D5",
  creamDim: "#CFC2AC",
  paperMuted: "#9A8E7D",
  gold: "#E8B949",
  goldBright: "#F8DC88",
  rust: "#7A4B3A",
} as const;

const FONT_MONO =
  '"Courier New", "Special Elite", "American Typewriter", monospace';
const FONT_DISPLAY =
  '"Impact", "Arial Black", "Trebuchet MS", system-ui, sans-serif';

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
  shape: "circle" | "star" | "ring" | "confetti" | "splat" | "spark";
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

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

// Game 1: Vinyl Rescue! (berry-catch)
interface VinylItem {
  id: number;
  kind: "vinyl" | "cdr" | "cassette" | "box" | "string";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  wobblePhase: number;
}

// Game 2: Static Burst! (bubble-pop)
interface StaticOrb {
  id: number;
  kind: "soundwave" | "cassette" | "metronome" | "feedback";
  baseX: number;
  x: number;
  y: number;
  vy: number;
  radius: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
  age: number;
}

// Game 3: Wheatpaste Splat! (snowball-splat)
interface GalleryTarget {
  id: number;
  kind: "billboard" | "vinyl" | "boombox";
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
  hitColor: string;
}

interface PaintBomb {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number;
  duration: number;
  arcHeight: number;
  color: string;
  accent: string;
}

interface SplatDecal {
  x: number;
  y: number;
  radius: number;
  color: string;
  accent: string;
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
  pop?: () => void;
  coin?: () => void;
  splat?: () => void;
  catch?: () => void;
  bad?: () => void;
  stamp?: () => void;
  click?: () => void;
  emote?: () => void;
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

function getPaintBrushFilter(brush: PaintBrushId): string {
  switch (brush) {
    case "sketch":
      return "grayscale(1) contrast(1.45) brightness(1.12)";
    case "grey":
      return "grayscale(0.95) brightness(0.86) contrast(1.08)";
    case "shadow":
      return "brightness(0.55) contrast(1.42) saturate(0.55) hue-rotate(220deg)";
    case "zine":
      return "sepia(0.55) contrast(1.38) hue-rotate(310deg) saturate(1.55)";
    case "twilight":
      return "hue-rotate(195deg) saturate(1.25) brightness(0.92) contrast(1.12)";
    case "classic":
    default:
      return "none";
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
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
  private bannerTimer = 1.25;
  private finalResult: MinigameResult | null = null;
  private gameOverTime = 0;
  private nextEntityId = 1;

  // Shared FX & atmosphere
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];
  private rainDrops: RainDrop[] = [];

  // Input state
  private pointerX = LOGICAL_WIDTH / 2;
  private pointerY = LOGICAL_HEIGHT / 2;
  private keysPressed = new Set<string>();
  private usingKeyboard = false;

  // Critter sprite & paintBrush cache
  private critterImg: HTMLImageElement | null = null;
  private critterImgLoaded = false;
  private critterColor: string = PALETTE.crimson;
  private critterName = "Critter";
  private critterBrush: PaintBrushId = "classic";

  // Web Audio context for pitch-scaled combo pops & subtle synth accents
  private toneCtx: AudioContext | null = null;

  // Game 1: Vinyl Rescue! (berry-catch)
  private playerX = LOGICAL_WIDTH / 2;
  private playerVx = 0;
  private toteSquash = 0;
  private playerHurtTimer = 0;
  private vinylItems: VinylItem[] = [];
  private vinylSpawnTimer = 0;

  // Game 2: Static Burst! (bubble-pop)
  private orbs: StaticOrb[] = [];
  private orbSpawnTimer = 0;

  // Game 3: Wheatpaste Splat! (snowball-splat)
  private targets: GalleryTarget[] = [];
  private targetSpawnTimer = 0;
  private paintBombs: PaintBomb[] = [];
  private splats: SplatDecal[] = [];
  private throwCooldown = 0;
  private nextBombIsCyan = false;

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

    this.initRain();
    this.configureCanvas();
  }

  private initRain(): void {
    this.rainDrops = [];
    for (let i = 0; i < 64; i++) {
      this.rainDrops.push({
        x: randRange(-40, LOGICAL_WIDTH + 40),
        y: randRange(0, LOGICAL_HEIGHT),
        len: randRange(10, 22),
        speed: randRange(260, 420),
        alpha: randRange(0.12, 0.34),
      });
    }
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
    this.bannerTimer = 1.3;
    this.finalResult = null;
    this.gameOverTime = 0;
    this.particles = [];
    this.popups = [];
    this.keysPressed.clear();
    this.usingKeyboard = false;

    this.pointerX = LOGICAL_WIDTH / 2;
    this.pointerY = LOGICAL_HEIGHT / 2;

    // Reset Vinyl Rescue!
    this.playerX = LOGICAL_WIDTH / 2;
    this.playerVx = 0;
    this.toteSquash = 0;
    this.playerHurtTimer = 0;
    this.vinylItems = [];
    this.vinylSpawnTimer = 0.28;

    // Reset Static Burst!
    this.orbs = [];
    this.orbSpawnTimer = 0.14;

    // Reset Wheatpaste Splat!
    this.targets = [];
    this.targetSpawnTimer = 0.25;
    this.paintBombs = [];
    this.splats = [];
    this.throwCooldown = 0;
    this.nextBombIsCyan = false;

    this.loadActiveCritterSprite();

    // Seed initial entities so the canvas is immediately alive
    if (game === "bubble-pop") {
      for (let i = 0; i < 6; i++) {
        this.spawnStaticOrb(randRange(LOGICAL_HEIGHT * 0.55, LOGICAL_HEIGHT + 12));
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
    this.critterColor = PALETTE.crimson;
    this.critterName = "Critter";
    this.critterBrush = "classic";

    const critter = getActiveCritter();
    if (!critter) return;

    this.critterName = critter.name;
    this.critterColor = critter.badgeColor || PALETTE.crimson;
    this.critterBrush = critter.paintBrush || "classic";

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
      this.handleOrbClick(this.pointerX, this.pointerY);
    } else if (this.activeGame === "snowball-splat") {
      this.launchPaintBomb(this.pointerX, this.pointerY);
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
        this.launchPaintBomb(this.pointerX, this.pointerY);
      } else if (this.activeGame === "bubble-pop") {
        this.handleOrbClick(this.pointerX, this.pointerY);
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.key.toLowerCase());
  }

  // ==================== AUDIO HELPERS ====================

  private callSfx(name: keyof OptionalSfx, fallbackTone?: () => void): void {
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
    gainPeak = 0.11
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
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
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
    const basePitch = 310 + Math.min(comboCount, 14) * 38;
    this.playTone(basePitch, basePitch * 1.5, 0.085, "triangle", 0.12);
  }

  private playCatchSound(bonus = false): void {
    if (bonus) {
      this.callSfx("coin", () => {
        this.playTone(540, 960, 0.16, "triangle", 0.13);
      });
      this.playTone(720, 1080, 0.14, "sine", 0.09);
    } else {
      this.callSfx("catch", () => {
        this.playTone(460, 680, 0.09, "triangle", 0.11);
      });
    }
  }

  private playBadSound(): void {
    this.callSfx("bad", () => {
      this.playTone(210, 88, 0.2, "sawtooth", 0.12);
    });
  }

  private playThrowSound(): void {
    this.playTone(300, 140, 0.08, "triangle", 0.07);
  }

  private playSplatSound(): void {
    this.callSfx("splat", () => {
      this.playTone(190, 95, 0.11, "sawtooth", 0.09);
    });
  }

  // ==================== FX HELPERS ====================

  private triggerShake(intensity: number, duration = 0.24): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private triggerFlash(color: string, alpha = 0.26): void {
    this.flashColor = color;
    this.flashAlpha = alpha;
  }

  private addScore(
    points: number,
    x: number,
    y: number,
    color: string = PALETTE.cream,
    label?: string
  ): void {
    this.score = Math.max(0, this.score + points);
    this.scoreBounce = 1;
    const text = label ?? (points >= 0 ? `+${points}` : `${points}`);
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
      x: clamp(x, 52, LOGICAL_WIDTH - 52),
      y: clamp(y, 72, LOGICAL_HEIGHT - 26),
      vy: -56,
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
    speed = 155,
    gravity = 230
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + randRange(-0.28, 0.28);
      const spd = randRange(speed * 0.42, speed * 1.18);
      const maxLife = randRange(0.32, 0.72);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (gravity > 0 ? 38 : 0),
        size: randRange(3.5, 8.5),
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

  private spawnRing(x: number, y: number, color: string, size = 16): void {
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

  private spawnZineConfetti(): void {
    const colors = [
      PALETTE.crimson,
      PALETTE.teal,
      PALETTE.cream,
      PALETTE.gold,
      PALETTE.magenta,
      PALETTE.cyan,
    ];
    for (let i = 0; i < 58; i++) {
      const maxLife = randRange(1.6, 3.0);
      this.particles.push({
        x: randRange(40, LOGICAL_WIDTH - 40),
        y: randRange(-30, 75),
        vx: randRange(-115, 115),
        vy: randRange(-70, 85),
        size: randRange(4.5, 8.5),
        color: colors[i % colors.length],
        alpha: 1,
        life: maxLife,
        maxLife,
        gravity: 160,
        shape: i % 4 === 0 ? "star" : "confetti",
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-8, 8),
      });
    }
  }

  // ==================== MAIN LOOP ====================

  private loop(timestamp: number): void {
    if (!this.running) return;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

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
        this.displayedScore +
          Math.max(1, Math.ceil((this.score - this.displayedScore) * 12 * dt))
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
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.5);
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    this.updateRain(dt);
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
      this.updateVinylRescue(dt);
    } else if (this.activeGame === "bubble-pop") {
      this.updateStaticBurst(dt);
    } else if (this.activeGame === "snowball-splat") {
      this.updateWheatpasteSplat(dt);
    }
  }

  private updateRain(dt: number): void {
    for (let i = 0; i < this.rainDrops.length; i++) {
      const r = this.rainDrops[i];
      r.x -= r.speed * 0.22 * dt;
      r.y += r.speed * dt;
      if (r.y > LOGICAL_HEIGHT + 24) {
        r.y = randRange(-36, -6);
        r.x = randRange(-20, LOGICAL_WIDTH + 80);
      }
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
        p.size += 145 * dt;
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

    this.spawnZineConfetti();
    this.callSfx("stamp", () => {
      this.playTone(440, 660, 0.18, "triangle", 0.14);
      setTimeout(() => this.playTone(660, 880, 0.24, "triangle", 0.14), 130);
    });

    this.onFinish(result);
  }

  // ==================== GAME 1: VINYL RESCUE! (berry-catch) ====================

  private updateVinylRescue(dt: number): void {
    if (this.toteSquash > 0) {
      this.toteSquash = Math.max(0, this.toteSquash - dt * 4.5);
    }
    if (this.playerHurtTimer > 0) {
      this.playerHurtTimer = Math.max(0, this.playerHurtTimer - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    // Player movement
    const prevX = this.playerX;
    const moveSpeed = 430;
    const left =
      this.keysPressed.has("arrowleft") || this.keysPressed.has("a");
    const right =
      this.keysPressed.has("arrowright") || this.keysPressed.has("d");

    if (left || right) {
      this.usingKeyboard = true;
    }

    if (this.usingKeyboard) {
      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      this.playerX += dir * moveSpeed * dt;
    } else {
      const targetX = clamp(this.pointerX, 52, LOGICAL_WIDTH - 52);
      const diff = targetX - this.playerX;
      this.playerX += diff * Math.min(1, dt * 16);
    }
    this.playerX = clamp(this.playerX, 52, LOGICAL_WIDTH - 52);
    this.playerVx = (this.playerX - prevX) / Math.max(dt, 0.001);

    // Spawn falling crates/records
    const progress = clamp(this.elapsed / GAME_DURATION, 0, 1);
    this.vinylSpawnTimer -= dt;
    if (this.vinylSpawnTimer <= 0) {
      this.spawnVinylItem(progress);
      this.vinylSpawnTimer = randRange(
        0.52 - progress * 0.2,
        0.84 - progress * 0.28
      );
    }

    // Catch zone around tote bag
    const catchY = LOGICAL_HEIGHT - 64;
    const catchHalfW = 46;

    for (let i = this.vinylItems.length - 1; i >= 0; i--) {
      const item = this.vinylItems[i];
      item.wobblePhase += dt * 3.4;
      item.x += (item.vx + Math.sin(item.wobblePhase) * 20) * dt;
      item.x = clamp(item.x, 28, LOGICAL_WIDTH - 28);
      item.y += item.vy * dt;
      item.rotation += item.vRot * dt;

      const dx = Math.abs(item.x - this.playerX);
      const dy = Math.abs(item.y - catchY);
      if (dx <= catchHalfW + item.radius * 0.45 && dy <= 28 + item.radius * 0.45) {
        this.handleVinylCatch(item);
        this.vinylItems.splice(i, 1);
        continue;
      }

      if (item.y > LOGICAL_HEIGHT + 44) {
        this.vinylItems.splice(i, 1);
      }
    }
  }

  private spawnVinylItem(progress: number): void {
    const roll = Math.random();
    let kind: VinylItem["kind"];
    let radius = 19;
    let vy = randRange(155, 225) + progress * 95;
    let vRot = randRange(-2.6, 2.6);

    if (roll < 0.09) {
      // Golden Bootleg Cassette (+50)
      kind = "cassette";
      radius = 20;
      vy = randRange(215, 275) + progress * 80;
    } else if (roll < 0.34) {
      // Burned CD-R (+20)
      kind = "cdr";
      radius = 18;
      vy = randRange(175, 240) + progress * 85;
      vRot = randRange(-3.4, 3.4);
    } else if (roll < 0.74) {
      // 7" Black Vinyl (+10)
      kind = "vinyl";
      radius = 20;
      vRot = randRange(-2.2, 2.2);
    } else if (roll < 0.89) {
      // Soggy Cardboard Box (hazard)
      kind = "box";
      radius = 21;
      vy = randRange(170, 235) + progress * 90;
      vRot = randRange(-1.4, 1.4);
    } else {
      // Snapped Guitar String (hazard)
      kind = "string";
      radius = 18;
      vy = randRange(210, 285) + progress * 95;
      vRot = randRange(-5.5, 5.5);
    }

    this.vinylItems.push({
      id: this.nextEntityId++,
      kind,
      x: randRange(42, LOGICAL_WIDTH - 42),
      y: -30,
      vx: randRange(-18, 18),
      vy,
      radius,
      rotation: randRange(0, Math.PI * 2),
      vRot,
      wobblePhase: randRange(0, Math.PI * 2),
    });
  }

  private handleVinylCatch(item: VinylItem): void {
    if (item.kind === "box" || item.kind === "string") {
      this.lives = Math.max(0, this.lives - 1);
      this.combo = 0;
      this.comboTimer = 0;
      this.playerHurtTimer = 0.65;
      this.triggerShake(9, 0.3);
      this.triggerFlash(PALETTE.crimson, 0.34);
      this.playBadSound();
      this.spawnBurst(
        item.x,
        item.y,
        [PALETTE.crimson, PALETTE.rust, PALETTE.creamDim],
        16,
        "spark",
        180,
        240
      );
      this.spawnPopup(
        item.x,
        item.y - 16,
        item.kind === "box" ? "SOGGY! -1 ♥" : "SNAP! -1 ♥",
        PALETTE.crimson,
        1.15
      );
      if (this.lives <= 0) {
        this.finishGame();
      }
      return;
    }

    this.combo += 1;
    this.comboTimer = 2.8;
    const mult = comboMultiplier(this.combo);
    this.toteSquash = 1;

    if (item.kind === "vinyl") {
      const pts = 10 * mult;
      this.addScore(pts, item.x, item.y - 12, PALETTE.cream);
      this.playCatchSound(false);
      this.spawnBurst(
        item.x,
        item.y,
        [PALETTE.cream, PALETTE.burgundy, PALETTE.teal],
        10,
        "circle",
        125,
        200
      );
    } else if (item.kind === "cdr") {
      const pts = 20 * mult;
      this.addScore(pts, item.x, item.y - 12, PALETTE.cyan);
      this.playCatchSound(false);
      this.spawnRing(item.x, item.y, PALETTE.cyan, 14);
      this.spawnBurst(
        item.x,
        item.y,
        [PALETTE.cyan, PALETTE.magenta, PALETTE.cream],
        14,
        "star",
        155,
        190
      );
    } else {
      // Golden Bootleg Cassette (+50 + burst!)
      const pts = 50 * mult;
      this.addScore(
        pts,
        item.x,
        item.y - 14,
        PALETTE.goldBright,
        `BOOTLEG +${pts}!`
      );
      this.playCatchSound(true);
      this.triggerFlash(PALETTE.gold, 0.22);
      this.triggerShake(4, 0.16);
      this.spawnRing(item.x, item.y, PALETTE.goldBright, 20);
      this.spawnBurst(
        item.x,
        item.y,
        [PALETTE.goldBright, PALETTE.gold, PALETTE.cream, PALETTE.crimson],
        24,
        "star",
        215,
        185
      );
    }
  }

  // ==================== GAME 2: STATIC BURST! (bubble-pop) ====================

  private updateStaticBurst(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    // Keyboard reticle steering for accessibility
    const reticleSpeed = 340;
    if (this.keysPressed.has("arrowleft") || this.keysPressed.has("a")) {
      this.pointerX = clamp(this.pointerX - reticleSpeed * dt, 16, LOGICAL_WIDTH - 16);
    }
    if (this.keysPressed.has("arrowright") || this.keysPressed.has("d")) {
      this.pointerX = clamp(this.pointerX + reticleSpeed * dt, 16, LOGICAL_WIDTH - 16);
    }
    if (this.keysPressed.has("arrowup") || this.keysPressed.has("w")) {
      this.pointerY = clamp(this.pointerY - reticleSpeed * dt, 58, LOGICAL_HEIGHT - 16);
    }
    if (this.keysPressed.has("arrowdown") || this.keysPressed.has("s")) {
      this.pointerY = clamp(this.pointerY + reticleSpeed * dt, 58, LOGICAL_HEIGHT - 16);
    }

    const progress = clamp(this.elapsed / GAME_DURATION, 0, 1);
    this.orbSpawnTimer -= dt;
    if (this.orbSpawnTimer <= 0 && this.orbs.length < 18) {
      this.spawnStaticOrb(LOGICAL_HEIGHT + 30);
      this.orbSpawnTimer = randRange(
        0.44 - progress * 0.15,
        0.72 - progress * 0.2
      );
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.age += dt;
      orb.y -= orb.vy * dt;
      orb.x =
        orb.baseX +
        Math.sin(orb.age * orb.wobbleFreq + orb.phase) * orb.wobbleAmp;
      orb.x = clamp(orb.x, orb.radius + 14, LOGICAL_WIDTH - orb.radius - 14);

      if (orb.y < -orb.radius - 28) {
        this.orbs.splice(i, 1);
      }
    }
  }

  private spawnStaticOrb(startY: number): void {
    const roll = Math.random();
    let kind: StaticOrb["kind"];
    let radius = randRange(23, 31);
    let vy = randRange(58, 96);
    let wobbleAmp = randRange(12, 26);
    let wobbleFreq = randRange(1.7, 3.1);

    if (roll < 0.08) {
      // Metronome Time Orb (+3s)
      kind = "metronome";
      radius = 24;
      vy = randRange(82, 118);
    } else if (roll < 0.24) {
      // Fast Crimson/Magenta Neon Cassette (+35)
      kind = "cassette";
      radius = 23;
      vy = randRange(122, 165);
      wobbleAmp = randRange(18, 34);
      wobbleFreq = randRange(2.8, 4.2);
    } else if (roll < 0.4) {
      // Spiky Feedback Sphere (-25, resets combo)
      kind = "feedback";
      radius = 23;
      vy = randRange(66, 108);
      wobbleAmp = randRange(10, 22);
    } else {
      // Teal Soundwave Orb (+10)
      kind = "soundwave";
      radius = randRange(24, 32);
    }

    const baseX = randRange(radius + 26, LOGICAL_WIDTH - radius - 26);
    this.orbs.push({
      id: this.nextEntityId++,
      kind,
      baseX,
      x: baseX,
      y: startY,
      vy,
      radius,
      wobbleAmp,
      wobbleFreq,
      phase: randRange(0, Math.PI * 2),
      age: 0,
    });
  }

  private handleOrbClick(x: number, y: number): void {
    // Check topmost orb first
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      const dx = x - orb.x;
      const dy = y - orb.y;
      const hitRadius = orb.radius + 7;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        this.orbs.splice(i, 1);
        this.popStaticOrb(orb);
        return;
      }
    }

    // Empty static ping
    this.spawnRing(x, y, "rgba(110, 212, 206, 0.35)", 6);
    this.callSfx("click", () => {
      this.playTone(210, 155, 0.045, "sine", 0.04);
    });
  }

  private popStaticOrb(orb: StaticOrb): void {
    if (orb.kind === "feedback") {
      this.combo = 0;
      this.comboTimer = 0;
      this.score = Math.max(0, this.score - 25);
      this.scoreBounce = 1;
      this.triggerShake(9, 0.28);
      this.triggerFlash(PALETTE.crimson, 0.34);
      this.playBadSound();
      this.spawnPopup(orb.x, orb.y - 10, "FEEDBACK -25!", PALETTE.crimson, 1.15);
      this.spawnRing(orb.x, orb.y, PALETTE.crimson, orb.radius * 0.7);
      this.spawnBurst(
        orb.x,
        orb.y,
        [PALETTE.crimson, PALETTE.burgundy, PALETTE.cream],
        18,
        "spark",
        195,
        110
      );
      return;
    }

    this.combo += 1;
    this.comboTimer = 2.4;
    const mult = comboMultiplier(this.combo);

    if (orb.kind === "metronome") {
      this.timeLeft = Math.min(GAME_DURATION + 12, this.timeLeft + 3);
      const pts = 15 * mult;
      this.addScore(pts, orb.x, orb.y - 8, PALETTE.goldBright, `+3s  +${pts}`);
      this.callSfx("coin", () => {
        this.playTone(540, 880, 0.16, "triangle", 0.13);
      });
      this.triggerFlash(PALETTE.gold, 0.16);
      this.spawnRing(orb.x, orb.y, PALETTE.goldBright, orb.radius * 0.75);
      this.spawnBurst(
        orb.x,
        orb.y,
        [PALETTE.goldBright, PALETTE.cream, PALETTE.teal],
        18,
        "star",
        175,
        80
      );
    } else if (orb.kind === "cassette") {
      const pts = 35 * mult;
      this.addScore(pts, orb.x, orb.y - 8, PALETTE.magenta, `TAPE +${pts}!`);
      this.playPopSound(this.combo + 3);
      this.callSfx("pop");
      this.spawnRing(orb.x, orb.y, PALETTE.magenta, orb.radius * 0.8);
      this.spawnBurst(
        orb.x,
        orb.y,
        [PALETTE.crimson, PALETTE.magenta, PALETTE.cream, PALETTE.cyan],
        20,
        "star",
        190,
        95
      );
    } else {
      // Teal Soundwave Orb (+10)
      const pts = 10 * mult;
      this.addScore(pts, orb.x, orb.y - 6, PALETTE.cyan);
      this.playPopSound(this.combo);
      this.callSfx("pop");
      this.spawnRing(orb.x, orb.y, PALETTE.cyan, orb.radius * 0.75);
      this.spawnBurst(
        orb.x,
        orb.y,
        [PALETTE.teal, PALETTE.cyan, PALETTE.cream],
        12,
        "circle",
        145,
        85
      );
    }
  }

  // ==================== GAME 3: WHEATPASTE SPLAT! (snowball-splat) ====================

  private getFenceY(lane: 0 | 1 | 2): number {
    if (lane === 0) return 188; // Back fence tier
    if (lane === 1) return 262; // Middle fence tier
    return 338; // Front fence tier
  }

  private updateWheatpasteSplat(dt: number): void {
    if (this.throwCooldown > 0) {
      this.throwCooldown = Math.max(0, this.throwCooldown - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    // Keyboard reticle steering
    const reticleSpeed = 350;
    if (this.keysPressed.has("arrowleft") || this.keysPressed.has("a")) {
      this.pointerX = clamp(this.pointerX - reticleSpeed * dt, 24, LOGICAL_WIDTH - 24);
    }
    if (this.keysPressed.has("arrowright") || this.keysPressed.has("d")) {
      this.pointerX = clamp(this.pointerX + reticleSpeed * dt, 24, LOGICAL_WIDTH - 24);
    }
    if (this.keysPressed.has("arrowup") || this.keysPressed.has("w")) {
      this.pointerY = clamp(this.pointerY - reticleSpeed * dt, 66, LOGICAL_HEIGHT - 30);
    }
    if (this.keysPressed.has("arrowdown") || this.keysPressed.has("s")) {
      this.pointerY = clamp(this.pointerY + reticleSpeed * dt, 66, LOGICAL_HEIGHT - 30);
    }

    // Spawn gallery targets across the 3 fence tiers
    const progress = clamp(this.elapsed / GAME_DURATION, 0, 1);
    this.targetSpawnTimer -= dt;
    if (this.targetSpawnTimer <= 0 && this.targets.length < 6) {
      const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      this.spawnGalleryTarget(lane);
      this.targetSpawnTimer = randRange(
        0.74 - progress * 0.24,
        1.18 - progress * 0.32
      );
    }

    // Update targets
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const tgt = this.targets[i];
      tgt.bobPhase += dt * 4.2;

      if (tgt.state === "rising") {
        tgt.popProgress = Math.min(1, tgt.popProgress + dt * 4.4);
        if (tgt.popProgress >= 1) tgt.state = "active";
      } else if (tgt.state === "active") {
        tgt.timer += dt;
        tgt.x += tgt.vx * dt;
        if (tgt.x < 56 || tgt.x > LOGICAL_WIDTH - 56) {
          tgt.vx = -tgt.vx;
          tgt.x = clamp(tgt.x, 56, LOGICAL_WIDTH - 56);
        }
        if (tgt.timer >= tgt.maxActiveTime) {
          tgt.state = "lowering";
        }
      } else if (tgt.state === "lowering") {
        tgt.popProgress = Math.max(0, tgt.popProgress - dt * 3.8);
        if (tgt.popProgress <= 0) {
          this.targets.splice(i, 1);
          continue;
        }
      } else if (tgt.state === "hit") {
        tgt.hitTimer += dt;
        tgt.popProgress = Math.max(0, 1 - tgt.hitTimer * 3.5);
        if (tgt.hitTimer >= 0.34) {
          this.targets.splice(i, 1);
          continue;
        }
      }
    }

    // Update arcing punk paint bombs
    for (let i = this.paintBombs.length - 1; i >= 0; i--) {
      const bomb = this.paintBombs[i];
      bomb.t += dt / bomb.duration;
      if (bomb.t >= 1) {
        this.resolvePaintBombImpact(bomb);
        this.paintBombs.splice(i, 1);
      }
    }

    // Fade wall ink-splatter decals slowly
    for (let i = this.splats.length - 1; i >= 0; i--) {
      this.splats[i].life -= dt;
      if (this.splats[i].life <= 0) {
        this.splats.splice(i, 1);
      }
    }
  }

  private spawnGalleryTarget(lane: 0 | 1 | 2): void {
    const roll = Math.random();
    let kind: GalleryTarget["kind"];
    let radius = 29;
    let vx = 0;
    let maxActiveTime = randRange(2.2, 3.3);

    if (roll < 0.16) {
      // Speedy Golden Boombox (+60!)
      kind = "boombox";
      radius = 27;
      vx = (Math.random() < 0.5 ? 1 : -1) * randRange(150, 215);
      maxActiveTime = randRange(1.75, 2.35);
    } else if (roll < 0.56) {
      // Spinning Vinyl Target (+25)
      kind = "vinyl";
      radius = 27;
      vx = (Math.random() < 0.5 ? 1 : -1) * randRange(75, 130);
      maxActiveTime = randRange(2.1, 3.0);
    } else {
      // Corporate Pop Billboard (+15)
      kind = "billboard";
      radius = 30;
      vx = (Math.random() < 0.5 ? 1 : -1) * randRange(20, 48);
      maxActiveTime = randRange(2.4, 3.4);
    }

    // Avoid direct overlap with existing targets on the same lane
    let x = randRange(80, LOGICAL_WIDTH - 80);
    for (let attempt = 0; attempt < 6; attempt++) {
      const tooClose = this.targets.some(
        (t) => t.lane === lane && Math.abs(t.x - x) < 92
      );
      if (!tooClose) break;
      x = randRange(80, LOGICAL_WIDTH - 80);
    }

    this.targets.push({
      id: this.nextEntityId++,
      kind,
      lane,
      x,
      y: this.getFenceY(lane),
      vx,
      radius,
      popProgress: 0,
      state: "rising",
      timer: 0,
      maxActiveTime,
      hitTimer: 0,
      bobPhase: randRange(0, Math.PI * 2),
      hitColor: PALETTE.crimson,
    });
  }

  private launchPaintBomb(targetX: number, targetY: number): void {
    if (this.throwCooldown > 0) return;
    this.throwCooldown = 0.14;

    const isCyan = this.nextBombIsCyan;
    this.nextBombIsCyan = !this.nextBombIsCyan;

    this.paintBombs.push({
      startX: LOGICAL_WIDTH / 2 + randRange(-24, 24),
      startY: LOGICAL_HEIGHT + 16,
      targetX: clamp(targetX, 20, LOGICAL_WIDTH - 20),
      targetY: clamp(targetY, 56, LOGICAL_HEIGHT - 24),
      t: 0,
      duration: 0.24,
      arcHeight: randRange(72, 108),
      color: isCyan ? PALETTE.cyan : PALETTE.crimson,
      accent: isCyan ? PALETTE.teal : PALETTE.burgundy,
    });
    this.playThrowSound();
  }

  private resolvePaintBombImpact(bomb: PaintBomb): void {
    const x = bomb.targetX;
    const y = bomb.targetY;

    // Leave persistent juicy ink-splatter decal on the brick wall
    this.splats.push({
      x,
      y,
      radius: randRange(18, 28),
      color: bomb.color,
      accent: bomb.accent,
      life: 6.5,
      maxLife: 6.5,
      seed: Math.random() * 1000,
    });
    if (this.splats.length > 26) {
      this.splats.shift();
    }

    this.playSplatSound();

    // Check front-to-back lanes so frontmost target wins
    let hitTarget: GalleryTarget | null = null;
    for (let lane = 2; lane >= 0; lane--) {
      for (const tgt of this.targets) {
        if (tgt.lane !== lane) continue;
        if (tgt.state === "hit" || tgt.popProgress < 0.3) continue;
        const centerY = tgt.y - tgt.popProgress * 46;
        const dx = x - tgt.x;
        const dy = y - centerY;
        const hitR = tgt.radius + 13;
        if (dx * dx + dy * dy <= hitR * hitR) {
          hitTarget = tgt;
          break;
        }
      }
      if (hitTarget) break;
    }

    if (hitTarget) {
      hitTarget.state = "hit";
      hitTarget.hitTimer = 0;
      hitTarget.hitColor = bomb.color;

      this.combo += 1;
      this.comboTimer = 2.6;
      const mult = comboMultiplier(this.combo);

      const basePts =
        hitTarget.kind === "boombox"
          ? 60
          : hitTarget.kind === "vinyl"
          ? 25
          : 15;
      const pts = basePts * mult;
      const color =
        hitTarget.kind === "boombox"
          ? PALETTE.goldBright
          : hitTarget.kind === "vinyl"
          ? PALETTE.cyan
          : PALETTE.cream;
      const label =
        hitTarget.kind === "boombox" ? `BOOMBOX +${pts}!` : `+${pts}!`;

      this.addScore(pts, x, y - 14, color, label);
      this.spawnRing(x, y, bomb.color, 16);
      this.spawnBurst(
        x,
        y,
        [bomb.color, bomb.accent, PALETTE.cream, PALETTE.gold],
        hitTarget.kind === "boombox" ? 24 : 15,
        hitTarget.kind === "boombox" ? "star" : "splat",
        hitTarget.kind === "boombox" ? 210 : 155,
        215
      );

      if (hitTarget.kind === "boombox") {
        this.triggerShake(5.5, 0.2);
        this.triggerFlash(PALETTE.gold, 0.2);
        this.playCatchSound(true);
      } else {
        this.playPopSound(this.combo);
      }
    } else {
      // Missed target -> juicy paint splat on brick wall, resets combo
      this.combo = 0;
      this.comboTimer = 0;
      this.spawnBurst(
        x,
        y,
        [bomb.color, bomb.accent, PALETTE.cream],
        10,
        "splat",
        115,
        240
      );
    }
  }

  // ==================== MASTER RENDER ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.28);
      ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
    }

    if (this.activeGame === "berry-catch") {
      this.renderVinylRescue(ctx);
    } else if (this.activeGame === "bubble-pop") {
      this.renderStaticBurst(ctx);
    } else if (this.activeGame === "snowball-splat") {
      this.renderWheatpasteSplat(ctx);
    }

    this.renderParticles(ctx);
    this.renderPopups(ctx);

    // Subtle photocopied zine halftone & vignette framing
    this.renderZineAtmosphere(ctx);

    // Screen flash
    if (this.flashColor && this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.restore();
    }

    this.renderHud(ctx);

    if (this.bannerTimer > 0 && !this.finished) {
      this.renderIntroBanner(ctx);
    }

    if (this.finished && this.finalResult) {
      this.renderGameOver(ctx, this.finalResult);
    }

    ctx.restore();
  }

  // ==================== RENDER GAME 1: VINYL RESCUE! ====================

  private renderVinylRescue(ctx: CanvasRenderingContext2D): void {
    // 1. Rainy twilight alley sky
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#100F16");
    sky.addColorStop(0.48, "#1E1926");
    sky.addColorStop(0.82, "#2E1E2B");
    sky.addColorStop(1, "#18151D");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Misty moon / alley haze
    const moonGlow = ctx.createRadialGradient(505, 82, 8, 505, 82, 120);
    moonGlow.addColorStop(0, "rgba(239, 230, 213, 0.24)");
    moonGlow.addColorStop(0.5, "rgba(72, 169, 166, 0.08)");
    moonGlow.addColorStop(1, "rgba(16, 15, 22, 0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(360, 0, 280, 220);

    // Crescent zine moon
    ctx.save();
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(505, 82, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#171420";
    ctx.beginPath();
    ctx.arc(514, 77, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Distant city roofline silhouettes
    ctx.fillStyle = "#17141E";
    ctx.fillRect(92, 145, 75, 230);
    ctx.fillRect(172, 185, 92, 190);
    ctx.fillRect(380, 168, 98, 205);
    ctx.fillRect(482, 132, 72, 240);

    // Hanging power lines across alley
    ctx.strokeStyle = "rgba(13, 11, 16, 0.78)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 112);
    ctx.quadraticCurveTo(320, 156, 566, 108);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(76, 128);
    ctx.quadraticCurveTo(320, 178, 566, 126);
    ctx.stroke();

    // Left & Right brick alley walls
    this.drawAlleyBuilding(ctx, 0, 56, 78, 326, true);
    this.drawAlleyBuilding(ctx, LOGICAL_WIDTH - 78, 48, 78, 334, false);

    // Flickering neon "45 RPM" sign on left building
    const neonFlicker =
      0.85 + 0.15 * Math.sin(this.elapsed * 9.5) * Math.cos(this.elapsed * 3.1);
    ctx.save();
    ctx.translate(82, 150);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, -4, -14, 58, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = neonFlicker;
    ctx.strokeStyle = PALETTE.crimson;
    ctx.lineWidth = 1.6;
    this.roundRect(ctx, -1, -11, 52, 22, 3);
    ctx.stroke();
    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.crimson;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("45 RPM", 25, 0);
    ctx.restore();

    // Wet alley asphalt ground
    const groundY = LOGICAL_HEIGHT - 44;
    const groundGrad = ctx.createLinearGradient(0, groundY, 0, LOGICAL_HEIGHT);
    groundGrad.addColorStop(0, "#24202B");
    groundGrad.addColorStop(1, "#121017");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundY, LOGICAL_WIDTH, 44);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(LOGICAL_WIDTH, groundY);
    ctx.stroke();

    // Puddle reflections on wet pavement
    ctx.fillStyle = "rgba(72, 169, 166, 0.15)";
    ctx.beginPath();
    ctx.ellipse(168, groundY + 22, 48, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(217, 54, 84, 0.14)";
    ctx.beginPath();
    ctx.ellipse(470, groundY + 26, 56, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Falling rain streaks
    this.renderRainOverlay(ctx, 0.9);

    // Falling items
    for (const item of this.vinylItems) {
      this.drawVinylItem(ctx, item);
    }

    // Active critter + record-store tote bag
    this.drawCritterWithTote(ctx);
  }

  private drawAlleyBuilding(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    isLeft: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = "#1D1822";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Subtle brick lines
    ctx.strokeStyle = "rgba(13, 11, 16, 0.45)";
    ctx.lineWidth = 1;
    for (let by = y + 14; by < y + h; by += 14) {
      ctx.beginPath();
      ctx.moveTo(x, by);
      ctx.lineTo(x + w, by);
      ctx.stroke();
    }

    // Lit amber & muted teal apartment windows
    const winX = isLeft ? x + 18 : x + 16;
    const rows = [y + 34, y + 104, y + 184, y + 252];
    rows.forEach((wy, idx) => {
      const lit = (idx + (isLeft ? 0 : 1)) % 2 === 0;
      ctx.fillStyle = lit
        ? idx === 1
          ? "rgba(72, 169, 166, 0.42)"
          : "rgba(232, 185, 73, 0.36)"
        : "#121018";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(winX, wy, 40, 32);
      ctx.strokeRect(winX, wy, 40, 32);
      // Window muntin cross
      ctx.beginPath();
      ctx.moveTo(winX + 20, wy);
      ctx.lineTo(winX + 20, wy + 32);
      ctx.moveTo(winX, wy + 16);
      ctx.lineTo(winX + 40, wy + 16);
      ctx.stroke();
    });
    ctx.restore();
  }

  private drawCritterWithTote(ctx: CanvasRenderingContext2D): void {
    const x = this.playerX;
    const baseY = LOGICAL_HEIGHT - 40;
    const tilt = clamp(this.playerVx * 0.00055, -0.18, 0.18);
    const squash = this.toteSquash;
    const hurtBlink =
      this.playerHurtTimer > 0 && Math.floor(this.playerHurtTimer * 18) % 2 === 0;

    ctx.save();
    ctx.translate(x, baseY);

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 42, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (hurtBlink) {
      ctx.globalAlpha = 0.55;
    }

    // Critter peeking right behind the tote bag (with live paintBrush filter!)
    ctx.save();
    ctx.translate(0, -34 - Math.abs(Math.sin(this.elapsed * 7)) * 2.5);
    ctx.rotate(tilt * 0.6);

    if (this.critterImgLoaded && this.critterImg) {
      ctx.save();
      ctx.filter = getPaintBrushFilter(this.critterBrush);
      ctx.drawImage(this.critterImg, -27, -27, 54, 54);
      ctx.restore();
    } else {
      // Hand-inked fallback critter silhouette
      ctx.save();
      ctx.filter = getPaintBrushFilter(this.critterBrush);
      ctx.fillStyle = this.critterColor;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ears
      ctx.beginPath();
      ctx.moveTo(-16, -12);
      ctx.lineTo(-22, -28);
      ctx.lineTo(-6, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, -12);
      ctx.lineTo(22, -28);
      ctx.lineTo(6, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Eyes
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(-7, -3, 3.2, 0, Math.PI * 2);
      ctx.arc(7, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.arc(-8, -4.2, 1.2, 0, Math.PI * 2);
      ctx.arc(6, -4.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Canvas Record-Store Tote Bag
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(tilt);
    ctx.scale(1 + squash * 0.18, 1 - squash * 0.14);

    // Burgundy canvas straps
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(-16, -14, 10, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, -14, 10, Math.PI, 0);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.burgundy;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-16, -14, 10, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, -14, 10, Math.PI, 0);
    ctx.stroke();

    // Bag body (aged cream canvas)
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-40, -16);
    ctx.lineTo(40, -16);
    ctx.lineTo(35, 16);
    ctx.lineTo(-35, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bag inner dark lip
    ctx.fillStyle = "#2A2430";
    ctx.fillRect(-35, -16, 70, 6);

    // Printed indie record-shop zine emblem on tote
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(-12, 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.crimson;
    ctx.beginPath();
    ctx.arc(-12, 2, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `bold 9px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("VINYL", 1, -1);
    ctx.fillStyle = PALETTE.burgundy;
    ctx.fillText("CLUB", 1, 8);

    ctx.restore();
    ctx.restore();
  }

  private drawVinylItem(ctx: CanvasRenderingContext2D, item: VinylItem): void {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rotation);

    if (item.kind === "vinyl") {
      // 7" Black Vinyl (+10)
      ctx.fillStyle = "#141218";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Grooves
      ctx.strokeStyle = "rgba(239, 230, 213, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius * 0.78, 0.2, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, item.radius * 0.58, Math.PI + 0.3, Math.PI * 1.9);
      ctx.stroke();

      // Burgundy/Cream center label
      ctx.fillStyle = PALETTE.crimson;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === "cdr") {
      // Burned CD-R (+20, iridescent glint)
      const grad = ctx.createLinearGradient(
        -item.radius,
        -item.radius,
        item.radius,
        item.radius
      );
      grad.addColorStop(0, "#D8E4E8");
      grad.addColorStop(0.32, PALETTE.cyan);
      grad.addColorStop(0.55, PALETTE.cream);
      grad.addColorStop(0.76, PALETTE.magenta);
      grad.addColorStop(1, "#B6C4CE");

      ctx.fillStyle = grad;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sharpie glint stripe
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.stroke();

      // Clear inner ring & spindle hole
      ctx.fillStyle = "#26222E";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (item.kind === "cassette") {
      // Golden Bootleg Cassette (+50 + glow)
      ctx.shadowColor = PALETTE.goldBright;
      ctx.shadowBlur = 14;
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      this.roundRect(ctx, -20, -13, 40, 26, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Cream label strip
      ctx.fillStyle = PALETTE.cream;
      ctx.fillRect(-16, -9, 32, 9);
      ctx.strokeStyle = PALETTE.burgundy;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-13, -5);
      ctx.lineTo(13, -5);
      ctx.stroke();

      // Tape window & twin reels
      ctx.fillStyle = PALETTE.charcoal;
      ctx.fillRect(-12, 2, 24, 7);
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.arc(-6, 5.5, 2.5, 0, Math.PI * 2);
      ctx.arc(6, 5.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === "box") {
      // Soggy Cardboard Box (hazard)
      ctx.fillStyle = "#7D6652";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      // Slightly droopy trapezoid
      ctx.beginPath();
      ctx.moveTo(-18, -14);
      ctx.lineTo(19, -12);
      ctx.lineTo(16, 16);
      ctx.lineTo(-19, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Water stain patch
      ctx.fillStyle = "rgba(28, 38, 44, 0.45)";
      ctx.beginPath();
      ctx.ellipse(5, 7, 11, 7, 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Peeling packing tape
      ctx.fillStyle = "#B8A689";
      ctx.fillRect(-17, -4, 34, 5);
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(6, 2);
      ctx.moveTo(6, -10);
      ctx.lineTo(-6, 2);
      ctx.stroke();
    } else {
      // Snapped Guitar String (hazard)
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-16, -12);
      ctx.lineTo(-4, -2);
      ctx.lineTo(-12, 8);
      ctx.lineTo(4, 2);
      ctx.lineTo(15, 13);
      ctx.stroke();

      ctx.strokeStyle = "#C9D3DC";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Warning spark on broken tip
      ctx.fillStyle = PALETTE.crimson;
      ctx.beginPath();
      ctx.arc(15, 13, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== RENDER GAME 2: STATIC BURST! ====================

  private renderStaticBurst(ctx: CanvasRenderingContext2D): void {
    // 1. Moody late-night TRIC soundboard / CRT glow backdrop
    const bg = ctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT * 0.45,
      30,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT * 0.5,
      390
    );
    bg.addColorStop(0, "#1B2930");
    bg.addColorStop(0.55, "#151620");
    bg.addColorStop(1, "#0E0D13");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle oscilloscope grid
    ctx.strokeStyle = "rgba(72, 169, 166, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = 40; gx < LOGICAL_WIDTH; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let gy = 40; gy < LOGICAL_HEIGHT; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(LOGICAL_WIDTH, gy);
      ctx.stroke();
    }

    // Live ambient oscilloscope wave across mid-screen
    ctx.save();
    ctx.strokeStyle = "rgba(110, 212, 206, 0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let wx = 0; wx <= LOGICAL_WIDTH; wx += 8) {
      const wy =
        LOGICAL_HEIGHT * 0.52 +
        Math.sin(wx * 0.025 + this.elapsed * 4.5) * 16 +
        Math.cos(wx * 0.06 - this.elapsed * 7) * 6;
      if (wx === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
    ctx.restore();

    // Bottom TRIC Soundboard Console silhouette with dancing LED VU meters
    const deckY = LOGICAL_HEIGHT - 54;
    ctx.fillStyle = "#191720";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.fillRect(0, deckY, LOGICAL_WIDTH, 54);
    ctx.beginPath();
    ctx.moveTo(0, deckY);
    ctx.lineTo(LOGICAL_WIDTH, deckY);
    ctx.stroke();

    // Channel fader grooves + LED VU meters
    for (let ch = 0; ch < 12; ch++) {
      const cx = 36 + ch * 52;
      const level =
        0.3 +
        0.65 *
          Math.abs(
            Math.sin(this.elapsed * (3.2 + (ch % 4) * 0.8) + ch * 1.1)
          );
      const bars = Math.floor(level * 6);

      // Fader track
      ctx.fillStyle = "#0E0C12";
      ctx.fillRect(cx - 3, deckY + 10, 6, 34);
      const knobY = deckY + 12 + (1 - level) * 24;
      ctx.fillStyle = PALETTE.creamDim;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - 8, knobY, 16, 7);
      ctx.strokeRect(cx - 8, knobY, 16, 7);

      // LED stack next to fader
      for (let b = 0; b < 6; b++) {
        const lit = b < bars;
        ctx.fillStyle = !lit
          ? "rgba(255,255,255,0.06)"
          : b >= 5
          ? PALETTE.crimson
          : b >= 3
          ? PALETTE.gold
          : PALETTE.teal;
        ctx.fillRect(cx + 12, deckY + 38 - b * 5, 7, 3.5);
      }
    }

    // Rising orbs
    for (const orb of this.orbs) {
      this.drawStaticOrb(ctx, orb);
    }

    // CRT scanlines
    ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
    for (let sy = 0; sy < LOGICAL_HEIGHT; sy += 4) {
      ctx.fillRect(0, sy, LOGICAL_WIDTH, 1.5);
    }

    // Reticle when using keyboard or hovering
    if (!this.finished) {
      this.drawZineReticle(ctx, this.pointerX, this.pointerY, PALETTE.cyan);
    }
  }

  private drawStaticOrb(ctx: CanvasRenderingContext2D, orb: StaticOrb): void {
    const pulse = 1 + Math.sin(this.elapsed * 6 + orb.phase) * 0.045;
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.scale(pulse, pulse);

    if (orb.kind === "soundwave") {
      // Teal Soundwave Orb (+10)
      const grad = ctx.createRadialGradient(
        -orb.radius * 0.3,
        -orb.radius * 0.3,
        3,
        0,
        0,
        orb.radius
      );
      grad.addColorStop(0, "rgba(110, 212, 206, 0.85)");
      grad.addColorStop(0.65, "rgba(45, 110, 115, 0.65)");
      grad.addColorStop(1, "rgba(20, 44, 52, 0.85)");

      ctx.fillStyle = grad;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner oscillating soundwave
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const span = orb.radius * 0.68;
      for (let px = -span; px <= span; px += 3) {
        const py =
          Math.sin(px * 0.28 + this.elapsed * 9 + orb.phase) *
          (orb.radius * 0.26);
        if (px === -span) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Glossy highlight
      ctx.fillStyle = "rgba(239, 230, 213, 0.55)";
      ctx.beginPath();
      ctx.ellipse(
        -orb.radius * 0.34,
        -orb.radius * 0.36,
        orb.radius * 0.22,
        orb.radius * 0.12,
        -0.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (orb.kind === "cassette") {
      // Fast Crimson/Magenta Neon Cassette (+35)
      ctx.shadowColor = PALETTE.magenta;
      ctx.shadowBlur = 14;
      ctx.fillStyle = PALETTE.crimson;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      this.roundRect(ctx, -23, -15, 46, 30, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Neon magenta rim
      ctx.strokeStyle = PALETTE.magenta;
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, -20, -12, 40, 24, 3);
      ctx.stroke();

      // Cream tape label
      ctx.fillStyle = PALETTE.cream;
      ctx.fillRect(-17, -10, 34, 9);

      // Tape window + spinning twin reels
      ctx.fillStyle = PALETTE.charcoal;
      ctx.fillRect(-13, 1, 26, 9);
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(-6.5, 5.5, 2.8, 0, Math.PI * 2);
      ctx.arc(6.5, 5.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (orb.kind === "metronome") {
      // Metronome Time Orb (+3s bonus!)
      ctx.shadowColor = PALETTE.gold;
      ctx.shadowBlur = 12;
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Metronome pyramid body
      ctx.fillStyle = PALETTE.burgundy;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(11, 10);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Swinging pendulum arm
      const swing = Math.sin(this.elapsed * 9 + orb.phase) * 0.55;
      ctx.save();
      ctx.translate(0, 7);
      ctx.rotate(swing);
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -18);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.fillRect(-3, -13, 6, 4);
      ctx.restore();

      // "+3s" tag
      ctx.font = `bold 9px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+3s", 0, 17);
    } else {
      // Spiky Feedback Sphere (-25, resets combo)
      const spikes = 10;
      ctx.fillStyle = PALETTE.burgundy;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let s = 0; s < spikes * 2; s++) {
        const ang = (s * Math.PI) / spikes + this.elapsed * 1.4;
        const r = s % 2 === 0 ? orb.radius + 6 : orb.radius - 5;
        const sx = Math.cos(ang) * r;
        const sy = Math.sin(ang) * r;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dark core & crackling warning X
      ctx.fillStyle = PALETTE.charcoal;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(6, 6);
      ctx.moveTo(6, -6);
      ctx.lineTo(-6, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ==================== RENDER GAME 3: WHEATPASTE SPLAT! ====================

  private renderWheatpasteSplat(ctx: CanvasRenderingContext2D): void {
    // 1. Twilight sky strip above the alley wall
    const sky = ctx.createLinearGradient(0, 0, 0, 86);
    sky.addColorStop(0, "#121018");
    sky.addColorStop(1, "#261E2B");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 86);

    // 2. Weathered brick alley wall
    const wallTop = 64;
    ctx.fillStyle = "#2A1F26";
    ctx.fillRect(0, wallTop, LOGICAL_WIDTH, LOGICAL_HEIGHT - wallTop);

    // Brick mortar pattern
    ctx.strokeStyle = "rgba(13, 11, 16, 0.55)";
    ctx.lineWidth = 1.5;
    const brickH = 20;
    const brickW = 48;
    for (let row = 0; row * brickH + wallTop < LOGICAL_HEIGHT; row++) {
      const y = wallTop + row * brickH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
      const offset = row % 2 === 0 ? 0 : brickW / 2;
      for (let x = offset; x < LOGICAL_WIDTH; x += brickW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + brickH);
        ctx.stroke();
      }
    }

    // Torn wheatpaste zine flyers pasted on the background wall
    this.drawBackgroundPoster(ctx, 74, 84, 62, 74, -0.06, "LIVE", "TRIC");
    this.drawBackgroundPoster(ctx, 494, 78, 66, 78, 0.05, "PUNK", "2003");

    // Persistent crimson & cyan ink-splatter decals on the brick wall
    for (const splat of this.splats) {
      this.drawWallSplatDecal(ctx, splat);
    }

    // Subtle alley rain behind/over the brick wall
    this.renderRainOverlay(ctx, 0.6);

    // 3 wooden fence tiers with depth-sorted pop-up targets
    const lanes: Array<0 | 1 | 2> = [0, 1, 2];
    for (const lane of lanes) {
      for (const tgt of this.targets) {
        if (tgt.lane === lane) {
          this.drawGalleryTarget(ctx, tgt);
        }
      }
      this.drawWoodenFenceTier(ctx, lane);
    }

    // Arcing Punk Paint Bombs in flight
    for (const bomb of this.paintBombs) {
      this.drawPaintBomb(ctx, bomb);
    }

    // Stencil crosshair reticle
    if (!this.finished) {
      const nextColor = this.nextBombIsCyan ? PALETTE.cyan : PALETTE.crimson;
      this.drawZineReticle(ctx, this.pointerX, this.pointerY, nextColor);
    }
  }

  private drawBackgroundPoster(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
    line1: string,
    line2: string
  ): void {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(239, 230, 213, 0.22)";
    ctx.strokeStyle = "rgba(13, 11, 16, 0.6)";
    ctx.lineWidth = 2;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeRect(-w / 2, -h / 2, w, h);

    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillStyle = "rgba(13, 11, 16, 0.55)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(line1, 0, -10);
    ctx.fillText(line2, 0, 10);
    ctx.restore();
  }

  private drawWallSplatDecal(
    ctx: CanvasRenderingContext2D,
    splat: SplatDecal
  ): void {
    const alpha = clamp(splat.life / Math.min(splat.maxLife, 1.5), 0, 1) * 0.85;
    ctx.save();
    ctx.translate(splat.x, splat.y);
    ctx.globalAlpha = alpha;

    // Main irregular ink blob
    ctx.fillStyle = splat.color;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const lobes = 10;
    for (let i = 0; i < lobes; i++) {
      const ang = (Math.PI * 2 * i) / lobes;
      const r =
        splat.radius * (0.65 + seededRand(splat.seed + i * 7.3) * 0.65);
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Paint drip running down the brick
    const dripLen = 10 + seededRand(splat.seed + 99) * 18;
    ctx.fillStyle = splat.accent;
    ctx.beginPath();
    ctx.roundRect(-3, splat.radius * 0.4, 6, dripLen, 3);
    ctx.fill();

    // Satellite droplets
    for (let d = 0; d < 5; d++) {
      const ang = seededRand(splat.seed + d * 19.1) * Math.PI * 2;
      const dist = splat.radius * (1.1 + seededRand(splat.seed + d * 31.7) * 0.7);
      const dr = 2.5 + seededRand(splat.seed + d * 43.3) * 4;
      ctx.fillStyle = d % 2 === 0 ? splat.color : splat.accent;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, dr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawWoodenFenceTier(
    ctx: CanvasRenderingContext2D,
    lane: 0 | 1 | 2
  ): void {
    const y = this.getFenceY(lane);
    const plankH = lane === 2 ? 84 : 44;
    const baseFill =
      lane === 0 ? "#2A2229" : lane === 1 ? "#352A30" : "#403136";
    const railFill =
      lane === 0 ? "#211A21" : lane === 1 ? "#2B2127" : "#34272B";

    ctx.save();
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    ctx.fillRect(0, y, LOGICAL_WIDTH, plankH);

    // Vertical wooden fence planks
    const plankW = lane === 0 ? 34 : lane === 1 ? 42 : 52;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    for (let px = 0; px < LOGICAL_WIDTH; px += plankW) {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + plankH);
      ctx.stroke();

      // Nail heads
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(px + plankW * 0.5, y + 10, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top wooden rail beam
    ctx.fillStyle = railFill;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    ctx.fillRect(0, y - 5, LOGICAL_WIDTH, 11);
    ctx.strokeRect(0, y - 5, LOGICAL_WIDTH, 11);
    ctx.restore();
  }

  private drawGalleryTarget(
    ctx: CanvasRenderingContext2D,
    tgt: GalleryTarget
  ): void {
    const lift = tgt.popProgress * 46;
    const bob = Math.sin(tgt.bobPhase) * 2.5;
    const cx = tgt.x;
    const cy = tgt.y - lift + bob;

    ctx.save();
    // Clip above the fence line so targets cleanly rise from behind the planks
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, tgt.y);
    ctx.clip();

    ctx.translate(cx, cy);
    if (tgt.state === "hit") {
      ctx.rotate(tgt.hitTimer * 5.2);
      ctx.scale(1 - tgt.hitTimer * 1.4, 1 - tgt.hitTimer * 1.4);
    }

    // Wooden mounting stick
    ctx.fillStyle = "#5C473C";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.fillRect(-4, 12, 8, 44);
    ctx.strokeRect(-4, 12, 8, 44);

    if (tgt.kind === "billboard") {
      // Corporate Pop Billboard (+15)
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      this.roundRect(ctx, -30, -24, 60, 44, 4);
      ctx.fill();
      ctx.stroke();

      // Sterile corporate header bar
      ctx.fillStyle = "#6B7C93";
      ctx.fillRect(-27, -21, 54, 13);
      ctx.font = `bold 8px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.cream;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("POP CORP™", 0, -14);

      // Fake corporate star/smiley
      ctx.fillStyle = "#E8B949";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 5, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(-4, 3, 1.8, 0, Math.PI * 2);
      ctx.arc(4, 3, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 5, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (tgt.kind === "vinyl") {
      // Spinning Vinyl Target (+25)
      ctx.save();
      ctx.rotate(this.elapsed * 4.5);
      ctx.fillStyle = "#16141C";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, tgt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Concentric target rings
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, tgt.radius * 0.7, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, tgt.radius * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Speedy Golden Boombox (+60!)
      ctx.shadowColor = PALETTE.goldBright;
      ctx.shadowBlur = 12;
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.8;
      this.roundRect(ctx, -31, -18, 62, 34, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Handle
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-18, -18);
      ctx.lineTo(-14, -27);
      ctx.lineTo(14, -27);
      ctx.lineTo(18, -18);
      ctx.stroke();

      // Twin speakers
      ctx.fillStyle = PALETTE.charcoal;
      ctx.beginPath();
      ctx.arc(-18, 0, 10, 0, Math.PI * 2);
      ctx.arc(18, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-18, 0, 4.5, 0, Math.PI * 2);
      ctx.arc(18, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      // Center cassette deck
      ctx.fillStyle = PALETTE.burgundy;
      ctx.fillRect(-6, -8, 12, 14);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -8, 12, 14);
    }

    // Paint splat on target if hit
    if (tgt.state === "hit") {
      ctx.fillStyle = tgt.hitColor;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPaintBomb(ctx: CanvasRenderingContext2D, bomb: PaintBomb): void {
    const t = clamp(bomb.t, 0, 1);
    const x = bomb.startX + (bomb.targetX - bomb.startX) * t;
    const linearY = bomb.startY + (bomb.targetY - bomb.startY) * t;
    const arc = Math.sin(t * Math.PI) * bomb.arcHeight;
    const y = linearY - arc;
    const radius = 16 * (1 - t * 0.45);

    ctx.save();
    // Trailing paint streak
    ctx.strokeStyle = bomb.color;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = radius * 0.65;
    ctx.lineCap = "round";
    const prevT = Math.max(0, t - 0.14);
    const px = bomb.startX + (bomb.targetX - bomb.startX) * prevT;
    const py =
      bomb.startY +
      (bomb.targetY - bomb.startY) * prevT -
      Math.sin(prevT * Math.PI) * bomb.arcHeight;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();

    // Paint bomb orb
    ctx.globalAlpha = 1;
    ctx.fillStyle = bomb.color;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular highlight
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(x - radius * 0.3, y - radius * 0.3, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ==================== SHARED OVERLAYS & HUD ====================

  private renderRainOverlay(
    ctx: CanvasRenderingContext2D,
    intensity: number
  ): void {
    ctx.save();
    ctx.strokeStyle = PALETTE.cream;
    ctx.lineWidth = 1.2;
    for (const r of this.rainDrops) {
      ctx.globalAlpha = r.alpha * intensity;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderZineAtmosphere(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // Subtle corner halftone dots
    ctx.fillStyle = "rgba(13, 11, 16, 0.28)";
    for (let y = 8; y < 72; y += 10) {
      for (let x = 8; x < 92 - y * 0.9; x += 10) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.arc(LOGICAL_WIDTH - x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft moody vignette
    const vig = ctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      LOGICAL_WIDTH * 0.32,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      LOGICAL_WIDTH * 0.62
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(10, 8, 14, 0.38)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Hand-inked inner frame border
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, LOGICAL_WIDTH - 4, LOGICAL_HEIGHT - 4);
    ctx.restore();
  }

  private drawZineReticle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.moveTo(-20, 0);
    ctx.lineTo(-8, 0);
    ctx.moveTo(8, 0);
    ctx.lineTo(20, 0);
    ctx.moveTo(0, -20);
    ctx.lineTo(0, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 20);
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.shape === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === "star") {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        this.drawStarPath(ctx, 5, p.size, p.size * 0.45);
        ctx.fill();
        ctx.stroke();
      } else if (p.shape === "confetti") {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1;
        ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7);
        ctx.strokeRect(
          -p.size * 0.65,
          -p.size * 0.35,
          p.size * 1.3,
          p.size * 0.7
        );
      } else if (p.shape === "spark") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.stroke();
      } else {
        // circle or splat droplet
        ctx.fillStyle = p.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderPopups(ctx: CanvasRenderingContext2D): void {
    for (const pop of this.popups) {
      const alpha = clamp(pop.life / (pop.maxLife * 0.55), 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(pop.scale, pop.scale);
      ctx.font = `bold 16px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = PALETTE.ink;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Left taped zine score slip
    const scoreScale = 1 + this.scoreBounce * 0.12;
    ctx.save();
    ctx.translate(16, 12);
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.fillRect(0, 0, 146, 36);
    ctx.strokeRect(0, 0, 146, 36);

    // Masking tape corner
    ctx.fillStyle = "rgba(216, 204, 184, 0.78)";
    ctx.fillRect(-5, -4, 20, 8);

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.burgundy;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("SCORE", 10, 5);

    ctx.save();
    ctx.translate(74, 24);
    ctx.scale(scoreScale, scoreScale);
    ctx.font = `bold 17px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(this.displayedScore).padStart(4, "0"), 0, 0);
    ctx.restore();
    ctx.restore();

    // Center timer pill (xerox charcoal & crimson warning under 8s)
    const urgent = this.timeLeft <= 8 && !this.finished;
    const secs = Math.ceil(this.timeLeft);
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, 30);
    ctx.fillStyle = urgent ? PALETTE.burgundy : PALETTE.charcoal;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    this.roundRect(ctx, -56, -18, 112, 36, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.fillStyle = urgent ? PALETTE.cream : PALETTE.cyan;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`00:${String(secs).padStart(2, "0")}`, 0, 1);
    ctx.restore();

    // Right status: Lives (Vinyl Rescue) or Combo Stamp
    if (this.activeGame === "berry-catch") {
      ctx.save();
      ctx.translate(LOGICAL_WIDTH - 144, 12);
      ctx.fillStyle = PALETTE.charcoal;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.fillRect(0, 0, 128, 36);
      ctx.strokeRect(0, 0, 128, 36);

      for (let i = 0; i < this.maxLives; i++) {
        const hx = 28 + i * 36;
        const alive = i < this.lives;
        this.drawHeartIcon(
          ctx,
          hx,
          19,
          9,
          alive ? PALETTE.crimson : "#3A3442"
        );
      }
      ctx.restore();
    }

    // Combo stamp badge
    const mult = comboMultiplier(this.combo);
    if (this.combo >= 2) {
      const bx =
        this.activeGame === "berry-catch"
          ? LOGICAL_WIDTH - 80
          : LOGICAL_WIDTH - 86;
      const by = this.activeGame === "berry-catch" ? 66 : 30;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-0.06);
      ctx.fillStyle = mult >= 3 ? PALETTE.gold : PALETTE.crimson;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.fillRect(-52, -14, 104, 28);
      ctx.strokeRect(-52, -14, 104, 28);

      ctx.font = `bold 13px ${FONT_MONO}`;
      ctx.fillStyle = mult >= 3 ? PALETTE.ink : PALETTE.cream;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`x${mult} STREAK ${this.combo}`, 0, 1);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderIntroBanner(ctx: CanvasRenderingContext2D): void {
    const alpha = clamp(this.bannerTimer / 0.45, 0, 1);
    let title = "VINYL RESCUE!";
    let sub = "CATCH 7\" VINYLS, CD-Rs & BOOTLEGS — DODGE SOGGY BOXES!";
    if (this.activeGame === "bubble-pop") {
      title = "STATIC BURST!";
      sub = "POP SOUNDWAVES, NEON TAPES & +3s METRONOMES — AVOID FEEDBACK!";
    } else if (this.activeGame === "snowball-splat") {
      title = "WHEATPASTE SPLAT!";
      sub = "CLICK TO THROW PAINT BOMBS AT BILLBOARDS, VINYLS & BOOMBOXES!";
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 12);
    ctx.rotate(-0.02);

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.fillRect(-256, -44, 512, 88);
    ctx.strokeRect(-256, -44, 512, 88);

    // Masking tape strips
    ctx.fillStyle = "rgba(140, 29, 53, 0.72)";
    ctx.fillRect(-264, -34, 24, 12);
    ctx.fillRect(240, 22, 24, 12);

    ctx.font = `900 32px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 0, -10);

    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.burgundy;
    ctx.fillText(sub, 0, 22);
    ctx.restore();
  }

  private renderGameOver(
    ctx: CanvasRenderingContext2D,
    result: MinigameResult
  ): void {
    const t = clamp(this.gameOverTime * 3.5, 0, 1);
    const scale = 0.85 + 0.15 * Math.sin((t * Math.PI) / 2);

    ctx.save();
    ctx.fillStyle = "rgba(13, 11, 16, 0.68)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
    ctx.scale(scale, scale);

    // Zine flyer card
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.fillRect(-176, -106, 352, 212);
    ctx.strokeRect(-176, -106, 352, 212);

    // Charcoal header bar
    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(-176, -106, 352, 46);

    ctx.font = `900 24px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.cream;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SETLIST COMPLETE!", 0, -82);

    if (result.isNewHigh) {
      ctx.save();
      ctx.translate(116, -50);
      ctx.rotate(0.14);
      ctx.fillStyle = PALETTE.crimson;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-52, -13, 104, 26);
      ctx.strokeRect(-52, -13, 104, 26);
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.cream;
      ctx.fillText("★ NEW HIGH ★", 0, 1);
      ctx.restore();
    }

    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.burgundy;
    ctx.fillText("FINAL SCORE", 0, -32);

    ctx.font = `900 38px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(String(result.score), 0, 8);

    // GP earned stamp
    ctx.fillStyle = PALETTE.tealDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, -96, 40, 192, 34, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(`+${result.gpEarned} GP EARNED`, 0, 58);

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.charcoalLight;
    ctx.fillText(`${this.critterName.toUpperCase()} // TRIC ARCADE ZINE`, 0, 90);

    ctx.restore();
  }

  // ==================== GEOMETRY HELPERS ====================

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  private drawStarPath(
    ctx: CanvasRenderingContext2D,
    points: number,
    outerR: number,
    innerR: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const ang = (i * Math.PI) / points - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
  }

  private drawHeartIcon(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.85);
    ctx.bezierCurveTo(
      -size * 1.25,
      size * 0.1,
      -size * 1.15,
      -size * 0.95,
      0,
      -size * 0.3
    );
    ctx.bezierCurveTo(
      size * 1.15,
      -size * 0.95,
      size * 1.25,
      size * 0.1,
      0,
      size * 0.85
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
