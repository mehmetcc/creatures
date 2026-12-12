export type SketchTool = "charcoal" | "sharpie" | "ink" | "whiteout";

interface Point {
  x: number;
  y: number;
  time: number;
}

const LOGICAL_WIDTH = 420;
const LOGICAL_HEIGHT = 320;
const PAPER_COLOR = "#f4eedf";
const MAX_UNDO_SNAPSHOTS = 20;

const DEFAULT_TOOL_COLORS: Record<SketchTool, string> = {
  charcoal: "#242028",
  sharpie: "#b91c1c",
  ink: "#18151d",
  whiteout: PAPER_COLOR,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Deterministic PRNG (Mulberry32) for consistent paper texture across clears. */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse hex or rgb color into [r, g, b] for particle/bleed alpha control. */
function parseColorToRgb(color: string): [number, number, number] {
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    }
  }
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i,
  );
  if (rgbMatch) {
    return [
      clamp(parseInt(rgbMatch[1], 10), 0, 255),
      clamp(parseInt(rgbMatch[2], 10), 0, 255),
      clamp(parseInt(rgbMatch[3], 10), 0, 255),
    ];
  }
  return [24, 21, 29];
}

export class ZineSketchpad {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private tool: SketchTool = "charcoal";
  private customColor: string | null = null;
  private size = 5;

  private isDrawing = false;
  private activePointerId: number | null = null;
  private lastPoint: Point | null = null;
  private prevMidPoint: { x: number; y: number } | null = null;

  private undoStack: ImageData[] = [];
  private paperImageData: ImageData | null = null;
  private destroyed = false;

  private readonly prevTouchAction: string;
  private readonly prevCursor: string;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = LOGICAL_WIDTH;
    this.canvas.height = LOGICAL_HEIGHT;

    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("ZineSketchpad: unable to acquire 2D canvas context.");
    }
    this.ctx = ctx;

    this.prevTouchAction = this.canvas.style.touchAction;
    this.prevCursor = this.canvas.style.cursor;
    this.canvas.style.touchAction = "none";
    this.canvas.style.cursor = "crosshair";

    this.renderPaperBackground();
    this.paperImageData = this.ctx.getImageData(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.bindEvents();
  }

  public setTool(tool: SketchTool): void {
    this.tool = tool;
  }

  public setColor(color: string): void {
    const trimmed = color.trim();
    if (trimmed.length > 0) {
      this.customColor = trimmed;
    }
  }

  public setSize(size: number): void {
    if (Number.isFinite(size)) {
      this.size = clamp(size, 1, 36);
    }
  }

  public undo(): void {
    if (this.destroyed || this.undoStack.length === 0) return;
    const snapshot = this.undoStack.pop();
    if (snapshot) {
      this.ctx.putImageData(snapshot, 0, 0);
    }
  }

  public clear(): void {
    if (this.destroyed) return;
    this.pushUndoSnapshot();
    if (this.paperImageData) {
      this.ctx.putImageData(this.paperImageData, 0, 0);
    } else {
      this.renderPaperBackground();
    }
  }

  public exportDataUrl(): string {
    return this.canvas.toDataURL("image/png");
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.isDrawing = false;
    this.activePointerId = null;
    this.lastPoint = null;
    this.prevMidPoint = null;

    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerup", this.handlePointerUp);
    this.canvas.removeEventListener("pointercancel", this.handlePointerUp);
    this.canvas.removeEventListener("touchstart", this.handleTouchPrevent);
    this.canvas.removeEventListener("touchmove", this.handleTouchPrevent);
    window.removeEventListener("pointerup", this.handlePointerUp);

    this.canvas.style.touchAction = this.prevTouchAction;
    this.canvas.style.cursor = this.prevCursor;
    this.undoStack = [];
    this.paperImageData = null;
  }

  private getActiveColor(): string {
    if (this.tool === "whiteout") {
      return PAPER_COLOR;
    }
    return this.customColor ?? DEFAULT_TOOL_COLORS[this.tool];
  }

  private pushUndoSnapshot(): void {
    const snapshot = this.ctx.getImageData(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    this.undoStack.push(snapshot);
    if (this.undoStack.length > MAX_UNDO_SNAPSHOTS) {
      this.undoStack.shift();
    }
  }

  private renderPaperBackground(): void {
    const ctx = this.ctx;
    const rand = createSeededRandom(20030923);

    ctx.save();

    // Base warm aged sketchbook paper
    ctx.fillStyle = PAPER_COLOR;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle aged-page edge warmth
    const vignette = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.48,
      LOGICAL_HEIGHT * 0.32,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.72,
    );
    vignette.addColorStop(0, "rgba(255, 252, 242, 0.14)");
    vignette.addColorStop(0.75, "rgba(220, 206, 178, 0.04)");
    vignette.addColorStop(1, "rgba(182, 162, 130, 0.16)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle paper grain speckles & organic pulp fibers
    for (let i = 0; i < 1600; i++) {
      const gx = rand() * LOGICAL_WIDTH;
      const gy = rand() * LOGICAL_HEIGHT;
      const isDark = rand() > 0.35;
      const alpha = isDark ? 0.025 + rand() * 0.04 : 0.06 + rand() * 0.06;
      ctx.fillStyle = isDark
        ? `rgba(118, 98, 72, ${alpha.toFixed(3)})`
        : `rgba(255, 253, 246, ${alpha.toFixed(3)})`;
      const s = 0.7 + rand() * 1.1;
      ctx.fillRect(gx, gy, s, s);
    }

    ctx.lineWidth = 0.6;
    for (let i = 0; i < 45; i++) {
      const fx = rand() * LOGICAL_WIDTH;
      const fy = rand() * LOGICAL_HEIGHT;
      const len = 3 + rand() * 7;
      const angle = rand() * Math.PI * 2;
      ctx.strokeStyle = `rgba(145, 125, 98, ${(0.04 + rand() * 0.04).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(angle) * len, fy + Math.sin(angle) * len);
      ctx.stroke();
    }

    // Faint ruled notebook horizontal lines
    ctx.strokeStyle = "rgba(104, 128, 156, 0.13)";
    ctx.lineWidth = 1;
    for (let y = 34.5; y < LOGICAL_HEIGHT - 10; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    // Faint crimson-rose zine margin rule on the left
    ctx.strokeStyle = "rgba(185, 58, 68, 0.19)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40.5, 0);
    ctx.lineTo(40.5, LOGICAL_HEIGHT);
    ctx.stroke();

    // Second ultra-faint double margin line
    ctx.strokeStyle = "rgba(185, 58, 68, 0.08)";
    ctx.beginPath();
    ctx.moveTo(43.5, 0);
    ctx.lineTo(43.5, LOGICAL_HEIGHT);
    ctx.stroke();

    ctx.restore();
  }

  private bindEvents(): void {
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerup", this.handlePointerUp);
    this.canvas.addEventListener("pointercancel", this.handlePointerUp);
    this.canvas.addEventListener("touchstart", this.handleTouchPrevent, {
      passive: false,
    });
    this.canvas.addEventListener("touchmove", this.handleTouchPrevent, {
      passive: false,
    });
    window.addEventListener("pointerup", this.handlePointerUp);
  }

  private readonly handleTouchPrevent = (e: TouchEvent): void => {
    e.preventDefault();
  };

  private getCanvasPoint(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? LOGICAL_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? LOGICAL_HEIGHT / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      time: performance.now(),
    };
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.destroyed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    e.preventDefault();
    this.pushUndoSnapshot();

    this.isDrawing = true;
    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable in synthetic events
    }

    const pt = this.getCanvasPoint(e.clientX, e.clientY);
    this.lastPoint = pt;
    this.prevMidPoint = { x: pt.x, y: pt.y };

    this.drawPointDab(pt);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.destroyed || !this.isDrawing) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) {
      return;
    }

    e.preventDefault();
    const pt = this.getCanvasPoint(e.clientX, e.clientY);
    if (!this.lastPoint) {
      this.lastPoint = pt;
      this.prevMidPoint = { x: pt.x, y: pt.y };
      return;
    }

    this.drawSegment(this.lastPoint, pt);
    this.lastPoint = pt;
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (!this.isDrawing) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) {
      return;
    }

    if (this.tool === "sharpie" && this.lastPoint) {
      this.drawSharpieRestBleed(this.lastPoint);
    }

    if (this.activePointerId !== null) {
      try {
        if (this.canvas.hasPointerCapture(this.activePointerId)) {
          this.canvas.releasePointerCapture(this.activePointerId);
        }
      } catch {
        // Ignore release errors
      }
    }

    this.isDrawing = false;
    this.activePointerId = null;
    this.lastPoint = null;
    this.prevMidPoint = null;
  };

  private drawPointDab(pt: Point): void {
    switch (this.tool) {
      case "charcoal":
        this.stampCharcoalDab(pt.x, pt.y, this.size);
        break;
      case "sharpie":
        this.drawSharpieSegment(pt, pt);
        this.drawSharpieRestBleed(pt);
        break;
      case "ink":
        this.drawInkDot(pt);
        break;
      case "whiteout":
        this.drawWhiteoutSegment(pt, pt);
        break;
    }
  }

  private drawSegment(from: Point, to: Point): void {
    switch (this.tool) {
      case "charcoal":
        this.drawCharcoalSegment(from, to);
        break;
      case "sharpie":
        this.drawSharpieSegment(from, to);
        break;
      case "ink":
        this.drawInkSegment(from, to);
        break;
      case "whiteout":
        this.drawWhiteoutSegment(from, to);
        break;
    }
  }

  private drawCharcoalSegment(from: Point, to: Point): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(1.1, this.size * 0.24);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      this.stampCharcoalDab(x, y, this.size);
    }
  }

  private stampCharcoalDab(x: number, y: number, brushSize: number): void {
    const ctx = this.ctx;
    const [r, g, b] = parseColorToRgb(this.getActiveColor());
    const radius = Math.max(2, brushSize * 0.85);

    ctx.save();

    // Soft dusty smudge under-layer
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.055)`;
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      radius * 0.95,
      radius * 0.72,
      -0.45,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Scattered graphite particles catching paper tooth
    const grainCount = Math.max(10, Math.round(brushSize * 3.4));
    for (let i = 0; i < grainCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      // Bias slightly toward center while leaving organic dusty edges
      const rNorm = Math.pow(Math.random(), 0.65);
      const px = x + Math.cos(angle) * radius * rNorm * 1.1;
      const py = y + Math.sin(angle) * radius * rNorm * 0.88;
      const grainW = 0.7 + Math.random() * Math.min(2.4, brushSize * 0.28 + 0.8);
      const grainH = 0.6 + Math.random() * Math.min(1.8, brushSize * 0.2 + 0.6);
      const alpha = (1 - rNorm * 0.55) * (0.14 + Math.random() * 0.34);

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillRect(px - grainW * 0.5, py - grainH * 0.5, grainW, grainH);
    }

    ctx.restore();
  }

  private drawSharpieSegment(from: Point, to: Point): void {
    const ctx = this.ctx;
    const [r, g, b] = parseColorToRgb(this.getActiveColor());
    const width = Math.max(3, this.size * 1.35);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer subtle ink-bleed halo into paper fibers
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.14)`;
    ctx.lineWidth = width + 2.8;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Bold marker core (slight translucency so overlaps darken naturally)
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.86)`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    ctx.restore();
  }

  private drawSharpieRestBleed(pt: Point): void {
    const ctx = this.ctx;
    const [r, g, b] = parseColorToRgb(this.getActiveColor());
    const radius = Math.max(2, this.size * 0.78);

    ctx.save();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.16)`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius + 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawInkDot(pt: Point): void {
    const ctx = this.ctx;
    const r = Math.max(0.75, this.size * 0.28);
    ctx.save();
    ctx.fillStyle = this.getActiveColor();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawInkSegment(from: Point, to: Point): void {
    const ctx = this.ctx;
    const dt = Math.max(1, to.time - from.time);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const speed = dist / dt; // px per ms

    // Fine-liner / dip-pen subtle velocity modulation
    const baseWidth = Math.max(1.1, this.size * 0.45);
    const speedFactor = clamp(1.12 - speed * 0.18, 0.72, 1.15);
    const strokeWidth = Math.max(0.9, baseWidth * speedFactor);

    const mid = {
      x: (from.x + to.x) * 0.5,
      y: (from.y + to.y) * 0.5,
    };
    const start = this.prevMidPoint ?? { x: from.x, y: from.y };

    ctx.save();
    ctx.strokeStyle = this.getActiveColor();
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(from.x, from.y, mid.x, mid.y);
    ctx.stroke();
    ctx.restore();

    this.prevMidPoint = mid;
  }

  private drawWhiteoutSegment(from: Point, to: Point): void {
    const ctx = this.ctx;
    const width = Math.max(5, this.size * 1.9);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Soft creamy correction-fluid rim
    ctx.strokeStyle = "rgba(248, 243, 231, 0.65)";
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Thick opaque correction-fluid body
    ctx.strokeStyle = PAPER_COLOR;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    ctx.restore();
  }
}
