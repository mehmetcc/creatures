import { INK, type DrawGeom } from "./shared";

export function drawHeadwear(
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
    return;
  }

  if (itemId === "tric-trucker-cap") {
    ctx.save();
    const crownH = 0.165 * S;

    // 1. Charcoal mesh back dome hugging rimY
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.98, rimY);
    ctx.bezierCurveTo(
      hx - half * 1.02,
      rimY - crownH * 0.96,
      hx - half * 0.25,
      rimY - crownH * 1.05,
      hx + half * 0.1,
      rimY - crownH
    );
    ctx.bezierCurveTo(
      hx + half * 0.72,
      rimY - crownH * 0.92,
      hx + half * 1.02,
      rimY - crownH * 0.45,
      hx + half * 0.98,
      rimY
    );
    ctx.quadraticCurveTo(hx, rimY + rimDip * 0.85, hx - half * 0.98, rimY);
    ctx.closePath();

    ctx.fillStyle = "#2a2d36";
    ctx.fill();

    // Subtle trucker mesh texture on back half
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(180, 190, 208, 0.22)";
    ctx.lineWidth = Math.max(0.8, ink * 0.42);
    const step = Math.max(3.5, 0.028 * S);
    for (let x = hx - half * 1.1; x < hx + half * 0.2; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, rimY - crownH * 1.1);
      ctx.lineTo(x - crownH * 0.4, rimY + rimDip);
      ctx.stroke();
    }
    for (let y = rimY - crownH; y < rimY + rimDip; y += step) {
      ctx.beginPath();
      ctx.moveTo(hx - half * 1.1, y);
      ctx.lineTo(hx + half * 0.1, y);
      ctx.stroke();
    }

    // 2. Aged cream structured front panel
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.24, rimY + rimDip);
    ctx.quadraticCurveTo(
      hx - half * 0.34,
      rimY - crownH * 0.72,
      hx + half * 0.08,
      rimY - crownH * 1.04
    );
    ctx.lineTo(hx + half * 1.12, rimY - crownH * 0.9);
    ctx.lineTo(hx + half * 1.12, rimY + rimDip);
    ctx.closePath();

    ctx.fillStyle = "#ebe1cb";
    ctx.fill();
    ctx.lineWidth = Math.max(1, ink * 0.65);
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();

    // Outer cap crown ink outline
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Top crown button
    ctx.fillStyle = "#23252d";
    ctx.beginPath();
    ctx.ellipse(hx + half * 0.04, rimY - crownH * 0.99, 0.022 * S, 0.013 * S, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3. Crimson 5-point star patch on aged cream front panel
    const starX = hx + half * 0.42;
    const starY = rimY - crownH * 0.44;
    const outerR = 0.036 * S;
    const innerR = 0.016 * S;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const sx = starX + Math.cos(a) * r;
      const sy = starY + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = "#b83a4b";
    ctx.fill();
    ctx.lineWidth = Math.max(0.9, ink * 0.55);
    ctx.strokeStyle = INK;
    ctx.stroke();

    // 4. Curved charcoal brim hugging rimY (headY + 0.03 * S)
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.48, rimY + rimDip * 0.45);
    ctx.quadraticCurveTo(
      hx + half * 0.36,
      rimY + rimDip * 0.95,
      hx + half * 1.48,
      rimY + rimDip * 0.12
    );
    ctx.quadraticCurveTo(
      hx + half * 1.38,
      rimY + rimDip * 1.45,
      hx + half * 0.35,
      rimY + rimDip * 1.6
    );
    ctx.quadraticCurveTo(
      hx - half * 0.2,
      rimY + rimDip * 1.25,
      hx - half * 0.48,
      rimY + rimDip * 0.45
    );
    ctx.closePath();

    ctx.fillStyle = "#23252d";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Subtle brim stitch highlight
    ctx.beginPath();
    ctx.moveTo(hx + half * 0.02, rimY + rimDip * 1.15);
    ctx.quadraticCurveTo(
      hx + half * 0.72,
      rimY + rimDip * 1.35,
      hx + half * 1.32,
      rimY + rimDip * 0.48
    );
    ctx.lineWidth = Math.max(0.9, ink * 0.48);
    ctx.strokeStyle = "rgba(235, 225, 203, 0.32)";
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "pier-rain-hat") {
    ctx.save();
    const crownH = 0.155 * S;

    // Dark amber underside peek under the dipped sou'wester back brim
    ctx.beginPath();
    ctx.moveTo(hx - half * 1.46, rimY + rimDip * 1.85);
    ctx.quadraticCurveTo(hx - half * 0.2, rimY + rimDip * 1.35, hx + half * 1.24, rimY + rimDip * 0.12);
    ctx.quadraticCurveTo(hx - half * 0.15, rimY + rimDip * 1.85, hx - half * 1.46, rimY + rimDip * 1.85);
    ctx.closePath();
    ctx.fillStyle = "#a87922";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Snug mustard-ochre rain crown hugging rimY (headY + 0.03 * S)
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.96, rimY + 0.004 * S);
    ctx.bezierCurveTo(
      hx - half * 0.98,
      rimY - crownH * 0.98,
      hx - half * 0.22,
      rimY - crownH * 1.06,
      hx + half * 0.12,
      rimY - crownH
    );
    ctx.bezierCurveTo(
      hx + half * 0.78,
      rimY - crownH * 0.9,
      hx + half * 0.98,
      rimY - crownH * 0.36,
      hx + half * 0.94,
      rimY + 0.004 * S
    );
    ctx.quadraticCurveTo(hx, rimY + rimDip * 0.88, hx - half * 0.96, rimY + 0.004 * S);
    ctx.closePath();

    ctx.fillStyle = "#d4a23e";
    ctx.fill();

    // Soft rain-sheen highlight + panel seam lines clipped inside crown
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255, 245, 214, 0.34)";
    ctx.beginPath();
    ctx.ellipse(hx + half * 0.22, rimY - crownH * 0.62, half * 0.42, crownH * 0.2, 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(122, 86, 20, 0.42)";
    ctx.lineWidth = Math.max(0.9, ink * 0.5);
    ctx.beginPath();
    ctx.moveTo(hx + half * 0.04, rimY - crownH * 1.02);
    ctx.quadraticCurveTo(hx - half * 0.16, rimY - crownH * 0.4, hx - half * 0.24, rimY + rimDip * 0.8);
    ctx.moveTo(hx + half * 0.04, rimY - crownH * 1.02);
    ctx.quadraticCurveTo(hx + half * 0.34, rimY - crownH * 0.4, hx + half * 0.44, rimY + rimDip * 0.7);
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Wide curved sou'wester brim dipping lower at the back
    ctx.beginPath();
    ctx.moveTo(hx - half * 0.96, rimY - 0.006 * S);
    ctx.quadraticCurveTo(hx, rimY + rimDip * 0.78, hx + half * 0.94, rimY - 0.008 * S);
    ctx.quadraticCurveTo(hx + half * 1.28, rimY - 0.025 * S, hx + half * 1.24, rimY + rimDip * 0.22);
    ctx.quadraticCurveTo(hx + half * 0.16, rimY + rimDip * 1.5, hx - half * 1.48, rimY + rimDip * 1.98);
    ctx.quadraticCurveTo(hx - half * 1.32, rimY + rimDip * 0.75, hx - half * 0.96, rimY - 0.006 * S);
    ctx.closePath();

    ctx.fillStyle = "#d4a23e";
    ctx.fill();
    ctx.lineWidth = ink;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Classic brim stitch ribs
    ctx.strokeStyle = "rgba(122, 86, 20, 0.45)";
    ctx.lineWidth = Math.max(0.8, ink * 0.45);
    ctx.beginPath();
    ctx.moveTo(hx - half * 1.32, rimY + rimDip * 1.62);
    ctx.quadraticCurveTo(hx + half * 0.08, rimY + rimDip * 1.24, hx + half * 1.12, rimY + rimDip * 0.14);
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (itemId === "botan-ivy-crown") {
    ctx.save();
    const ivyRimY = headTopY + 0.02 * S;
    const cHalf = half * 0.98;
    const cDip = rimDip * 0.85;

    // Woven sage-green ivy vine circlet hugging headY + 0.02 * S
    for (const [w, col] of [
      [Math.max(3.6, 0.044 * S), INK],
      [Math.max(2.2, 0.026 * S), "#5c8260"],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(hx - cHalf, ivyRimY);
      ctx.quadraticCurveTo(hx, ivyRimY + cDip, hx + cHalf, ivyRimY);
      ctx.lineWidth = w;
      ctx.strokeStyle = col;
      ctx.stroke();
    }

    // Intertwined secondary moss vine twist
    ctx.beginPath();
    ctx.moveTo(hx - cHalf * 0.92, ivyRimY + 0.006 * S);
    ctx.bezierCurveTo(
      hx - cHalf * 0.3,
      ivyRimY + cDip * 1.15,
      hx + cHalf * 0.3,
      ivyRimY + cDip * 0.45,
      hx + cHalf * 0.92,
      ivyRimY + 0.006 * S
    );
    ctx.lineWidth = Math.max(1.2, 0.014 * S);
    ctx.strokeStyle = "#3f5e43";
    ctx.stroke();

    // Helper for crisp pointed ivy leaf
    const drawLeaf = (lx: number, ly: number, ang: number, size: number, fill: string) => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-size * 0.45, 0);
      ctx.quadraticCurveTo(0, -size * 0.55, size * 0.72, 0);
      ctx.quadraticCurveTo(0, size * 0.55, -size * 0.45, 0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = Math.max(0.85, ink * 0.52);
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size * 0.25, 0);
      ctx.lineTo(size * 0.45, 0);
      ctx.lineWidth = Math.max(0.6, ink * 0.35);
      ctx.strokeStyle = "rgba(239, 230, 213, 0.45)";
      ctx.stroke();
      ctx.restore();
    };

    // Overlapping ivy leaf clusters along the circlet arc
    const leafSize = Math.max(4.5, 0.048 * S);
    for (const [t, angA, angB] of [
      [0.12, -2.35, -1.65],
      [0.32, -1.95, -1.15],
      [0.5, -1.55, -0.75],
      [0.68, -1.05, -0.35],
      [0.88, -0.65, 0.15],
    ]) {
      const u = 1 - t;
      const vx = u * u * (hx - cHalf) + 2 * u * t * hx + t * t * (hx + cHalf);
      const vy = u * u * ivyRimY + 2 * u * t * (ivyRimY + cDip * 0.5) + t * t * ivyRimY;
      drawLeaf(vx, vy, angA, leafSize, "#5c8260");
      drawLeaf(vx + 0.008 * S, vy - 0.005 * S, angB, leafSize * 0.88, "#7aa37d");
    }

    // Tiny cream-rose flower buds tucked among the leaves
    const budR = Math.max(2, 0.02 * S);
    for (const [t, petalCol] of [
      [0.24, "#efe6d5"],
      [0.52, "#d9939e"],
      [0.78, "#efe6d5"],
    ] as const) {
      const u = 1 - t;
      const fx = u * u * (hx - cHalf) + 2 * u * t * hx + t * t * (hx + cHalf);
      const fy = u * u * ivyRimY + 2 * u * t * (ivyRimY + cDip * 0.52) + t * t * ivyRimY - 0.006 * S;
      for (let p = 0; p < 4; p++) {
        const a = (p * Math.PI) / 2 + 0.4;
        ctx.fillStyle = petalCol;
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(0.7, ink * 0.4);
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * budR * 0.52, fy + Math.sin(a) * budR * 0.52, budR * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = "#d4a23e";
      ctx.beginPath();
      ctx.arc(fx, fy, budR * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
