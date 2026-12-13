import type { MinigameId } from "../types";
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
  drawZineReticle,
  getPaintBrushFilter,
  randRange,
  roundRect,
  seededRand,
  type MinigameRunner,
  type MinigameServices,
} from "./shared";

interface ConstellationStar {
  x: number;
  y: number;
}

interface ConstellationDef {
  name: string;
  accent: string;
  stars: ConstellationStar[];
  extraEdges: Array<[number, number]>;
  fillIndices?: number[];
}

interface BgStar {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  color: string;
}

interface PineTree {
  x: number;
  w: number;
  h: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

const HIT_RADIUS = 28;
const pt = (x: number, y: number): ConstellationStar => ({ x, y });

const CONSTELLATIONS: ConstellationDef[] = [
  {
    name: "CRESCENT MOON",
    accent: PALETTE.goldBright,
    stars: [pt(374, 98), pt(292, 118), pt(248, 184), pt(280, 256), pt(368, 284), pt(306, 194)],
    extraEdges: [[5, 0], [4, 5]],
    fillIndices: [0, 1, 2, 3, 4, 5],
  },
  {
    name: "ELECTRIC GUITAR",
    accent: PALETTE.crimson,
    stars: [pt(448, 102), pt(392, 146), pt(334, 192), pt(266, 180), pt(204, 234), pt(274, 286), pt(344, 244)],
    extraEdges: [[6, 2], [1, 6]],
    fillIndices: [2, 3, 4, 5, 6],
  },
  {
    name: "CASSETTE TAPE",
    accent: PALETTE.magenta,
    stars: [pt(196, 130), pt(444, 130), pt(444, 264), pt(196, 264), pt(264, 196), pt(376, 196)],
    extraEdges: [[3, 0], [4, 5]],
    fillIndices: [0, 1, 2, 3],
  },
  {
    name: "MOTH WINGS",
    accent: PALETTE.cyan,
    stars: [pt(320, 140), pt(204, 112), pt(228, 228), pt(320, 268), pt(412, 228), pt(436, 112), pt(320, 196)],
    extraEdges: [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 0]],
    fillIndices: [0, 1, 2, 3, 4, 5],
  },
  {
    name: "WATER TOWER",
    accent: PALETTE.teal,
    stars: [pt(320, 94), pt(262, 148), pt(378, 148), pt(378, 226), pt(262, 226), pt(320, 288)],
    extraEdges: [[0, 2], [4, 1], [3, 5], [4, 5]],
    fillIndices: [0, 2, 3, 4, 1],
  },
  {
    name: "VINYL DISC",
    accent: PALETTE.gold,
    stars: [pt(320, 100), pt(408, 150), pt(408, 248), pt(320, 294), pt(232, 248), pt(232, 150)],
    extraEdges: [[5, 0]],
    fillIndices: [0, 1, 2, 3, 4, 5],
  },
];

export class ConstellationTraceGame implements MinigameRunner {
  public readonly id: MinigameId = "constellation-trace";
  public readonly cursor = "crosshair";
  public readonly introTitle = "STARLIGHT TRACE";
  public readonly introSubtitle = "Connect numbered twilight stars in order!";

  private services!: MinigameServices;
  private elapsed = 0;
  private timeLeft = GAME_DURATION;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private done = false;

  private pointerX = LOGICAL_WIDTH / 2;
  private pointerY = LOGICAL_HEIGHT / 2;
  private keysPressed = new Set<string>();

  private deck: number[] = [];
  private deckCursor = 0;
  private roundNumber = 1;
  private solvedCount = 0;

  private currentDef: ConstellationDef = CONSTELLATIONS[0];
  private activeStars: ConstellationStar[] = [];
  private nextIndex = 0;
  private completeTimer = 0;
  private fadeInTimer = 0;
  private wrongStarIndex = -1;
  private wrongFlashTimer = 0;

  private bgStars: BgStar[] = [];
  private pines: PineTree[] = [];
  private shootingStars: ShootingStar[] = [];
  private shootTimer = 2.4;

  public init(services: MinigameServices): void {
    this.services = services;
    this.elapsed = 0;
    this.timeLeft = GAME_DURATION;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.done = false;
    this.pointerX = LOGICAL_WIDTH / 2;
    this.pointerY = LOGICAL_HEIGHT / 2;
    this.keysPressed.clear();
    this.roundNumber = 1;
    this.solvedCount = 0;
    this.wrongStarIndex = -1;
    this.wrongFlashTimer = 0;
    this.shootingStars = [];
    this.shootTimer = 2.0;

    this.buildScenery();
    this.shuffleDeck();
    this.loadNextConstellation();
  }

  public onPointerMove(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
  }

  public onPointerDown(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
    this.attemptStarClick(x, y);
  }

  public onKeyDown(key: string): void {
    this.keysPressed.add(key);
    if (key === " " || key === "enter") this.attemptStarClick(this.pointerX, this.pointerY);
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

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.fadeInTimer > 0) this.fadeInTimer = Math.max(0, this.fadeInTimer - dt);
    if (this.wrongFlashTimer > 0) {
      this.wrongFlashTimer = Math.max(0, this.wrongFlashTimer - dt);
      if (this.wrongFlashTimer === 0) this.wrongStarIndex = -1;
    }
    if (this.completeTimer > 0) {
      this.completeTimer = Math.max(0, this.completeTimer - dt);
      if (this.completeTimer === 0) this.loadNextConstellation();
    }

    const speed = 350;
    const dx = (this.keysPressed.has("arrowright") || this.keysPressed.has("d") ? 1 : 0)
      - (this.keysPressed.has("arrowleft") || this.keysPressed.has("a") ? 1 : 0);
    const dy = (this.keysPressed.has("arrowdown") || this.keysPressed.has("s") ? 1 : 0)
      - (this.keysPressed.has("arrowup") || this.keysPressed.has("w") ? 1 : 0);
    this.pointerX = clamp(this.pointerX + dx * speed * dt, 24, LOGICAL_WIDTH - 24);
    this.pointerY = clamp(this.pointerY + dy * speed * dt, 62, LOGICAL_HEIGHT - 36);

    this.shootTimer -= dt;
    if (this.shootTimer <= 0) {
      this.shootTimer = randRange(3.2, 6.0);
      this.shootingStars.push({
        x: randRange(120, 560), y: randRange(54, 150),
        vx: -randRange(230, 320), vy: randRange(75, 130),
        life: 0.52, maxLife: 0.52,
      });
    }
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const s = this.shootingStars[i];
      s.life -= dt;
      if (s.life <= 0) { this.shootingStars.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  private buildScenery(): void {
    const tints = [PALETTE.cream, PALETTE.goldBright, PALETTE.cyan, "#C8C2EC"];
    this.bgStars = [];
    for (let i = 0; i < 82; i++) {
      this.bgStars.push({
        x: seededRand(i * 3.1 + 1.4) * LOGICAL_WIDTH,
        y: 44 + seededRand(i * 5.7 + 2.9) * 282,
        r: 0.8 + seededRand(i * 7.3 + 4.1) * 1.7,
        phase: seededRand(i * 11.3) * Math.PI * 2,
        speed: 1.4 + seededRand(i * 13.7) * 2.8,
        color: tints[i % tints.length],
      });
    }
    this.pines = [];
    for (let x = -10; x < LOGICAL_WIDTH + 24; x += 18) {
      const seed = x * 0.37 + 9.1;
      const baseH = x > 38 && x < 145 ? 26 : 36;
      this.pines.push({ x, w: 18 + seededRand(seed) * 14, h: baseH + seededRand(seed + 4.2) * 34 });
    }
  }

  private shuffleDeck(): void {
    this.deck = CONSTELLATIONS.map((_, i) => i);
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
    this.deckCursor = 0;
  }

  private loadNextConstellation(): void {
    if (this.deckCursor >= this.deck.length) {
      this.roundNumber += 1;
      this.shuffleDeck();
    }
    this.currentDef = CONSTELLATIONS[this.deck[this.deckCursor++]];
    const ox = randRange(-18, 18);
    const oy = randRange(-10, 10);
    this.activeStars = this.currentDef.stars.map((s) => ({
      x: clamp(s.x + ox, 88, LOGICAL_WIDTH - 88),
      y: clamp(s.y + oy, 82, 304),
    }));
    this.nextIndex = 0;
    this.completeTimer = 0;
    this.fadeInTimer = 0.28;
    this.wrongStarIndex = -1;
    this.wrongFlashTimer = 0;
  }

  private attemptStarClick(x: number, y: number): void {
    if (this.completeTimer > 0) return;
    const target = this.activeStars[this.nextIndex];
    if (!target) return;

    if (Math.hypot(x - target.x, y - target.y) <= HIT_RADIUS) {
      this.connectTargetStar(target);
      return;
    }

    for (let i = this.nextIndex + 1; i < this.activeStars.length; i++) {
      const s = this.activeStars[i];
      if (Math.hypot(x - s.x, y - s.y) <= HIT_RADIUS) {
        this.combo = 0;
        this.comboTimer = 0;
        this.wrongStarIndex = i;
        this.wrongFlashTimer = 0.28;
        this.services.triggerShake(5.5, 0.22);
        this.services.triggerFlash(PALETTE.crimson, 0.16);
        this.services.audio.playBadSound();
        this.services.spawnRing(s.x, s.y, PALETTE.crimson, 14);
        this.services.spawnPopup(s.x, s.y - 18, `STAR #${this.nextIndex + 1} NEXT!`, PALETTE.crimson, 0.95);
        return;
      }
    }

    this.services.spawnRing(x, y, "rgba(239, 230, 213, 0.35)", 5);
    this.services.audio.callSfx("click", () => {
      this.services.audio.playTone(260, 200, 0.04, "sine", 0.035);
    });
  }

  private connectTargetStar(star: ConstellationStar): void {
    const connectedIndex = this.nextIndex;
    this.combo += 1;
    this.comboTimer = 4.2;

    const mult = comboMultiplier(this.combo);
    const pts = 12 * mult;
    this.score += pts;
    this.services.triggerScoreBounce();

    this.services.spawnPopup(star.x, star.y - 16, mult > 1 ? `+${pts} (x${mult})` : `+${pts}`, PALETTE.goldBright, 1.0);
    this.services.spawnRing(star.x, star.y, PALETTE.goldBright, 12);
    this.services.spawnBurst(star.x, star.y, [PALETTE.goldBright, PALETTE.cream, this.currentDef.accent], 11, "star", 125, 35);

    const fStart = 392 * Math.pow(1.12246, connectedIndex);
    this.services.audio.playTone(fStart, fStart * 1.38, 0.14, "triangle", 0.12);

    this.nextIndex += 1;
    if (this.nextIndex >= this.activeStars.length) this.completeConstellation();
  }

  private completeConstellation(): void {
    this.solvedCount += 1;
    const bonus = 50;
    this.score += bonus;
    this.services.triggerScoreBounce();
    this.completeTimer = 0.78;
    this.services.triggerFlash(PALETTE.goldBright, 0.22);
    this.services.spawnPopup(LOGICAL_WIDTH / 2, 194, `★ ${this.currentDef.name} +${bonus}!`, PALETTE.goldBright, 1.3);

    for (const star of this.activeStars) {
      this.services.spawnBurst(star.x, star.y, [PALETTE.goldBright, PALETTE.cream, PALETTE.cyan, PALETTE.magenta], 9, "star", 165, 90);
    }

    this.services.audio.callSfx("coin", () => {
      this.services.audio.playTone(523, 784, 0.16, "triangle", 0.13);
    });
    this.services.audio.playTone(784, 1046, 0.22, "sine", 0.1);
  }

  public render(ctx: CanvasRenderingContext2D, _finished: boolean): void {
    this.renderNightSky(ctx);
    this.renderHorizonAndWaterTower(ctx);
    this.renderConstellation(ctx);
    this.renderBottomSlip(ctx);
    drawZineReticle(ctx, this.pointerX, this.pointerY, PALETTE.goldBright);
  }

  private renderNightSky(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#080A19");
    sky.addColorStop(0.54, "#131838");
    sky.addColorStop(0.8, "#261A36");
    sky.addColorStop(1, "#3B1E32");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.save();
    ctx.translate(LOGICAL_WIDTH * 0.5, 165);
    ctx.rotate(-0.28);
    const band = ctx.createLinearGradient(0, -68, 0, 68);
    band.addColorStop(0, "rgba(110, 212, 206, 0)");
    band.addColorStop(0.5, "rgba(110, 212, 206, 0.065)");
    band.addColorStop(1, "rgba(232, 74, 138, 0)");
    ctx.fillStyle = band;
    ctx.fillRect(-400, -68, 800, 136);
    ctx.restore();

    for (const s of this.bgStars) {
      const tw = 0.45 + 0.55 * Math.sin(this.elapsed * s.speed + s.phase);
      ctx.save();
      ctx.globalAlpha = tw * 0.85;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.9 && tw > 0.8) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(s.x - 4, s.y); ctx.lineTo(s.x + 4, s.y);
        ctx.moveTo(s.x, s.y - 4); ctx.lineTo(s.x, s.y + 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const st of this.shootingStars) {
      ctx.save();
      ctx.globalAlpha = clamp(st.life / st.maxLife, 0, 1);
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x - st.vx * 0.09, st.y - st.vy * 0.09);
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderHorizonAndWaterTower(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#191529";
    ctx.beginPath();
    ctx.moveTo(0, 354);
    ctx.quadraticCurveTo(160, 326, 330, 348);
    ctx.quadraticCurveTo(500, 366, LOGICAL_WIDTH, 334);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    const tx = 92;
    const baseY = 382;
    ctx.strokeStyle = "#0A0910";
    ctx.fillStyle = "#0A0910";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tx - 24, baseY); ctx.lineTo(tx - 15, 314);
    ctx.moveTo(tx + 24, baseY); ctx.lineTo(tx + 15, 314);
    ctx.moveTo(tx, baseY); ctx.lineTo(tx, 314);
    ctx.moveTo(tx - 20, 356); ctx.lineTo(tx + 17, 326);
    ctx.moveTo(tx + 20, 356); ctx.lineTo(tx - 17, 326);
    ctx.stroke();

    ctx.fillRect(tx - 22, 276, 44, 38);
    ctx.beginPath();
    ctx.moveTo(tx - 26, 276); ctx.lineTo(tx, 252); ctx.lineTo(tx + 26, 276);
    ctx.closePath();
    ctx.fill();

    if (Math.sin(this.elapsed * 3.8) > 0.1) {
      ctx.fillStyle = PALETTE.crimson;
      ctx.beginPath(); ctx.arc(tx, 249, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.arc(tx, 249, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "#0A0910";
    for (const p of this.pines) {
      const by = LOGICAL_HEIGHT - 14;
      ctx.beginPath();
      ctx.moveTo(p.x, by - p.h);
      ctx.lineTo(p.x - p.w * 0.52, by);
      ctx.lineTo(p.x + p.w * 0.52, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(0, LOGICAL_HEIGHT - 22, LOGICAL_WIDTH, 22);

    const critter = this.services.getCritterVisual();
    ctx.save();
    ctx.translate(548, 366);
    if (critter.imgLoaded && critter.img) {
      ctx.filter = getPaintBrushFilter(critter.brush);
      ctx.drawImage(critter.img, -22, -26, 44, 44);
      ctx.filter = "none";
    } else {
      ctx.fillStyle = critter.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, -4, 15, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  private renderConstellation(ctx: CanvasRenderingContext2D): void {
    const stars = this.activeStars;
    if (stars.length === 0) return;

    const fadeAlpha = this.fadeInTimer > 0 ? clamp(1 - this.fadeInTimer / 0.28, 0.1, 1) : 1;
    const isComplete = this.completeTimer > 0;
    const completePulse = isComplete ? 0.65 + 0.35 * Math.sin(this.elapsed * 22) : 0;

    ctx.save();
    ctx.globalAlpha = fadeAlpha;

    if (isComplete && this.currentDef.fillIndices) {
      ctx.save();
      ctx.fillStyle = this.currentDef.accent;
      ctx.globalAlpha = 0.18 + completePulse * 0.14;
      ctx.beginPath();
      this.currentDef.fillIndices.forEach((idx, pos) => {
        const st = stars[idx];
        if (!st) return;
        if (pos === 0) ctx.moveTo(st.x, st.y); else ctx.lineTo(st.x, st.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < Math.max(0, this.nextIndex - 1); i++) {
      this.drawGoldStarLine(ctx, stars[i], stars[i + 1], isComplete);
    }

    if (isComplete) {
      for (const [a, b] of this.currentDef.extraEdges) {
        if (stars[a] && stars[b]) this.drawGoldStarLine(ctx, stars[a], stars[b], true);
      }
    } else if (this.nextIndex > 0 && this.nextIndex < stars.length) {
      const prev = stars[this.nextIndex - 1];
      const next = stars[this.nextIndex];
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = "rgba(248, 220, 136, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(next.x, next.y); ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      this.drawConstellationNode(
        ctx, s, i + 1, i < this.nextIndex, !isComplete && i === this.nextIndex,
        i === this.wrongStarIndex && this.wrongFlashTimer > 0,
        Math.hypot(this.pointerX - s.x, this.pointerY - s.y) <= HIT_RADIUS
      );
    }
    ctx.restore();
  }

  private drawGoldStarLine(ctx: CanvasRenderingContext2D, a: ConstellationStar, b: ConstellationStar, glow: boolean): void {
    ctx.save();
    ctx.lineCap = "round";
    if (glow) {
      ctx.strokeStyle = "rgba(248, 220, 136, 0.45)";
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  }

  private drawConstellationNode(
    ctx: CanvasRenderingContext2D,
    star: ConstellationStar,
    num: number,
    done: boolean,
    isNext: boolean,
    isWrong: boolean,
    hovered: boolean
  ): void {
    ctx.save();
    ctx.translate(star.x, star.y);

    if (isNext) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 6.5);
      ctx.save();
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.globalAlpha = 0.35 + pulse * 0.45;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 21 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
      ctx.rotate(this.elapsed * 1.4);
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = PALETTE.gold;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (hovered && !done) {
      ctx.strokeStyle = "rgba(239, 230, 213, 0.48)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke();
    }

    const radius = isNext ? 14 : done ? 11.5 : 12.5;
    ctx.fillStyle = isWrong ? PALETTE.crimson : done ? PALETTE.goldBright : isNext ? PALETTE.gold : PALETTE.charcoalMid;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;

    if (done || isNext) {
      drawStarPath(ctx, 5, radius + 3, (radius + 3) * 0.5);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = done || isNext ? PALETTE.ink : PALETTE.cream;
    ctx.fillText(String(num), 0, 1);
    ctx.restore();
  }

  private renderBottomSlip(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 22);
    ctx.fillStyle = "rgba(21, 19, 26, 0.9)";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    roundRect(ctx, -184, -14, 368, 28, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = `bold 11px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PALETTE.goldBright;
    const progress = `${Math.min(this.nextIndex, this.activeStars.length)}/${this.activeStars.length}`;
    ctx.fillText(`${this.currentDef.name} (${progress})  •  SOLVED: ${this.solvedCount}`, 0, 0);

    if (this.roundNumber > 1) {
      ctx.font = `bold 10px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillText(`R${this.roundNumber}`, 168, 0);
    }
    ctx.restore();
  }
}
