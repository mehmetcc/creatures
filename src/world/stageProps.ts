/**
 * Small rounded-rect path helper, kept local so the stage renderer has no
 * dependency on the atmosphere module.
 */
function pathRoundRect(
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

/**
 * Hand-inked TRIC Club stage set. Drawn between the room background and the
 * actors so the performer always stands in front of the riser.
 */
export function renderArcadeStage(
  ctx: CanvasRenderingContext2D,
  elapsedTime: number
): void {
  ctx.save();

  const riserX = 148;
  const riserY = 226;
  const riserW = 168;
  const riserH = 42;

  // Soft floor shadow under the riser
  ctx.fillStyle = "rgba(8, 6, 12, 0.38)";
  ctx.beginPath();
  ctx.ellipse(
    riserX + riserW / 2,
    riserY + riserH + 5,
    riserW / 2 + 8,
    9,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Backline amp on the riser
  ctx.fillStyle = "#211a1d";
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.6;
  pathRoundRect(ctx, riserX + 14, riserY - 42, 46, 42, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#3a2d2a";
  ctx.fillRect(riserX + 18, riserY - 38, 38, 26);
  ctx.strokeStyle = "rgba(24, 21, 29, 0.45)";
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 5; i += 1) {
    const y = riserY - 35 + i * 5;
    ctx.beginPath();
    ctx.moveTo(riserX + 20, y);
    ctx.lineTo(riserX + 54, y);
    ctx.stroke();
  }
  // Amp power light
  ctx.fillStyle = `rgba(212, 162, 62, ${(
    0.55 + 0.35 * Math.sin(elapsedTime * 2.1)
  ).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(riserX + 53, riserY - 34, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Riser front and top
  ctx.fillStyle = "#2b2024";
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.6;
  pathRoundRect(ctx, riserX, riserY + 12, riserW, riserH, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#3a2a26";
  pathRoundRect(ctx, riserX, riserY, riserW, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Plank seams on the front face
  ctx.strokeStyle = "rgba(12, 9, 14, 0.5)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const x = riserX + (riserW / 4) * i;
    ctx.beginPath();
    ctx.moveTo(x, riserY + 16);
    ctx.lineTo(x, riserY + 12 + riserH - 2);
    ctx.stroke();
  }

  // Monitor wedges aimed at the performer
  const drawWedge = (x: number, y: number): void => {
    ctx.fillStyle = "#261d21";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 8);
    ctx.lineTo(x - 7, y - 5);
    ctx.lineTo(x + 9, y - 5);
    ctx.lineTo(x + 14, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#4a3a34";
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 4);
    ctx.lineTo(x - 4, y - 2);
    ctx.lineTo(x + 6, y - 2);
    ctx.lineTo(x + 9, y + 4);
    ctx.closePath();
    ctx.fill();
  };
  drawWedge(riserX + 44, riserY + 4);
  drawWedge(riserX + 118, riserY + 4);

  // Mic stand
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(riserX + 86, riserY + 8);
  ctx.lineTo(riserX + 86, riserY - 44);
  ctx.stroke();
  ctx.fillStyle = "#18151d";
  ctx.beginPath();
  ctx.ellipse(riserX + 86, riserY + 9, 11, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2c2428";
  ctx.beginPath();
  ctx.ellipse(riserX + 86, riserY - 47, 5, 7, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(244, 238, 223, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // String of warm bulbs above the stage
  const bulbY = riserY - 66;
  ctx.strokeStyle = "rgba(24, 21, 29, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(riserX - 6, bulbY - 6);
  ctx.quadraticCurveTo(
    riserX + riserW / 2,
    bulbY + 18,
    riserX + riserW + 6,
    bulbY - 6
  );
  ctx.stroke();

  for (let i = 0; i < 5; i += 1) {
    const t = (i + 0.5) / 5;
    const x = riserX - 6 + (riserW + 12) * t;
    const y =
      bulbY -
      6 +
      (1 - Math.pow(2 * t - 1, 2)) * 18;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 9);
    glow.addColorStop(0, "rgba(251, 191, 36, 0.42)");
    glow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
