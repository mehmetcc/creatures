/**
 * Record Row busker props. The open guitar case sits at a fixed spot near Rue
 * and is paired with a conditional "tip" hotspot in plaza data.
 */
export function renderBuskerCase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsedTime: number
): void {
  ctx.save();

  // Ground shadow
  ctx.fillStyle = "rgba(8, 6, 12, 0.34)";
  ctx.beginPath();
  ctx.ellipse(x, y + 15, 42, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Open lid
  ctx.fillStyle = "#2c2428";
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 35, y - 12);
  ctx.lineTo(x - 31, y - 32);
  ctx.lineTo(x + 31, y - 32);
  ctx.lineTo(x + 35, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cream lining
  ctx.fillStyle = "#e8dcc4";
  ctx.beginPath();
  ctx.moveTo(x - 29, y - 13);
  ctx.lineTo(x - 26, y - 27);
  ctx.lineTo(x + 26, y - 27);
  ctx.lineTo(x + 29, y - 13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(24, 21, 29, 0.35)";
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Case body
  ctx.fillStyle = "#241d21";
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1.6;
  ctx.fillRect(x - 36, y - 12, 72, 26);
  ctx.strokeRect(x - 36, y - 12, 72, 26);

  // Body lining strip
  ctx.fillStyle = "#d8cbb2";
  ctx.fillRect(x - 31, y - 9, 62, 15);
  ctx.strokeStyle = "rgba(24, 21, 29, 0.3)";
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x - 31, y - 9, 62, 15);

  // Coins catching the afternoon light
  const coins: Array<[number, number]> = [
    [x - 14, y - 2],
    [x - 4, y + 1],
    [x + 8, y - 3],
    [x + 16, y + 2],
  ];
  coins.forEach(([cx, cy], index) => {
    const glint = 0.65 + 0.35 * Math.sin(elapsedTime * 1.8 + index * 1.4);
    ctx.fillStyle = `rgba(244, 205, 115, ${glint.toFixed(3)})`;
    ctx.strokeStyle = "rgba(122, 83, 26, 0.75)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 3.1, 2.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Cassette tape tucked in the corner
  ctx.fillStyle = "#3b3350";
  ctx.strokeStyle = "#18151d";
  ctx.lineWidth = 1;
  ctx.fillRect(x + 20, y - 6, 12, 9);
  ctx.strokeRect(x + 20, y - 6, 12, 9);
  ctx.fillStyle = "#d8cbb2";
  ctx.fillRect(x + 22, y - 4, 3, 3);
  ctx.fillRect(x + 27, y - 4, 3, 3);

  ctx.restore();
}
