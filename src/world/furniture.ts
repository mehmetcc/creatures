import type { PlacedFurniture, RoomDef } from "../types";
import { ITEMS_BY_ID } from "../data";
import { store } from "../store";

export interface FurnitureSpriteSpec {
  src: string;
  width: number;
  height: number;
  isRug?: boolean;
}

export const FURNITURE_SPECS: Record<string, FurnitureSpriteSpec> = {
  "persian-rug": {
    src: "/creatures/assets/furniture/persian-rug.svg",
    width: 190,
    height: 95,
    isRug: true,
  },
  "canopy-bed": {
    src: "/creatures/assets/furniture/canopy-bed.svg",
    width: 148,
    height: 110,
  },
  turntable: {
    src: "/creatures/assets/furniture/turntable.svg",
    width: 96,
    height: 90,
  },
  "art-easel": {
    src: "/creatures/assets/furniture/art-easel.svg",
    width: 82,
    height: 104,
  },
  "guitar-amp": {
    src: "/creatures/assets/furniture/guitar-amp.svg",
    width: 82,
    height: 78,
  },
  "crt-tv": {
    src: "/creatures/assets/furniture/crt-tv.svg",
    width: 92,
    height: 88,
  },
  "lava-lamp": {
    src: "/creatures/assets/furniture/lava-lamp.svg",
    width: 68,
    height: 96,
  },
  "poster-wall": {
    src: "/creatures/assets/furniture/poster-wall.svg",
    width: 128,
    height: 88,
  },
  "potted-fern": {
    src: "/creatures/assets/furniture/potted-fern.svg",
    width: 78,
    height: 94,
  },
  "book-stack": {
    src: "/creatures/assets/furniture/book-stack.svg",
    width: 76,
    height: 72,
  },
  // --- 10 Band Posters (66x88) ---
  "poster-grunge-94": {
    src: "/creatures/assets/furniture/poster-grunge-94.svg",
    width: 66,
    height: 88,
  },
  "poster-midwest-99": {
    src: "/creatures/assets/furniture/poster-midwest-99.svg",
    width: 66,
    height: 88,
  },
  "poster-britpop-96": {
    src: "/creatures/assets/furniture/poster-britpop-96.svg",
    width: 66,
    height: 88,
  },
  "poster-postpunk-79": {
    src: "/creatures/assets/furniture/poster-postpunk-79.svg",
    width: 66,
    height: 88,
  },
  "poster-riotgrrrl-93": {
    src: "/creatures/assets/furniture/poster-riotgrrrl-93.svg",
    width: 66,
    height: 88,
  },
  "poster-poppunk-01": {
    src: "/creatures/assets/furniture/poster-poppunk-01.svg",
    width: 66,
    height: 88,
  },
  "poster-shoegaze-91": {
    src: "/creatures/assets/furniture/poster-shoegaze-91.svg",
    width: 66,
    height: 88,
  },
  "poster-garage-02": {
    src: "/creatures/assets/furniture/poster-garage-02.svg",
    width: 66,
    height: 88,
  },
  "poster-goth-89": {
    src: "/creatures/assets/furniture/poster-goth-89.svg",
    width: 66,
    height: 88,
  },
  "poster-classic-77": {
    src: "/creatures/assets/furniture/poster-classic-77.svg",
    width: 66,
    height: 88,
  },
  // --- 3 Interactive Decorative Vinyls (74x74) ---
  "vinyl-crimson-lp": {
    src: "/creatures/assets/furniture/vinyl-crimson-lp.svg",
    width: 74,
    height: 74,
  },
  "vinyl-gold-45": {
    src: "/creatures/assets/furniture/vinyl-gold-45.svg",
    width: 74,
    height: 74,
  },
  "vinyl-teal-picture": {
    src: "/creatures/assets/furniture/vinyl-teal-picture.svg",
    width: 74,
    height: 74,
  },
  // --- TRIC Mini Neon Sign (96x72) ---
  "tric-neon-sign": {
    src: "/creatures/assets/furniture/tric-neon-sign.svg",
    width: 96,
    height: 72,
  },
  // --- Location Shop Furniture Props ---
  "pier-ship-bottle": {
    src: "/creatures/assets/furniture/pier-ship-bottle.svg",
    width: 74,
    height: 62,
  },
  "coin-zine-rack": {
    src: "/creatures/assets/furniture/coin-zine-rack.svg",
    width: 68,
    height: 96,
  },
  "botan-terrarium": {
    src: "/creatures/assets/furniture/botan-terrarium.svg",
    width: 70,
    height: 86,
  },
  "botan-string-ivy": {
    src: "/creatures/assets/furniture/botan-string-ivy.svg",
    width: 118,
    height: 60,
  },
  "cine-projector": {
    src: "/creatures/assets/furniture/cine-projector.svg",
    width: 84,
    height: 80,
  },
  "hill-telescope": {
    src: "/creatures/assets/furniture/hill-telescope.svg",
    width: 78,
    height: 96,
  },
};

const furnitureImageCache = new Map<string, HTMLImageElement>();

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function getFurnitureSpec(itemId: string): FurnitureSpriteSpec | null {
  if (itemId === "cozy-rug") return FURNITURE_SPECS["persian-rug"];
  return FURNITURE_SPECS[itemId] ?? null;
}

export function isFloorRug(itemId: string): boolean {
  return itemId === "persian-rug" || itemId === "cozy-rug";
}

function loadFurnitureImage(src: string): HTMLImageElement {
  const cached = furnitureImageCache.get(src);
  if (cached) return cached;
  const img = new Image();
  img.src = src;
  furnitureImageCache.set(src, img);
  return img;
}

export function getReadyFurnitureImage(src: string): HTMLImageElement | null {
  const img = loadFurnitureImage(src);
  if (img.complete && img.naturalWidth > 0) return img;
  return null;
}

export function preloadFurnitureImages(): void {
  for (const spec of Object.values(FURNITURE_SPECS)) {
    loadFurnitureImage(spec.src);
  }
  for (const item of Object.values(ITEMS_BY_ID)) {
    if (item.sprite) {
      loadFurnitureImage(item.sprite);
    }
  }
}

export function getFurnitureHitbox(item: PlacedFurniture): {
  halfW: number;
  height: number;
  bottomPad: number;
} {
  const spec = getFurnitureSpec(item.itemId);
  if (spec) {
    if (spec.isRug) {
      return {
        halfW: Math.round(spec.width * 0.46),
        height: Math.round(spec.height * 0.5),
        bottomPad: Math.round(spec.height * 0.45),
      };
    }
    return {
      halfW: Math.round(spec.width * 0.44),
      height: Math.round(spec.height * 0.92),
      bottomPad: 10,
    };
  }
  return { halfW: 32, height: 64, bottomPad: 10 };
}

export function findFurnitureAt(x: number, y: number): PlacedFurniture | null {
  const list = store.getState().denFurniture;
  const ordered = [...list].sort((a, b) => {
    const aRug = isFloorRug(a.itemId) ? 0 : 1;
    const bRug = isFloorRug(b.itemId) ? 0 : 1;
    if (aRug !== bRug) return bRug - aRug;
    return b.y - a.y;
  });
  for (const item of ordered) {
    const hit = getFurnitureHitbox(item);
    if (
      x >= item.x - hit.halfW &&
      x <= item.x + hit.halfW &&
      y >= item.y - hit.height &&
      y <= item.y + hit.bottomPad
    ) {
      return item;
    }
  }
  return null;
}

function drawFurnitureAmbientGlow(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  drawH: number,
  elapsedTime: number
): void {
  if (itemId === "tric-neon-sign") {
    const pulse = 0.74 + 0.26 * Math.sin(elapsedTime * 3.4);
    const glowY = -drawH * 0.48;
    const crimsonAlpha = 0.28 * pulse;
    const cyanAlpha = 0.2 * (1.0 - 0.15 * Math.sin(elapsedTime * 3.4 + 1.1));

    const crimsonGrad = ctx.createRadialGradient(-10, glowY, 4, -10, glowY, 50);
    crimsonGrad.addColorStop(0, `rgba(225, 29, 72, ${crimsonAlpha.toFixed(3)})`);
    crimsonGrad.addColorStop(0.55, `rgba(184, 50, 74, ${(crimsonAlpha * 0.45).toFixed(3)})`);
    crimsonGrad.addColorStop(1, "rgba(184, 50, 74, 0)");
    ctx.fillStyle = crimsonGrad;
    ctx.beginPath();
    ctx.arc(-10, glowY, 50, 0, Math.PI * 2);
    ctx.fill();

    const cyanGrad = ctx.createRadialGradient(12, glowY, 4, 12, glowY, 46);
    cyanGrad.addColorStop(0, `rgba(45, 212, 191, ${cyanAlpha.toFixed(3)})`);
    cyanGrad.addColorStop(0.55, `rgba(60, 140, 153, ${(cyanAlpha * 0.4).toFixed(3)})`);
    cyanGrad.addColorStop(1, "rgba(60, 140, 153, 0)");
    ctx.fillStyle = cyanGrad;
    ctx.beginPath();
    ctx.arc(12, glowY, 46, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const pulse = 0.72 + 0.28 * Math.sin(elapsedTime * 2.6 + (itemId === "crt-tv" ? 1.2 : 0));
  const glowY =
    itemId === "lava-lamp"
      ? -drawH * 0.54
      : itemId === "guitar-amp"
        ? -drawH * 0.68
        : -drawH * 0.5;
  const radius = itemId === "lava-lamp" ? 44 : 38;
  const innerAlpha = (itemId === "lava-lamp" ? 0.28 : 0.2) * pulse;

  const grad = ctx.createRadialGradient(0, glowY, 4, 0, glowY, radius);
  grad.addColorStop(0, `rgba(251, 191, 36, ${innerAlpha.toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(245, 158, 11, ${(innerAlpha * 0.45).toFixed(3)})`);
  grad.addColorStop(1, "rgba(245, 158, 11, 0)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, glowY, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawTurntableMusicNote(
  ctx: CanvasRenderingContext2D,
  drawH: number,
  elapsedTime: number
): void {
  for (let i = 0; i < 2; i++) {
    const phase = (elapsedTime * 0.48 + i * 0.5) % 1;
    const alpha = Math.sin(phase * Math.PI) * 0.82;
    const nx = (i === 0 ? -10 : 12) + Math.sin(phase * 5.2 + i) * 6;
    const ny = -drawH - 2 - phase * 24;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = i === 0 ? "#fde68a" : "#f4eedf";
    ctx.font = "700 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(i === 0 ? "♪" : "♫", nx, ny);
    ctx.restore();
  }
}

function drawFurnitureLoadingFallback(
  ctx: CanvasRenderingContext2D,
  color: string,
  drawW: number,
  drawH: number,
  isRug: boolean
): void {
  ctx.save();
  ctx.fillStyle = "rgba(10, 8, 16, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 2, drawW * 0.36, isRug ? drawH * 0.28 : 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = color;
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.6;
  if (isRug) {
    roundedRectPath(ctx, -drawW * 0.42, -drawH * 0.36, drawW * 0.84, drawH * 0.72, 6);
  } else {
    const fw = Math.min(54, drawW * 0.62);
    const fh = Math.min(54, drawH * 0.6);
    roundedRectPath(ctx, -fw / 2, -fh, fw, fh, 6);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawFurnitureItem(
  ctx: CanvasRenderingContext2D,
  itemId: string,
  x: number,
  y: number,
  isDragging: boolean,
  decorateMode: boolean,
  elapsedTime: number
): void {
  const spec = getFurnitureSpec(itemId);
  const item = ITEMS_BY_ID[itemId];
  const spriteSrc = spec?.src ?? item?.sprite ?? `/creatures/assets/furniture/${itemId}.svg`;
  const sprite = getReadyFurnitureImage(spriteSrc);
  const drawW = spec?.width ?? 80;
  const drawH = spec?.height ?? 80;
  const isRug = Boolean(spec?.isRug || isFloorRug(itemId));

  ctx.save();
  ctx.translate(x, y);
  if (isDragging) {
    ctx.globalAlpha = 0.85;
    ctx.scale(1.05, 1.05);
  }

  // Subtle pulsing glow behind glowing props (lava-lamp, guitar-amp, crt-tv, tric-neon-sign)
  if (
    itemId === "lava-lamp" ||
    itemId === "guitar-amp" ||
    itemId === "crt-tv" ||
    itemId === "tric-neon-sign"
  ) {
    drawFurnitureAmbientGlow(ctx, itemId, drawH, elapsedTime);
  }

  if (sprite) {
    if (isRug) {
      // Floor rugs centered smoothly on the ground anchor
      ctx.drawImage(sprite, -drawW / 2, -drawH * 0.52, drawW, drawH);
    } else {
      // Standing props anchored cleanly at bottom-center (x, y)
      ctx.drawImage(sprite, -drawW / 2, -drawH + 6, drawW, drawH);
    }
  } else {
    // Minimal graceful fallback while SVG is loading
    drawFurnitureLoadingFallback(ctx, item?.color ?? "#3f384a", drawW, drawH, isRug);
  }

  // Gentle floating musical note above turntable when BGM is playing
  if (itemId === "turntable") {
    const state = store.getState();
    if (state.bgmEnabled && !state.muted) {
      drawTurntableMusicNote(ctx, drawH, elapsedTime);
    }
  }

  // Decorate mode selection outline
  if (decorateMode) {
    ctx.strokeStyle = isDragging ? "#2dd4bf" : "rgba(244, 238, 223, 0.45)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(0, 2, Math.min(46, drawW * 0.34), isRug ? 16 : 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

export function renderFurnitureGhost(
  ctx: CanvasRenderingContext2D,
  room: RoomDef,
  selectedFurnitureItemId: string | null,
  draggingFurnitureUid: string | null,
  mouseX: number,
  mouseY: number,
  elapsedTime: number
): void {
  if (selectedFurnitureItemId && !draggingFurnitureUid && mouseX >= 0) {
    const px = clamp(mouseX, room.walkBounds.minX, room.walkBounds.maxX);
    const py = clamp(mouseY, room.walkBounds.minY - 65, room.walkBounds.maxY);
    ctx.save();
    ctx.globalAlpha = 0.65;
    drawFurnitureItem(ctx, selectedFurnitureItemId, px, py, false, true, elapsedTime);
    ctx.restore();
  }
}

export function renderDecorateBanner(
  ctx: CanvasRenderingContext2D,
  canvasW = 800
): void {
  // Subtle hand-inked banner centered on screen at top of Attic Studio
  ctx.save();
  ctx.fillStyle = "rgba(24, 21, 29, 0.9)";
  ctx.strokeStyle = "#2dd4bf";
  ctx.lineWidth = 1.5;
  roundedRectPath(ctx, canvasW / 2 - 210, 12, 420, 28, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4eedf";
  ctx.font = "700 11px ui-monospace, 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "STUDIO DECORATE • CLICK TO PLACE • DRAG TO MOVE • RIGHT-CLICK TO PACK",
    canvasW / 2,
    26
  );
  ctx.restore();
}
