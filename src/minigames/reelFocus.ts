import type { MinigameId } from "../types";
import { sfx } from "../audio";
import {
  FONT_DISPLAY,
  FONT_MONO,
  GAME_DURATION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  clamp,
  comboMultiplier,
  drawStarPath,
  getPaintBrushFilter,
  randRange,
  roundRect,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

type FrameKind = "gold" | "teal" | "burnt";

interface FilmFrame {
  id: number;
  kind: FrameKind;
  y: number;
  hit: boolean;
  missed: boolean;
  hitGlow: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

const STRIP_X = 228;
const STRIP_W = 184;
const STRIP_CENTER_X = STRIP_X + STRIP_W / 2;
const GATE_Y = 220;
const FRAME_H = 66;
const PERFECT_WINDOW = 16;
const GOOD_WINDOW = 36;
const SPROCKET_PITCH = 26;

export class ReelFocusGame implements MinigameRunner {
  public readonly id: MinigameId = "reel-focus";
  public readonly cursor = "pointer";
  public readonly introTitle = "16MM REEL SYNC";
  public readonly introSubtitle = "Hit Space or Click when gold & teal frames cross the lens!";

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private done = false;
  private nextFrameId = 1;

  private scrollSpeed = 172;
  private sprocketOffset = 0;
  private reelAngle = 0;
  private shutterTimer = 0;
  private shutterCooldown = 0;
  private gateFlashColor: string = PALETTE.goldBright;
  private gateFlashAlpha = 0;

  private frames: FilmFrame[] = [];
  private dustMotes: DustMote[] = [];
  private spawnSpacing = 128;
  private distSinceLastSpawn = 0;

  private lastJudgment = "";
  private lastJudgmentColor: string = PALETTE.goldBright;
  private lastJudgmentTimer = 0;

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.done = false;
    this.nextFrameId = 1;
    this.scrollSpeed = 172;
    this.sprocketOffset = 0;
    this.reelAngle = 0;
    this.shutterTimer = 0;
    this.shutterCooldown = 0;
    this.gateFlashAlpha = 0;
    this.lastJudgment = "";
    this.lastJudgmentTimer = 0;
    this.frames = [];
    this.spawnSpacing = 126;
    this.distSinceLastSpawn = 0;

    this.dustMotes = [];
    for (let i = 0; i < 24; i++) {
      this.dustMotes.push({
        x: randRange(40, LOGICAL_WIDTH - 40), y: randRange(40, LOGICAL_HEIGHT - 30),
        vx: randRange(-14, 14), vy: randRange(-10, 10),
        r: randRange(1.0, 2.5), alpha: randRange(0.15, 0.45),
      });
    }

    this.spawnFrameAt(30, "gold");
    this.spawnFrameAt(-98, "teal");
    this.spawnFrameAt(-226, "gold");
  }

  public onPointerMove(_x: number, _y: number): void {}
  public onPointerDown(_x: number, _y: number): void { this.triggerShutter(); }
  public onKeyDown(key: string): void {
    if (key === " " || key === "enter") this.triggerShutter();
  }
  public onKeyUp(_key: string): void {}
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

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.shutterTimer > 0) this.shutterTimer = Math.max(0, this.shutterTimer - dt);
    if (this.shutterCooldown > 0) this.shutterCooldown = Math.max(0, this.shutterCooldown - dt);
    if (this.gateFlashAlpha > 0) this.gateFlashAlpha = Math.max(0, this.gateFlashAlpha - dt * 3.8);
    if (this.lastJudgmentTimer > 0) this.lastJudgmentTimer = Math.max(0, this.lastJudgmentTimer - dt);

    const progress = clamp(this.elapsed / GAME_DURATION, 0, 1);
    this.scrollSpeed = 172 + progress * 142;

    const dy = this.scrollSpeed * dt;
    this.sprocketOffset = (this.sprocketOffset + dy) % SPROCKET_PITCH;
    this.reelAngle += dy * 0.018;
    this.distSinceLastSpawn += dy;

    if (this.distSinceLastSpawn >= this.spawnSpacing) {
      this.distSinceLastSpawn -= this.spawnSpacing;
      this.spawnSpacing = randRange(112, 146) + progress * 14;
      const roll = Math.random();
      this.spawnFrameAt(-FRAME_H * 0.8, roll < 0.18 ? "teal" : roll < 0.42 ? "burnt" : "gold");
    }

    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i];
      f.y += dy;
      if (f.hitGlow > 0) f.hitGlow = Math.max(0, f.hitGlow - dt * 2.5);

      if (!f.hit && !f.missed && f.kind !== "burnt" && f.y > GATE_Y + GOOD_WINDOW + 8) {
        f.missed = true;
        if (this.combo > 0) {
          this.combo = 0;
          this.comboTimer = 0;
          this.setJudgment("MISSED!", PALETTE.paperMuted);
          this.services.spawnPopup(STRIP_CENTER_X, GATE_Y + 46, "MISSED!", PALETTE.paperMuted, 0.9);
        }
      }

      if (f.y > LOGICAL_HEIGHT + 72) this.frames.splice(i, 1);
    }

    for (const d of this.dustMotes) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 10) d.x = LOGICAL_WIDTH - 10;
      if (d.x > LOGICAL_WIDTH - 10) d.x = 10;
      if (d.y < 10) d.y = LOGICAL_HEIGHT - 10;
      if (d.y > LOGICAL_HEIGHT - 10) d.y = 10;
    }
  }

  private spawnFrameAt(y: number, kind: FrameKind): void {
    this.frames.push({ id: this.nextFrameId++, kind, y, hit: false, missed: false, hitGlow: 0 });
  }

  private playShutterSfx(): void {
    const maybeShutter = (sfx as unknown as { shutter?: () => void }).shutter;
    if (typeof maybeShutter === "function") {
      try { maybeShutter(); return; } catch { /* fall through */ }
    }
    this.services.audio.callSfx("click", () => {
      this.services.audio.playTone(900, 240, 0.055, "square", 0.08);
    });
  }

  private setJudgment(label: string, color: string): void {
    this.lastJudgment = label;
    this.lastJudgmentColor = color;
    this.lastJudgmentTimer = 0.65;
  }

  private triggerShutter(): void {
    if (this.shutterCooldown > 0) return;
    this.shutterCooldown = 0.11;
    this.shutterTimer = 0.14;
    this.playShutterSfx();

    let bestFrame: FilmFrame | null = null;
    let bestDist = Infinity;
    for (const f of this.frames) {
      if (f.hit) continue;
      const dist = Math.abs(f.y - GATE_Y);
      if (dist <= GOOD_WINDOW && dist < bestDist) {
        bestDist = dist;
        bestFrame = f;
      }
    }

    if (!bestFrame) {
      this.gateFlashColor = PALETTE.creamDim;
      this.gateFlashAlpha = 0.18;
      this.services.spawnRing(STRIP_CENTER_X, GATE_Y, PALETTE.paperMuted, 16);
      if (this.combo > 0) {
        this.combo = 0;
        this.comboTimer = 0;
        this.setJudgment("EMPTY GATE", PALETTE.paperMuted);
        this.services.spawnPopup(STRIP_CENTER_X, GATE_Y - 26, "EMPTY GATE", PALETTE.paperMuted, 0.88);
      }
      return;
    }

    bestFrame.hit = true;
    bestFrame.hitGlow = 1;

    if (bestFrame.kind === "burnt") {
      this.combo = 0;
      this.comboTimer = 0;
      this.score = Math.max(0, this.score - 15);
      this.services.triggerScoreBounce();
      this.services.triggerShake(8.5, 0.28);
      this.services.triggerFlash(PALETTE.crimson, 0.3);
      this.services.audio.playBadSound();
      this.gateFlashColor = PALETTE.crimson;
      this.gateFlashAlpha = 0.55;
      this.setJudgment("SCORCHED! -15", PALETTE.crimson);
      this.services.spawnPopup(STRIP_CENTER_X, GATE_Y - 12, "SCORCHED! -15", PALETTE.crimson, 1.15);
      this.services.spawnBurst(STRIP_CENTER_X, GATE_Y, [PALETTE.crimson, PALETTE.burgundy, PALETTE.charcoalLight], 16, "spark", 190, 110);
      return;
    }

    const isPerfect = bestDist <= PERFECT_WINDOW;
    this.combo += 1;
    this.comboTimer = 3.2;
    const mult = comboMultiplier(this.combo);
    const basePts = bestFrame.kind === "teal" ? (isPerfect ? 45 : 25) : isPerfect ? 30 : 15;
    const pts = basePts * mult;
    this.score += pts;
    this.services.triggerScoreBounce();

    const tierLabel = isPerfect ? "PERFECT!" : "GOOD!";
    const accent = bestFrame.kind === "teal" ? PALETTE.cyan : isPerfect ? PALETTE.goldBright : PALETTE.cream;
    this.gateFlashColor = accent;
    this.gateFlashAlpha = isPerfect ? 0.55 : 0.34;
    this.setJudgment(`${tierLabel} +${pts}`, accent);
    this.services.spawnPopup(STRIP_CENTER_X, GATE_Y - 16, `${tierLabel} +${pts}`, accent, isPerfect ? 1.2 : 1.0);
    this.services.spawnRing(STRIP_CENTER_X, GATE_Y, accent, isPerfect ? 26 : 18);
    this.services.spawnBurst(
      STRIP_CENTER_X, GATE_Y,
      bestFrame.kind === "teal" ? [PALETTE.cyan, PALETTE.teal, PALETTE.cream] : [PALETTE.goldBright, PALETTE.gold, PALETTE.cream],
      isPerfect ? 16 : 10, isPerfect ? "star" : "spark", isPerfect ? 185 : 135, 65
    );

    if (bestFrame.kind === "teal") {
      this.services.audio.playTone(720, 1140, 0.14, "triangle", 0.12);
    } else if (isPerfect) {
      this.services.audio.playTone(580, 920, 0.12, "triangle", 0.11);
    } else {
      this.services.audio.playTone(440, 620, 0.09, "sine", 0.09);
    }
  }

  public render(ctx: CanvasRenderingContext2D, _finished: boolean): void {
    this.renderBoothBackground(ctx);
    this.drawBrassReel(ctx, 118, 148, 76, this.reelAngle);
    this.drawBrassReel(ctx, 522, 296, 82, this.reelAngle * 0.92);
    this.renderFilmstrip(ctx);
    this.renderProjectorGate(ctx);
    this.renderSideConsole(ctx);
  }

  private renderBoothBackground(ctx: CanvasRenderingContext2D): void {
    const bg = ctx.createRadialGradient(STRIP_CENTER_X, GATE_Y, 24, STRIP_CENTER_X, GATE_Y, 430);
    bg.addColorStop(0, "#2C241B");
    bg.addColorStop(0.42, "#1A161A");
    bg.addColorStop(1, "#0D0B10");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const flicker = 0.86 + 0.14 * Math.sin(this.elapsed * 37) * Math.cos(this.elapsed * 19);
    ctx.save();
    ctx.globalAlpha = 0.22 * flicker;
    const beam = ctx.createLinearGradient(0, GATE_Y, LOGICAL_WIDTH, GATE_Y);
    beam.addColorStop(0, "rgba(232, 185, 73, 0)");
    beam.addColorStop(0.5, "rgba(248, 220, 136, 0.52)");
    beam.addColorStop(1, "rgba(232, 185, 73, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(STRIP_CENTER_X, GATE_Y); ctx.lineTo(0, 48); ctx.lineTo(0, LOGICAL_HEIGHT - 36);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(STRIP_CENTER_X, GATE_Y); ctx.lineTo(LOGICAL_WIDTH, 48); ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT - 36);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    for (const d of this.dustMotes) {
      ctx.save();
      ctx.globalAlpha = d.alpha * flicker;
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  private drawBrassReel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = "#241E1C";
    ctx.strokeStyle = "#8E6A28";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#120F15";
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.19, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = PALETTE.gold;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  private renderFilmstrip(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#5A411B";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.fillRect(STRIP_X - 10, 0, 10, LOGICAL_HEIGHT);
    ctx.strokeRect(STRIP_X - 10, 0, 10, LOGICAL_HEIGHT);
    ctx.fillRect(STRIP_X + STRIP_W, 0, 10, LOGICAL_HEIGHT);
    ctx.strokeRect(STRIP_X + STRIP_W, 0, 10, LOGICAL_HEIGHT);

    ctx.fillStyle = "#141118";
    ctx.fillRect(STRIP_X, 0, STRIP_W, LOGICAL_HEIGHT);

    ctx.fillStyle = "#322A28";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.4;
    for (let sy = -SPROCKET_PITCH + this.sprocketOffset; sy < LOGICAL_HEIGHT + SPROCKET_PITCH; sy += SPROCKET_PITCH) {
      roundRect(ctx, STRIP_X + 7, sy, 13, 15, 3); ctx.fill(); ctx.stroke();
      roundRect(ctx, STRIP_X + STRIP_W - 20, sy, 13, 15, 3); ctx.fill(); ctx.stroke();
    }

    ctx.strokeStyle = "#3E332C";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(STRIP_X + 26, 0); ctx.lineTo(STRIP_X + 26, LOGICAL_HEIGHT);
    ctx.moveTo(STRIP_X + STRIP_W - 26, 0); ctx.lineTo(STRIP_X + STRIP_W - 26, LOGICAL_HEIGHT);
    ctx.stroke();

    for (const f of this.frames) this.renderFilmFrame(ctx, f);
  }

  private renderFilmFrame(ctx: CanvasRenderingContext2D, frame: FilmFrame): void {
    const fw = STRIP_W - 62;
    const fh = FRAME_H;
    const fx = STRIP_CENTER_X - fw / 2;
    const fy = frame.y - fh / 2;

    ctx.save();
    if (frame.hit) ctx.globalAlpha = 0.38 + frame.hitGlow * 0.55;

    if (frame.kind === "burnt") {
      ctx.fillStyle = "#1E0F14";
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(fx + 4, fy + 2);
      ctx.lineTo(fx + fw * 0.35, fy - 2);
      ctx.lineTo(fx + fw * 0.68, fy + 4);
      ctx.lineTo(fx + fw - 3, fy + 1);
      ctx.lineTo(fx + fw + 2, fy + fh * 0.48);
      ctx.lineTo(fx + fw - 4, fy + fh - 2);
      ctx.lineTo(fx + fw * 0.52, fy + fh + 2);
      ctx.lineTo(fx + 3, fy + fh - 3);
      ctx.lineTo(fx - 2, fy + fh * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(STRIP_CENTER_X - 18, frame.y - 14); ctx.lineTo(STRIP_CENTER_X + 18, frame.y + 14);
      ctx.moveTo(STRIP_CENTER_X + 18, frame.y - 14); ctx.lineTo(STRIP_CENTER_X - 18, frame.y + 14);
      ctx.stroke();

      ctx.font = `bold 9px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.crimson;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("SCORCHED", STRIP_CENTER_X, frame.y + 22);
      ctx.restore();
      return;
    }

    const isTeal = frame.kind === "teal";
    const fillCol = isTeal ? "#15363D" : "#3A2B14";
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = isTeal ? PALETTE.cyan : PALETTE.goldBright;
    ctx.lineWidth = 2.8;
    roundRect(ctx, fx, fy, fw, fh, 5); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    roundRect(ctx, fx + 4, fy + 4, fw - 8, fh - 8, 3); ctx.stroke();

    if (isTeal) {
      ctx.save();
      ctx.strokeStyle = "rgba(110, 212, 206, 0.32)";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(fx + 10, fy + fh - 8); ctx.lineTo(fx + fw - 10, fy + 8); ctx.stroke();
      ctx.translate(STRIP_CENTER_X, frame.y - 4);
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fillCol;
      ctx.beginPath(); ctx.arc(6, -3, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(STRIP_CENTER_X, frame.y - 4);
      ctx.fillStyle = PALETTE.goldBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      drawStarPath(ctx, 5, 13, 6.2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    ctx.font = `bold 9px ${FONT_MONO}`;
    ctx.fillStyle = isTeal ? PALETTE.cream : PALETTE.goldBright;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isTeal ? "SPLICE +45" : "KEY +30", STRIP_CENTER_X, frame.y + 20);
    ctx.restore();
  }

  private renderProjectorGate(ctx: CanvasRenderingContext2D): void {
    const gw = STRIP_W + 44;
    const gh = 78;
    const gx = STRIP_CENTER_X - gw / 2;
    const gy = GATE_Y - gh / 2;

    ctx.save();
    ctx.strokeStyle = "rgba(248, 220, 136, 0.25)";
    ctx.lineWidth = 10;
    roundRect(ctx, gx, gy, gw, gh, 8); ctx.stroke();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3.5;
    roundRect(ctx, gx, gy, gw, gh, 8); ctx.stroke();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    roundRect(ctx, gx + 3, gy + 3, gw - 6, gh - 6, 6); ctx.stroke();

    if (this.gateFlashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.gateFlashAlpha;
      ctx.fillStyle = this.gateFlashColor;
      roundRect(ctx, gx + 4, gy + 4, gw - 8, gh - 8, 5); ctx.fill();
      ctx.restore();
    }

    if (this.shutterTimer > 0) {
      const bladeH = gh * 0.48 * Math.sin((this.shutterTimer / 0.14) * Math.PI);
      ctx.fillStyle = "rgba(13, 11, 16, 0.82)";
      ctx.fillRect(gx + 6, gy + 4, gw - 12, bladeH);
      ctx.fillRect(gx + 6, gy + gh - 4 - bladeH, gw - 12, bladeH);
    }

    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx - 12, GATE_Y); ctx.lineTo(gx + 16, GATE_Y);
    ctx.moveTo(gx + gw - 16, GATE_Y); ctx.lineTo(gx + gw + 12, GATE_Y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    for (const dir of [-1, 1]) {
      const edgeX = dir < 0 ? gx - 2 : gx + gw + 2;
      ctx.beginPath();
      ctx.moveTo(edgeX, GATE_Y);
      ctx.lineTo(edgeX + dir * 10, GATE_Y - 7);
      ctx.lineTo(edgeX + dir * 10, GATE_Y + 7);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  private renderSideConsole(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(22, 266);
    ctx.fillStyle = "rgba(21, 19, 26, 0.9)";
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.2;
    roundRect(ctx, 0, 0, 174, 126, 6); ctx.fill(); ctx.stroke();

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("BOOTH // 16MM GATE", 12, 10);

    const critter = this.services.getCritterVisual();
    ctx.save();
    ctx.translate(42, 68);
    if (critter.imgLoaded && critter.img) {
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.drawImage(critter.img, -22, -22, 44, 44);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = critter.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.cream; ctx.fillText("GOLD: +30", 78, 40);
    ctx.fillStyle = PALETTE.cyan; ctx.fillText("TEAL: +45", 78, 58);
    ctx.fillStyle = PALETTE.crimson; ctx.fillText("BURN: AVOID", 78, 76);
    ctx.font = `bold 9px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.paperMuted;
    ctx.fillText("[SPACE] OR [CLICK] SYNC", 12, 104);
    ctx.restore();

    ctx.save();
    ctx.translate(446, 176);
    ctx.fillStyle = "rgba(21, 19, 26, 0.88)";
    ctx.strokeStyle = PALETTE.charcoalLight;
    ctx.lineWidth = 2;
    roundRect(ctx, 0, 0, 170, 88, 6); ctx.fill(); ctx.stroke();

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.paperMuted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("SHUTTER SYNC", 85, 10);

    const fps = Math.round(16 + ((this.scrollSpeed - 172) / 142) * 12);
    ctx.font = `900 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(`${fps} FPS`, 85, 28);

    const hasJudg = this.lastJudgmentTimer > 0 && Boolean(this.lastJudgment);
    ctx.font = `bold ${hasJudg ? 12 : 10}px ${FONT_MONO}`;
    ctx.globalAlpha = hasJudg ? clamp(this.lastJudgmentTimer / 0.25, 0, 1) : 1;
    ctx.fillStyle = hasJudg ? this.lastJudgmentColor : PALETTE.creamDim;
    ctx.fillText(hasJudg ? this.lastJudgment : "ALIGN AT LENS", 85, 61);
    ctx.restore();
  }
}
