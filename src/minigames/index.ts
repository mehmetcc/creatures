/**
 * MinigameHost — owns the 640×420 arcade canvas and runs one MinigameRunner at a time.
 *
 * Responsibilities (game-specific logic lives in the runner files):
 * - canvas DPR setup, pointer/keyboard listeners, RAF loop
 * - shared juice: screen shake, flash, score ticker, particles, popups, rain
 * - HUD, intro banner, game-over card
 * - saving the result via store.recordMinigameResult()
 *
 * To add a game: implement MinigameRunner (see ./shared.ts) and register it in RUNNERS.
 */
import type { MinigameId, PaintBrushId } from "../types";
import { store } from "../store";
import {
  FONT_DISPLAY,
  FONT_MONO,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  clamp,
  createMinigameAudio,
  createRainDrops,
  getActiveCritter,
  lookupSpecies,
  randRange,
  readGameState,
  renderHud,
  renderIntroBanner,
  renderParticles,
  renderPopups,
  renderRainOverlay,
  renderZineAtmosphere,
  roundRect,
  spawnBurst,
  spawnPopup,
  spawnRing,
  spawnZineConfetti,
  updateParticles,
  updatePopups,
  updateRain,
  type CritterVisual,
  type FloatingText,
  type MinigameAudio,
  type MinigameRunner,
  type MinigameServices,
  type Particle,
  type RainDrop,
} from "./shared";
import { VinylRescueGame } from "./vinylRescue";
import { StaticBurstGame } from "./staticBurst";
import { WheatpasteSplatGame } from "./wheatpasteSplat";
import { PierCastGame } from "./pierCast";
import { SpinCycleGame } from "./spinCycle";
import { ConstellationTraceGame } from "./constellationTrace";
import { ReelFocusGame } from "./reelFocus";

export interface MinigameResult {
  game: MinigameId;
  score: number;
  gpEarned: number;
  isNewHigh: boolean;
}

const RUNNERS: Record<MinigameId, () => MinigameRunner> = {
  "berry-catch": () => new VinylRescueGame(),
  "bubble-pop": () => new StaticBurstGame(),
  "snowball-splat": () => new WheatpasteSplatGame(),
  "pier-cast": () => new PierCastGame(),
  "spin-cycle": () => new SpinCycleGame(),
  "constellation-trace": () => new ConstellationTraceGame(),
  "reel-focus": () => new ReelFocusGame(),
};

const GP_RATES: Record<MinigameId, number> = {
  "berry-catch": 0.45,
  "bubble-pop": 0.4,
  "snowball-splat": 0.45,
  "pier-cast": 0.45,
  "spin-cycle": 0.45,
  "constellation-trace": 0.45,
  "reel-focus": 0.45,
};

/** GP payout per game (0.4 for bubble-pop, 0.45 for all other games). */
function computeGp(game: MinigameId, score: number): number {
  return Math.max(15, Math.floor(score * GP_RATES[game]));
}

const PREVENT_DEFAULT_KEYS = new Set(["arrowleft", "arrowright", "arrowup", "arrowdown", " "]);

export class MinigameHost {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onFinish: (result: MinigameResult) => void;
  private readonly audio: MinigameAudio;
  private readonly services: MinigameServices;

  private runner: MinigameRunner | null = null;
  private running = false;
  private finished = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  // Shared juice state
  private displayedScore = 0;
  private scoreBounce = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private flashColor: string | null = null;
  private flashAlpha = 0;
  private bannerTimer = 1.3;
  private finalResult: MinigameResult | null = null;
  private gameOverTime = 0;
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];
  private rainDrops: RainDrop[] = createRainDrops();

  private critter: CritterVisual = {
    img: null,
    imgLoaded: false,
    color: PALETTE.crimson,
    name: "Critter",
    brush: "classic",
  };

  private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
  private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);
  private readonly onKeyDownBound = (e: KeyboardEvent): void => this.handleKeyDown(e);
  private readonly onKeyUpBound = (e: KeyboardEvent): void => this.handleKeyUp(e);

  constructor(canvas: HTMLCanvasElement, onFinish: (result: MinigameResult) => void) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("MinigameHost: Could not acquire 2D rendering context.");
    }
    this.ctx = context;
    this.onFinish = onFinish;
    this.audio = createMinigameAudio();
    this.services = {
      audio: this.audio,
      getCritterVisual: () => this.critter,
      triggerShake: (intensity, duration = 0.24) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeTime = Math.max(this.shakeTime, duration);
      },
      triggerFlash: (color, alpha = 0.26) => {
        this.flashColor = color;
        this.flashAlpha = alpha;
      },
      triggerScoreBounce: () => {
        this.scoreBounce = 1;
      },
      spawnPopup: (x, y, text, color, scale) =>
        spawnPopup(this.popups, x, y, text, color, scale),
      spawnBurst: (x, y, colors, count, shape, speed, gravity) =>
        spawnBurst(this.particles, x, y, colors, count, shape, speed, gravity),
      spawnRing: (x, y, color, size) => spawnRing(this.particles, x, y, color, size),
      renderRain: (ctx, intensity) => renderRainOverlay(ctx, this.rainDrops, intensity),
    };
    this.configureCanvas();
  }

  public start(game: MinigameId): void {
    this.stop();
    this.configureCanvas();

    this.finished = false;
    this.displayedScore = 0;
    this.scoreBounce = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.flashColor = null;
    this.flashAlpha = 0;
    this.bannerTimer = 1.3;
    this.finalResult = null;
    this.gameOverTime = 0;
    this.particles = [];
    this.popups = [];

    this.loadActiveCritter();

    const runner = RUNNERS[game]();
    runner.init(this.services);
    this.runner = runner;
    this.canvas.style.cursor = runner.cursor;

    this.running = true;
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
    this.canvas.style.cursor = "default";
  }

  // ---------------------------------------------------------------- setup

  private configureCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = LOGICAL_WIDTH * dpr;
    this.canvas.height = LOGICAL_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loadActiveCritter(): void {
    const visual: CritterVisual = {
      img: null,
      imgLoaded: false,
      color: PALETTE.crimson,
      name: "Critter",
      brush: "classic" as PaintBrushId,
    };
    this.critter = visual;

    const critter = getActiveCritter();
    if (!critter) return;

    visual.name = critter.name;
    visual.color = critter.badgeColor || PALETTE.crimson;
    visual.brush = critter.paintBrush || "classic";

    const info = lookupSpecies(critter.species);
    if (!info) return;
    visual.color = info.accentColor || visual.color;
    if (!info.sprite) return;

    const img = new Image();
    img.onload = () => {
      visual.img = img;
      visual.imgLoaded = true;
    };
    img.onerror = () => {
      visual.imgLoaded = false;
    };
    img.src = info.sprite;
  }

  // ---------------------------------------------------------------- input

  private attachEvents(): void {
    this.canvas.addEventListener("pointermove", this.onPointerMoveBound);
    this.canvas.addEventListener("pointerdown", this.onPointerDownBound);
    window.addEventListener("keydown", this.onKeyDownBound);
    window.addEventListener("keyup", this.onKeyUpBound);
  }

  private detachEvents(): void {
    this.canvas.removeEventListener("pointermove", this.onPointerMoveBound);
    this.canvas.removeEventListener("pointerdown", this.onPointerDownBound);
    window.removeEventListener("keydown", this.onKeyDownBound);
    window.removeEventListener("keyup", this.onKeyUpBound);
  }

  private canvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2 };
    }
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH, 0, LOGICAL_WIDTH),
      y: clamp(((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT, 0, LOGICAL_HEIGHT),
    };
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.runner) return;
    const pt = this.canvasCoords(e);
    this.runner.onPointerMove(pt.x, pt.y);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.running || this.finished || !this.runner) return;
    const pt = this.canvasCoords(e);
    this.runner.onPointerDown(pt.x, pt.y);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.running || this.finished || !this.runner) return;
    const key = e.key.toLowerCase();
    if (PREVENT_DEFAULT_KEYS.has(key)) e.preventDefault();
    this.runner.onKeyDown(key);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.runner?.onKeyUp(e.key.toLowerCase());
  }

  // ---------------------------------------------------------------- loop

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
    const runner = this.runner;
    if (!runner) return;

    const score = runner.getScore();
    if (this.displayedScore < score) {
      this.displayedScore = Math.min(
        score,
        this.displayedScore + Math.max(1, Math.ceil((score - this.displayedScore) * 12 * dt))
      );
    } else if (this.displayedScore > score) {
      this.displayedScore = score;
    }

    if (this.scoreBounce > 0) this.scoreBounce = Math.max(0, this.scoreBounce - dt * 5);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.5);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    updateRain(this.rainDrops, dt);
    updateParticles(this.particles, dt);
    updatePopups(this.popups, dt);

    if (this.finished) {
      this.gameOverTime += dt;
      return;
    }

    runner.update(dt);
    if (runner.isDone()) this.finishGame();
  }

  private finishGame(): void {
    const runner = this.runner;
    if (this.finished || !runner) return;
    this.finished = true;
    this.gameOverTime = 0;

    const game = runner.id;
    const score = runner.getScore();
    const gpEarned = computeGp(game, score);
    const prevHigh = readGameState()?.stats?.highScores?.[game] ?? 0;
    const isNewHigh = score > prevHigh && score > 0;

    store.recordMinigameResult(game, score, gpEarned);

    const result: MinigameResult = { game, score, gpEarned, isNewHigh };
    this.finalResult = result;

    spawnZineConfetti(this.particles);
    this.audio.callSfx("stamp", () => {
      this.audio.playTone(440, 660, 0.18, "triangle", 0.14);
      setTimeout(() => this.audio.playTone(660, 880, 0.24, "triangle", 0.14), 130);
    });

    this.onFinish(result);
  }

  // ---------------------------------------------------------------- render

  private render(): void {
    const runner = this.runner;
    if (!runner) return;
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.28);
      ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
    }

    runner.render(ctx, this.finished);
    renderParticles(ctx, this.particles);
    renderPopups(ctx, this.popups);
    renderZineAtmosphere(ctx);

    if (this.flashColor && this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.restore();
    }

    renderHud(ctx, {
      displayedScore: this.displayedScore,
      scoreBounce: this.scoreBounce,
      timeLeft: runner.getTimeLeft(),
      finished: this.finished,
      combo: runner.getCombo(),
      livesInfo: runner.getLives?.(),
    });

    if (this.bannerTimer > 0 && !this.finished) {
      renderIntroBanner(ctx, runner.introTitle, runner.introSubtitle, this.bannerTimer);
    }

    if (this.finished && this.finalResult) {
      this.renderGameOver(ctx, this.finalResult);
    }

    ctx.restore();
  }

  private renderGameOver(ctx: CanvasRenderingContext2D, result: MinigameResult): void {
    const t = clamp(this.gameOverTime * 3.5, 0, 1);
    const scale = 0.85 + 0.15 * Math.sin((t * Math.PI) / 2);

    ctx.save();
    ctx.fillStyle = "rgba(13, 11, 16, 0.68)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
    ctx.scale(scale, scale);

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.fillRect(-176, -106, 352, 212);
    ctx.strokeRect(-176, -106, 352, 212);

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

    ctx.fillStyle = PALETTE.tealDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    roundRect(ctx, -96, 40, 192, 34, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(`+${result.gpEarned} GP EARNED`, 0, 58);

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.charcoalLight;
    ctx.fillText(`${this.critter.name.toUpperCase()} // TRIC ARCADE`, 0, 90);

    ctx.restore();
  }
}
