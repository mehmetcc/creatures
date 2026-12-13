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
  seededRand,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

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

export class WheatpasteSplatGame implements MinigameRunner {
  public readonly id: MinigameId = "snowball-splat";
  public readonly cursor = "crosshair";
  public readonly introTitle = "WHEATPASTE SPLAT!";
  public readonly introSubtitle =
    "CLICK TO THROW PAINT BOMBS AT BILLBOARDS, VINYLS & BOOMBOXES!";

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

  private targets: GalleryTarget[] = [];
  private targetSpawnTimer = 0.25;
  private paintBombs: PaintBomb[] = [];
  private splats: SplatDecal[] = [];
  private throwCooldown = 0;
  private nextBombIsCyan = false;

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

    this.targets = [];
    this.targetSpawnTimer = 0.25;
    this.paintBombs = [];
    this.splats = [];
    this.throwCooldown = 0;
    this.nextBombIsCyan = false;

    // Seed initial targets so the canvas is immediately alive
    this.spawnGalleryTarget(0);
    this.spawnGalleryTarget(2);
  }

  public onPointerMove(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
  }

  public onPointerDown(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
    this.launchPaintBomb(this.pointerX, this.pointerY);
  }

  public onKeyDown(key: string): void {
    this.keysPressed.add(key);
    if (key === " " || key === "enter") {
      this.launchPaintBomb(this.pointerX, this.pointerY);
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

  private getFenceY(lane: 0 | 1 | 2): number {
    if (lane === 0) return 188; // Back fence tier
    if (lane === 1) return 262; // Middle fence tier
    return 338; // Front fence tier
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.done = true;
      return;
    }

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
    this.services.audio.playThrowSound();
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

    this.services.audio.playSplatSound();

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
      this.services.spawnRing(x, y, bomb.color, 16);
      this.services.spawnBurst(
        x,
        y,
        [bomb.color, bomb.accent, PALETTE.cream, PALETTE.gold],
        hitTarget.kind === "boombox" ? 24 : 15,
        hitTarget.kind === "boombox" ? "star" : "splat",
        hitTarget.kind === "boombox" ? 210 : 155,
        215
      );

      if (hitTarget.kind === "boombox") {
        this.services.triggerShake(5.5, 0.2);
        this.services.triggerFlash(PALETTE.gold, 0.2);
        this.services.audio.playCatchSound(true);
      } else {
        this.services.audio.playPopSound(this.combo);
      }
    } else {
      // Missed target -> juicy paint splat on brick wall, resets combo
      this.combo = 0;
      this.comboTimer = 0;
      this.services.spawnBurst(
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

  public render(ctx: CanvasRenderingContext2D, finished: boolean): void {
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
    this.services.renderRain(ctx, 0.6);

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
    if (!finished) {
      const nextColor = this.nextBombIsCyan ? PALETTE.cyan : PALETTE.crimson;
      drawZineReticle(ctx, this.pointerX, this.pointerY, nextColor);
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
      roundRect(ctx, -30, -24, 60, 44, 4);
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
      roundRect(ctx, -31, -18, 62, 34, 5);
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
}
