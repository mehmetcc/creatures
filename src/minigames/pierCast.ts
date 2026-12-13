import type { MinigameId } from "../types";
import {
  FONT_MONO,
  GAME_DURATION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  clamp,
  comboMultiplier,
  drawZineReticle,
  getPaintBrushFilter,
  randRange,
  roundRect,
  seededRand,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

type CatchKind = "mackerel" | "jellyfish" | "demo-tape" | "tire";
type BobberState = "ready" | "casting" | "waiting" | "nibbling" | "biting";

interface HarborCatch {
  id: number;
  kind: CatchKind;
  x: number;
  y: number;
  vx: number;
  dir: 1 | -1;
  phase: number;
  hooked: boolean;
}

interface RippleRing {
  x: number;
  y: number;
  rx: number;
  maxRx: number;
  alpha: number;
  color: string;
}

interface ReelingFlyer {
  kind: CatchKind;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  t: number;
  duration: number;
}

const WATER_TOP = 148;
const DOCK_TOP = 348;
const WATER_MIN_X = 52;
const WATER_MAX_X = LOGICAL_WIDTH - 52;
const WATER_MIN_Y = 172;
const WATER_MAX_Y = 326;
const ROD_TIP_X = 368;
const ROD_TIP_Y = 328;

const CATCH_POINTS: Record<CatchKind, number> = {
  mackerel: 15,
  jellyfish: 35,
  "demo-tape": 60,
  tire: -20,
};

export class PierCastGame implements MinigameRunner {
  public readonly id: MinigameId = "pier-cast";
  public readonly cursor = "crosshair";
  public readonly introTitle = "MIDNIGHT PIER CAST";
  public readonly introSubtitle = "Cast the lantern bobber & reel in harbor catches!";

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private done = false;
  private nextId = 1;

  private aimX = LOGICAL_WIDTH / 2;
  private aimY = 248;
  private keysPressed = new Set<string>();

  private bobberState: BobberState = "ready";
  private bobberX = ROD_TIP_X;
  private bobberY = ROD_TIP_Y;
  private castStartX = ROD_TIP_X;
  private castStartY = ROD_TIP_Y;
  private castTargetX = LOGICAL_WIDTH / 2;
  private castTargetY = 248;
  private castProgress = 0;
  private stateTimer = 0;
  private activeCatchId: number | null = null;
  private ripplePulseTimer = 0;

  private catches: HarborCatch[] = [];
  private ripples: RippleRing[] = [];
  private flyers: ReelingFlyer[] = [];
  private spawnTimer = 0.4;

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.done = false;
    this.nextId = 1;
    this.aimX = LOGICAL_WIDTH / 2;
    this.aimY = 246;
    this.keysPressed.clear();
    this.resetBobberToReady();
    this.ripplePulseTimer = 0;
    this.catches = [];
    this.ripples = [];
    this.flyers = [];
    this.spawnTimer = 0.35;

    for (let i = 0; i < 7; i++) {
      this.spawnSwimmer(randRange(70, LOGICAL_WIDTH - 70));
    }
  }

  public onPointerMove(x: number, y: number): void {
    this.aimX = clamp(x, WATER_MIN_X, WATER_MAX_X);
    this.aimY = clamp(y, WATER_MIN_Y, WATER_MAX_Y);
  }

  public onPointerDown(x: number, y: number): void {
    this.onPointerMove(x, y);
    if (this.bobberState === "biting") {
      this.reelInHookedCatch();
    } else if (this.bobberState === "nibbling") {
      this.services.spawnPopup(this.bobberX, this.bobberY - 24, "WAIT FOR BITE!", PALETTE.goldBright, 0.85);
    } else if (this.bobberState === "ready" || this.bobberState === "waiting") {
      this.startCast(this.aimX, this.aimY);
    }
  }

  public onKeyDown(key: string): void {
    this.keysPressed.add(key);
    if (key !== " " && key !== "enter") return;
    if (this.bobberState === "biting") {
      this.reelInHookedCatch();
    } else if (this.bobberState === "nibbling") {
      this.services.spawnPopup(this.bobberX, this.bobberY - 24, "HOLD... WAIT!", PALETTE.goldBright, 0.85);
    } else if (this.bobberState === "ready") {
      this.startCast(this.aimX, this.aimY);
    } else if (this.bobberState === "waiting") {
      this.resetBobberToReady();
    }
  }

  public onKeyUp(key: string): void {
    this.keysPressed.delete(key);
  }

  public getScore(): number { return this.score; }
  public getTimeLeft(): number { return this.timeLeft; }
  public getCombo(): number { return this.combo; }
  public isDone(): boolean { return this.done; }

  public update(dt: number): void {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.done = true;
      return;
    }

    this.updateAimFromKeys(dt);
    this.updateBobber(dt);
    this.updateSwimmers(dt);
    this.updateRipples(dt);
    this.updateFlyers(dt);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.catches.length < 9) {
      this.spawnSwimmer();
      this.spawnTimer = randRange(0.75, 1.35);
    }
  }

  private updateAimFromKeys(dt: number): void {
    const spd = 290;
    const dx = (this.keysPressed.has("arrowright") || this.keysPressed.has("d") ? 1 : 0)
      - (this.keysPressed.has("arrowleft") || this.keysPressed.has("a") ? 1 : 0);
    const dy = (this.keysPressed.has("arrowdown") || this.keysPressed.has("s") ? 1 : 0)
      - (this.keysPressed.has("arrowup") || this.keysPressed.has("w") ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      this.aimX = clamp(this.aimX + dx * spd * dt, WATER_MIN_X, WATER_MAX_X);
      this.aimY = clamp(this.aimY + dy * spd * dt, WATER_MIN_Y, WATER_MAX_Y);
    }
  }

  private startCast(tx: number, ty: number): void {
    this.releaseHookedCatch();
    this.bobberState = "casting";
    this.castStartX = ROD_TIP_X;
    this.castStartY = ROD_TIP_Y;
    this.castTargetX = clamp(tx, WATER_MIN_X, WATER_MAX_X);
    this.castTargetY = clamp(ty, WATER_MIN_Y, WATER_MAX_Y);
    this.castProgress = 0;
    this.stateTimer = 0;
    this.services.audio.playThrowSound();
  }

  private resetBobberToReady(): void {
    this.releaseHookedCatch();
    this.bobberState = "ready";
    this.bobberX = ROD_TIP_X;
    this.bobberY = ROD_TIP_Y;
    this.stateTimer = 0;
  }

  private releaseHookedCatch(): void {
    if (this.activeCatchId === null) return;
    const found = this.catches.find((c) => c.id === this.activeCatchId);
    if (found) found.hooked = false;
    this.activeCatchId = null;
  }

  private updateBobber(dt: number): void {
    if (this.bobberState === "ready") {
      this.bobberX = ROD_TIP_X;
      this.bobberY = ROD_TIP_Y;
      return;
    }

    if (this.bobberState === "casting") {
      this.castProgress = Math.min(1, this.castProgress + dt * 3.1);
      const t = this.castProgress;
      this.bobberX = this.castStartX + (this.castTargetX - this.castStartX) * t;
      this.bobberY = this.castStartY + (this.castTargetY - this.castStartY) * t - Math.sin(t * Math.PI) * 68;
      if (this.castProgress >= 1) {
        this.bobberState = "waiting";
        this.stateTimer = 0;
        this.bobberX = this.castTargetX;
        this.bobberY = this.castTargetY;
        this.addRipple(this.bobberX, this.bobberY, 32, PALETTE.cyan);
        this.services.spawnBurst(this.bobberX, this.bobberY, [PALETTE.cyan, PALETTE.cream, PALETTE.gold], 8, "circle", 95, 240);
        this.services.audio.playTone(340, 210, 0.08, "sine", 0.07);
      }
      return;
    }

    if (this.bobberState === "waiting") {
      this.ripplePulseTimer -= dt;
      if (this.ripplePulseTimer <= 0) {
        this.addRipple(this.bobberX, this.bobberY, 22, "rgba(232,185,73,0.75)");
        this.ripplePulseTimer = 1.05;
      }
      let best: HarborCatch | null = null;
      let bestDist = 78;
      for (const swimmer of this.catches) {
        const d = Math.hypot(swimmer.x - this.bobberX, swimmer.y - this.bobberY);
        if (d < bestDist) { bestDist = d; best = swimmer; }
      }
      if (best) {
        best.hooked = true;
        this.activeCatchId = best.id;
        this.bobberState = "nibbling";
        this.stateTimer = randRange(0.36, 0.58);
        this.addRipple(this.bobberX, this.bobberY, 30, PALETTE.goldBright);
        this.services.audio.playTone(420, 520, 0.06, "triangle", 0.07);
      }
      return;
    }

    const hooked = this.catches.find((c) => c.id === this.activeCatchId);
    if (!hooked) {
      this.bobberState = "waiting";
      this.activeCatchId = null;
      return;
    }
    hooked.x += (this.bobberX - hooked.x) * Math.min(1, dt * 6);
    hooked.y += (this.bobberY + 10 - hooked.y) * Math.min(1, dt * 6);

    this.stateTimer -= dt;
    if (this.bobberState === "nibbling" && this.stateTimer <= 0) {
      this.bobberState = "biting";
      this.stateTimer = 1.45;
      this.addRipple(this.bobberX, this.bobberY, 44, PALETTE.crimson);
      this.services.spawnRing(this.bobberX, this.bobberY, PALETTE.goldBright, 14);
      this.services.audio.playTone(620, 860, 0.09, "triangle", 0.11);
    } else if (this.bobberState === "biting") {
      if (Math.random() < dt * 7) this.addRipple(this.bobberX, this.bobberY, 26, PALETTE.goldBright);
      if (this.stateTimer <= 0) {
        this.releaseHookedCatch();
        this.bobberState = "waiting";
        this.services.spawnPopup(this.bobberX, this.bobberY - 22, "SLIPPED!", PALETTE.creamDim, 0.9);
      }
    }
  }

  private reelInHookedCatch(): void {
    const idx = this.catches.findIndex((c) => c.id === this.activeCatchId);
    if (idx === -1) { this.resetBobberToReady(); return; }
    const caught = this.catches[idx];
    this.catches.splice(idx, 1);
    this.activeCatchId = null;

    const isHazard = caught.kind === "tire";
    const bx = this.bobberX;
    const by = this.bobberY;
    const burstColors = isHazard
      ? [PALETTE.rust, PALETTE.crimson, PALETTE.ink]
      : caught.kind === "demo-tape"
      ? [PALETTE.goldBright, PALETTE.gold, PALETTE.cream]
      : [PALETTE.cyan, PALETTE.cream, PALETTE.teal];

    this.services.spawnRing(bx, by, isHazard ? PALETTE.crimson : PALETTE.cyan, 20);
    this.services.spawnBurst(bx, by, burstColors, 16, isHazard ? "splat" : "circle", 165, 270);

    if (isHazard) {
      this.combo = 0;
      this.score = Math.max(0, this.score + CATCH_POINTS.tire);
      this.services.audio.playBadSound();
      this.services.triggerShake(6, 0.25);
      this.services.triggerFlash(PALETTE.crimson, 0.22);
      this.services.spawnPopup(bx, by - 16, `RUSTY TIRE ${CATCH_POINTS.tire}`, PALETTE.crimson, 1.05);
    } else {
      this.combo += 1;
      const mult = comboMultiplier(this.combo);
      const pts = CATCH_POINTS[caught.kind] * mult;
      this.score += pts;
      this.services.triggerScoreBounce();
      this.services.audio.playCatchSound(caught.kind === "demo-tape" || caught.kind === "jellyfish");
      if (caught.kind === "demo-tape") this.services.triggerFlash(PALETTE.goldBright, 0.16);
      const label = caught.kind === "demo-tape" ? `DEMO TAPE +${pts}!` : mult > 1 ? `+${pts} x${mult}` : `+${pts}`;
      const popColor = caught.kind === "demo-tape" ? PALETTE.goldBright : caught.kind === "jellyfish" ? PALETTE.magenta : PALETTE.cyan;
      this.services.spawnPopup(bx, by - 18, label, popColor, mult >= 3 ? 1.15 : 1);
    }

    this.flyers.push({ kind: caught.kind, startX: bx, startY: by, endX: 300, endY: DOCK_TOP + 12, t: 0, duration: 0.45 });
    this.bobberState = "ready";
    this.bobberX = ROD_TIP_X;
    this.bobberY = ROD_TIP_Y;
  }

  private spawnSwimmer(overrideX?: number): void {
    const roll = Math.random();
    const kind: CatchKind = roll > 0.88 ? "demo-tape" : roll > 0.72 ? "tire" : roll > 0.45 ? "jellyfish" : "mackerel";
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const x = overrideX !== undefined ? overrideX : dir === 1 ? -38 : LOGICAL_WIDTH + 38;
    const y = randRange(WATER_MIN_Y + 8, WATER_MAX_Y - 4);
    const speed = kind === "mackerel" ? randRange(66, 105) : kind === "jellyfish" ? randRange(36, 56) : kind === "demo-tape" ? randRange(52, 74) : randRange(34, 48);
    this.catches.push({ id: this.nextId++, kind, x, y, vx: dir * speed, dir, phase: randRange(0, Math.PI * 2), hooked: false });
  }

  private updateSwimmers(dt: number): void {
    for (let i = this.catches.length - 1; i >= 0; i--) {
      const s = this.catches[i];
      s.phase += dt * 4.2;
      if (!s.hooked) {
        s.x += s.vx * dt;
        s.y = clamp(s.y + Math.sin(s.phase) * (s.kind === "jellyfish" ? 12 : 5) * dt, WATER_MIN_Y + 4, WATER_MAX_Y);
      }
      if (s.x < -64 || s.x > LOGICAL_WIDTH + 64) {
        if (s.id === this.activeCatchId) { this.activeCatchId = null; this.bobberState = "waiting"; }
        this.catches.splice(i, 1);
      }
    }
  }

  private addRipple(x: number, y: number, maxRx: number, color: string): void {
    this.ripples.push({ x, y, rx: 6, maxRx, alpha: 0.9, color });
  }

  private updateRipples(dt: number): void {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.rx += 44 * dt;
      r.alpha = clamp(1 - r.rx / r.maxRx, 0, 1);
      if (r.rx >= r.maxRx) this.ripples.splice(i, 1);
    }
  }

  private updateFlyers(dt: number): void {
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      this.flyers[i].t += dt / this.flyers[i].duration;
      if (this.flyers[i].t >= 1) this.flyers.splice(i, 1);
    }
  }

  public render(ctx: CanvasRenderingContext2D, finished: boolean): void {
    this.renderSkyAndHarbor(ctx);
    this.renderWater(ctx);
    this.renderSwimmers(ctx);
    this.renderRipples(ctx);
    this.renderPierDock(ctx);
    this.renderLineAndBobber(ctx);
    this.renderFlyers(ctx);
    this.services.renderRain(ctx, 0.35);
    if (!finished && (this.bobberState === "ready" || this.bobberState === "waiting")) {
      this.renderAimPreview(ctx);
    }
  }

  private renderSkyAndHarbor(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, 0, 0, WATER_TOP);
    sky.addColorStop(0, "#090811"); sky.addColorStop(0.55, "#15192B"); sky.addColorStop(1, "#1D3242");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, WATER_TOP);

    for (let i = 0; i < 34; i++) {
      const sx = seededRand(i * 7 + 3) * LOGICAL_WIDTH;
      const sy = seededRand(i * 13 + 5) * (WATER_TOP - 28);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(this.elapsed * 2.1 + i));
      ctx.fillStyle = `rgba(239, 230, 213, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2.2 : 1.4, i % 4 === 0 ? 2.2 : 1.4);
    }

    const moonX = 515;
    const moonY = 58;
    const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 74);
    halo.addColorStop(0, "rgba(248, 220, 136, 0.34)"); halo.addColorStop(1, "rgba(248, 220, 136, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(moonX, moonY, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath(); ctx.arc(moonX, moonY, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#111524";
    ctx.beginPath(); ctx.arc(moonX + 8, moonY - 4, 18, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "#0F121D";
    for (const [bx, by, bw, bh] of [[0, 28, 175, 28], [36, 44, 48, 44], [108, 36, 52, 36], [548, 42, 20, 42]] as const) {
      ctx.fillRect(bx, WATER_TOP - by, bw, bh);
    }
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillRect(555, WATER_TOP - 39, 6, 5);
    ctx.fillStyle = "rgba(232, 185, 73, 0.45)";
    for (const [wx, wy] of [[46, 34], [58, 34], [122, 24]] as const) ctx.fillRect(wx, WATER_TOP - wy, 6, 8);
  }

  private renderWater(ctx: CanvasRenderingContext2D): void {
    const water = ctx.createLinearGradient(0, WATER_TOP, 0, DOCK_TOP);
    water.addColorStop(0, "#132939"); water.addColorStop(0.45, "#112230"); water.addColorStop(1, "#0B141E");
    ctx.fillStyle = water;
    ctx.fillRect(0, WATER_TOP, LOGICAL_WIDTH, DOCK_TOP - WATER_TOP);

    for (let i = 0; i < 16; i++) {
      const y = WATER_TOP + 8 + i * 11.5;
      const sway = Math.sin(this.elapsed * 2.4 + i * 0.8) * 9;
      const w = Math.max(10, 48 - i * 1.4 + Math.cos(this.elapsed * 3 + i) * 8);
      ctx.fillStyle = `rgba(248, 220, 136, ${(0.22 - i * 0.01).toFixed(3)})`;
      ctx.fillRect(515 + sway - w / 2, y, w, 2.5);
    }

    for (let row = 0; row < 6; row++) {
      const y = WATER_TOP + 16 + row * 31;
      ctx.strokeStyle = row === 0 ? "rgba(110, 212, 206, 0.35)" : "rgba(72, 169, 166, 0.16)";
      ctx.lineWidth = row === 0 ? 2 : 1.3;
      ctx.beginPath();
      for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
        const wy = y + Math.sin(x * 0.045 + this.elapsed * 2.1 + row) * 2.6;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, WATER_TOP); ctx.lineTo(LOGICAL_WIDTH, WATER_TOP); ctx.stroke();
  }

  private renderSwimmers(ctx: CanvasRenderingContext2D): void {
    for (const s of this.catches) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.dir, 1);

      if (s.kind === "mackerel") {
        const tailWag = Math.sin(s.phase * 2.4) * 3.5;
        ctx.fillStyle = "rgba(10, 16, 24, 0.82)";
        ctx.beginPath(); ctx.ellipse(0, 0, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-24, -7 + tailWag); ctx.lineTo(-24, 7 + tailWag); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(110, 212, 206, 0.45)";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(4, 1, 9, -0.3, 1.1); ctx.stroke();
      } else if (s.kind === "jellyfish") {
        const pulse = 1 + Math.sin(s.phase * 1.8) * 0.1;
        const glow = ctx.createRadialGradient(0, -2, 2, 0, -2, 24);
        glow.addColorStop(0, "rgba(110, 212, 206, 0.48)");
        glow.addColorStop(0.55, "rgba(232, 74, 138, 0.28)");
        glow.addColorStop(1, "rgba(110, 212, 206, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(232, 74, 138, 0.72)";
        ctx.strokeStyle = PALETTE.cyan;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, -2, 11 * pulse, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "rgba(110, 212, 206, 0.75)";
        ctx.lineWidth = 1.3;
        for (let t = -1; t <= 1; t++) {
          ctx.beginPath();
          ctx.moveTo(t * 5, -1);
          ctx.quadraticCurveTo(t * 5 + Math.sin(s.phase + t) * 4, 9, t * 6 - Math.sin(s.phase + t) * 4, 17);
          ctx.stroke();
        }
      } else if (s.kind === "demo-tape") {
        const shimmer = 0.65 + 0.35 * Math.sin(this.elapsed * 6 + s.phase);
        const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
        aura.addColorStop(0, `rgba(248, 220, 136, ${(0.55 * shimmer).toFixed(2)})`);
        aura.addColorStop(1, "rgba(232, 185, 73, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(Math.sin(s.phase) * 0.14);
        ctx.fillStyle = PALETTE.gold;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        roundRect(ctx, -14, -9, 28, 18, 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = PALETTE.charcoal;
        ctx.fillRect(-9, -4, 18, 7);
        ctx.fillStyle = PALETTE.cream;
        ctx.beginPath(); ctx.arc(-5, -0.5, 2.2, 0, Math.PI * 2); ctx.arc(5, -0.5, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.rotate(this.elapsed * s.dir * 0.8 + s.phase);
        ctx.fillStyle = "#19151B";
        ctx.strokeStyle = PALETTE.rust;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#0F1E29";
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderRipples(ctx: CanvasRenderingContext2D): void {
    for (const r of this.ripples) {
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.rx, r.rx * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  private renderPierDock(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#261B19";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    for (const px of [58, 224, 412, 578]) {
      ctx.fillRect(px - 11, DOCK_TOP - 10, 22, 82);
      ctx.strokeRect(px - 11, DOCK_TOP - 10, 22, 82);
    }

    ctx.fillStyle = "#3E2B24";
    ctx.fillRect(0, DOCK_TOP, LOGICAL_WIDTH, LOGICAL_HEIGHT - DOCK_TOP);
    ctx.fillStyle = "#4D362D";
    ctx.fillRect(0, DOCK_TOP, LOGICAL_WIDTH, 14);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, DOCK_TOP); ctx.lineTo(LOGICAL_WIDTH, DOCK_TOP); ctx.stroke();

    ctx.strokeStyle = "rgba(13, 11, 16, 0.55)";
    ctx.lineWidth = 1.6;
    for (let x = 22; x < LOGICAL_WIDTH; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, DOCK_TOP + 2); ctx.lineTo(x - 10, LOGICAL_HEIGHT); ctx.stroke();
    }

    ctx.fillStyle = PALETTE.rust;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(220, DOCK_TOP + 18, 44, 30);
    ctx.strokeRect(220, DOCK_TOP + 18, 44, 30);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(236, DOCK_TOP + 25, 12, 5);

    this.renderDockCritter(ctx);

    ctx.save();
    ctx.lineCap = "round";
    for (const [col, lw] of [[PALETTE.ink, 6], [PALETTE.creamDim, 2.6]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(304, DOCK_TOP + 28);
      ctx.quadraticCurveTo(334, DOCK_TOP - 18, ROD_TIP_X, ROD_TIP_Y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderDockCritter(ctx: CanvasRenderingContext2D): void {
    const critter = this.services.getCritterVisual();
    ctx.save();
    ctx.translate(292, DOCK_TOP + 26 + Math.sin(this.elapsed * 3.2) * 1.8);
    ctx.fillStyle = "rgba(13, 11, 16, 0.42)";
    ctx.beginPath(); ctx.ellipse(0, 22, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (critter.imgLoaded && critter.img) {
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.drawImage(critter.img, -22, -22, 44, 44);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = critter.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath(); ctx.arc(-5, -3, 3, 0, Math.PI * 2); ctx.arc(5, -3, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  private renderLineAndBobber(ctx: CanvasRenderingContext2D): void {
    const bobOffset = this.bobberState === "waiting" ? Math.sin(this.elapsed * 3.8) * 2.5
      : this.bobberState === "nibbling" ? Math.sin(this.elapsed * 22) * 3.5
      : this.bobberState === "biting" ? 5 + Math.sin(this.elapsed * 34) * 3 : 0;
    const bx = this.bobberX;
    const by = this.bobberY + bobOffset;

    ctx.save();
    ctx.strokeStyle = "rgba(239, 230, 213, 0.78)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ROD_TIP_X, ROD_TIP_Y);
    ctx.quadraticCurveTo((ROD_TIP_X + bx) * 0.5, (ROD_TIP_Y + by) * 0.5 + (this.bobberState === "biting" ? 4 : 18), bx, by - 4);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(bx, by);
    const glowR = this.bobberState === "biting" ? 36 : 26;
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
    glow.addColorStop(0, this.bobberState === "biting" ? "rgba(217, 54, 84, 0.65)" : "rgba(248, 220, 136, 0.55)");
    glow.addColorStop(1, "rgba(232, 185, 73, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = this.bobberState === "biting" ? PALETTE.crimson : PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PALETTE.burgundy;
    ctx.fillRect(-5, -9, 10, 4);

    if (this.bobberState === "nibbling" || this.bobberState === "biting") {
      const biting = this.bobberState === "biting";
      ctx.font = `bold ${biting ? 13 : 15}px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillStyle = biting ? PALETTE.cream : PALETTE.goldBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.strokeText(biting ? "REEL!" : "!", 0, biting ? -21 : -18);
      ctx.fillText(biting ? "REEL!" : "!", 0, biting ? -21 : -18);
    }
    ctx.restore();
  }

  private renderFlyers(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flyers) {
      const x = f.startX + (f.endX - f.startX) * f.t;
      const y = f.startY + (f.endY - f.startY) * f.t - Math.sin(f.t * Math.PI) * 95;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.t * 8);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      if (f.kind === "demo-tape") {
        ctx.fillStyle = PALETTE.goldBright;
        roundRect(ctx, -12, -8, 24, 16, 2);
      } else if (f.kind === "jellyfish") {
        ctx.fillStyle = PALETTE.magenta;
        ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI, 0); ctx.closePath();
      } else if (f.kind === "tire") {
        ctx.fillStyle = PALETTE.rust;
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2);
      } else {
        ctx.fillStyle = PALETTE.cyan;
        ctx.beginPath(); ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderAimPreview(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = "rgba(248, 220, 136, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ROD_TIP_X, ROD_TIP_Y);
    ctx.quadraticCurveTo((ROD_TIP_X + this.aimX) * 0.5, Math.min(ROD_TIP_Y, this.aimY) - 48, this.aimX, this.aimY);
    ctx.stroke();
    ctx.restore();
    drawZineReticle(ctx, this.aimX, this.aimY, PALETTE.goldBright);
  }
}
