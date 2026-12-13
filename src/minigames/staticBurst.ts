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
  randRange,
  roundRect,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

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

export class StaticBurstGame implements MinigameRunner {
  public readonly id: MinigameId = "bubble-pop";
  public readonly cursor = "crosshair";
  public readonly introTitle = "STATIC BURST!";
  public readonly introSubtitle =
    "POP SOUNDWAVES, NEON TAPES & +3s METRONOMES — AVOID FEEDBACK!";

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private done = false;
  private nextEntityId = 1;

  private pointerX = LOGICAL_WIDTH / 2;
  private pointerY = LOGICAL_HEIGHT / 2;
  private keysPressed = new Set<string>();

  private orbs: StaticOrb[] = [];
  private orbSpawnTimer = 0.14;

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.done = false;
    this.nextEntityId = 1;

    this.pointerX = LOGICAL_WIDTH / 2;
    this.pointerY = LOGICAL_HEIGHT / 2;
    this.keysPressed.clear();

    this.orbs = [];
    this.orbSpawnTimer = 0.14;

    // Seed initial orbs so the canvas is immediately alive
    for (let i = 0; i < 6; i++) {
      this.spawnStaticOrb(randRange(LOGICAL_HEIGHT * 0.55, LOGICAL_HEIGHT + 12));
    }
  }

  public onPointerMove(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
  }

  public onPointerDown(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
    this.handleOrbClick(this.pointerX, this.pointerY);
  }

  public onKeyDown(key: string): void {
    this.keysPressed.add(key);
    if (key === " " || key === "enter") {
      this.handleOrbClick(this.pointerX, this.pointerY);
    }
  }

  public onKeyUp(key: string): void {
    this.keysPressed.delete(key);
  }

  public getScore(): number {
    return this.score;
  }

  public getTimeLeft(): number {
    return this.timeLeft;
  }

  public getCombo(): number {
    return this.combo;
  }

  public isDone(): boolean {
    return this.done;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.done = true;
      return;
    }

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

  private addScore(
    points: number,
    x: number,
    y: number,
    color: string = PALETTE.cream,
    label?: string
  ): void {
    this.score = Math.max(0, this.score + points);
    this.services.triggerScoreBounce();
    const text = label ?? (points >= 0 ? `+${points}` : `${points}`);
    this.services.spawnPopup(x, y, text, color, points >= 40 ? 1.25 : 1.0);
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
    this.services.spawnRing(x, y, "rgba(110, 212, 206, 0.35)", 6);
    this.services.audio.callSfx("click", () => {
      this.services.audio.playTone(210, 155, 0.045, "sine", 0.04);
    });
  }

  private popStaticOrb(orb: StaticOrb): void {
    if (orb.kind === "feedback") {
      this.combo = 0;
      this.comboTimer = 0;
      this.score = Math.max(0, this.score - 25);
      this.services.triggerScoreBounce();
      this.services.triggerShake(9, 0.28);
      this.services.triggerFlash(PALETTE.crimson, 0.34);
      this.services.audio.playBadSound();
      this.services.spawnPopup(
        orb.x,
        orb.y - 10,
        "FEEDBACK -25!",
        PALETTE.crimson,
        1.15
      );
      this.services.spawnRing(orb.x, orb.y, PALETTE.crimson, orb.radius * 0.7);
      this.services.spawnBurst(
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
      this.services.audio.callSfx("coin", () => {
        this.services.audio.playTone(540, 880, 0.16, "triangle", 0.13);
      });
      this.services.triggerFlash(PALETTE.gold, 0.16);
      this.services.spawnRing(
        orb.x,
        orb.y,
        PALETTE.goldBright,
        orb.radius * 0.75
      );
      this.services.spawnBurst(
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
      this.services.audio.playPopSound(this.combo + 3);
      this.services.audio.callSfx("pop");
      this.services.spawnRing(orb.x, orb.y, PALETTE.magenta, orb.radius * 0.8);
      this.services.spawnBurst(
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
      this.services.audio.playPopSound(this.combo);
      this.services.audio.callSfx("pop");
      this.services.spawnRing(orb.x, orb.y, PALETTE.cyan, orb.radius * 0.75);
      this.services.spawnBurst(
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

  public render(ctx: CanvasRenderingContext2D, finished: boolean): void {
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
    if (!finished) {
      drawZineReticle(ctx, this.pointerX, this.pointerY, PALETTE.cyan);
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
      roundRect(ctx, -23, -15, 46, 30, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Neon magenta rim
      ctx.strokeStyle = PALETTE.magenta;
      ctx.lineWidth = 1.5;
      roundRect(ctx, -20, -12, 40, 24, 3);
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
}
