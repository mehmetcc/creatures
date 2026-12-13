import { PAINT_BRUSHES, SPECIES, SPECIES_LIST } from "../data";
import type { PaintBrushId, SpeciesId } from "../types";
import { SPECIES_ANCHORS } from "./anchors";
import {
  drawBackAccessory,
  drawEyewear,
  drawFrontNeckAccessory,
  drawHeadwear,
  drawTopWearable,
  INK,
  type DrawGeom,
} from "./wearables";

export { SPECIES_ANCHORS, type SpeciesAnchors } from "./anchors";

export interface CritterDrawOptions {
  species: SpeciesId;
  paintBrush: PaintBrushId;
  hat?: string | null;
  eyewear?: string | null;
  top?: string | null;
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
    drawBackAccessory(ctx, opts.neck, geom);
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

  // 2.5 Torso tops (band tees, sweaters, flannels, vests, jackets)
  if (opts.top) {
    drawTopWearable(ctx, opts.top, geom);
  }

  // 3. Front neck items (scarf, choker, bandana, lanyard, or front crossbody strap)
  if (opts.neck) {
    drawFrontNeckAccessory(ctx, opts.neck, geom);
  }

  // 4. Eyewear / face items
  if (opts.eyewear) {
    drawEyewear(ctx, opts.eyewear, geom);
  }

  // 5. Headwear items (hug skull cleanly with zero float)
  if (opts.hat) {
    drawHeadwear(ctx, opts.hat, geom);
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
    top?: string | null;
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
    top: opts.top,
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
