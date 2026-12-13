import type { MinigameId } from "../types";
import {
  FONT_MONO,
  GAME_DURATION,
  LOGICAL_HEIGHT,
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

export class VinylRescueGame implements MinigameRunner {
  public readonly id: MinigameId = "berry-catch";
  public readonly cursor = "pointer";
  public readonly introTitle = "VINYL RESCUE!";
  public readonly introSubtitle =
    'CATCH 7" VINYLS, CD-Rs & BOOTLEGS — DODGE SOGGY BOXES!';

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private lives = 3;
  private readonly maxLives = 3;
  private done = false;
  private nextEntityId = 1;

  private pointerX = LOGICAL_WIDTH / 2;
  private keysPressed = new Set<string>();
  private usingKeyboard = false;

  private playerX = LOGICAL_WIDTH / 2;
  private playerVx = 0;
  private toteSquash = 0;
  private playerHurtTimer = 0;
  private vinylItems: VinylItem[] = [];
  private vinylSpawnTimer = 0.28;

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.lives = 3;
    this.done = false;
    this.nextEntityId = 1;

    this.pointerX = LOGICAL_WIDTH / 2;
    this.keysPressed.clear();
    this.usingKeyboard = false;

    this.playerX = LOGICAL_WIDTH / 2;
    this.playerVx = 0;
    this.toteSquash = 0;
    this.playerHurtTimer = 0;
    this.vinylItems = [];
    this.vinylSpawnTimer = 0.28;
  }

  public onPointerMove(x: number, _y: number): void {
    this.pointerX = x;
    this.usingKeyboard = false;
  }

  public onPointerDown(x: number, _y: number): void {
    this.pointerX = x;
    this.usingKeyboard = false;
  }

  public onKeyDown(key: string): void {
    this.keysPressed.add(key);
    if (
      key === "arrowleft" ||
      key === "arrowright" ||
      key === "a" ||
      key === "d"
    ) {
      this.usingKeyboard = true;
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

  public getLives(): { lives: number; maxLives: number } {
    return { lives: this.lives, maxLives: this.maxLives };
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
      this.services.triggerShake(9, 0.3);
      this.services.triggerFlash(PALETTE.crimson, 0.34);
      this.services.audio.playBadSound();
      this.services.spawnBurst(
        item.x,
        item.y,
        [PALETTE.crimson, PALETTE.rust, PALETTE.creamDim],
        16,
        "spark",
        180,
        240
      );
      this.services.spawnPopup(
        item.x,
        item.y - 16,
        item.kind === "box" ? "SOGGY! -1 ♥" : "SNAP! -1 ♥",
        PALETTE.crimson,
        1.15
      );
      if (this.lives <= 0) {
        this.done = true;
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
      this.services.audio.playCatchSound(false);
      this.services.spawnBurst(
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
      this.services.audio.playCatchSound(false);
      this.services.spawnRing(item.x, item.y, PALETTE.cyan, 14);
      this.services.spawnBurst(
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
      this.services.audio.playCatchSound(true);
      this.services.triggerFlash(PALETTE.gold, 0.22);
      this.services.triggerShake(4, 0.16);
      this.services.spawnRing(item.x, item.y, PALETTE.goldBright, 20);
      this.services.spawnBurst(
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

  public render(ctx: CanvasRenderingContext2D, _finished: boolean): void {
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
    roundRect(ctx, -4, -14, 58, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = neonFlicker;
    ctx.strokeStyle = PALETTE.crimson;
    ctx.lineWidth = 1.6;
    roundRect(ctx, -1, -11, 52, 22, 3);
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
    this.services.renderRain(ctx, 0.9);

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
    const critter = this.services.getCritterVisual();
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

    if (critter.imgLoaded && critter.img) {
      ctx.save();
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.drawImage(critter.img, -27, -27, 54, 54);
      ctx.restore();
    } else {
      // Hand-inked fallback critter silhouette
      ctx.save();
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.fillStyle = critter.color;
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
      roundRect(ctx, -20, -13, 40, 26, 4);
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
}
