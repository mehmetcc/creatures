import type { MinigameId } from "../types";
import {
  FONT_DISPLAY,
  FONT_MONO,
  GAME_DURATION,
  LOGICAL_WIDTH,
  PALETTE,
  clamp,
  comboMultiplier,
  getPaintBrushFilter,
  randRange,
  roundRect,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

type LaundryKind = "band-tee" | "flannel" | "linen" | "red-sock";
type TargetIndex = 0 | 1 | 2 | 3;

interface LaundryItem {
  id: number;
  kind: LaundryKind;
  age: number;
  tilt: number;
}

interface FlyingLaundry {
  kind: LaundryKind;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  t: number;
  duration: number;
  target: TargetIndex;
}

interface WasherSlot {
  index: 0 | 1 | 2;
  kind: Exclude<LaundryKind, "red-sock">;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  keyHint: string;
  bodyColor: string;
  glowColor: string;
  drumAngle: number;
  spinBoost: number;
  shakeTimer: number;
  errorTimer: number;
  glowTimer: number;
}

const TRAY_X = 330;
const TRAY_Y = 194;
const CHUTE_POSITIONS = [
  { x: 244, y: 152, scale: 0.82 },
  { x: 174, y: 120, scale: 0.7 },
  { x: 108, y: 90, scale: 0.58 },
] as const;

const TARGET_FOR_KIND: Record<LaundryKind, TargetIndex> = {
  "band-tee": 0,
  flannel: 1,
  linen: 2,
  "red-sock": 3,
};

const TRASH_RECT = { x: 522, y: 278, w: 94, h: 124 };

export class SpinCycleGame implements MinigameRunner {
  public readonly id: MinigameId = "spin-cycle";
  public readonly cursor = "pointer";
  public readonly introTitle = "SPIN CYCLE SORT";
  public readonly introSubtitle = "Sort clothes into matching washers · Toss red socks!";

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private done = false;
  private nextId = 1;

  private hoveredTarget: TargetIndex | null = null;
  private activeItem!: LaundryItem;
  private queue: LaundryItem[] = [];
  private slideProgress = 1;
  private flyers: FlyingLaundry[] = [];

  private trashShakeTimer = 0;
  private trashErrorTimer = 0;
  private trashLidTimer = 0;
  private washers: WasherSlot[] = [];

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.done = false;
    this.nextId = 1;

    this.hoveredTarget = null;
    this.slideProgress = 1;
    this.flyers = [];
    this.trashShakeTimer = 0;
    this.trashErrorTimer = 0;
    this.trashLidTimer = 0;

    this.washers = [
      {
        index: 0, kind: "band-tee", x: 42, y: 266, w: 142, h: 136,
        label: "BAND TEES", keyHint: "1 / A", bodyColor: PALETTE.charcoalMid, glowColor: PALETTE.cyan,
        drumAngle: 0, spinBoost: 0, shakeTimer: 0, errorTimer: 0, glowTimer: 0,
      },
      {
        index: 1, kind: "flannel", x: 200, y: 266, w: 142, h: 136,
        label: "FLANNELS", keyHint: "2 / S", bodyColor: PALETTE.burgundy, glowColor: PALETTE.magenta,
        drumAngle: 1.1, spinBoost: 0, shakeTimer: 0, errorTimer: 0, glowTimer: 0,
      },
      {
        index: 2, kind: "linen", x: 358, y: 266, w: 142, h: 136,
        label: "LINENS", keyHint: "3 / D", bodyColor: PALETTE.creamDim, glowColor: PALETTE.goldBright,
        drumAngle: 2.3, spinBoost: 0, shakeTimer: 0, errorTimer: 0, glowTimer: 0,
      },
    ];

    this.activeItem = this.createRandomItem(false);
    this.queue = [this.createRandomItem(true), this.createRandomItem(true), this.createRandomItem(true)];
  }

  public onPointerMove(x: number, y: number): void {
    this.hoveredTarget = this.hitTestTarget(x, y);
  }

  public onPointerDown(x: number, y: number): void {
    const target = this.hitTestTarget(x, y);
    if (target !== null) this.sortActiveItem(target);
  }

  public onKeyDown(key: string): void {
    if (key === "1" || key === "a") this.sortActiveItem(0);
    else if (key === "2" || key === "s") this.sortActiveItem(1);
    else if (key === "3" || key === "d") this.sortActiveItem(2);
    else if (key === " ") this.sortActiveItem(3);
  }

  public onKeyUp(_key: string): void {}
  public getScore(): number { return this.score; }
  public getTimeLeft(): number { return this.timeLeft; }
  public getCombo(): number { return this.combo; }
  public isDone(): boolean { return this.done; }

  private getOverflowLimit(): number {
    return 4.1 - clamp(this.elapsed / GAME_DURATION, 0, 1) * 1.15;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.done = true;
      return;
    }

    if (this.slideProgress < 1) {
      this.slideProgress = Math.min(1, this.slideProgress + dt * 5.8);
    }

    this.activeItem.age += dt;
    if (this.activeItem.age >= this.getOverflowLimit()) {
      this.handleOverflow();
    }

    for (const w of this.washers) {
      w.drumAngle += (1.4 + w.spinBoost * 11) * dt;
      w.spinBoost = Math.max(0, w.spinBoost - dt * 1.4);
      w.shakeTimer = Math.max(0, w.shakeTimer - dt);
      w.errorTimer = Math.max(0, w.errorTimer - dt);
      w.glowTimer = Math.max(0, w.glowTimer - dt);
    }

    this.trashShakeTimer = Math.max(0, this.trashShakeTimer - dt);
    this.trashErrorTimer = Math.max(0, this.trashErrorTimer - dt);
    this.trashLidTimer = Math.max(0, this.trashLidTimer - dt);

    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t += dt / f.duration;
      if (f.t >= 1) {
        this.onFlyerLanded(f);
        this.flyers.splice(i, 1);
      }
    }
  }

  private hitTestTarget(x: number, y: number): TargetIndex | null {
    for (const w of this.washers) {
      if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return w.index;
    }
    if (x >= TRASH_RECT.x && x <= TRASH_RECT.x + TRASH_RECT.w && y >= TRASH_RECT.y && y <= TRASH_RECT.y + TRASH_RECT.h) {
      return 3;
    }
    return null;
  }

  private createRandomItem(allowRedSock: boolean): LaundryItem {
    let kind: LaundryKind;
    if (allowRedSock && Math.random() < 0.24) {
      kind = "red-sock";
    } else {
      const idx = Math.floor(Math.random() * 3);
      kind = idx === 0 ? "band-tee" : idx === 1 ? "flannel" : "linen";
    }
    return { id: this.nextId++, kind, age: 0, tilt: randRange(-0.12, 0.12) };
  }

  private advanceQueue(): void {
    const next = this.queue.shift() ?? this.createRandomItem(true);
    next.age = 0;
    this.activeItem = next;
    this.queue.push(this.createRandomItem(true));
    this.slideProgress = 0;
  }

  private sortActiveItem(target: TargetIndex): void {
    const item = this.activeItem;
    const dest = this.getTargetCenter(target);

    if (target === TARGET_FOR_KIND[item.kind]) {
      this.combo += 1;
      const mult = comboMultiplier(this.combo);
      const isFastSock = item.kind === "red-sock" && item.age <= 1.85;
      const basePts = item.kind === "red-sock" ? (isFastSock ? 30 : 20) : 15;
      const pts = basePts * mult;
      this.score += pts;
      this.services.triggerScoreBounce();
      this.services.audio.playPopSound(this.combo);

      this.flyers.push({ kind: item.kind, startX: TRAY_X, startY: TRAY_Y, endX: dest.x, endY: dest.y, t: 0, duration: 0.22, target });

      const popLabel = item.kind === "red-sock" && isFastSock ? `FAST TOSS +${pts}!` : mult > 1 ? `+${pts} x${mult}` : `+${pts}`;
      const popColor = item.kind === "red-sock" ? PALETTE.goldBright : target === 0 ? PALETTE.cyan : target === 1 ? PALETTE.magenta : PALETTE.cream;
      this.services.spawnPopup(dest.x, dest.y - 36, popLabel, popColor, mult >= 3 ? 1.12 : 1);
      if (target === 3) this.trashLidTimer = 0.28;
      this.advanceQueue();
      return;
    }

    this.combo = 0;
    this.score = Math.max(0, this.score - 10);
    this.services.audio.playBadSound();
    this.services.triggerShake(6, 0.24);
    this.services.triggerFlash(PALETTE.crimson, 0.2);

    if (target === 3) {
      this.trashShakeTimer = 0.34;
      this.trashErrorTimer = 0.34;
    } else {
      this.washers[target].shakeTimer = 0.34;
      this.washers[target].errorTimer = 0.34;
    }

    const msg = item.kind === "red-sock" ? "RED SOCK RUINED LOAD! -10" : "WRONG BIN! -10";
    this.services.spawnPopup(dest.x, dest.y - 42, msg, PALETTE.crimson, 1);
    this.services.spawnBurst(dest.x, dest.y, [PALETTE.crimson, PALETTE.ink], 10, "splat", 125, 200);
    this.advanceQueue();
  }

  private handleOverflow(): void {
    this.combo = 0;
    this.score = Math.max(0, this.score - 10);
    this.services.audio.playBadSound();
    this.services.triggerShake(5.5, 0.22);
    this.services.triggerFlash(PALETTE.crimson, 0.18);
    this.services.spawnPopup(TRAY_X, TRAY_Y - 26, "OVERFLOW! -10", PALETTE.crimson, 1);
    this.services.spawnBurst(TRAY_X, TRAY_Y, [PALETTE.crimson, PALETTE.creamDim], 10, "circle", 120, 210);
    this.advanceQueue();
  }

  private onFlyerLanded(f: FlyingLaundry): void {
    const dest = this.getTargetCenter(f.target);
    if (f.target === 3) {
      this.trashLidTimer = 0.24;
      this.services.spawnRing(dest.x, dest.y, PALETTE.goldBright, 16);
      this.services.spawnBurst(dest.x, dest.y - 12, [PALETTE.crimson, PALETTE.goldBright, PALETTE.cream], 12, "star", 135, 210);
    } else {
      const w = this.washers[f.target];
      w.spinBoost = 1;
      w.glowTimer = 0.42;
      this.services.spawnRing(dest.x, dest.y, w.glowColor, 18);
      this.services.spawnBurst(dest.x, dest.y, [PALETTE.cream, PALETTE.cyan, w.glowColor], 14, "circle", 140, 140);
    }
  }

  private getTargetCenter(target: TargetIndex): { x: number; y: number } {
    if (target === 3) return { x: TRASH_RECT.x + TRASH_RECT.w / 2, y: TRASH_RECT.y + 44 };
    const w = this.washers[target];
    return { x: w.x + w.w / 2, y: w.y + 76 };
  }

  public render(ctx: CanvasRenderingContext2D, finished: boolean): void {
    this.renderLaundromatRoom(ctx);
    this.renderChuteAndQueue(ctx);
    this.renderSortingTray(ctx, finished);
    this.renderWashers(ctx, finished);
    this.renderTrashBin(ctx, finished);
    this.renderFlyers(ctx);
  }

  private renderLaundromatRoom(ctx: CanvasRenderingContext2D): void {
    const wall = ctx.createLinearGradient(0, 0, 0, 260);
    wall.addColorStop(0, "#12272D");
    wall.addColorStop(1, "#1C3F46");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 265);

    ctx.strokeStyle = "rgba(239, 230, 213, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= LOGICAL_WIDTH; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 265); ctx.stroke();
    }
    for (let y = 0; y <= 265; y += 26) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LOGICAL_WIDTH, y); ctx.stroke();
    }

    ctx.fillStyle = "#D8CCB8";
    ctx.fillRect(0, 240, LOGICAL_WIDTH, 160);
    ctx.fillStyle = PALETTE.tealDark;
    ctx.fillRect(0, 240, LOGICAL_WIDTH, 8);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(0, 396, LOGICAL_WIDTH, 24);

    const lampGlow = ctx.createRadialGradient(320, 48, 12, 320, 88, 220);
    lampGlow.addColorStop(0, "rgba(239, 230, 213, 0.18)");
    lampGlow.addColorStop(1, "rgba(239, 230, 213, 0)");
    ctx.fillStyle = lampGlow;
    ctx.fillRect(90, 0, 460, 240);

    // "24H SPIN" neon sign
    ctx.save();
    ctx.translate(32, 68);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    roundRect(ctx, 0, 0, 96, 36, 4);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = Math.sin(this.elapsed * 19) > -0.82 ? 1 : 0.45;
    ctx.font = `900 16px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.cyan;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("24H SPIN", 48, 19);
    ctx.restore();

    // Detergent shelf & sorting rules flyer
    ctx.save();
    ctx.fillStyle = PALETTE.charcoalMid;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(466, 98, 146, 10);
    ctx.strokeRect(466, 98, 146, 10);
    for (const [bx, by, bw, bh, col] of [[480, 68, 24, 30, PALETTE.teal], [514, 72, 22, 26, PALETTE.crimson], [548, 70, 26, 28, PALETTE.gold]] as const) {
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
    }
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(480, 128, 118, 66);
    ctx.strokeRect(480, 128, 118, 66);
    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.burgundy;
    ctx.textAlign = "center";
    ctx.fillText("SORTING RULES:", 539, 142);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `bold 9.5px ${FONT_MONO}`;
    ctx.fillText("1/A  BAND TEES", 539, 158);
    ctx.fillText("2/S  FLANNELS", 539, 171);
    ctx.fillText("3/D  LINENS", 539, 184);
    ctx.restore();

    // Critter helper
    const critter = this.services.getCritterVisual();
    ctx.save();
    ctx.translate(64, 214 + Math.sin(this.elapsed * 4.5) * 2.5);
    if (critter.imgLoaded && critter.img) {
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.drawImage(critter.img, -22, -22, 44, 44);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = critter.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderChuteAndQueue(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = "round";
    for (const [col, lw, dash] of [[PALETTE.ink, 34, []], ["#36464D", 28, []], [PALETTE.creamDim, 2, [7, 7]]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.setLineDash([...dash]);
      ctx.beginPath();
      ctx.moveTo(92, 86);
      ctx.lineTo(TRAY_X - 18, TRAY_Y - 12);
      ctx.stroke();
    }
    ctx.restore();

    for (let i = Math.min(2, this.queue.length - 1); i >= 0; i--) {
      const slot = CHUTE_POSITIONS[i];
      const nextSlot = i === 0 ? { x: TRAY_X, y: TRAY_Y, scale: 1 } : CHUTE_POSITIONS[i - 1];
      const interp = 1 - this.slideProgress;
      const x = slot.x + (slot.x - nextSlot.x) * interp * 0.35;
      const y = slot.y + (slot.y - nextSlot.y) * interp * 0.35;
      this.drawLaundryGraphic(ctx, this.queue[i].kind, x, y, slot.scale, this.queue[i].tilt);
    }
  }

  private renderSortingTray(ctx: CanvasRenderingContext2D, finished: boolean): void {
    ctx.save();
    ctx.translate(TRAY_X, TRAY_Y);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.strokeStyle = this.activeItem.kind === "red-sock" ? PALETTE.crimson : PALETTE.cyan;
    ctx.lineWidth = 3;
    roundRect(ctx, -57, -41, 114, 82, 8);
    ctx.fill();
    ctx.stroke();

    const frac = clamp(1 - this.activeItem.age / this.getOverflowLimit(), 0, 1);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-44, 27, 88, 8);
    ctx.fillStyle = frac < 0.3 ? PALETTE.crimson : frac < 0.58 ? PALETTE.gold : PALETTE.teal;
    ctx.fillRect(-43, 28, 86 * frac, 6);
    ctx.restore();

    const t = this.slideProgress;
    const ix = CHUTE_POSITIONS[0].x + (TRAY_X - CHUTE_POSITIONS[0].x) * t;
    const iy = CHUTE_POSITIONS[0].y + (TRAY_Y - 4 - CHUTE_POSITIONS[0].y) * t;
    this.drawLaundryGraphic(ctx, this.activeItem.kind, ix, iy, 0.85 + 0.25 * t, this.activeItem.tilt);

    if (!finished && this.activeItem.kind === "red-sock") {
      ctx.save();
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.goldBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.5;
      const py = TRAY_Y - 50 + Math.sin(this.elapsed * 12) * 2.5;
      ctx.strokeText("ROGUE SOCK! PRESS SPACE", TRAY_X, py);
      ctx.fillText("ROGUE SOCK! PRESS SPACE", TRAY_X, py);
      ctx.restore();
    }
  }

  private renderWashers(ctx: CanvasRenderingContext2D, finished: boolean): void {
    for (const w of this.washers) {
      const hovered = !finished && this.hoveredTarget === w.index;
      const shakeX = w.shakeTimer > 0 ? Math.sin(this.elapsed * 58) * 6 * (w.shakeTimer / 0.34) : 0;

      ctx.save();
      ctx.translate(w.x + shakeX, w.y);
      ctx.fillStyle = w.bodyColor;
      ctx.strokeStyle = hovered ? w.glowColor : PALETTE.ink;
      ctx.lineWidth = hovered ? 3.5 : 2.8;
      roundRect(ctx, 0, 0, w.w, w.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.charcoal;
      ctx.fillRect(6, 6, w.w - 12, 26);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(6, 6, w.w - 12, 26);

      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.fillStyle = w.glowColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(w.label, 12, 19);

      ctx.fillStyle = PALETTE.cream;
      roundRect(ctx, w.w - 44, 10, 34, 18, 3);
      ctx.fill();
      ctx.font = `bold 10px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = "center";
      ctx.fillText(w.keyHint, w.w - 27, 19);

      const cx = w.w / 2;
      const cy = 80;
      const r = 38;
      if (w.glowTimer > 0 || hovered) {
        const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, 52);
        aura.addColorStop(0, w.glowColor);
        aura.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalAlpha = w.glowTimer > 0 ? 0.55 : 0.25;
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = "#3E3947";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = w.errorTimer > 0 ? PALETTE.crimson : "#101821";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      ctx.translate(cx, cy);
      ctx.rotate(w.drumAngle);
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.fillStyle = w.glowColor;
        ctx.globalAlpha = 0.24 + w.spinBoost * 0.25;
        ctx.fillRect(-6, r - 14, 12, 10);
      }
      ctx.globalAlpha = 0.85;
      this.drawLaundryGraphic(ctx, w.kind, 0, 4, 0.58, 0.2);

      if (w.spinBoost > 0.05) {
        ctx.fillStyle = PALETTE.cream;
        for (let b = 0; b < 5; b++) {
          const ang = b * 1.25 + w.drumAngle * 1.4;
          const dist = 16 + (b % 2) * 8;
          ctx.beginPath(); ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();

      ctx.strokeStyle = "rgba(239, 230, 213, 0.45)";
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, r - 6, -2.5, -1.3); ctx.stroke();
      ctx.restore();
    }
  }

  private renderTrashBin(ctx: CanvasRenderingContext2D, finished: boolean): void {
    const hovered = !finished && this.hoveredTarget === 3;
    const shakeX = this.trashShakeTimer > 0 ? Math.sin(this.elapsed * 58) * 6 * (this.trashShakeTimer / 0.34) : 0;
    const { x, y, w, h } = TRASH_RECT;

    ctx.save();
    ctx.translate(x + shakeX, y);
    ctx.fillStyle = this.trashErrorTimer > 0 ? PALETTE.crimson : PALETTE.charcoalLight;
    ctx.strokeStyle = hovered ? PALETTE.goldBright : PALETTE.ink;
    ctx.lineWidth = hovered ? 3.5 : 2.8;
    roundRect(ctx, 6, 20, w - 12, h - 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    for (const rx of [28, 47, 66]) {
      ctx.beginPath(); ctx.moveTo(rx, 46); ctx.lineTo(rx, h - 18); ctx.stroke();
    }

    ctx.save();
    ctx.translate(w - 6, 20);
    ctx.rotate(this.trashLidTimer > 0 ? 0.48 : 0);
    ctx.fillStyle = PALETTE.burgundy;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    roundRect(ctx, -(w - 6), -12, w - 4, 15, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(14, 48, w - 28, 34);
    ctx.strokeRect(14, 48, w - 28, 34);

    ctx.font = `bold 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.crimson;
    ctx.textAlign = "center";
    ctx.fillText("TOSS RED", w / 2, 62);
    ctx.fillText("SOCKS!", w / 2, 74);

    ctx.fillStyle = PALETTE.goldBright;
    roundRect(ctx, 16, h - 24, w - 32, 17, 3);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText("SPACE", w / 2, h - 12);
    ctx.restore();
  }

  private renderFlyers(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flyers) {
      const x = f.startX + (f.endX - f.startX) * f.t;
      const y = f.startY + (f.endY - f.startY) * f.t - Math.sin(f.t * Math.PI) * 52;
      this.drawLaundryGraphic(ctx, f.kind, x, y, 1 - f.t * 0.45, f.t * 10);
    }
  }

  private drawLaundryGraphic(ctx: CanvasRenderingContext2D, kind: LaundryKind, x: number, y: number, scale: number, rot: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;

    if (kind === "band-tee" || kind === "flannel") {
      ctx.fillStyle = kind === "band-tee" ? PALETTE.charcoal : PALETTE.burgundy;
      ctx.beginPath();
      ctx.moveTo(-12, -16); ctx.lineTo(-24, -5); ctx.lineTo(-18, 4); ctx.lineTo(-13, 0);
      ctx.lineTo(-13, 18); ctx.lineTo(13, 18); ctx.lineTo(13, 0); ctx.lineTo(18, 4);
      ctx.lineTo(24, -5); ctx.lineTo(12, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (kind === "band-tee") {
        ctx.fillStyle = PALETTE.cyan;
        ctx.beginPath();
        ctx.moveTo(2, -9); ctx.lineTo(-5, 1); ctx.lineTo(1, 1);
        ctx.lineTo(-3, 11); ctx.lineTo(6, -1); ctx.lineTo(0, -1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(239, 230, 213, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-11, -4); ctx.lineTo(11, -4); ctx.moveTo(-11, 6); ctx.lineTo(11, 6);
        ctx.moveTo(-5, -14); ctx.lineTo(-5, 17); ctx.moveTo(5, -14); ctx.lineTo(5, 17);
        ctx.stroke();
      }
    } else if (kind === "linen") {
      ctx.fillStyle = PALETTE.cream;
      roundRect(ctx, -18, -14, 36, 28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(14, -4); ctx.moveTo(-14, 5); ctx.lineTo(14, 5); ctx.stroke();
    } else {
      ctx.fillStyle = PALETTE.crimson;
      ctx.beginPath();
      ctx.moveTo(-8, -17); ctx.lineTo(6, -17); ctx.lineTo(6, 4); ctx.lineTo(16, 10);
      ctx.quadraticCurveTo(18, 19, 8, 18); ctx.lineTo(-8, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.cream;
      ctx.fillRect(-7, -13, 12, 4);
    }
    ctx.restore();
  }
}
