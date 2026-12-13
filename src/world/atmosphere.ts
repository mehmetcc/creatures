import type { Hotspot, RoomDef, RoomId, WeatherKind } from "../types";
import { store } from "../store";
import { dayPhaseGrade, getDayPhase } from "./dayPhase";
import { buildPresenceContext, matchesAvailability } from "./localPresence";
import { getSeason, seasonPalette } from "./season";

export const CANVAS_W = 800;
export const CANVAS_H = 520;

// Attic Studio pinned Zine Sketch Polaroid placement
export const POLAROID_CENTER_X = 370;
export const POLAROID_CENTER_Y = 128;
export const POLAROID_W = 96;
export const POLAROID_H = 86;

// Pinned world-photo polaroid sits beside the sketch
export const PHOTO_POLAROID_CENTER_X = 480;
export const PHOTO_POLAROID_CENTER_Y = 132;

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
  isBokeh: boolean;
}

export interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
}

export interface FogBank {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speedX: number;
  alpha: number;
  phase: number;
}

export interface FireflyMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  pulseSpeed: number;
  color: string;
}

export interface PollenMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  alpha: number;
}

export interface PuddleRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface AtmosphereState {
  motes: AmbientMote[];
  raindrops: RainDrop[];
  snowflakes: SnowFlake[];
  fogBanks: FogBank[];
  fireflies: FireflyMote[];
  pollen: PollenMote[];
  puddleRipples: PuddleRipple[];
  lightningTimer: number;
  lightningAlpha: number;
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

export function isOutdoorRoom(roomId: RoomId): boolean {
  return (
    roomId === "plaza" ||
    roomId === "cove" ||
    roomId === "overlook" ||
    roomId === "drivein"
  );
}

export function initWeatherAndMotes(roomId: RoomId): AtmosphereState {
  const state: AtmosphereState = {
    motes: [],
    raindrops: [],
    snowflakes: [],
    fogBanks: [],
    fireflies: [],
    pollen: [],
    puddleRipples: [],
    lightningTimer: randRange(7, 13),
    lightningAlpha: 0,
  };

  if (isOutdoorRoom(roomId)) {
    // Rain & Storm pool (rain uses first 60, storm uses all 96)
    for (let i = 0; i < 96; i++) {
      state.raindrops.push({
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
      state.snowflakes.push({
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
      state.fogBanks.push({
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
      state.fireflies.push({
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

    // Sunlit pollen drifting up through the afternoon light
    for (let i = 0; i < 34; i++) {
      state.pollen.push({
        x: randRange(10, CANVAS_W - 10),
        y: randRange(20, CANVAS_H - 30),
        vx: randRange(-6, 10),
        vy: randRange(-16, -5),
        radius: randRange(0.9, 2.2),
        phase: randRange(0, Math.PI * 2),
        alpha: randRange(0.18, 0.42),
      });
    }

    // Subtle room-specific ambient motes
    for (let i = 0; i < 12; i++) {
      state.motes.push({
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
      state.motes.push({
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
      state.motes.push({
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
      state.motes.push({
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
      state.motes.push({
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

  return state;
}

export function updateWeatherAndMotes(
  state: AtmosphereState,
  room: RoomDef,
  weatherKind: WeatherKind,
  dt: number,
  elapsedTime: number
): void {
  if (isOutdoorRoom(room.id)) {
    if (weatherKind === "rain" || weatherKind === "storm") {
      const isStorm = weatherKind === "storm";
      const activeCount = isStorm ? state.raindrops.length : Math.min(60, state.raindrops.length);
      const speedMult = isStorm ? 1.38 : 1.0;
      const slant = isStorm ? 0.34 : 0.24;

      for (let i = 0; i < activeCount; i++) {
        const drop = state.raindrops[i];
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
      if (Math.random() < dt * rippleRate && state.puddleRipples.length < maxRipples) {
        state.puddleRipples.push({
          x: randRange(60, Math.max(61, room.worldWidth - 60)),
          y: randRange(room.walkBounds.minY + 12, room.walkBounds.maxY - 8),
          radius: 2,
          maxRadius: randRange(12, isStorm ? 25 : 22),
          life: rippleLife,
          maxLife: rippleLife,
        });
      }

      if (isStorm) {
        if (state.lightningAlpha > 0) {
          state.lightningAlpha = Math.max(0, state.lightningAlpha - dt * 0.55);
        }
        state.lightningTimer -= dt;
        if (state.lightningTimer <= 0) {
          state.lightningAlpha = 0.16;
          state.lightningTimer = randRange(7, 13);
        }
      } else {
        state.lightningAlpha = 0;
      }
    } else {
      state.lightningAlpha = 0;
    }

    if (weatherKind === "snow") {
      for (const flake of state.snowflakes) {
        flake.y += flake.speedY * dt;
        flake.x +=
          Math.sin(elapsedTime * flake.swayFreq + flake.phase) * flake.swayAmp * dt - 6 * dt;
        if (flake.y > CANVAS_H + 10) {
          flake.y = randRange(-18, -4);
          flake.x = randRange(-10, CANVAS_W + 10);
        }
        if (flake.x < -14) flake.x = CANVAS_W + 12;
        if (flake.x > CANVAS_W + 14) flake.x = -12;
      }
    } else if (weatherKind === "overcast") {
      for (const bank of state.fogBanks) {
        bank.x += bank.speedX * dt;
        if (bank.speedX > 0 && bank.x - bank.rx > CANVAS_W + 40) {
          bank.x = -bank.rx - 40;
        } else if (bank.speedX < 0 && bank.x + bank.rx < -40) {
          bank.x = CANVAS_W + bank.rx + 40;
        }
      }
    } else if (weatherKind === "clear") {
      for (const fly of state.fireflies) {
        fly.x += (fly.vx + Math.sin(elapsedTime * 0.9 + fly.phase) * 9) * dt;
        fly.y += (fly.vy + Math.cos(elapsedTime * 1.1 + fly.phase) * 7) * dt;
        if (fly.x < 14) fly.x = CANVAS_W - 14;
        if (fly.x > CANVAS_W - 14) fly.x = 14;
        if (fly.y < 24) fly.y = CANVAS_H - 45;
        if (fly.y > CANVAS_H - 40) fly.y = 28;
      }
    } else if (weatherKind === "sunny") {
      for (const mote of state.pollen) {
        mote.x += (mote.vx + Math.sin(elapsedTime * 0.6 + mote.phase) * 5) * dt;
        mote.y += mote.vy * dt;
        if (mote.x < -12) mote.x = CANVAS_W + 12;
        if (mote.x > CANVAS_W + 12) mote.x = -12;
        if (mote.y < -12) mote.y = CANVAS_H + 12;
        if (mote.y > CANVAS_H + 12) mote.y = -12;
      }
    }

    // Always finish fading out any active puddle ripples cleanly
    for (let i = state.puddleRipples.length - 1; i >= 0; i--) {
      const pr = state.puddleRipples[i];
      pr.life -= dt;
      const progress = 1 - pr.life / pr.maxLife;
      pr.radius = 2 + (pr.maxRadius - 2) * progress;
      if (pr.life <= 0) state.puddleRipples.splice(i, 1);
    }
  } else {
    state.lightningAlpha = 0;
  }

  // Update ambient bokeh & dust motes
  for (const m of state.motes) {
    m.x += m.vx * dt + Math.sin(elapsedTime * 1.1 + m.phase) * (m.isBokeh ? 4 : 7) * dt;
    m.y += m.vy * dt;
    if (m.x < 10) m.x = CANVAS_W - 10;
    if (m.x > CANVAS_W - 10) m.x = 10;
    if (m.y < 12) m.y = m.isBokeh ? 190 : CANVAS_H - 30;
    if (m.y > (m.isBokeh ? 220 : CANVAS_H - 20)) m.y = 16;
  }
}

export function renderBackgroundWeatherWash(
  ctx: CanvasRenderingContext2D,
  room: RoomDef,
  weatherKind: WeatherKind
): void {
  ctx.save();
  const width = room.worldWidth;
  if (isOutdoorRoom(room.id)) {
    if (weatherKind === "rain") {
      // Cool slate-indigo twilight wash
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(24, 34, 66, 0.24)");
      grad.addColorStop(1, "rgba(15, 23, 42, 0.16)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    } else if (weatherKind === "sunny") {
      // Daylight exposure lift: cool sky at the top, warm sun through the scene
      ctx.globalCompositeOperation = "screen";
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(128, 186, 230, 0.24)");
      grad.addColorStop(0.4, "rgba(255, 222, 160, 0.2)");
      grad.addColorStop(1, "rgba(255, 186, 110, 0.14)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    } else if (weatherKind === "clear") {
      // Warm amber-rose golden dusk atmospheric glow
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(251, 146, 60, 0.15)");
      grad.addColorStop(0.45, "rgba(244, 114, 152, 0.11)");
      grad.addColorStop(1, "rgba(42, 24, 38, 0.1)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    } else if (weatherKind === "overcast") {
      // Cool desaturated silver-sage misty wash
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(148, 163, 158, 0.2)");
      grad.addColorStop(0.6, "rgba(116, 130, 128, 0.14)");
      grad.addColorStop(1, "rgba(38, 44, 48, 0.14)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    } else if (weatherKind === "snow") {
      // Crisp pale-blue midnight winter wash
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(147, 197, 253, 0.16)");
      grad.addColorStop(0.55, "rgba(59, 102, 168, 0.12)");
      grad.addColorStop(1, "rgba(18, 28, 52, 0.18)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    } else if (weatherKind === "storm") {
      // Deep plum-charcoal twilight wash
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, "rgba(28, 14, 44, 0.34)");
      grad.addColorStop(0.6, "rgba(20, 14, 32, 0.26)");
      grad.addColorStop(1, "rgba(12, 10, 22, 0.32)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, CANVAS_H);
    }
  } else {
    // Base cozy indoor wash; sunny warms the room instead of darkening it
    if (weatherKind === "sunny") {
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(255, 214, 150, 0.12)";
    } else {
      ctx.fillStyle =
        room.id === "arcade"
          ? "rgba(18, 12, 32, 0.14)"
          : "rgba(24, 16, 28, 0.08)";
    }
    ctx.fillRect(0, 0, width, CANVAS_H);
  }

  // Time-of-day grade layered over whatever the weather is doing.
  const grade = dayPhaseGrade(getDayPhase());
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = isOutdoorRoom(room.id) ? 1 : 0.55;
  ctx.fillStyle = grade.tint;
  ctx.fillRect(0, 0, width, CANVAS_H);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function renderPuddleRipples(
  ctx: CanvasRenderingContext2D,
  state: AtmosphereState,
  isStorm = false
): void {
  ctx.save();
  for (const pr of state.puddleRipples) {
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

function renderRainStreaks(
  ctx: CanvasRenderingContext2D,
  raindrops: RainDrop[],
  isStorm: boolean
): void {
  ctx.save();
  ctx.lineWidth = isStorm ? 1.3 : 1.1;
  ctx.lineCap = "round";
  const count = isStorm ? raindrops.length : Math.min(60, raindrops.length);
  const slant = isStorm ? 0.34 : 0.24;
  const lenMult = isStorm ? 1.25 : 1.0;

  for (let i = 0; i < count; i++) {
    const drop = raindrops[i];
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

function renderLightningFlash(ctx: CanvasRenderingContext2D, lightningAlpha: number): void {
  if (lightningAlpha <= 0.002) return;
  ctx.save();
  const grad = ctx.createRadialGradient(
    CANVAS_W * 0.52,
    CANVAS_H * 0.14,
    20,
    CANVAS_W * 0.52,
    CANVAS_H * 0.28,
    CANVAS_W * 0.78
  );
  grad.addColorStop(0, `rgba(232, 236, 255, ${lightningAlpha.toFixed(3)})`);
  grad.addColorStop(0.6, `rgba(196, 181, 253, ${(lightningAlpha * 0.55).toFixed(3)})`);
  grad.addColorStop(1, "rgba(196, 181, 253, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();
}

function renderSnowflakes(
  ctx: CanvasRenderingContext2D,
  snowflakes: SnowFlake[],
  elapsedTime: number
): void {
  ctx.save();
  for (const flake of snowflakes) {
    const twinkle = 0.78 + 0.22 * Math.sin(elapsedTime * 2.1 + flake.phase);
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

function renderFogBanks(
  ctx: CanvasRenderingContext2D,
  fogBanks: FogBank[],
  elapsedTime: number
): void {
  ctx.save();
  for (const bank of fogBanks) {
    const breathe = 0.85 + 0.15 * Math.sin(elapsedTime * 0.6 + bank.phase);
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

function renderGoldenDuskGlow(ctx: CanvasRenderingContext2D): void {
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

function renderFireflies(
  ctx: CanvasRenderingContext2D,
  fireflies: FireflyMote[],
  elapsedTime: number
): void {
  ctx.save();
  for (const fly of fireflies) {
    const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsedTime * fly.pulseSpeed + fly.phase));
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

function renderSunRays(
  ctx: CanvasRenderingContext2D,
  elapsedTime: number,
  strength: number
): void {
  if (strength <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const drift = Math.sin(elapsedTime * 0.07) * 22;
  const beams = [
    { x: -120 + drift, w: 150, alpha: 0.1 },
    { x: 60 + drift * 0.7, w: 80, alpha: 0.075 },
    { x: 230 + drift * 0.4, w: 180, alpha: 0.055 },
  ];

  for (const beam of beams) {
    const alpha = beam.alpha * strength;
    const grad = ctx.createLinearGradient(
      beam.x,
      0,
      beam.x + 360,
      CANVAS_H
    );
    grad.addColorStop(0, `rgba(255, 240, 196, ${alpha.toFixed(3)})`);
    grad.addColorStop(
      0.55,
      `rgba(255, 224, 166, ${(alpha * 0.45).toFixed(3)})`
    );
    grad.addColorStop(1, "rgba(255, 224, 166, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(beam.x, 0);
    ctx.lineTo(beam.x + beam.w, 0);
    ctx.lineTo(beam.x + beam.w + 260, CANVAS_H);
    ctx.lineTo(beam.x + 200, CANVAS_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderSunFlare(
  ctx: CanvasRenderingContext2D,
  elapsedTime: number,
  strength: number
): void {
  if (strength <= 0.02) return;
  const cx = CANVAS_W * 0.78 + Math.sin(elapsedTime * 0.05) * 9;
  const cy = CANVAS_H * 0.16;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 150);
  glow.addColorStop(0, `rgba(255, 246, 210, ${(0.3 * strength).toFixed(3)})`);
  glow.addColorStop(
    0.35,
    `rgba(255, 218, 148, ${(0.14 * strength).toFixed(3)})`
  );
  glow.addColorStop(1, "rgba(255, 218, 148, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 150, cy - 150, 300, 300);
  ctx.restore();
}

function renderPollen(
  ctx: CanvasRenderingContext2D,
  pollen: PollenMote[],
  elapsedTime: number,
  intensity = 1
): void {
  const palette = seasonPalette(getSeason());
  const count = Math.min(
    pollen.length,
    Math.round(pollen.length * palette.density * intensity)
  );
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const mote = pollen[i];
    const twinkle = 0.55 + 0.45 * Math.sin(elapsedTime * 1.5 + mote.phase);
    ctx.globalAlpha = mote.alpha * twinkle;
    ctx.fillStyle = i % 3 === 0 ? palette.secondary : palette.particle;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderWeatherOverlay(
  ctx: CanvasRenderingContext2D,
  state: AtmosphereState,
  weatherKind: WeatherKind,
  elapsedTime: number
): void {
  switch (weatherKind) {
    case "rain":
      renderRainStreaks(ctx, state.raindrops, false);
      break;
    case "storm":
      renderRainStreaks(ctx, state.raindrops, true);
      renderLightningFlash(ctx, state.lightningAlpha);
      break;
    case "snow":
      renderSnowflakes(ctx, state.snowflakes, elapsedTime);
      break;
    case "overcast":
      renderFogBanks(ctx, state.fogBanks, elapsedTime);
      renderPollen(ctx, state.pollen, elapsedTime, 0.4);
      break;
    case "sunny": {
      const strength = dayPhaseGrade(getDayPhase()).sunStrength;
      renderSunRays(ctx, elapsedTime, strength);
      renderSunFlare(ctx, elapsedTime, strength);
      renderPollen(ctx, state.pollen, elapsedTime);
      break;
    }
    case "clear":
      renderGoldenDuskGlow(ctx);
      renderFireflies(ctx, state.fireflies, elapsedTime);
      renderPollen(ctx, state.pollen, elapsedTime * 0.7, 0.5);
      break;
  }
}

export function renderAmbientMotes(
  ctx: CanvasRenderingContext2D,
  state: AtmosphereState,
  elapsedTime: number
): void {
  ctx.save();
  for (const m of state.motes) {
    const twinkle = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(elapsedTime * 2.2 + m.phase));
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

export function renderIndoorWindowTint(
  ctx: CanvasRenderingContext2D,
  weatherKind: WeatherKind
): void {
  ctx.save();
  let tint = "rgba(56, 82, 130, 0.08)";
  switch (weatherKind) {
    case "sunny":
      // Strong warm daylight falling through the windows
      tint = "rgba(255, 208, 138, 0.14)";
      break;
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

export function renderFilmVignette(
  ctx: CanvasRenderingContext2D,
  weatherKind?: WeatherKind
): void {
  const sunny = weatherKind === "sunny";
  ctx.save();
  const grad = ctx.createRadialGradient(
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.3,
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.68
  );
  grad.addColorStop(0, sunny ? "rgba(255, 220, 160, 0)" : "rgba(18, 13, 28, 0)");
  grad.addColorStop(
    0.7,
    sunny ? "rgba(176, 118, 58, 0.05)" : "rgba(18, 13, 28, 0.14)"
  );
  grad.addColorStop(
    1,
    sunny ? "rgba(118, 72, 32, 0.16)" : "rgba(12, 9, 20, 0.42)"
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();
}

export function renderHotspots(
  ctx: CanvasRenderingContext2D,
  room: RoomDef,
  hoveredHotspot: Hotspot | null,
  elapsedTime: number
): void {
  const presence = buildPresenceContext(
    new Date(),
    store.getState().weather.kind
  );
  for (const hs of room.hotspots) {
    if (!matchesAvailability(hs.when, presence, hs.id)) continue;
    const hovered = hoveredHotspot?.id === hs.id;
    const bob = Math.sin(elapsedTime * 2.4 + hs.x * 0.03) * 2.0;
    const isTeal =
      hs.action.type === "minigame" ||
      hs.action.type === "shop" ||
      hs.action.type === "sketch" ||
      hs.action.type === "tea";
    const isGold =
      hs.action.type === "wish" ||
      hs.action.type === "jelly" ||
      hs.action.type === "movie";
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
    const pulse = 0.65 + 0.35 * Math.sin(elapsedTime * 3.0 + hs.x * 0.04);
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
      const px = clamp(pinX - pillW / 2, 8, room.worldWidth - pillW - 8);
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

export function hasActiveSketchInDen(roomId: RoomId): boolean {
  if (roomId !== "den") return false;
  const state = store.getState();
  if (!state.activeSketchId) return false;
  return state.sketches.some((s) => s.id === state.activeSketchId);
}

export function isPointInPolaroid(roomId: RoomId, x: number, y: number): boolean {
  if (!hasActiveSketchInDen(roomId)) return false;
  return (
    x >= POLAROID_CENTER_X - POLAROID_W / 2 - 6 &&
    x <= POLAROID_CENTER_X + POLAROID_W / 2 + 6 &&
    y >= POLAROID_CENTER_Y - POLAROID_H / 2 - 8 &&
    y <= POLAROID_CENTER_Y + POLAROID_H / 2 + 6
  );
}

export function hasWorldPhotoInDen(roomId: RoomId): boolean {
  return roomId === "den" && store.getState().worldPhotos.length > 0;
}

export function isPointInPhotoPolaroid(
  roomId: RoomId,
  x: number,
  y: number
): boolean {
  if (!hasWorldPhotoInDen(roomId)) return false;
  return (
    x >= PHOTO_POLAROID_CENTER_X - POLAROID_W / 2 - 6 &&
    x <= PHOTO_POLAROID_CENTER_X + POLAROID_W / 2 + 6 &&
    y >= PHOTO_POLAROID_CENTER_Y - POLAROID_H / 2 - 8 &&
    y <= PHOTO_POLAROID_CENTER_Y + POLAROID_H / 2 + 6
  );
}

function getSketchImage(
  sketchImageCache: Map<string, HTMLImageElement>,
  sketchId: string,
  dataUrl: string
): HTMLImageElement | null {
  const key = `${sketchId}:${dataUrl.length}:${dataUrl.slice(-24)}`;
  let img = sketchImageCache.get(key);
  if (!img) {
    img = new Image();
    img.src = dataUrl;
    sketchImageCache.set(key, img);
  }
  if (img.complete && img.naturalWidth > 0) return img;
  return null;
}

interface PolaroidCardOptions {
  centerX: number;
  centerY: number;
  rotation: number;
  img: HTMLImageElement | null;
  caption: string;
  placeholder: string;
  hovered: boolean;
  accent: string;
  label: string;
}

function drawPolaroidCard(
  ctx: CanvasRenderingContext2D,
  opts: PolaroidCardOptions
): void {
  const {
    centerX,
    centerY,
    rotation,
    img,
    caption: rawCaption,
    placeholder,
    hovered,
    accent,
    label,
  } = opts;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(rotation);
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
  ctx.strokeStyle = hovered ? accent : "#18151d";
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
    ctx.fillText(placeholder, 0, -4);
  }

  ctx.strokeStyle = "rgba(24, 21, 29, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(-hw + padX, -hh + padTop, photoW, photoH);

  // Handwritten caption underneath
  const caption =
    rawCaption.length > 15
      ? `${rawCaption.slice(0, 14)}…`
      : rawCaption || placeholder;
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
    ctx.fillText(label, 0, hh + 13);
  }

  ctx.restore();
}

export function renderPinnedPolaroid(
  ctx: CanvasRenderingContext2D,
  hoveredPolaroid: boolean,
  sketchImageCache: Map<string, HTMLImageElement>
): void {
  const state = store.getState();
  const sketch = state.activeSketchId
    ? state.sketches.find((s) => s.id === state.activeSketchId) ?? null
    : null;
  if (!sketch) return;

  drawPolaroidCard(ctx, {
    centerX: POLAROID_CENTER_X,
    centerY: POLAROID_CENTER_Y,
    rotation: -0.065,
    img: getSketchImage(sketchImageCache, sketch.id, sketch.dataUrl),
    caption: sketch.title,
    placeholder: "zine sketch",
    hovered: hoveredPolaroid,
    accent: "#e11d48",
    label: "OPEN SKETCH",
  });
}

export function renderPinnedPhotoPolaroid(
  ctx: CanvasRenderingContext2D,
  hoveredPolaroid: boolean,
  photoImageCache: Map<string, HTMLImageElement>
): void {
  const photo = store.getState().worldPhotos[0];
  if (!photo) return;

  drawPolaroidCard(ctx, {
    centerX: PHOTO_POLAROID_CENTER_X,
    centerY: PHOTO_POLAROID_CENTER_Y,
    rotation: 0.045,
    img: getSketchImage(photoImageCache, photo.id, photo.dataUrl),
    caption: photo.caption,
    placeholder: "polaroid",
    hovered: hoveredPolaroid,
    accent: "#3c8c99",
    label: "OPEN PHOTOS",
  });
}
