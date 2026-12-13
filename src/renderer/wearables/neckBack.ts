import { INK, type DrawGeom } from "./shared";

export function drawBackAccessory(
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

export function drawFrontNeckAccessory(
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
    return;
  }

  if (itemId === "tric-lanyard") {
    ctx.save();
    const lxLeft = nx - half * 0.68;
    const lxRight = nx + half * 0.68;
    const topPinY = ny - 0.014 * S;
    const claspX = nx + 0.012 * S;
    const claspY = ny + dip + 0.078 * S;

    // Crimson neck ribbon curving smoothly around neckX, neckY down to chest clasp
    const drawRibbon = (width: number, color: string) => {
      ctx.beginPath();
      ctx.moveTo(lxLeft, topPinY);
      ctx.quadraticCurveTo(nx - half * 0.42, ny + dip + 0.045 * S, claspX, claspY);
      ctx.quadraticCurveTo(nx + half * 0.45, ny + dip + 0.045 * S, lxRight, topPinY);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };

    drawRibbon(Math.max(3.6, 0.036 * S), INK);
    drawRibbon(Math.max(2, 0.02 * S), "#a83244");

    // Subtle white stitching line on lanyard ribbon
    ctx.setLineDash([Math.max(1.5, 0.014 * S), Math.max(1.5, 0.014 * S)]);
    drawRibbon(Math.max(0.8, 0.008 * S), "rgba(237, 228, 207, 0.55)");
    ctx.setLineDash([]);

    // Silver metal swivel clasp
    ctx.fillStyle = "#c8d0dc";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, ink * 0.6);
    ctx.beginPath();
    ctx.roundRect(
      claspX - 0.013 * S,
      claspY - 0.006 * S,
      0.026 * S,
      0.028 * S,
      0.008 * S
    );
    ctx.fill();
    ctx.stroke();

    // Tilted aged-cream laminated backstage VIP pass
    ctx.save();
    ctx.translate(claspX, claspY + 0.024 * S);
    ctx.rotate(-0.11);

    const passW = 0.098 * S;
    const passH = 0.126 * S;

    // Clear laminated plastic border
    ctx.fillStyle = "rgba(220, 230, 238, 0.45)";
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.beginPath();
    ctx.roundRect(-passW * 0.58, 0, passW * 1.16, passH * 1.1, 0.012 * S);
    ctx.fill();
    ctx.stroke();

    // Aged-cream VIP card inside sleeve
    ctx.fillStyle = "#ede4cf";
    ctx.beginPath();
    ctx.roundRect(-passW * 0.48, passH * 0.12, passW * 0.96, passH * 0.88, 0.006 * S);
    ctx.fill();
    ctx.lineWidth = Math.max(0.9, ink * 0.52);
    ctx.stroke();

    // Crimson backstage header bar
    ctx.fillStyle = "#a83244";
    ctx.fillRect(-passW * 0.48, passH * 0.12, passW * 0.96, passH * 0.24);

    // Punch-slot hole at top of pass
    ctx.fillStyle = "#2b2833";
    ctx.beginPath();
    ctx.roundRect(-passW * 0.18, passH * 0.035, passW * 0.36, passH * 0.055, 0.004 * S);
    ctx.fill();

    // Crimson 5-point star icon on pass
    const sy = passH * 0.62;
    const outerR = passW * 0.27;
    const innerR = passW * 0.12;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const sx = Math.cos(a) * r;
      const pyStar = sy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, pyStar);
      else ctx.lineTo(sx, pyStar);
    }
    ctx.closePath();
    ctx.fillStyle = "#b83a4b";
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, ink * 0.45);
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Two tiny dark text bars below star
    ctx.fillStyle = "#3a3542";
    ctx.fillRect(-passW * 0.32, passH * 0.83, passW * 0.64, passH * 0.045);
    ctx.fillRect(-passW * 0.22, passH * 0.9, passW * 0.44, passH * 0.035);

    ctx.restore();
    ctx.restore();
    return;
  }

  if (itemId === "coin-safety-chain") {
    ctx.save();
    const drawChainArc = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x2: number,
      y2: number,
      links: number
    ) => {
      const linkW = Math.max(4.4, 0.034 * S);
      const linkH = Math.max(2.4, 0.017 * S);
      for (let i = 0; i < links; i++) {
        const t = (i + 0.5) / links;
        const u = 1 - t;
        const lx = u * u * x0 + 2 * u * t * cx + t * t * x2;
        const ly = u * u * y0 + 2 * u * t * cy + t * t * y2;
        const dx = 2 * u * (cx - x0) + 2 * t * (x2 - cx);
        const dy = 2 * u * (cy - y0) + 2 * t * (y2 - cy);
        const ang = Math.atan2(dy, dx);

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.4, ink * 1.12);
        ctx.beginPath();
        ctx.roundRect(-linkW * 0.5, -linkH * 0.5, linkW, linkH, linkH * 0.5);
        ctx.stroke();

        ctx.strokeStyle = i % 2 === 0 ? "#cbd5e1" : "#e2e8f0";
        ctx.lineWidth = Math.max(1.2, ink * 0.58);
        ctx.stroke();
        ctx.restore();
      }
    };

    // Upper snug collar chain loop
    const cHalf = half * 0.94;
    drawChainArc(nx - cHalf, ny - 0.008 * S, nx, ny + dip * 0.95, nx + cHalf, ny - 0.008 * S, 9);
    // Lower draped chain loop
    const lowY = ny + dip * 1.65;
    drawChainArc(nx - cHalf * 0.88, ny + 0.004 * S, nx, lowY, nx + cHalf * 0.88, ny + 0.004 * S, 11);

    // Center silver jump ring + tiny safety-pin charm hanging at center
    const charmX = nx;
    const charmY = (ny + 0.004 * S) * 0.5 + lowY * 0.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.8, ink * 0.85);
    ctx.beginPath();
    ctx.arc(charmX, charmY + 0.008 * S, Math.max(1.8, 0.013 * S), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = Math.max(0.9, ink * 0.45);
    ctx.stroke();

    ctx.save();
    ctx.translate(charmX, charmY + 0.036 * S);
    ctx.rotate(0.22);
    const pinH = Math.max(6.5, 0.064 * S);
    const pinW = Math.max(2.6, 0.021 * S);

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.2, ink * 1.05);
    ctx.beginPath();
    ctx.roundRect(-pinW * 0.5, -pinH * 0.5, pinW, pinH, pinW * 0.5);
    ctx.stroke();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = Math.max(1.1, ink * 0.55);
    ctx.stroke();

    // Silver clasp cap at top of safety pin
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.8, ink * 0.48);
    ctx.beginPath();
    ctx.roundRect(-pinW * 0.68, -pinH * 0.52, pinW * 1.36, pinH * 0.24, pinW * 0.35);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return;
  }

  if (itemId === "hill-binoculars") {
    ctx.save();
    const sLeft = nx - half * 0.72;
    const sRight = nx + half * 0.72;
    const topY = ny - 0.014 * S;
    const midY = ny + dip + 0.064 * S;

    // Warm dark leather neck strap curving around (neckX, neckY)
    const drawStrap = (w: number, col: string) => {
      ctx.beginPath();
      ctx.moveTo(sLeft, topY);
      ctx.quadraticCurveTo(nx - half * 0.46, ny + dip + 0.035 * S, nx - 0.034 * S, midY);
      ctx.moveTo(sRight, topY);
      ctx.quadraticCurveTo(nx + half * 0.46, ny + dip + 0.035 * S, nx + 0.034 * S, midY);
      ctx.lineWidth = w;
      ctx.strokeStyle = col;
      ctx.stroke();
    };

    drawStrap(Math.max(3.6, 0.034 * S), INK);
    drawStrap(Math.max(2, 0.019 * S), "#5c3d28");

    ctx.setLineDash([Math.max(1.5, 0.014 * S), Math.max(1.5, 0.014 * S)]);
    drawStrap(Math.max(0.8, 0.007 * S), "rgba(214, 178, 134, 0.55)");
    ctx.setLineDash([]);

    // Twin brushed-brass stargazer binocular barrels resting on upper chest
    const bx = nx;
    const by = midY + 0.032 * S;
    const barrelH = 0.092 * S;
    const topR = 0.02 * S;
    const botR = 0.029 * S;
    const sep = 0.034 * S;

    // Center focus hinge bridge & wheel
    ctx.fillStyle = "#946a2c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.1, ink * 0.65);
    ctx.beginPath();
    ctx.roundRect(bx - sep * 0.72, by - barrelH * 0.2, sep * 1.44, barrelH * 0.36, 0.008 * S);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#3a322c";
    ctx.beginPath();
    ctx.roundRect(bx - 0.011 * S, by - barrelH * 0.34, 0.022 * S, barrelH * 0.36, 0.006 * S);
    ctx.fill();
    ctx.stroke();

    // Left & right tapered brushed-brass barrels
    for (const side of [-1, 1] as const) {
      const cx = bx + side * sep;
      ctx.beginPath();
      ctx.moveTo(cx - topR, by - barrelH * 0.45);
      ctx.lineTo(cx + topR, by - barrelH * 0.45);
      ctx.lineTo(cx + botR, by + barrelH * 0.48);
      ctx.quadraticCurveTo(cx, by + barrelH * 0.6, cx - botR, by + barrelH * 0.48);
      ctx.closePath();

      ctx.fillStyle = "#c79443";
      ctx.fill();

      // Brushed brass highlight & shadow strips clipped inside barrel
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#e6be74";
      ctx.fillRect(cx - botR * 0.52, by - barrelH * 0.5, botR * 0.42, barrelH * 1.2);
      ctx.fillStyle = "rgba(92, 60, 18, 0.35)";
      ctx.fillRect(cx + botR * 0.25, by - barrelH * 0.5, botR * 0.85, barrelH * 1.2);
      ctx.restore();

      ctx.lineWidth = ink;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Dark eyepiece cup at top
      ctx.fillStyle = "#26242c";
      ctx.beginPath();
      ctx.roundRect(cx - topR * 1.05, by - barrelH * 0.56, topR * 2.1, barrelH * 0.16, 0.006 * S);
      ctx.fill();
      ctx.lineWidth = Math.max(0.9, ink * 0.55);
      ctx.stroke();

      // Dark objective rim + glass lens glint at bottom
      ctx.fillStyle = "#26242c";
      ctx.beginPath();
      ctx.ellipse(cx, by + barrelH * 0.48, botR * 0.96, botR * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#78c4e0";
      ctx.beginPath();
      ctx.ellipse(cx - botR * 0.14, by + barrelH * 0.48, botR * 0.5, botR * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// LAYER 4: EYEWEAR / FACE ITEMS
// ---------------------------------------------------------------------------

