import { INK, type DrawGeom } from "./shared";

interface TorsoMetrics {
  S: number;
  ink: number;
  cx: number;
  topY: number;
  botY: number;
  h: number;
  shoulderW: number;
  hemW: number;
  halfS: number;
  halfH: number;
  neckHalf: number;
  collarDip: number;
  hemDip: number;
}

function getTorsoMetrics(g: DrawGeom): TorsoMetrics {
  const { S, ink, anchor, px, py } = g;
  const topY = py(anchor.neckY);
  const botY = py(anchor.neckY + (anchor.feetY - anchor.neckY) * 0.62);
  const h = Math.max(0.08 * S, botY - topY);
  const cx = px(anchor.neckX);
  const shoulderW = anchor.neckWidth * S * 1.18;
  const hemW = anchor.neckWidth * S * 1.38;
  return {
    S,
    ink,
    cx,
    topY,
    botY,
    h,
    shoulderW,
    hemW,
    halfS: shoulderW * 0.5,
    halfH: hemW * 0.5,
    neckHalf: anchor.neckWidth * S * 0.36,
    collarDip: Math.min(0.044 * S, h * 0.25),
    hemDip: Math.min(0.032 * S, h * 0.18),
  };
}

function strokeSeg(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<readonly [number, number]>,
  fill: string,
  strokeW?: number
): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (strokeW && strokeW > 0) {
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  strokeW?: number
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (strokeW && strokeW > 0) {
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  fill: string,
  strokeWidth?: number
): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([x + Math.cos(angle) * r, y + Math.sin(angle) * r]);
  }
  fillPoly(ctx, pts, fill, strokeWidth);
}

function traceTorsoPath(
  ctx: CanvasRenderingContext2D,
  m: TorsoMetrics,
  opts?: { botY?: number; sleeveless?: boolean }
): void {
  const { cx, topY, halfS, halfH, neckHalf, collarDip, hemDip, S } = m;
  const effBotY = opts?.botY ?? m.botY;
  const effH = effBotY - topY;
  const startY = topY + 0.004 * S;
  const shoulderY = topY + effH * 0.12;
  const armScoopX = opts?.sleeveless ? halfS * 0.9 : halfS;

  ctx.beginPath();
  ctx.moveTo(cx - neckHalf, startY);
  ctx.quadraticCurveTo(cx, startY + collarDip, cx + neckHalf, startY);
  ctx.lineTo(cx + halfS * 0.94, shoulderY);

  if (opts?.sleeveless) {
    ctx.quadraticCurveTo(cx + armScoopX * 0.92, topY + effH * 0.34, cx + halfH * 0.96, topY + effH * 0.5);
    ctx.quadraticCurveTo(cx + halfH, effBotY * 0.99, cx + halfH, effBotY);
  } else {
    ctx.quadraticCurveTo(cx + halfH * 0.96, topY + effH * 0.55, cx + halfH, effBotY);
  }

  ctx.quadraticCurveTo(cx, effBotY + hemDip, cx - halfH, effBotY);

  if (opts?.sleeveless) {
    ctx.quadraticCurveTo(cx - halfH, effBotY * 0.99, cx - halfH * 0.96, topY + effH * 0.5);
    ctx.quadraticCurveTo(cx - armScoopX * 0.92, topY + effH * 0.34, cx - halfS * 0.94, shoulderY);
  } else {
    ctx.quadraticCurveTo(cx - halfH * 0.96, topY + effH * 0.55, cx - halfS * 0.94, shoulderY);
  }
  ctx.closePath();
}

function drawTorsoShell(
  ctx: CanvasRenderingContext2D,
  m: TorsoMetrics,
  fillColor: string,
  drawInside: () => void,
  opts?: { botY?: number; sleeveless?: boolean }
): void {
  ctx.save();
  traceTorsoPath(ctx, m, opts);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawInside();
  ctx.restore();
  ctx.lineWidth = m.ink;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawSleeves(
  ctx: CanvasRenderingContext2D,
  m: TorsoMetrics,
  kind: "short" | "long",
  fillColor: string,
  opts?: {
    cuffColor?: string;
    drawPattern?: (side: -1 | 1, sx: number, sy: number, ex: number, ey: number) => void;
  }
): void {
  const { cx, topY, h, halfS, S, ink } = m;
  const reachX = kind === "short" ? 0.082 * S : 0.104 * S;
  const dropY = kind === "short" ? h * 0.39 : h * 0.72;
  const cuffDrop = kind === "short" ? h * 0.13 : h * 0.12;
  const innerDrop = kind === "short" ? h * 0.42 : h * 0.46;

  for (const side of [-1, 1] as const) {
    const shX = cx + side * halfS * 0.8;
    const shY = topY + h * 0.08;
    const outX = cx + side * (halfS + reachX);
    const outY = topY + dropY;
    const inCuffX = cx + side * (halfS + reachX * 0.32);
    const inCuffY = outY + cuffDrop;
    const pitX = cx + side * halfS * 0.9;
    const pitY = topY + innerDrop;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(cx + side * (halfS + reachX * 0.72), topY + dropY * 0.32, outX, outY);
    ctx.lineTo(inCuffX, inCuffY);
    ctx.quadraticCurveTo(cx + side * (halfS + reachX * 0.16), pitY + 0.015 * S, pitX, pitY);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.save();
    ctx.clip();
    opts?.drawPattern?.(side, shX, shY, outX, inCuffY);
    if (opts?.cuffColor) {
      const cuffBand = 0.028 * S;
      strokeSeg(ctx, outX, outY, inCuffX, inCuffY, opts.cuffColor, cuffBand);
      strokeSeg(ctx, outX - side * 0.008 * S, outY - cuffBand * 0.48, inCuffX - side * 0.008 * S, inCuffY - cuffBand * 0.48, INK, Math.max(1, ink * 0.55));
    } else if (kind === "short") {
      strokeSeg(ctx, outX - side * 0.006 * S, outY - 0.01 * S, inCuffX - side * 0.006 * S, inCuffY - 0.01 * S, "rgba(24, 20, 30, 0.35)", Math.max(0.9, ink * 0.48));
    }
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCrewCollarRib(ctx: CanvasRenderingContext2D, m: TorsoMetrics, ribColor: string): void {
  const { cx, topY, neckHalf, collarDip, S } = m;
  const startY = topY + 0.004 * S;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf, startY);
  ctx.quadraticCurveTo(cx, startY + collarDip, cx + neckHalf, startY);
  ctx.lineWidth = Math.max(2.6, 0.032 * S);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = Math.max(1.6, 0.019 * S);
  ctx.strokeStyle = ribColor;
  ctx.stroke();
  ctx.restore();
}

function drawRibbedHem(ctx: CanvasRenderingContext2D, m: TorsoMetrics, ribColor: string): void {
  const { cx, botY, halfH, hemDip, S, ink } = m;
  const bandH = 0.026 * S;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - halfH, botY - bandH);
  ctx.quadraticCurveTo(cx, botY + hemDip - bandH, cx + halfH, botY - bandH);
  ctx.lineTo(cx + halfH, botY);
  ctx.quadraticCurveTo(cx, botY + hemDip, cx - halfH, botY);
  ctx.closePath();
  ctx.fillStyle = ribColor;
  ctx.fill();
  ctx.lineWidth = Math.max(1, ink * 0.65);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawPlaidGrid(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, S: number): void {
  const step = Math.max(6, 0.056 * S);
  ctx.fillStyle = "rgba(32, 45, 76, 0.56)";
  for (let px = x; px < x + w; px += step) ctx.fillRect(px, y, step * 0.34, h);
  for (let py = y; py < y + h; py += step) ctx.fillRect(x, py, w, step * 0.32);
  const goldW = Math.max(0.8, 0.008 * S);
  for (let px = x + step * 0.55; px < x + w; px += step) strokeSeg(ctx, px, y, px, y + h, "rgba(217, 160, 67, 0.65)", goldW);
  for (let py = y + step * 0.55; py < y + h; py += step) strokeSeg(ctx, x, py, x + w, py, "rgba(217, 160, 67, 0.65)", goldW);
}

function drawBandTee(ctx: CanvasRenderingContext2D, itemId: string, m: TorsoMetrics): void {
  const { cx, topY, h, halfS, halfH, collarDip, S, ink } = m;
  const palettes: Record<string, { body: string; rib: string }> = {
    "tee-pulsar": { body: "#272932", rib: "#1d1f27" },
    "tee-starburst": { body: "#3d4656", rib: "#2d3542" },
    "tee-riot-heart": { body: "#7d293b", rib: "#5e1c2b" },
    "tee-checker-punk": { body: "#25252b", rib: "#1a1920" },
    "tee-moon-shoegaze": { body: "#3b2847", rib: "#2a1b34" },
  };
  const pal = palettes[itemId];
  if (!pal) return;

  drawSleeves(ctx, m, "short", pal.body);

  drawTorsoShell(ctx, m, pal.body, () => {
    const gy = topY + collarDip + (h - collarDip) * 0.5;
    const gw = halfS * 1.15;

    if (itemId === "tee-pulsar") {
      const rowSpan = Math.min(0.086 * S, h * 0.44);
      const startY = gy - rowSpan * 0.48;
      ctx.strokeStyle = "#ebe5d8";
      ctx.lineWidth = Math.max(1.1, ink * 0.58);
      for (let r = 0; r < 5; r++) {
        const yBase = startY + (r / 4) * rowSpan;
        const amp = (0.015 + (r % 3) * 0.006) * S;
        const hl = gw * 0.62;
        ctx.beginPath();
        ctx.moveTo(cx - hl, yBase);
        ctx.lineTo(cx - hl * 0.45, yBase);
        ctx.lineTo(cx - hl * 0.25, yBase - amp * 0.7);
        ctx.lineTo(cx - hl * 0.08, yBase - amp * 0.25);
        ctx.lineTo(cx + hl * 0.04, yBase - amp * 1.25);
        ctx.lineTo(cx + hl * 0.22, yBase - amp * 0.2);
        ctx.lineTo(cx + hl * 0.42, yBase - amp * 0.6);
        ctx.lineTo(cx + hl * 0.62, yBase);
        ctx.lineTo(cx + hl, yBase);
        ctx.stroke();
      }
    } else if (itemId === "tee-starburst") {
      const rayR = Math.min(0.085 * S, h * 0.42);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        strokeSeg(ctx, cx + Math.cos(a) * rayR * 0.35, gy + Math.sin(a) * rayR * 0.35, cx + Math.cos(a) * rayR, gy + Math.sin(a) * rayR, "rgba(217, 160, 67, 0.72)", Math.max(1.1, ink * 0.55));
      }
      const bz = Math.min(0.056 * S, h * 0.3);
      fillPoly(ctx, [
        [cx + bz * 0.22, gy - bz],
        [cx - bz * 0.42, gy + bz * 0.06],
        [cx + bz * 0.02, gy + bz * 0.06],
        [cx - bz * 0.22, gy + bz],
        [cx + bz * 0.45, gy - bz * 0.08],
        [cx + bz * 0.02, gy - bz * 0.08],
      ], "#d9a043", Math.max(1, ink * 0.55));
    } else if (itemId === "tee-riot-heart") {
      const hr = Math.min(0.052 * S, h * 0.27);
      ctx.fillStyle = "#ebe2cf";
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, ink * 0.58);
      ctx.beginPath();
      ctx.moveTo(cx, gy + hr * 0.92);
      ctx.bezierCurveTo(cx - hr * 1.4, gy + hr * 0.15, cx - hr * 1.15, gy - hr * 0.95, cx, gy - hr * 0.28);
      ctx.bezierCurveTo(cx + hr * 1.15, gy - hr * 0.95, cx + hr * 1.4, gy + hr * 0.15, cx, gy + hr * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      strokeSeg(ctx, cx - hr * 1.05, gy + hr * 0.42, cx + hr * 1.05, gy - hr * 0.36, "#cfd6e0", Math.max(1.4, ink * 0.72));
      drawDot(ctx, cx - hr * 1.02, gy + hr * 0.41, Math.max(1.6, 0.013 * S), "#cfd6e0", Math.max(0.8, ink * 0.45));
    } else if (itemId === "tee-checker-punk") {
      const cell = Math.max(4, Math.min(0.028 * S, h * 0.14));
      const bandTop = gy - cell;
      const cols = Math.ceil((halfH * 2.2) / cell);
      const startX = cx - cols * cell * 0.5;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#ebe2cf" : "#15141a";
          ctx.fillRect(startX + c * cell, bandTop + r * cell, cell + 0.5, cell + 0.5);
        }
      }
      const edgeW = Math.max(0.9, ink * 0.5);
      strokeSeg(ctx, cx - halfH * 1.1, bandTop, cx + halfH * 1.1, bandTop, INK, edgeW);
      strokeSeg(ctx, cx - halfH * 1.1, bandTop + cell * 2, cx + halfH * 1.1, bandTop + cell * 2, INK, edgeW);
      const starR = Math.min(0.042 * S, h * 0.22);
      drawFivePointStar(ctx, cx, gy, starR, starR * 0.44, "#c43b4e", Math.max(1, ink * 0.55));
    } else if (itemId === "tee-moon-shoegaze") {
      const haloR = Math.min(0.068 * S, h * 0.34);
      ctx.strokeStyle = "rgba(217, 147, 170, 0.42)";
      ctx.lineWidth = Math.max(1.4, 0.016 * S);
      ctx.beginPath();
      ctx.arc(cx, gy, haloR, 0, Math.PI * 2);
      ctx.stroke();

      const mr = haloR * 0.66;
      ctx.fillStyle = "#d993aa";
      ctx.beginPath();
      ctx.arc(cx - mr * 0.1, gy, mr, 0, Math.PI * 2);
      ctx.arc(cx + mr * 0.36, gy - mr * 0.12, mr * 0.82, 0, Math.PI * 2, true);
      ctx.fill("evenodd");

      for (const [dx, dy, r] of [
        [-haloR * 0.72, -haloR * 0.38, 0.011 * S],
        [haloR * 0.74, -haloR * 0.26, 0.009 * S],
        [haloR * 0.52, haloR * 0.58, 0.01 * S],
      ]) {
        drawDot(ctx, cx + dx, gy + dy, Math.max(1.1, r), "#f2dde4");
      }
    }
  });

  drawCrewCollarRib(ctx, m, pal.rib);
}

function drawStripedSweater(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, h, halfH } = m;
  const stripeH = Math.max(4, h * 0.21);

  drawSleeves(ctx, m, "long", "#822d40", {
    cuffColor: "#2b2d36",
    drawPattern: (_side, _sx, sy, _ex, ey) => {
      ctx.fillStyle = "#2b2d36";
      for (let y = sy - stripeH; y <= ey + stripeH; y += stripeH * 2) ctx.fillRect(cx - halfH * 2.4, y, halfH * 4.8, stripeH);
    },
  });

  drawTorsoShell(ctx, m, "#822d40", () => {
    ctx.fillStyle = "#2b2d36";
    for (let i = 0; i < 6; i += 2) ctx.fillRect(cx - halfH * 1.1, topY + i * stripeH, halfH * 2.2, stripeH);
  });

  drawRibbedHem(ctx, m, "#2b2d36");
  drawCrewCollarRib(ctx, m, "#2b2d36");
}

function drawPlaidFlannel(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfS, halfH, neckHalf, collarDip, S, ink } = m;

  drawSleeves(ctx, m, "long", "#8c2f3f", {
    cuffColor: "#732432",
    drawPattern: (_side, sx, sy, ex, ey) => {
      const minX = Math.min(sx, ex) - 0.04 * S;
      const maxX = Math.max(sx, ex) + 0.04 * S;
      drawPlaidGrid(ctx, minX, sy - 0.02 * S, maxX - minX, ey - sy + 0.05 * S, S);
    },
  });

  drawTorsoShell(ctx, m, "#ebe3d2", () => {
    const gapTop = Math.max(0.018 * S, neckHalf * 0.28);
    const gapBot = Math.max(0.03 * S, halfH * 0.24);
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + side * gapTop, topY);
      ctx.lineTo(cx + side * halfH * 1.15, topY);
      ctx.lineTo(cx + side * halfH * 1.15, botY + 0.05 * S);
      ctx.lineTo(cx + side * gapBot, botY + 0.05 * S);
      ctx.closePath();
      ctx.fillStyle = "#8c2f3f";
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawPlaidGrid(ctx, cx - halfH * 1.15, topY, halfH * 2.3, h + 0.05 * S, S);
      ctx.restore();
      ctx.lineWidth = Math.max(1, ink * 0.65);
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    const colY = topY + collarDip * 0.55;
    for (const side of [-1, 1] as const) {
      fillPoly(ctx, [
        [cx + side * neckHalf * 0.9, topY],
        [cx + side * halfS * 0.46, colY + 0.032 * S],
        [cx + side * gapTop, colY + 0.008 * S],
      ], "#8c2f3f", Math.max(1, ink * 0.65));
    }
  });
}

function drawMotoJacket(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, h, halfS, halfH, neckHalf, S, ink } = m;
  const effBotY = topY + h * 0.9;
  const effH = effBotY - topY;

  drawSleeves(ctx, m, "long", "#262730", {
    drawPattern: (side, sx, sy, ex, ey) => {
      strokeSeg(ctx, (sx + ex) * 0.5, sy + 0.02 * S, ex - side * 0.012 * S, ey - 0.03 * S, "rgba(255,255,255,0.12)", Math.max(1.2, 0.015 * S));
    },
  });

  drawTorsoShell(ctx, m, "#262730", () => {
    fillPoly(ctx, [[cx - neckHalf * 0.72, topY], [cx + neckHalf * 0.72, topY], [cx + 0.01 * S, topY + effH * 0.36]], "#191920");

    for (const [side, tipX, tipY, midX, midY] of [
      [-1, cx - halfS * 0.56, topY + effH * 0.28, cx - halfS * 0.18, topY + effH * 0.44],
      [1, cx + halfS * 0.52, topY + effH * 0.26, cx + halfS * 0.18, topY + effH * 0.42],
    ] as const) {
      fillPoly(ctx, [[cx + side * neckHalf * 0.72, topY], [tipX, tipY], [midX, midY], [cx + 0.01 * S, topY + effH * 0.34]], "#323440", Math.max(1, ink * 0.65));
    }

    strokeSeg(ctx, cx + 0.01 * S, topY + effH * 0.34, cx + halfH * 0.22, effBotY + 0.01 * S, "#c4ccd6", Math.max(1.4, 0.016 * S));
    strokeSeg(ctx, cx - halfH * 0.58, topY + effH * 0.58, cx - halfH * 0.22, topY + effH * 0.72, "#c4ccd6", Math.max(1.1, 0.012 * S));

    const studR = Math.max(1.4, 0.012 * S);
    drawDot(ctx, cx - halfS * 0.44, topY + effH * 0.27, studR, "#c4ccd6", Math.max(0.7, ink * 0.45));
    drawDot(ctx, cx + halfS * 0.4, topY + effH * 0.25, studR, "#c4ccd6", Math.max(0.7, ink * 0.45));
  }, { botY: effBotY });
}

function drawOpenCardigan(
  ctx: CanvasRenderingContext2D,
  m: TorsoMetrics,
  opts: { body: string; trim: string; rib: string; btn: string; drawDetail?: () => void }
): void {
  const { cx, topY, botY, h, halfH, neckHalf, S, ink } = m;
  drawSleeves(ctx, m, "long", opts.body, { cuffColor: opts.trim });
  drawTorsoShell(ctx, m, "#efe6d5", () => {
    const vBotY = topY + h * 0.55;
    for (const side of [-1, 1] as const) {
      fillPoly(ctx, [
        [cx + side * neckHalf * 0.72, topY],
        [cx + side * halfH * 1.15, topY],
        [cx + side * halfH * 1.15, botY + 0.05 * S],
        [cx, botY + 0.05 * S],
        [cx, vBotY],
      ], opts.body);
      for (let k = 1; k <= 2; k++) {
        const rx = cx + side * halfH * 0.27 * k;
        strokeSeg(ctx, rx, topY + h * 0.16, rx, botY, opts.rib, Math.max(1, ink * 0.5));
      }
    }
    for (const [w, col] of [[Math.max(2.4, 0.028 * S), opts.trim], [Math.max(1, ink * 0.6), INK]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(cx - neckHalf * 0.68, topY);
      ctx.lineTo(cx, vBotY);
      ctx.lineTo(cx + neckHalf * 0.68, topY);
      ctx.moveTo(cx, vBotY);
      ctx.lineTo(cx, botY + 0.04 * S);
      ctx.stroke();
    }
    opts.drawDetail?.();
    const btnR = Math.max(1.6, 0.014 * S);
    for (const frac of [0.6, 0.75, 0.9]) drawDot(ctx, cx, topY + h * frac, btnR, opts.btn, Math.max(0.8, ink * 0.45));
  });
  drawRibbedHem(ctx, m, opts.trim);
}

function drawChunkyCardigan(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  drawOpenCardigan(ctx, m, { body: "#64735a", trim: "#505d47", rib: "rgba(42, 50, 38, 0.25)", btn: "#c9a24b" });
}

function drawHoodieZine(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfH, neckHalf, collarDip, S, ink } = m;

  drawSleeves(ctx, m, "long", "#2f323c", { cuffColor: "#242730" });

  drawTorsoShell(ctx, m, "#2f323c", () => {
    strokeSeg(ctx, cx, topY + collarDip * 0.6, cx, botY + 0.04 * S, "#191b22", Math.max(1.5, 0.017 * S));

    const pktW = halfH * 0.92;
    const pktTop = topY + h * 0.56;
    const pktBot = botY - 0.018 * S;
    fillPoly(ctx, [[cx - pktW * 0.62, pktTop], [cx + pktW * 0.62, pktTop], [cx + pktW * 0.92, pktBot], [cx - pktW * 0.92, pktBot]], "#262932", Math.max(1, ink * 0.62));

    ctx.strokeStyle = "#ebe3d2";
    ctx.lineWidth = Math.max(1.3, 0.014 * S);
    for (const side of [-1, 1] as const) {
      const dx = cx + side * neckHalf * 0.24;
      ctx.beginPath();
      ctx.moveTo(dx, topY + collarDip * 0.72);
      ctx.quadraticCurveTo(dx + side * 0.006 * S, topY + h * 0.34, dx + side * 0.002 * S, topY + h * 0.46);
      ctx.stroke();
    }
  });

  drawRibbedHem(ctx, m, "#242730");

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf * 1.05, topY + 0.004 * S);
  ctx.quadraticCurveTo(cx, topY + collarDip * 1.45, cx + neckHalf * 1.05, topY + 0.004 * S);
  ctx.lineWidth = Math.max(3, 0.036 * S);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = Math.max(1.8, 0.022 * S);
  ctx.strokeStyle = "#3c404d";
  ctx.stroke();
  ctx.restore();
}

function drawArgyleVest(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfH, neckHalf, collarDip, S, ink } = m;

  drawSleeves(ctx, m, "long", "#ebe2cf", { cuffColor: "#dad0ba" });

  drawTorsoShell(ctx, m, "#7c293b", () => {
    const dw = Math.max(8, halfH * 0.48);
    const dh = Math.max(8, h * 0.44);
    for (let row = 0; row < 3; row++) {
      for (let col = -2; col <= 2; col++) {
        const dx = cx + col * dw + (row % 2 === 1 ? dw * 0.5 : 0);
        const dy = topY + h * 0.25 + row * dh;
        fillPoly(ctx, [[dx, dy - dh * 0.48], [dx + dw * 0.48, dy], [dx, dy + dh * 0.48], [dx - dw * 0.48, dy]], (row + col) % 2 === 0 ? "#d49b42" : "rgba(235, 226, 207, 0.28)");
      }
    }

    const lineW = Math.max(0.8, 0.008 * S);
    for (let i = -3; i <= 3; i++) {
      const ox = cx + i * dw * 0.72;
      strokeSeg(ctx, ox - h, topY, ox + h, botY + 0.04 * S, "rgba(235, 226, 207, 0.62)", lineW);
      strokeSeg(ctx, ox + h, topY, ox - h, botY + 0.04 * S, "rgba(235, 226, 207, 0.62)", lineW);
    }

    fillPoly(ctx, [[cx - neckHalf * 0.85, topY], [cx + neckHalf * 0.85, topY], [cx, topY + collarDip + h * 0.22]], "#ebe2cf", Math.max(1.2, ink * 0.72));
  }, { sleeveless: true });

  drawRibbedHem(ctx, m, "#5a1c2a");
}

function drawDenimVest(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfS, halfH, neckHalf, collarDip, S, ink } = m;

  drawTorsoShell(ctx, m, "#3d5578", () => {
    ctx.fillStyle = "#4d6991";
    ctx.fillRect(cx - halfH * 0.55, topY + h * 0.14, halfH * 1.1, h * 0.72);

    ctx.setLineDash([Math.max(2, 0.016 * S), Math.max(1.5, 0.012 * S)]);
    strokeSeg(ctx, cx - 0.016 * S, topY + collarDip, cx - 0.016 * S, botY + 0.04 * S, "rgba(212, 155, 66, 0.7)", Math.max(0.9, ink * 0.45));
    strokeSeg(ctx, cx + 0.016 * S, topY + collarDip, cx + 0.016 * S, botY + 0.04 * S, "rgba(212, 155, 66, 0.7)", Math.max(0.9, ink * 0.45));
    ctx.setLineDash([]);

    const pktW = halfS * 0.36;
    const pktH = h * 0.25;
    const pktY = topY + h * 0.36;
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = "#364c6c";
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(0.9, ink * 0.52);
      ctx.beginPath();
      ctx.roundRect(cx + side * halfS * 0.45 - pktW * 0.5, pktY, pktW, pktH, 0.008 * S);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = "#b83a4b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.8, ink * 0.48);
    ctx.beginPath();
    ctx.roundRect(cx - halfH * 0.62, topY + h * 0.68, halfS * 0.32, h * 0.16, 0.006 * S);
    ctx.fill();
    ctx.stroke();

    drawFivePointStar(ctx, cx + halfH * 0.44, topY + h * 0.75, Math.min(0.022 * S, h * 0.12), Math.min(0.01 * S, h * 0.055), "#d49b42", Math.max(0.8, ink * 0.45));

    const btnR = Math.max(1.4, 0.012 * S);
    for (const frac of [0.35, 0.6, 0.85]) drawDot(ctx, cx, topY + h * frac, btnR, "#c9a24b", Math.max(0.7, ink * 0.42));

    for (const side of [-1, 1] as const) {
      fillPoly(ctx, [[cx + side * neckHalf * 0.9, topY], [cx + side * halfS * 0.44, topY + collarDip + 0.026 * S], [cx + side * 0.018 * S, topY + collarDip * 0.9]], "#4d6991", Math.max(1, ink * 0.62));
    }
  }, { sleeveless: true });
}

function drawPierFishermanKnit(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, halfH, neckHalf, collarDip, S, ink } = m;

  drawSleeves(ctx, m, "long", "#efe6d5", {
    cuffColor: "#dfd2ba",
    drawPattern: (side, sx, sy, ex, ey) => {
      const mx = (sx + ex) * 0.5;
      strokeSeg(ctx, mx - side * 0.008 * S, sy + 0.02 * S, ex - side * 0.014 * S, ey - 0.02 * S, "rgba(155, 138, 112, 0.36)", Math.max(1, ink * 0.52));
    },
  });

  drawTorsoShell(ctx, m, "#efe6d5", () => {
    const ribCol = "rgba(150, 132, 104, 0.42)";
    const ribW = Math.max(0.9, ink * 0.5);
    for (let i = -3; i <= 3; i++) {
      const rx = cx + (i / 3.4) * halfH * 0.88;
      strokeSeg(ctx, rx, topY + collarDip * 0.5, rx, botY, ribCol, ribW);
    }

    // Chunky cable-knit rope braids along center and side columns
    const cableCol = "rgba(132, 113, 86, 0.48)";
    const hiCol = "rgba(255, 252, 245, 0.72)";
    const step = Math.max(4, 0.036 * S);
    for (const colX of [cx - halfH * 0.38, cx, cx + halfH * 0.38]) {
      const cw = 0.018 * S;
      for (let y = topY + collarDip * 0.75; y < botY - 0.02 * S; y += step) {
        strokeSeg(ctx, colX - cw, y, colX + cw, y + step * 0.75, cableCol, Math.max(1.1, ink * 0.58));
        strokeSeg(ctx, colX + cw * 0.7, y, colX - cw * 0.7, y + step * 0.75, hiCol, Math.max(0.9, ink * 0.45));
      }
    }
  });

  drawRibbedHem(ctx, m, "#dfd2ba");

  // Rolled turtleneck collar hugging neckX, neckY
  const colH = Math.max(0.038 * S, collarDip * 1.15);
  const colW = neckHalf * 0.94;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - colW, topY - colH * 0.35);
  ctx.quadraticCurveTo(cx, topY + colH * 0.15, cx + colW, topY - colH * 0.35);
  ctx.quadraticCurveTo(cx + colW * 1.06, topY + colH * 0.45, cx + colW * 0.96, topY + colH * 0.72);
  ctx.quadraticCurveTo(cx, topY + colH * 1.15, cx - colW * 0.96, topY + colH * 0.72);
  ctx.quadraticCurveTo(cx - colW * 1.06, topY + colH * 0.45, cx - colW, topY - colH * 0.35);
  ctx.closePath();
  ctx.fillStyle = "#efe6d5";
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Subtle rolled knit crease + rib ticks
  ctx.strokeStyle = "rgba(145, 127, 98, 0.45)";
  ctx.lineWidth = Math.max(0.9, ink * 0.48);
  for (let i = -2; i <= 2; i++) {
    const rx = cx + (i / 2.6) * colW * 0.78;
    const curve = (1 - (i / 2.6) ** 2) * colH * 0.25;
    strokeSeg(ctx, rx, topY - colH * 0.14 + curve, rx, topY + colH * 0.65 + curve, "rgba(145, 127, 98, 0.45)", Math.max(0.9, ink * 0.48));
  }
  ctx.restore();
}

function drawCoinBleachTee(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfH, collarDip, S, ink } = m;

  drawSleeves(ctx, m, "short", "#22253a", {
    drawPattern: (side, sx, sy, ex, ey) => {
      if (side === -1) {
        drawDot(ctx, (sx + ex) * 0.52, (sy + ey) * 0.56, Math.max(1.6, 0.018 * S), "#efe6d5");
      }
    },
  });

  drawTorsoShell(ctx, m, "#22253a", () => {
    const gy = topY + collarDip + (h - collarDip) * 0.52;

    // Warm bleached halo edge behind main splatter blobs
    const drawSplat = (ox: number, oy: number, rx: number, ry: number, rot: number) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = "rgba(214, 184, 150, 0.34)";
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.24, ry * 1.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#efe6d5";
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(rx * 0.62, -ry * 0.28, rx * 0.52, ry * 0.45, 0.4, 0, Math.PI * 2);
      ctx.ellipse(-rx * 0.55, ry * 0.36, rx * 0.44, ry * 0.38, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawSplat(cx - halfH * 0.28, gy + h * 0.08, halfH * 0.3, h * 0.16, -0.35);
    drawSplat(cx + halfH * 0.34, gy - h * 0.14, halfH * 0.2, h * 0.11, 0.42);

    for (const [dx, dy, r] of [
      [-halfH * 0.58, -h * 0.12, 0.013 * S],
      [halfH * 0.12, h * 0.22, 0.015 * S],
      [halfH * 0.58, h * 0.16, 0.011 * S],
      [-halfH * 0.04, -h * 0.24, 0.01 * S],
      [-halfH * 0.52, h * 0.28, 0.012 * S],
    ]) {
      drawDot(ctx, cx + dx, gy + dy, Math.max(1.2, r), "#efe6d5");
    }
  });

  drawCrewCollarRib(ctx, m, "#181a2b");

  // Silver safety-pin hem accent on front-right hem
  const pinX = cx + halfH * 0.56;
  const pinY = botY - 0.012 * S;
  const pinW = Math.max(5, 0.052 * S);
  const pinH = Math.max(2.2, 0.018 * S);
  ctx.save();
  ctx.translate(pinX, pinY);
  ctx.rotate(-0.18);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.2, ink * 1.1);
  ctx.beginPath();
  ctx.roundRect(-pinW * 0.5, -pinH * 0.5, pinW, pinH, pinH * 0.5);
  ctx.stroke();
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = Math.max(1.1, ink * 0.58);
  ctx.stroke();
  drawDot(ctx, pinW * 0.44, 0, Math.max(1.4, 0.01 * S), "#cbd5e1", Math.max(0.7, ink * 0.4));
  ctx.restore();
}

function drawBotanMossCardigan(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, h, halfS, S, ink } = m;
  drawOpenCardigan(ctx, m, {
    body: "#4a6b4f",
    trim: "#38533c",
    rib: "rgba(28, 44, 30, 0.28)",
    btn: "#9c6b3f",
    drawDetail: () => {
      const sx = cx + halfS * 0.46;
      const sy = topY + h * 0.42;
      const sprigH = Math.min(0.052 * S, h * 0.25);
      strokeSeg(ctx, sx - sprigH * 0.2, sy + sprigH * 0.45, sx + sprigH * 0.22, sy - sprigH * 0.45, "#cfe3b4", Math.max(1, ink * 0.52));
      for (const [lx, ly, ang] of [[-0.08, 0.16, -0.75], [0.14, 0.08, 0.65], [-0.02, -0.14, -0.68], [0.18, -0.22, 0.58]]) {
        ctx.save();
        ctx.translate(sx + lx * sprigH, sy + ly * sprigH);
        ctx.rotate(ang);
        ctx.fillStyle = "#8eb87c";
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(0.7, ink * 0.38);
        ctx.beginPath();
        ctx.ellipse(0, 0, sprigH * 0.22, sprigH * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    },
  });
}

function drawCineVarsityJacket(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, botY, h, halfS, halfH, neckHalf, collarDip, hemDip, S, ink } = m;

  // Cream bomber sleeves with striped burgundy-and-cream ribbed cuffs
  drawSleeves(ctx, m, "long", "#efe6d5", {
    cuffColor: "#7f2d3e",
    drawPattern: (side, _sx, _sy, ex, ey) => {
      const cuffBand = 0.028 * S;
      const inCuffX = cx + side * (halfS + 0.104 * S * 0.32);
      const inCuffY = ey + h * 0.12;
      strokeSeg(ctx, ex - side * 0.004 * S, ey - cuffBand * 0.18, inCuffX - side * 0.004 * S, inCuffY - cuffBand * 0.18, "#efe6d5", Math.max(1.2, 0.009 * S));
    },
  });

  drawTorsoShell(ctx, m, "#7f2d3e", () => {
    // Center snap placket & buttons
    strokeSeg(ctx, cx, topY + collarDip * 0.7, cx, botY + 0.04 * S, "#5d1f2d", Math.max(1.4, 0.016 * S));
    const btnR = Math.max(1.5, 0.013 * S);
    for (const frac of [0.3, 0.48, 0.66, 0.84]) {
      drawDot(ctx, cx, topY + h * frac, btnR, "#efe6d5", Math.max(0.8, ink * 0.45));
    }

    // Cream angled welt pockets
    const pktW = Math.max(1.5, 0.015 * S);
    for (const side of [-1, 1] as const) {
      const x1 = cx + side * halfH * 0.62;
      const y1 = topY + h * 0.6;
      const x2 = cx + side * halfH * 0.32;
      const y2 = topY + h * 0.75;
      strokeSeg(ctx, x1, y1, x2, y2, INK, pktW + ink * 0.65);
      strokeSeg(ctx, x1, y1, x2, y2, "#efe6d5", pktW);
    }

    // Small retro varsity cream chest crest
    const patchX = cx + halfS * 0.44;
    const patchY = topY + h * 0.33;
    const pr = Math.min(0.025 * S, h * 0.13);
    drawFivePointStar(ctx, patchX, patchY, pr, pr * 0.46, "#efe6d5", Math.max(0.8, ink * 0.45));
  });

  // Striped ribbed hem
  drawRibbedHem(ctx, m, "#7f2d3e");
  const bandH = 0.026 * S;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - halfH * 0.98, botY - bandH * 0.5);
  ctx.quadraticCurveTo(cx, botY + hemDip - bandH * 0.5, cx + halfH * 0.98, botY - bandH * 0.5);
  ctx.lineWidth = Math.max(1.2, 0.009 * S);
  ctx.strokeStyle = "#efe6d5";
  ctx.stroke();
  ctx.restore();

  // Striped ribbed collar
  drawCrewCollarRib(ctx, m, "#7f2d3e");
  const startY = topY + 0.004 * S;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - neckHalf * 0.94, startY);
  ctx.quadraticCurveTo(cx, startY + collarDip, cx + neckHalf * 0.94, startY);
  ctx.lineWidth = Math.max(1, 0.007 * S);
  ctx.strokeStyle = "#efe6d5";
  ctx.stroke();
  ctx.restore();
}

function drawHillStarSweater(ctx: CanvasRenderingContext2D, m: TorsoMetrics): void {
  const { cx, topY, h, halfS, halfH, collarDip, S } = m;

  drawSleeves(ctx, m, "long", "#1f2540", {
    cuffColor: "#151a30",
    drawPattern: (side, sx, sy, ex, ey) => {
      drawDot(ctx, (sx + ex) * 0.5 - side * 0.004 * S, (sy + ey) * 0.52, Math.max(1.1, 0.011 * S), "#d4a23e");
      drawDot(ctx, (sx + ex) * 0.55 + side * 0.006 * S, (sy + ey) * 0.66, Math.max(0.9, 0.008 * S), "#efe6d5");
    },
  });

  drawTorsoShell(ctx, m, "#1f2540", () => {
    const gy = topY + collarDip + (h - collarDip) * 0.5;
    const w = halfS * 0.85;
    const spanH = h * 0.32;
    const chains: ReadonlyArray<ReadonlyArray<readonly [number, number, string]>> = [
      [[cx - w * 0.72, gy - spanH * 0.45, "#efe6d5"], [cx - w * 0.32, gy - spanH * 0.68, "#d4a23e"], [cx - w * 0.05, gy - spanH * 0.25, "#efe6d5"], [cx - w * 0.44, gy + spanH * 0.22, "#d4a23e"]],
      [[cx + w * 0.22, gy - spanH * 0.48, "#d4a23e"], [cx + w * 0.68, gy - spanH * 0.2, "#efe6d5"], [cx + w * 0.48, gy + spanH * 0.42, "#d4a23e"], [cx + w * 0.05, gy + spanH * 0.55, "#efe6d5"]],
    ];
    const lineW = Math.max(0.8, 0.007 * S);
    for (const chain of chains) {
      for (let i = 0; i < chain.length - 1; i++) {
        strokeSeg(ctx, chain[i][0], chain[i][1], chain[i + 1][0], chain[i + 1][1], "rgba(212, 162, 62, 0.55)", lineW);
      }
      for (const [sx, sy, col] of chain) drawDot(ctx, sx, sy, Math.max(1.3, 0.012 * S), col);
    }
    for (const [dx, dy] of [[-halfH * 0.14, -spanH * 0.8], [halfH * 0.7, -spanH * 0.7], [-halfH * 0.62, spanH * 0.68]]) {
      drawDot(ctx, cx + dx, gy + dy, Math.max(0.9, 0.008 * S), "rgba(239, 230, 213, 0.75)");
    }
  });

  drawRibbedHem(ctx, m, "#151a30");
  drawCrewCollarRib(ctx, m, "#151a30");
}

export function drawTopWearable(ctx: CanvasRenderingContext2D, itemId: string, g: DrawGeom): void {
  const m = getTorsoMetrics(g);

  if (
    itemId === "tee-pulsar" ||
    itemId === "tee-starburst" ||
    itemId === "tee-riot-heart" ||
    itemId === "tee-checker-punk" ||
    itemId === "tee-moon-shoegaze"
  ) {
    drawBandTee(ctx, itemId, m);
    return;
  }

  switch (itemId) {
    case "top-striped-sweater":
      drawStripedSweater(ctx, m);
      return;
    case "top-plaid-flannel":
      drawPlaidFlannel(ctx, m);
      return;
    case "top-moto-jacket":
      drawMotoJacket(ctx, m);
      return;
    case "top-chunky-cardigan":
      drawChunkyCardigan(ctx, m);
      return;
    case "top-hoodie-zine":
      drawHoodieZine(ctx, m);
      return;
    case "top-argyle-vest":
      drawArgyleVest(ctx, m);
      return;
    case "top-denim-vest":
      drawDenimVest(ctx, m);
      return;
    case "pier-fisherman-knit":
      drawPierFishermanKnit(ctx, m);
      return;
    case "coin-bleach-tee":
      drawCoinBleachTee(ctx, m);
      return;
    case "botan-moss-cardigan":
      drawBotanMossCardigan(ctx, m);
      return;
    case "cine-varsity-jacket":
      drawCineVarsityJacket(ctx, m);
      return;
    case "hill-star-sweater":
      drawHillStarSweater(ctx, m);
      return;
  }
}
