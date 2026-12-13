import { INK, type DrawGeom } from "./shared";

export function drawEyewear(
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
    return;
  }

  if (itemId === "cine-3d-glasses") {
    ctx.save();
    const frameW = span * 1.46;
    const frameH = span * 0.54;
    const halfW = frameW * 0.5;
    const halfH = frameH * 0.5;
    const armLen = span * 0.28;
    const armH = frameH * 0.34;
    const lineW = Math.max(1.4, ink * 0.82);

    // Retro aged-cream cardboard temple arms
    ctx.fillStyle = "#e3d6be";
    ctx.strokeStyle = INK;
    ctx.lineWidth = lineW;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(ex + side * halfW, ey - halfH * 0.65);
      ctx.lineTo(ex + side * (halfW + armLen), ey - halfH * 0.82);
      ctx.lineTo(ex + side * (halfW + armLen), ey - halfH * 0.82 + armH);
      ctx.lineTo(ex + side * halfW, ey - halfH * 0.65 + armH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Main aged-cream cardboard front frame with triangular nose notch
    ctx.beginPath();
    ctx.moveTo(ex - halfW + 0.01 * S, ey - halfH);
    ctx.lineTo(ex + halfW - 0.01 * S, ey - halfH);
    ctx.quadraticCurveTo(ex + halfW, ey - halfH, ex + halfW, ey - halfH + 0.01 * S);
    ctx.lineTo(ex + halfW * 0.96, ey + halfH * 0.72);
    ctx.quadraticCurveTo(ex + halfW * 0.92, ey + halfH, ex + halfW * 0.72, ey + halfH);
    ctx.lineTo(ex + span * 0.14, ey + halfH);
    ctx.lineTo(ex, ey + halfH * 0.24);
    ctx.lineTo(ex - span * 0.14, ey + halfH);
    ctx.lineTo(ex - halfW * 0.72, ey + halfH);
    ctx.quadraticCurveTo(ex - halfW * 0.92, ey + halfH, ex - halfW * 0.96, ey + halfH * 0.72);
    ctx.lineTo(ex - halfW, ey - halfH + 0.01 * S);
    ctx.quadraticCurveTo(ex - halfW, ey - halfH, ex - halfW + 0.01 * S, ey - halfH);
    ctx.closePath();

    ctx.fillStyle = "#efe6d5";
    ctx.fill();
    ctx.lineWidth = lineW;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Subtle cardboard hinge crease ticks
    ctx.strokeStyle = "rgba(24, 20, 30, 0.28)";
    ctx.lineWidth = Math.max(0.8, ink * 0.42);
    for (const side of [-1, 1] as const) {
      const fx = ex + side * (halfW - 0.008 * S);
      ctx.beginPath();
      ctx.moveTo(fx, ey - halfH * 0.7);
      ctx.lineTo(fx, ey + halfH * 0.4);
      ctx.stroke();
    }

    // Translucent crimson-red left lens & cyan-blue right lens
    const lensW = span * 0.5;
    const lensH = frameH * 0.62;
    const lenses: ReadonlyArray<readonly [number, string]> = [
      [lx, "rgba(220, 38, 38, 0.52)"],
      [rx, "rgba(34, 211, 238, 0.52)"],
    ];
    for (const [cx, tint] of lenses) {
      ctx.beginPath();
      ctx.roundRect(cx - lensW * 0.5, ey - lensH * 0.52, lensW, lensH, 0.01 * S);
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.lineWidth = Math.max(1.1, ink * 0.62);
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Crisp cellophane glare
      ctx.beginPath();
      ctx.moveTo(cx - lensW * 0.26, ey - lensH * 0.3);
      ctx.lineTo(cx - lensW * 0.06, ey + lensH * 0.22);
      ctx.lineWidth = Math.max(1, 0.01 * S);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// LAYER 5: HEADWEAR ITEMS (zero-float skull-hugging rim at headY + 0.03 * S)
// ---------------------------------------------------------------------------

