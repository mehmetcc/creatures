import type {
  Critter,
  GameState,
  MinigameId,
  PaintBrushId,
  SpeciesId,
  SpeciesInfo,
} from "../types";
import { SPECIES } from "../data";
import { store } from "../store";
import { sfx } from "../audio";

export const LOGICAL_WIDTH = 640;
export const LOGICAL_HEIGHT = 420;
export const GAME_DURATION = 35;

// 2003 Peyton Sawyer / indie-punk / photocopied zine palette
export const PALETTE = {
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

export const FONT_MONO =
  '"Courier New", "Special Elite", "American Typewriter", monospace';
export const FONT_DISPLAY =
  '"Impact", "Arial Black", "Trebuchet MS", system-ui, sans-serif';

export interface Particle {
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

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export interface CritterVisual {
  img: HTMLImageElement | null;
  imgLoaded: boolean;
  color: string;
  name: string;
  brush: PaintBrushId;
}

export interface OptionalSfx {
  pop?: () => void;
  coin?: () => void;
  splat?: () => void;
  catch?: () => void;
  bad?: () => void;
  stamp?: () => void;
  click?: () => void;
  emote?: () => void;
}

export interface MinigameAudio {
  callSfx: (name: keyof OptionalSfx, fallbackTone?: () => void) => void;
  playTone: (
    freqStart: number,
    freqEnd: number,
    duration?: number,
    type?: OscillatorType,
    gainPeak?: number
  ) => void;
  playPopSound: (comboCount: number) => void;
  playCatchSound: (bonus?: boolean) => void;
  playBadSound: () => void;
  playThrowSound: () => void;
  playSplatSound: () => void;
}

export interface MinigameServices {
  audio: MinigameAudio;
  getCritterVisual: () => CritterVisual;
  triggerShake: (intensity: number, duration?: number) => void;
  triggerFlash: (color: string, alpha?: number) => void;
  triggerScoreBounce: () => void;
  spawnPopup: (
    x: number,
    y: number,
    text: string,
    color: string,
    scale?: number
  ) => void;
  spawnBurst: (
    x: number,
    y: number,
    colors: string[],
    count?: number,
    shape?: Particle["shape"],
    speed?: number,
    gravity?: number
  ) => void;
  spawnRing: (x: number, y: number, color: string, size?: number) => void;
  renderRain: (ctx: CanvasRenderingContext2D, intensity: number) => void;
}

export interface MinigameRunner {
  readonly id: MinigameId;
  readonly cursor: string;
  readonly introTitle: string;
  readonly introSubtitle: string;
  init(services: MinigameServices): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D, finished: boolean): void;
  onPointerMove(x: number, y: number): void;
  onPointerDown(x: number, y: number): void;
  onKeyDown(key: string): void;
  onKeyUp(key: string): void;
  getScore(): number;
  getTimeLeft(): number;
  getCombo(): number;
  getLives?(): { lives: number; maxLives: number };
  isDone(): boolean;
}

interface StoreAccess {
  getState?: () => GameState;
  state?: GameState;
  getActiveCritter?: () => Critter | null;
}

export function readGameState(): GameState | null {
  const s = store as unknown as StoreAccess;
  if (typeof s.getState === "function") {
    return s.getState();
  }
  if (s.state) {
    return s.state;
  }
  return null;
}

export function getActiveCritter(): Critter | null {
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

export function lookupSpecies(speciesId: SpeciesId): SpeciesInfo | undefined {
  const raw: unknown = SPECIES;
  if (Array.isArray(raw)) {
    return (raw as SpeciesInfo[]).find((sp) => sp.id === speciesId);
  }
  if (raw && typeof raw === "object") {
    return (raw as Record<string, SpeciesInfo>)[speciesId];
  }
  return undefined;
}

export function getPaintBrushFilter(brush: PaintBrushId): string {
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

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function comboMultiplier(combo: number): number {
  if (combo >= 12) return 4;
  if (combo >= 7) return 3;
  if (combo >= 3) return 2;
  return 1;
}

// ==================== AUDIO HELPER FACTORY ====================

export function createMinigameAudio(): MinigameAudio {
  let toneCtx: AudioContext | null = null;

  const callSfx = (name: keyof OptionalSfx, fallbackTone?: () => void): void => {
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
  };

  const playTone = (
    freqStart: number,
    freqEnd: number,
    duration = 0.1,
    type: OscillatorType = "sine",
    gainPeak = 0.11
  ): void => {
    const state = readGameState();
    if (state?.muted) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!toneCtx) {
        toneCtx = new AudioCtx();
      }
      if (toneCtx.state === "suspended") {
        void toneCtx.resume();
      }
      const now = toneCtx.currentTime;
      const osc = toneCtx.createOscillator();
      const gain = toneCtx.createGain();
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
      gain.connect(toneCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors on locked browsers
    }
  };

  const playPopSound = (comboCount: number): void => {
    const basePitch = 310 + Math.min(comboCount, 14) * 38;
    playTone(basePitch, basePitch * 1.5, 0.085, "triangle", 0.12);
  };

  const playCatchSound = (bonus = false): void => {
    if (bonus) {
      callSfx("coin", () => {
        playTone(540, 960, 0.16, "triangle", 0.13);
      });
      playTone(720, 1080, 0.14, "sine", 0.09);
    } else {
      callSfx("catch", () => {
        playTone(460, 680, 0.09, "triangle", 0.11);
      });
    }
  };

  const playBadSound = (): void => {
    callSfx("bad", () => {
      playTone(210, 88, 0.2, "sawtooth", 0.12);
    });
  };

  const playThrowSound = (): void => {
    playTone(300, 140, 0.08, "triangle", 0.07);
  };

  const playSplatSound = (): void => {
    callSfx("splat", () => {
      playTone(190, 95, 0.11, "sawtooth", 0.09);
    });
  };

  return {
    callSfx,
    playTone,
    playPopSound,
    playCatchSound,
    playBadSound,
    playThrowSound,
    playSplatSound,
  };
}

// ==================== RAIN, PARTICLES & FLOATING TEXT ====================

export function createRainDrops(): RainDrop[] {
  const rainDrops: RainDrop[] = [];
  for (let i = 0; i < 64; i++) {
    rainDrops.push({
      x: randRange(-40, LOGICAL_WIDTH + 40),
      y: randRange(0, LOGICAL_HEIGHT),
      len: randRange(10, 22),
      speed: randRange(260, 420),
      alpha: randRange(0.12, 0.34),
    });
  }
  return rainDrops;
}

export function updateRain(rainDrops: RainDrop[], dt: number): void {
  for (let i = 0; i < rainDrops.length; i++) {
    const r = rainDrops[i];
    r.x -= r.speed * 0.22 * dt;
    r.y += r.speed * dt;
    if (r.y > LOGICAL_HEIGHT + 24) {
      r.y = randRange(-36, -6);
      r.x = randRange(-20, LOGICAL_WIDTH + 80);
    }
  }
}

export function renderRainOverlay(
  ctx: CanvasRenderingContext2D,
  rainDrops: RainDrop[],
  intensity: number
): void {
  ctx.save();
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 1.2;
  for (const r of rainDrops) {
    ctx.globalAlpha = r.alpha * intensity;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
    ctx.stroke();
  }
  ctx.restore();
}

export function spawnPopup(
  popups: FloatingText[],
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
): void {
  popups.push({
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

export function spawnBurst(
  particles: Particle[],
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
    particles.push({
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

export function spawnRing(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  size = 16
): void {
  particles.push({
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

export function spawnZineConfetti(particles: Particle[]): void {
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
    particles.push({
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

export function updateParticles(particles: Particle[], dt: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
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

export function updatePopups(popups: FloatingText[], dt: number): void {
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.life -= dt;
    if (pop.life <= 0) {
      popups.splice(i, 1);
      continue;
    }
    pop.y += pop.vy * dt;
    pop.vy *= 0.94;
  }
}

export function renderParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[]
): void {
  for (const p of particles) {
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
      drawStarPath(ctx, 5, p.size, p.size * 0.45);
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

export function renderPopups(
  ctx: CanvasRenderingContext2D,
  popups: FloatingText[]
): void {
  for (const pop of popups) {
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

// ==================== SHARED ZINE OVERLAYS & HUD ====================

export function renderZineAtmosphere(ctx: CanvasRenderingContext2D): void {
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

export function drawZineReticle(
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

export interface HudRenderState {
  displayedScore: number;
  scoreBounce: number;
  timeLeft: number;
  finished: boolean;
  combo: number;
  livesInfo?: { lives: number; maxLives: number };
}

export function renderHud(
  ctx: CanvasRenderingContext2D,
  hud: HudRenderState
): void {
  ctx.save();

  // Left taped zine score slip
  const scoreScale = 1 + hud.scoreBounce * 0.12;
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
  ctx.fillText(String(hud.displayedScore).padStart(4, "0"), 0, 0);
  ctx.restore();
  ctx.restore();

  // Center timer pill (xerox charcoal & crimson warning under 8s)
  const urgent = hud.timeLeft <= 8 && !hud.finished;
  const secs = Math.ceil(hud.timeLeft);
  ctx.save();
  ctx.translate(LOGICAL_WIDTH / 2, 30);
  ctx.fillStyle = urgent ? PALETTE.burgundy : PALETTE.charcoal;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.8;
  roundRect(ctx, -56, -18, 112, 36, 4);
  ctx.fill();
  ctx.stroke();

  ctx.font = `bold 18px ${FONT_MONO}`;
  ctx.fillStyle = urgent ? PALETTE.cream : PALETTE.cyan;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`00:${String(secs).padStart(2, "0")}`, 0, 1);
  ctx.restore();

  // Right status: Lives (Vinyl Rescue) or Combo Stamp
  if (hud.livesInfo) {
    ctx.save();
    ctx.translate(LOGICAL_WIDTH - 144, 12);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.fillRect(0, 0, 128, 36);
    ctx.strokeRect(0, 0, 128, 36);

    for (let i = 0; i < hud.livesInfo.maxLives; i++) {
      const hx = 28 + i * 36;
      const alive = i < hud.livesInfo.lives;
      drawHeartIcon(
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
  const mult = comboMultiplier(hud.combo);
  if (hud.combo >= 2) {
    const bx = hud.livesInfo ? LOGICAL_WIDTH - 80 : LOGICAL_WIDTH - 86;
    const by = hud.livesInfo ? 66 : 30;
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
    ctx.fillText(`x${mult} STREAK ${hud.combo}`, 0, 1);
    ctx.restore();
  }

  ctx.restore();
}

export function renderIntroBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  bannerTimer: number
): void {
  const alpha = clamp(bannerTimer / 0.45, 0, 1);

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
  ctx.fillText(subtitle, 0, 22);
  ctx.restore();
}

// ==================== GEOMETRY HELPERS ====================

export function roundRect(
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

export function drawStarPath(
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

export function drawHeartIcon(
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
