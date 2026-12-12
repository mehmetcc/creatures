import { PAINT_BRUSHES, SPECIES, SPECIES_LIST } from "./data";
import type { PaintBrushId, SpeciesId } from "./types";

export interface CritterDrawOptions {
  species: SpeciesId;
  paintBrush: PaintBrushId;
  hat?: string | null;
  eyewear?: string | null;
  neck?: string | null;
  x: number; // ground anchor X (feet center)
  y: number; // ground anchor Y (feet bottom)
  drawSize: number; // square sprite box size in px (e.g. 92 in world, 170 in dress-up mirror)
  facing?: 1 | -1; // 1 = right (default), -1 = left
  time?: number; // seconds for subtle animations (raincloud drops, wing flutter)
  slump?: number; // 0..1 emotional slump squash
  tilt?: number; // radians walk rock
  squashX?: number;
  squashY?: number;
}

interface SpeciesAnchor {
  headX: number;
  headY: number;
  headWidth: number;
  eyeX: number;
  eyeY: number;
  eyeSpan: number;
  neckX: number;
  neckY: number;
  neckWidth: number;
  backX: number;
  backY: number;
  feetY: number;
}

const SPECIES_ANCHORS: Record<SpeciesId, SpeciesAnchor> = {
  pebblin: {
    headX: 0.52,
    headY: 0.27,
    headWidth: 0.28,
    eyeX: 0.55,
    eyeY: 0.38,
    eyeSpan: 0.21,
    neckX: 0.53,
    neckY: 0.51,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.58,
    feetY: 0.81,
  },
  mochibun: {
    headX: 0.54,
    headY: 0.25,
    headWidth: 0.26,
    eyeX: 0.57,
    eyeY: 0.37,
    eyeSpan: 0.22,
    neckX: 0.54,
    neckY: 0.51,
    neckWidth: 0.25,
    backX: 0.5,
    backY: 0.56,
    feetY: 0.85,
  },
  sproutling: {
    headX: 0.54,
    headY: 0.29,
    headWidth: 0.3,
    eyeX: 0.56,
    eyeY: 0.42,
    eyeSpan: 0.27,
    neckX: 0.54,
    neckY: 0.59,
    neckWidth: 0.3,
    backX: 0.5,
    backY: 0.63,
    feetY: 0.84,
  },
  zappuff: {
    headX: 0.58,
    headY: 0.3,
    headWidth: 0.28,
    eyeX: 0.61,
    eyeY: 0.42,
    eyeSpan: 0.22,
    neckX: 0.58,
    neckY: 0.55,
    neckWidth: 0.32,
    backX: 0.48,
    backY: 0.61,
    feetY: 0.81,
  },
  mothling: {
    headX: 0.506,
    headY: 0.3,
    headWidth: 0.28,
    eyeX: 0.522,
    eyeY: 0.466,
    eyeSpan: 0.25,
    neckX: 0.506,
    neckY: 0.575,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.62,
    feetY: 0.86,
  },
  scrawl: {
    headX: 0.512,
    headY: 0.22,
    headWidth: 0.28,
    eyeX: 0.522,
    eyeY: 0.397,
    eyeSpan: 0.24,
    neckX: 0.512,
    neckY: 0.544,
    neckWidth: 0.26,
    backX: 0.48,
    backY: 0.6,
    feetY: 0.86,
  },
  static: {
    headX: 0.506,
    headY: 0.256,
    headWidth: 0.27,
    eyeX: 0.525,
    eyeY: 0.428,
    eyeSpan: 0.25,
    neckX: 0.506,
    neckY: 0.569,
    neckWidth: 0.27,
    backX: 0.48,
    backY: 0.62,
    feetY: 0.86,
  },
  vesper: {
    headX: 0.519,
    headY: 0.238,
    headWidth: 0.26,
    eyeX: 0.528,
    eyeY: 0.366,
    eyeSpan: 0.24,
    neckX: 0.512,
    neckY: 0.531,
    neckWidth: 0.25,
    backX: 0.48,
    backY: 0.6,
    feetY: 0.86,
  },
};

const INK = "#18141e";

const imageCache: Partial<Record<SpeciesId, HTMLImageElement>> = {};
const previewTokens = new WeakMap<HTMLCanvasElement, number>();
let nextPreviewToken = 1;

function ensureSpeciesImage(species: SpeciesId): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = imageCache[species];
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = SPECIES[species].sprite;
    imageCache[species] = img;
  }
  return img;
}

export function preloadSpeciesImages(onLoad?: () => void): void {
  let anyPending = false;
  for (const info of SPECIES_LIST) {
    const img = ensureSpeciesImage(info.id);
    if (!img) continue;
    if (img.complete && img.naturalWidth > 0) continue;
    anyPending = true;
    if (onLoad) {
      img.addEventListener("load", onLoad, { once: true });
    }
  }
  if (!anyPending && onLoad) {
    onLoad();
  }
}

export function getSpeciesImage(species: SpeciesId): HTMLImageElement | null {
  const img = ensureSpeciesImage(species);
  if (!img || !img.complete || img.naturalWidth === 0) {
    return null;
  }
  return img;
}

interface DrawGeom {
  S: number;
  ink: number;
  time: number;
  anchor: SpeciesAnchor;
  boxLeft: number;
  boxTop: number;
  px: (nx: number) => number;
  py: (ny: number) => number;
}

// ---------------------------------------------------------------------------
// LAYER 1: BACK ITEMS (behind creature sprite)
// ---------------------------------------------------------------------------

function drawBackItem(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  g: DrawGeom
): void {
  const { S, ink, time, anchor, px, py } = g;
  const bx = px(anchor.backX);
  const by = py(anchor.backY);

  if (itemId === "bat-wings") {
    const flutter = Math.sin(time * 3.6) * 0.09;
    const drawWing = (side: -1 | 1) => {
      ctx.save();
      ctx.translate(bx + side * 0.06 * S, by - 0.03 * S);
      ctx.scale(side, 1);
      ctx.rotate(-0.14 + flutter);

      const span = 0.34 * S;
      const h = 0.24 * S;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(span * 0.48, -h * 0.92, span, -h * 0.42);
      ctx.quadraticCurveTo(span * 0.82, -h * 0.02, span * 0.72, h * 0.32);
      ctx.quadraticCurveTo(span * 0.56, h * 0.06, span * 0.42, h * 0.42);
      ctx.quadraticCurveTo(span * 0.25, h * 0.14, span * 0.12, h * 0.36);
      ctx.quadraticCurveTo(span * 0.04, h * 0.2, 0, h * 0.14);
      ctx.closePath();

      ctx.fillStyle = "#2b2538";
      ctx.fill();

      // Inner velvet highlight near top rib
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(span * 0.46, -h * 0.72, span * 0.9, -h * 0.28);
      ctx.lineTo(span * 0.42, h * 0.18);
      ctx.closePath();
      ctx.fillStyle = "rgba(112, 89, 138, 0.42)";
      ctx.fill();
      ctx.restore();

      ctx.lineWidth = ink;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Wing finger ribs
      ctx.beginPath();
      ctx.moveTo(span * 0.36, -h * 0.42);
      ctx.lineTo(span * 0.42, h * 0.38);
      ctx.moveTo(span * 0.64, -h * 0.45);
      ctx.lineTo(span * 0.71, h * 0.28);
      ctx.lineWidth = Math.max(1, ink * 0.68);
      ctx.strokeStyle = "#70598a";
      ctx.stroke();

      ctx.restore();
    };

    drawWing(-1);
    drawWing(1);
    return;
  }

  if (itemId === "electric-guitar") {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-0.68);

    // Guitar neck + headstock poking above upper-left shoulder
    const neckW = 0.046 * S;
    const neckTop = -0.44 * S;
    ctx.fillStyle = "#3a2c26";
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.roundRect(-neckW * 0.5, neckTop, neckW, 0.44 * S, neckW * 0.2);
    ctx.fill();
    ctx.stroke();

    // Frets
    ctx.strokeStyle = "#d9cdb8";
    ctx.lineWidth = Math.max(0.9, ink * 0.45);
    for (let i = 1; i <= 5; i++) {
      const fy = neckTop + 0.07 * S + i * 0.045 * S;
      ctx.beginPath();
      ctx.moveTo(-neckW * 0.38, fy);
      ctx.lineTo(neckW * 0.38, fy);
      ctx.stroke();
    }

    // Offset headstock
    ctx.fillStyle = "#a8384b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.moveTo(-neckW * 0.55, neckTop + 0.01 * S);
    ctx.lineTo(-neckW * 0.85, neckTop - 0.11 * S);
    ctx.quadraticCurveTo(0, neckTop - 0.14 * S, neckW * 0.72, neckTop - 0.06 * S);
    ctx.lineTo(neckW * 0.55, neckTop + 0.01 * S);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tuning pegs
    ctx.fillStyle = "#d6dde6";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(
        -neckW * 0.96,
        neckTop - 0.02 * S - i * 0.03 * S,
        Math.max(1.3, 0.013 * S),
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, ink * 0.5);
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    // Offset electric guitar body peeking at lower-right hip
    ctx.fillStyle = "#a8384b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.moveTo(-0.04 * S, -0.02 * S);
    ctx.bezierCurveTo(-0.16 * S, -0.05 * S, -0.17 * S, 0.1 * S, -0.1 * S, 0.14 * S);
    ctx.bezierCurveTo(-0.18 * S, 0.24 * S, -0.06 * S, 0.34 * S, 0.04 * S, 0.31 * S);
    ctx.bezierCurveTo(0.16 * S, 0.28 * S, 0.17 * S, 0.14 * S, 0.1 * S, 0.09 * S);
    ctx.bezierCurveTo(0.14 * S, 0.02 * S, 0.1 * S, -0.06 * S, 0.04 * S, -0.02 * S);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream pickguard
    ctx.fillStyle = "#e5dcc8";
    ctx.beginPath();
    ctx.ellipse(0.02 * S, 0.15 * S, 0.065 * S, 0.095 * S, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, ink * 0.65);
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Pickups & bridge
    ctx.fillStyle = "#23222a";
    ctx.fillRect(-0.035 * S, 0.11 * S, 0.07 * S, 0.022 * S);
    ctx.fillRect(-0.035 * S, 0.165 * S, 0.07 * S, 0.022 * S);
    ctx.fillStyle = "#b8c0cc";
    ctx.fillRect(-0.04 * S, 0.215 * S, 0.08 * S, 0.02 * S);

    ctx.restore();
    return;
  }

  if (itemId === "sketchbook-bag") {
    ctx.save();
    ctx.translate(bx - 0.15 * S, by + 0.07 * S);
    ctx.rotate(0.14);

    // Rolled zine / sketchbook corner peeking out
    ctx.fillStyle = "#efe6d4";
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.roundRect(-0.09 * S, -0.14 * S, 0.14 * S, 0.1 * S, 0.015 * S);
    ctx.fill();
    ctx.stroke();

    // Main canvas messenger bag body
    ctx.fillStyle = "#5b6252";
    ctx.beginPath();
    ctx.roundRect(-0.13 * S, -0.09 * S, 0.22 * S, 0.2 * S, 0.035 * S);
    ctx.fill();
    ctx.stroke();

    // Top flap
    ctx.fillStyle = "#69715f";
    ctx.beginPath();
    ctx.roundRect(-0.135 * S, -0.095 * S, 0.23 * S, 0.105 * S, [
      0.03 * S,
      0.03 * S,
      0.045 * S,
      0.045 * S,
    ]);
    ctx.fill();
    ctx.stroke();

    // Sewn cream patch on flap
    ctx.fillStyle = "#d6cab4";
    ctx.beginPath();
    ctx.roundRect(-0.095 * S, -0.065 * S, 0.075 * S, 0.045 * S, 0.008 * S);
    ctx.fill();
    ctx.lineWidth = Math.max(0.9, ink * 0.55);
    ctx.stroke();

    // Brass buckle
    ctx.fillStyle = "#c9a24b";
    ctx.beginPath();
    ctx.roundRect(0.01 * S, -0.02 * S, 0.04 * S, 0.042 * S, 0.008 * S);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// LAYER 3: FRONT NECK ITEMS (snugly curved around neckX, neckY)
// ---------------------------------------------------------------------------

function drawFrontNeckItem(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  g: DrawGeom
): void {
  const { S, ink, anchor, px, py } = g;
  const nx = px(anchor.neckX);
  const ny = py(anchor.neckY);
  const nw = anchor.neckWidth * S;
  const half = nw * 0.56;
  const dip = 0.055 * S;

  if (itemId === "striped-scarf") {
    ctx.save();

    // Trailing scarf tail hanging down on front-left chest
    const tailX = nx - half * 0.42;
    const tailY = ny + dip * 0.45;
    const tailW = 0.095 * S;
    const tailH = 0.185 * S;

    ctx.beginPath();
    ctx.moveTo(tailX - tailW * 0.45, tailY);
    ctx.quadraticCurveTo(
      tailX - tailW * 0.65,
      tailY + tailH * 0.55,
      tailX - tailW * 0.52,
      tailY + tailH
    );
    ctx.lineTo(tailX + tailW * 0.48, tailY + tailH * 0.94);
    ctx.quadraticCurveTo(
      tailX + tailW * 0.52,
      tailY + tailH * 0.48,
      tailX + tailW * 0.45,
      tailY
    );
    ctx.closePath();

    ctx.fillStyle = "#8e3346";
    ctx.fill();

    // Stripes on tail
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#2c2d36";
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(
        tailX - tailW,
        tailY + (0.03 + i * 0.055) * S,
        tailW * 2,
        0.022 * S
      );
    }
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Fringe ticks at bottom of tail
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      const fx = tailX + i * tailW * 0.28;
      ctx.moveTo(fx, tailY + tailH * 0.95);
      ctx.lineTo(fx - 0.006 * S, tailY + tailH + 0.024 * S);
    }
    ctx.lineWidth = Math.max(1.1, ink * 0.72);
    ctx.stroke();

    // Snug curved scarf wrap around neck
    const bandH = 0.072 * S;
    ctx.beginPath();
    ctx.moveTo(nx - half * 1.06, ny - bandH * 0.42);
    ctx.quadraticCurveTo(nx, ny + dip - bandH * 0.3, nx + half * 1.06, ny - bandH * 0.42);
    ctx.quadraticCurveTo(
      nx + half * 1.16,
      ny + bandH * 0.25,
      nx + half * 1.0,
      ny + bandH * 0.55
    );
    ctx.quadraticCurveTo(nx, ny + dip + bandH * 0.65, nx - half * 1.0, ny + bandH * 0.55);
    ctx.quadraticCurveTo(
      nx - half * 1.16,
      ny + bandH * 0.25,
      nx - half * 1.06,
      ny - bandH * 0.42
    );
    ctx.closePath();

    ctx.fillStyle = "#8e3346";
    ctx.fill();

    // Knit stripes clipped to scarf wrap
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#2c2d36";
    for (let i = -2; i <= 2; i++) {
      const sx = nx + i * (nw * 0.22);
      ctx.fillRect(sx - 0.016 * S, ny - bandH, 0.032 * S, bandH * 3.2);
    }
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "studded-collar") {
    ctx.save();
    const bandH = 0.052 * S;
    const cHalf = half * 0.96;

    // Curved black leather choker band
    ctx.beginPath();
    ctx.moveTo(nx - cHalf, ny - bandH * 0.45);
    ctx.quadraticCurveTo(nx, ny + dip - bandH * 0.3, nx + cHalf, ny - bandH * 0.45);
    ctx.lineTo(nx + cHalf * 0.96, ny + bandH * 0.52);
    ctx.quadraticCurveTo(nx, ny + dip + bandH * 0.62, nx - cHalf * 0.96, ny + bandH * 0.52);
    ctx.closePath();

    ctx.fillStyle = "#1f1d24";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // 5 metallic pyramid studs following the quadratic curve
    const studCount = 5;
    const studSize = Math.max(2.6, 0.025 * S);
    for (let i = 0; i < studCount; i++) {
      const t = (i + 0.5) / studCount; // 0.1..0.9
      const u = 1 - t;
      // Evaluate quadratic Bezier along choker centerline
      const x0 = nx - cHalf * 0.9;
      const y0 = ny + bandH * 0.04;
      const x1 = nx;
      const y1 = ny + dip + bandH * 0.14;
      const x2 = nx + cHalf * 0.9;
      const y2 = ny + bandH * 0.04;
      const sx = u * u * x0 + 2 * u * t * x1 + t * t * x2;
      const sy = u * u * y0 + 2 * u * t * y1 + t * t * y2;

      ctx.fillStyle = "#b8c0cc";
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, ink * 0.6);
      ctx.beginPath();
      ctx.moveTo(sx, sy - studSize);
      ctx.lineTo(sx + studSize, sy);
      ctx.lineTo(sx, sy + studSize);
      ctx.lineTo(sx - studSize, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny specular highlight
      ctx.fillStyle = "#f2f5fa";
      ctx.beginPath();
      ctx.arc(sx - studSize * 0.2, sy - studSize * 0.2, studSize * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  if (itemId === "checkered-bandana") {
    ctx.save();
    const bHalf = half * 1.04;
    const tipY = ny + dip + 0.145 * S;

    // Small knotted ends peeking on the left side
    ctx.fillStyle = "#1e1e22";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, ink * 0.85);
    ctx.beginPath();
    ctx.moveTo(nx - bHalf * 0.9, ny);
    ctx.lineTo(nx - bHalf * 1.24, ny - 0.025 * S);
    ctx.lineTo(nx - bHalf * 1.15, ny + 0.045 * S);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main curved triangle bandana
    ctx.beginPath();
    ctx.moveTo(nx - bHalf, ny - 0.015 * S);
    ctx.quadraticCurveTo(nx, ny + dip * 0.68, nx + bHalf, ny - 0.015 * S);
    ctx.quadraticCurveTo(nx + bHalf * 0.62, ny + dip + 0.08 * S, nx, tipY);
    ctx.quadraticCurveTo(
      nx - bHalf * 0.62,
      ny + dip + 0.08 * S,
      nx - bHalf,
      ny - 0.015 * S
    );
    ctx.closePath();

    ctx.fillStyle = "#e6dfd1";
    ctx.fill();

    // Checkerboard pattern clipped to bandana
    ctx.save();
    ctx.clip();
    const cell = Math.max(4, 0.036 * S);
    const startX = nx - bHalf - cell;
    const startY = ny - 0.04 * S;
    ctx.fillStyle = "#1e1e22";
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 12; col++) {
        if ((row + col) % 2 === 0) {
          ctx.fillRect(startX + col * cell, startY + row * cell, cell, cell);
        }
      }
    }
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "electric-guitar") {
    // Front crossbody guitar strap hugging upper-left shoulder to lower-right hip
    ctx.save();
    const x1 = nx - nw * 0.46;
    const y1 = ny - 0.01 * S;
    const x2 = nx + nw * 0.48;
    const y2 = ny + 0.175 * S;
    const cx = nx + 0.02 * S;
    const cy = ny + 0.105 * S;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.lineWidth = Math.max(4, 0.052 * S);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.lineWidth = Math.max(2.4, 0.032 * S);
    ctx.strokeStyle = "#2b2730";
    ctx.stroke();

    // Subtle crimson stitching dashes along strap
    ctx.setLineDash([Math.max(2, 0.022 * S), Math.max(2, 0.022 * S)]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.lineWidth = Math.max(1.2, 0.014 * S);
    ctx.strokeStyle = "#a8384b";
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
    return;
  }

  if (itemId === "sketchbook-bag") {
    // Front crossbody canvas strap hugging upper-right shoulder to lower-left hip
    ctx.save();
    const x1 = nx + nw * 0.44;
    const y1 = ny - 0.01 * S;
    const x2 = nx - nw * 0.5;
    const y2 = ny + 0.17 * S;
    const cx = nx - 0.02 * S;
    const cy = ny + 0.1 * S;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.lineWidth = Math.max(4, 0.052 * S);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.lineWidth = Math.max(2.4, 0.032 * S);
    ctx.strokeStyle = "#6c7361";
    ctx.stroke();

    // Tiny enamel button pins on the chest strap
    const pinR = Math.max(1.8, 0.019 * S);
    ctx.fillStyle = "#c74b5a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.9, ink * 0.55);
    ctx.beginPath();
    ctx.arc(nx + nw * 0.12, ny + 0.068 * S, pinR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e6dbc6";
    ctx.beginPath();
    ctx.arc(nx - nw * 0.05, ny + 0.098 * S, pinR * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// LAYER 4: EYEWEAR / FACE ITEMS
// ---------------------------------------------------------------------------

function drawEyewearItem(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  g: DrawGeom
): void {
  const { S, ink, time, anchor, px, py } = g;
  const ex = px(anchor.eyeX);
  const ey = py(anchor.eyeY);
  const span = anchor.eyeSpan * S;
  const lx = ex - span * 0.36;
  const rx = ex + span * 0.36;

  if (itemId === "horn-glasses") {
    ctx.save();
    const lensW = span * 0.58;
    const lensH = span * 0.44;
    const r = lensH * 0.34;
    const frameW = Math.max(1.8, 0.025 * S);

    // Subtle temple arms
    ctx.strokeStyle = "#231f20";
    ctx.lineWidth = frameW * 0.85;
    ctx.beginPath();
    ctx.moveTo(lx - lensW * 0.48, ey - lensH * 0.12);
    ctx.lineTo(lx - lensW * 0.72, ey - lensH * 0.22);
    ctx.moveTo(rx + lensW * 0.48, ey - lensH * 0.12);
    ctx.lineTo(rx + lensW * 0.72, ey - lensH * 0.22);
    ctx.stroke();

    // Snug nose bridge
    ctx.beginPath();
    ctx.moveTo(lx + lensW * 0.48, ey - lensH * 0.08);
    ctx.quadraticCurveTo(ex, ey - lensH * 0.28, rx - lensW * 0.48, ey - lensH * 0.08);
    ctx.lineWidth = frameW;
    ctx.strokeStyle = "#231f20";
    ctx.stroke();

    // Two horn-rimmed lenses
    for (const cx of [lx, rx]) {
      ctx.beginPath();
      ctx.roundRect(cx - lensW * 0.5, ey - lensH * 0.5, lensW, lensH, r);
      ctx.fillStyle = "rgba(150, 184, 196, 0.26)";
      ctx.fill();
      ctx.lineWidth = frameW;
      ctx.strokeStyle = "#231f20";
      ctx.stroke();

      // Diagonal glass highlight
      ctx.beginPath();
      ctx.moveTo(cx - lensW * 0.26, ey - lensH * 0.24);
      ctx.lineTo(cx - lensW * 0.06, ey + lensH * 0.18);
      ctx.lineWidth = Math.max(1, 0.012 * S);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (itemId === "rose-shades") {
    ctx.save();
    const radius = span * 0.31;
    const wireW = Math.max(1.5, 0.02 * S);

    // Wire nose bridge
    ctx.beginPath();
    ctx.moveTo(lx + radius * 0.92, ey - radius * 0.12);
    ctx.quadraticCurveTo(ex, ey - radius * 0.42, rx - radius * 0.92, ey - radius * 0.12);
    ctx.lineWidth = wireW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = wireW * 0.7;
    ctx.strokeStyle = "#c8b288";
    ctx.stroke();

    // Two round rose-tinted lenses
    for (const cx of [lx, rx]) {
      ctx.beginPath();
      ctx.arc(cx, ey, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(200, 90, 115, 0.72)";
      ctx.fill();

      // Crisp dark outer rim + antique gold inner wire
      ctx.lineWidth = Math.max(1.6, ink * 0.95);
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = Math.max(1, wireW * 0.62);
      ctx.strokeStyle = "#c8b288";
      ctx.stroke();

      // Soft curved lens glare
      ctx.beginPath();
      ctx.arc(cx, ey, radius * 0.66, -Math.PI * 0.78, -Math.PI * 0.38);
      ctx.lineWidth = Math.max(1.1, 0.014 * S);
      ctx.strokeStyle = "rgba(255, 232, 238, 0.72)";
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (itemId === "eyeliner-bandaid") {
    ctx.save();

    // Cute tilted cream band-aid across nose/cheek
    ctx.save();
    ctx.translate(ex, ey + 0.042 * S);
    ctx.rotate(-0.14);
    const bw = span * 0.62;
    const bh = span * 0.24;

    ctx.fillStyle = "#d9b99b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, ink * 0.78);
    ctx.beginPath();
    ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, bh * 0.46);
    ctx.fill();
    ctx.stroke();

    // Center gauze pad
    ctx.fillStyle = "#efe0cf";
    ctx.fillRect(-bw * 0.16, -bh * 0.42, bw * 0.32, bh * 0.84);

    // Tiny perforation dots
    ctx.fillStyle = "#9c7c60";
    const dotR = Math.max(0.8, 0.007 * S);
    for (const sx of [-bw * 0.32, bw * 0.32]) {
      for (const sy of [-bh * 0.18, bh * 0.18]) {
        ctx.beginPath();
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Tiny hand-inked 4-point star under the right eye
    const starX = rx + span * 0.12;
    const starY = ey + 0.068 * S;
    const sr = Math.max(2.6, 0.028 * S);
    ctx.fillStyle = "#1b1821";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? sr : sr * 0.36;
      const sx = starX + Math.cos(a) * rad;
      const sy = starY + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    return;
  }

  if (itemId === "raincloud-aura") {
    ctx.save();
    const hx = px(anchor.headX);
    const bob = Math.sin(time * 2.4) * 0.013 * S;
    const cy = py(anchor.headY) - 0.155 * S + bob;
    const cw = Math.max(26, anchor.headWidth * S * 1.12);
    const ch = cw * 0.46;

    // Animated tiny raindrops falling beneath cloud
    ctx.strokeStyle = "#a8c7dc";
    ctx.lineWidth = Math.max(1.2, 0.015 * S);
    const dropCount = 4;
    for (let i = 0; i < dropCount; i++) {
      const phase = (time * 1.85 + i * 0.27) % 1;
      const dx = hx + ((i - 1.5) / 1.5) * (cw * 0.34);
      const dy = cy + ch * 0.42 + phase * 0.11 * S;
      const alpha = Math.sin(phase * Math.PI);
      ctx.globalAlpha = Math.max(0.15, alpha * 0.9);
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 0.008 * S, dy + 0.028 * S);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Charcoal stormcloud silhouette
    ctx.beginPath();
    ctx.arc(hx - cw * 0.28, cy + ch * 0.06, ch * 0.42, Math.PI * 0.5, Math.PI * 1.55);
    ctx.arc(hx - cw * 0.06, cy - ch * 0.16, ch * 0.5, Math.PI * 1.05, Math.PI * 1.92);
    ctx.arc(hx + cw * 0.22, cy - ch * 0.04, ch * 0.44, Math.PI * 1.25, Math.PI * 0.5);
    ctx.closePath();

    ctx.fillStyle = "#6b7d94";
    ctx.fill();

    // Darker rain-heavy belly shading
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#4d5c70";
    ctx.fillRect(hx - cw * 0.6, cy + ch * 0.16, cw * 1.2, ch * 0.5);
    ctx.restore();

    ctx.lineWidth = Math.max(1.4, ink * 0.88);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// LAYER 5: HEADWEAR ITEMS (zero-float skull-hugging rim at headY + 0.03 * S)
// ---------------------------------------------------------------------------

function drawHeadwearItem(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  g: DrawGeom
): void {
  const { S, ink, anchor, px, py } = g;
  const hx = px(anchor.headX);
  const headTopY = py(anchor.headY);
  const rimY = headTopY + 0.03 * S; // slightly below headY so rim hugs the skull!
  const hw = anchor.headWidth * S;
  const half = hw * 0.58;
  const rimDip = 0.038 * S;

  if (itemId === "indie-beanie") {
    ctx.save();

    // Slouchy charcoal knit dome hugging rimY
    ctx.beginPath();
    ctx.moveTo(hx - half, rimY);
    ctx.bezierCurveTo(
      hx - half * 1.15,
      rimY - 0.19 * S,
      hx - half * 0.25,
      rimY - 0.23 * S,
      hx + half * 0.18,
      rimY - 0.18 * S
    );
    ctx.bezierCurveTo(
      hx + half * 0.85,
      rimY - 0.14 * S,
      hx + half * 1.05,
      rimY - 0.06 * S,
      hx + half,
      rimY
    );
    ctx.quadraticCurveTo(hx, rimY + rimDip, hx - half, rimY);
    ctx.closePath();

    ctx.fillStyle = "#363b47";
    ctx.fill();

    // Subtle crimson accent stripe on beanie crown
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(hx - half * 1.2, rimY - 0.065 * S);
    ctx.quadraticCurveTo(hx, rimY - 0.035 * S, hx + half * 1.2, rimY - 0.065 * S);
    ctx.lineWidth = Math.max(2.2, 0.028 * S);
    ctx.strokeStyle = "#b84a5a";
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Folded ribbed cuff hugging the skull curve
    const cuffH = 0.056 * S;
    ctx.beginPath();
    ctx.moveTo(hx - half * 1.04, rimY - cuffH * 0.65);
    ctx.quadraticCurveTo(
      hx,
      rimY + rimDip - cuffH * 0.55,
      hx + half * 1.04,
      rimY - cuffH * 0.65
    );
    ctx.lineTo(hx + half * 1.02, rimY + cuffH * 0.32);
    ctx.quadraticCurveTo(
      hx,
      rimY + rimDip + cuffH * 0.42,
      hx - half * 1.02,
      rimY + cuffH * 0.32
    );
    ctx.closePath();

    ctx.fillStyle = "#2b303a";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Vertical knit rib ticks on cuff
    ctx.strokeStyle = "rgba(180, 190, 208, 0.28)";
    ctx.lineWidth = Math.max(0.9, ink * 0.5);
    for (let i = -3; i <= 3; i++) {
      const rx = hx + (i / 3.6) * half;
      const curveOffset = (1 - (i / 3.6) ** 2) * rimDip * 0.65;
      ctx.beginPath();
      ctx.moveTo(rx, rimY - cuffH * 0.45 + curveOffset);
      ctx.lineTo(rx, rimY + cuffH * 0.2 + curveOffset);
      ctx.stroke();
    }

    // Tiny crimson zine tag on right side of cuff
    ctx.fillStyle = "#b84a5a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.9, ink * 0.55);
    ctx.beginPath();
    ctx.roundRect(hx + half * 0.28, rimY - cuffH * 0.36, 0.048 * S, 0.036 * S, 0.006 * S);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "punk-spikes") {
    ctx.save();
    const spikeAngles = [-0.72, -0.36, 0, 0.36, 0.72];
    const spikeLengths = [0.145, 0.19, 0.215, 0.185, 0.14];

    for (let i = 0; i < spikeAngles.length; i++) {
      const angle = spikeAngles[i];
      const len = spikeLengths[i] * S;
      const baseT = (i - 2) / 2.2;
      const bx = hx + baseT * half * 0.84;
      const by = rimY + (1 - baseT * baseT) * rimDip * 0.45 - 0.01 * S;
      const halfBase = 0.038 * S;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.moveTo(-halfBase, 0.015 * S);
      ctx.quadraticCurveTo(-halfBase * 0.35, -len * 0.55, 0, -len);
      ctx.quadraticCurveTo(halfBase * 0.35, -len * 0.55, halfBase, 0.015 * S);
      ctx.closePath();

      ctx.fillStyle = "#1e1e26";
      ctx.fill();

      // Dyed berry-pink tips
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#d46a8c";
      ctx.fillRect(-halfBase, -len, halfBase * 2, len * 0.38);
      ctx.restore();

      ctx.lineWidth = ink;
      ctx.strokeStyle = INK;
      ctx.stroke();

      ctx.restore();
    }

    // Snug curved dark hair-base band hugging the skull
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.88, rimY + 0.005 * S);
    ctx.quadraticCurveTo(hx, rimY + rimDip * 0.7, hx + half * 0.88, rimY + 0.005 * S);
    ctx.lineWidth = Math.max(2.6, 0.032 * S);
    ctx.strokeStyle = "#1e1e26";
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "artist-beret") {
    ctx.save();
    ctx.translate(hx, rimY);
    ctx.rotate(-0.14);

    // Snug headband rim hugging skull
    ctx.beginPath();
    ctx.moveTo(-half * 0.94, 0.01 * S);
    ctx.quadraticCurveTo(0, rimDip * 0.72, half * 0.94, 0.01 * S);
    ctx.lineWidth = Math.max(3, 0.036 * S);
    ctx.strokeStyle = "#4d1b26";
    ctx.stroke();

    // Plush velvet beret crown draped jauntily to the left
    ctx.beginPath();
    ctx.moveTo(-half * 0.96, 0.005 * S);
    ctx.bezierCurveTo(
      -half * 1.38,
      -0.06 * S,
      -half * 1.15,
      -0.19 * S,
      -half * 0.12,
      -0.175 * S
    );
    ctx.bezierCurveTo(
      half * 0.76,
      -0.165 * S,
      half * 1.24,
      -0.075 * S,
      half * 0.96,
      0.005 * S
    );
    ctx.quadraticCurveTo(0, rimDip * 0.65, -half * 0.96, 0.005 * S);
    ctx.closePath();

    ctx.fillStyle = "#7f2d3e";
    ctx.fill();

    // Soft velvet highlight crescent
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(-half * 0.22, -0.105 * S, half * 0.65, 0.045 * S, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(217, 199, 163, 0.22)";
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Classic little beret stem on top
    ctx.beginPath();
    ctx.moveTo(-0.01 * S, -0.172 * S);
    ctx.quadraticCurveTo(-0.015 * S, -0.215 * S, 0.025 * S, -0.215 * S);
    ctx.lineWidth = Math.max(2, ink * 1.15);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "studio-headphones") {
    ctx.save();
    const ey = py(anchor.eyeY);
    const cupXOff = hw * 0.65;
    const leftCupX = hx - cupXOff;
    const rightCupX = hx + cupXOff;

    // Curved headband hugging headY and descending to the ear-cups at eyeY
    ctx.beginPath();
    ctx.moveTo(leftCupX, ey - 0.02 * S);
    ctx.bezierCurveTo(
      leftCupX - 0.02 * S,
      headTopY - 0.055 * S,
      rightCupX + 0.02 * S,
      headTopY - 0.055 * S,
      rightCupX,
      ey - 0.02 * S
    );
    ctx.lineWidth = Math.max(4.6, 0.062 * S);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.lineWidth = Math.max(2.8, 0.038 * S);
    ctx.strokeStyle = "#2b2f3a";
    ctx.stroke();

    // Subtle brass trim highlight along top of headband
    ctx.beginPath();
    ctx.moveTo(hx - hw * 0.34, headTopY - 0.01 * S);
    ctx.quadraticCurveTo(hx, headTopY - 0.045 * S, hx + hw * 0.34, headTopY - 0.01 * S);
    ctx.lineWidth = Math.max(1.2, 0.014 * S);
    ctx.strokeStyle = "#c9a24b";
    ctx.stroke();

    // Two plush retro studio ear-cups hugging the sides of the head at eyeY
    const cupW = 0.072 * S;
    const cupH = 0.132 * S;
    for (const side of [-1, 1] as const) {
      const cx = side === -1 ? leftCupX : rightCupX;

      // Inner leather cushion hugging the head
      ctx.fillStyle = "#1e2028";
      ctx.strokeStyle = INK;
      ctx.lineWidth = ink;
      ctx.beginPath();
      ctx.roundRect(
        cx - (side === -1 ? cupW * 0.25 : cupW * 0.75),
        ey - cupH * 0.5,
        cupW,
        cupH,
        cupW * 0.45
      );
      ctx.fill();
      ctx.stroke();

      // Outer studio can housing
      ctx.fillStyle = "#2b2f3a";
      ctx.beginPath();
      ctx.roundRect(
        cx - (side === -1 ? cupW * 0.72 : cupW * 0.18),
        ey - cupH * 0.42,
        cupW * 0.9,
        cupH * 0.84,
        cupW * 0.38
      );
      ctx.fill();
      ctx.stroke();

      // Brass driver badge
      ctx.fillStyle = "#c9a24b";
      ctx.beginPath();
      ctx.ellipse(
        cx + side * cupW * 0.25,
        ey,
        cupW * 0.18,
        cupH * 0.22,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  if (itemId === "crooked-crown") {
    ctx.save();
    ctx.translate(hx, rimY);
    ctx.rotate(0.13);

    const cHalf = half * 0.78;
    const crownH = 0.155 * S;

    // Inner back-wall shadow peek
    ctx.fillStyle = "#8a6620";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, ink * 0.8);
    ctx.beginPath();
    ctx.moveTo(-cHalf * 0.72, -crownH * 0.42);
    ctx.lineTo(-cHalf * 0.36, -crownH * 0.88);
    ctx.lineTo(0, -crownH * 0.46);
    ctx.lineTo(cHalf * 0.36, -crownH * 0.88);
    ctx.lineTo(cHalf * 0.72, -crownH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front tarnished brass crown body hugging skull curve
    ctx.beginPath();
    ctx.moveTo(-cHalf, 0.005 * S);
    ctx.lineTo(-cHalf * 1.06, -crownH * 0.84);
    ctx.lineTo(-cHalf * 0.44, -crownH * 0.38);
    ctx.lineTo(0, -crownH);
    ctx.lineTo(cHalf * 0.44, -crownH * 0.38);
    ctx.lineTo(cHalf * 1.06, -crownH * 0.84);
    ctx.lineTo(cHalf, 0.005 * S);
    ctx.quadraticCurveTo(0, rimDip * 0.72, -cHalf, 0.005 * S);
    ctx.closePath();

    ctx.fillStyle = "#c99b3b";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Center crimson gem
    const gemR = Math.max(2.2, 0.023 * S);
    ctx.fillStyle = "#9c2f42";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.9, ink * 0.6);
    ctx.beginPath();
    ctx.moveTo(0, -crownH * 0.42 - gemR);
    ctx.lineTo(gemR * 0.85, -crownH * 0.42);
    ctx.lineTo(0, -crownH * 0.42 + gemR);
    ctx.lineTo(-gemR * 0.85, -crownH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "cat-ear-beanie") {
    ctx.save();
    const domeH = 0.145 * S;

    // Integrated cat-ear knit silhouette hugging rimY
    ctx.beginPath();
    ctx.moveTo(hx - half, rimY + 0.008 * S);
    // Left ear up
    ctx.lineTo(hx - half * 0.96, rimY - domeH * 1.24);
    ctx.lineTo(hx - half * 0.32, rimY - domeH * 0.82);
    // Top crown between ears
    ctx.quadraticCurveTo(hx, rimY - domeH * 0.94, hx + half * 0.32, rimY - domeH * 0.82);
    // Right ear up
    ctx.lineTo(hx + half * 0.96, rimY - domeH * 1.24);
    ctx.lineTo(hx + half, rimY + 0.008 * S);
    // Skull-hugging lower rim
    ctx.quadraticCurveTo(hx, rimY + rimDip, hx - half, rimY + 0.008 * S);
    ctx.closePath();

    ctx.fillStyle = "#25222c";
    ctx.fill();

    // Berry-pink horizontal knit stripes clipped inside beanie
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "#c75d7d";
    ctx.lineWidth = Math.max(2.2, 0.026 * S);
    for (const yOff of [-0.035 * S, -0.088 * S]) {
      ctx.beginPath();
      ctx.moveTo(hx - half * 1.2, rimY + yOff);
      ctx.quadraticCurveTo(hx, rimY + yOff + rimDip * 0.7, hx + half * 1.2, rimY + yOff);
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Cute inner-ear triangles
    ctx.fillStyle = "#c75d7d";
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(hx + side * half * 0.82, rimY - domeH * 1.04);
      ctx.lineTo(hx + side * half * 0.8, rimY - domeH * 0.56);
      ctx.lineTo(hx + side * half * 0.46, rimY - domeH * 0.72);
      ctx.closePath();
      ctx.fill();
    }

    // Tiny silver safety-pin glint on left ear
    ctx.strokeStyle = "#d0d7e2";
    ctx.lineWidth = Math.max(1.1, ink * 0.6);
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.86, rimY - domeH * 0.96);
    ctx.lineTo(hx - half * 0.64, rimY - domeH * 0.84);
    ctx.stroke();

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// FALLBACK SILHOUETTE (only while sprite image is loading)
// ---------------------------------------------------------------------------

function drawLoadingFallback(
  ctx: CanvasRenderingContext2D,
  species: SpeciesId,
  g: DrawGeom
): void {
  const { S, ink, anchor, px, py } = g;
  const cx = px(anchor.headX);
  const cy = py((anchor.headY + anchor.feetY) * 0.54);
  ctx.save();
  ctx.fillStyle = SPECIES[species].accentColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 0.2 * S, 0.25 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// MAIN DRAW ENTRYPOINT
// ---------------------------------------------------------------------------

export function drawCritterAt(
  ctx: CanvasRenderingContext2D,
  opts: CritterDrawOptions
): void {
  const anchor = SPECIES_ANCHORS[opts.species];
  const S = opts.drawSize;
  const facing = opts.facing ?? 1;
  const time = opts.time ?? 0;
  const slump = Math.max(0, Math.min(1, opts.slump ?? 0));
  const sx = (opts.squashX ?? 1) * (1 + slump * 0.08);
  const sy = (opts.squashY ?? 1) * (1 - slump * 0.14);

  const boxLeft = -0.5 * S;
  const boxTop = -anchor.feetY * S;
  const ink = Math.max(1.5, S * 0.024);

  const geom: DrawGeom = {
    S,
    ink,
    time,
    anchor,
    boxLeft,
    boxTop,
    px: (nx: number) => boxLeft + nx * S,
    py: (ny: number) => boxTop + ny * S,
  };

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(facing, 1);
  if (opts.tilt) {
    ctx.rotate(opts.tilt);
  }
  ctx.scale(sx, sy);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. Back items (behind creature sprite)
  if (
    opts.neck === "bat-wings" ||
    opts.neck === "electric-guitar" ||
    opts.neck === "sketchbook-bag"
  ) {
    drawBackItem(ctx, opts.neck, geom);
  }

  // 2. Creature sprite with Paint Brush CSS filter
  const img = getSpeciesImage(opts.species);
  const filter = PAINT_BRUSHES[opts.paintBrush]?.cssFilter ?? "none";
  if (img) {
    ctx.filter = filter;
    ctx.drawImage(img, boxLeft, boxTop, S, S);
    ctx.filter = "none";
  } else {
    ctx.filter = filter;
    drawLoadingFallback(ctx, opts.species, geom);
    ctx.filter = "none";
  }

  // 3. Front neck items (scarf, choker, bandana, or front crossbody strap)
  if (opts.neck) {
    drawFrontNeckItem(ctx, opts.neck, geom);
  }

  // 4. Eyewear / face items
  if (opts.eyewear) {
    drawEyewearItem(ctx, opts.eyewear, geom);
  }

  // 5. Headwear items (hug skull cleanly with zero float)
  if (opts.hat) {
    drawHeadwearItem(ctx, opts.hat, geom);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// PREVIEW RENDERER (Sidebar Polaroid, Wardrobe Mirror, Thrift Try-On Mirror)
// ---------------------------------------------------------------------------

export function renderCritterPreview(
  canvas: HTMLCanvasElement,
  opts: {
    species: SpeciesId;
    paintBrush: PaintBrushId;
    hat?: string | null;
    eyewear?: string | null;
    neck?: string | null;
    time?: number;
    bgColor?: string;
  }
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const token = nextPreviewToken++;
  previewTokens.set(canvas, token);

  const w = canvas.width || 180;
  const h = canvas.height || 180;

  ctx.clearRect(0, 0, w, h);

  if (opts.bgColor) {
    ctx.fillStyle = opts.bgColor;
    ctx.fillRect(0, 0, w, h);
  }

  const drawSize = Math.min(w, h) * 0.86;
  const cx = w * 0.5;
  const groundY = h * 0.88;

  // Soft grounding shadow ellipse under feet
  ctx.save();
  ctx.fillStyle = "rgba(18, 14, 24, 0.22)";
  ctx.beginPath();
  ctx.ellipse(cx, groundY + drawSize * 0.01, drawSize * 0.25, drawSize * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCritterAt(ctx, {
    species: opts.species,
    paintBrush: opts.paintBrush,
    hat: opts.hat,
    eyewear: opts.eyewear,
    neck: opts.neck,
    x: cx,
    y: groundY,
    drawSize,
    facing: 1,
    time: opts.time ?? 0,
  });

  // If the species image hasn't finished loading yet, redraw once it loads
  if (!getSpeciesImage(opts.species)) {
    const img = ensureSpeciesImage(opts.species);
    if (img) {
      img.addEventListener(
        "load",
        () => {
          if (previewTokens.get(canvas) === token) {
            renderCritterPreview(canvas, opts);
          }
        },
        { once: true }
      );
    }
  }
}
