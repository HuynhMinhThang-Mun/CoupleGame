import Phaser from 'phaser';
import {
  ANIMAL_PEN_RECT,
  FARM_PLOT_COORDS,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
  YARD_HEIGHT,
  YARD_POND,
  YARD_WIDTH,
} from '../core/worldConfig';

/**
 * Generates high-craft cozy painted terrain textures using Phaser CanvasTexture.
 * Tiles/terrain only serve as the ground layer — buildings, trees, pets, animals,
 * crops, fences, and furniture are all rendered as separate depth-sorted sprites!
 */
export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // 1. Warm meadow grass base gradient
  const grad = ctx.createLinearGradient(0, 0, YARD_WIDTH, YARD_HEIGHT);
  grad.addColorStop(0, '#a8d585');
  grad.addColorStop(0.5, '#98cb76');
  grad.addColorStop(1, '#85bc66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Soft sunlit meadow patches for organic depth
  const patches: ReadonlyArray<[number, number, number, number, string]> = [
    [470, 480, 310, 175, 'rgba(201, 232, 146, 0.42)'],
    [760, 360, 260, 150, 'rgba(195, 228, 138, 0.35)'],
    [1180, 740, 320, 210, 'rgba(155, 206, 114, 0.35)'],
    [250, 700, 280, 190, 'rgba(128, 186, 102, 0.3)'],
    [660, 760, 280, 140, 'rgba(211, 235, 155, 0.35)'],
    [1180, 320, 260, 150, 'rgba(176, 216, 128, 0.32)'],
    [220, 250, 220, 140, 'rgba(124, 180, 96, 0.25)'],
  ];
  for (const [x, y, rx, ry, color] of patches) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Deterministic pseudo-random grass blades & wildflowers
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const gx = 40 + rand() * (YARD_WIDTH - 80);
    const gy = 40 + rand() * (YARD_HEIGHT - 80);
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(104, 156, 68, 0.45)' : 'rgba(218, 240, 168, 0.45)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 7 - rand() * 5);
    ctx.moveTo(gx + 3, gy + 1);
    ctx.lineTo(gx + 6, gy - 6 - rand() * 5);
    ctx.stroke();
  }

  // Tiny scattered pastel wildflowers
  const flowerColors = ['#ffd6e3', '#fff6b8', '#ffffff', '#e4d4ff', '#ffe2be'];
  for (let i = 0; i < 85; i++) {
    const fx = 55 + rand() * (YARD_WIDTH - 110);
    const fy = 55 + rand() * (YARD_HEIGHT - 110);
    // Avoid spawning flowers directly inside farm plot area
    if (fx > 955 && fx < 1430 && fy > 560 && fy < 970) continue;
    const fc = flowerColors[i % flowerColors.length]!;
    ctx.fillStyle = fc;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 3.5, fy + Math.sin(a) * 3.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f5be4e';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Organic seamless dirt courtyard paths (layered strokes: rim -> base -> highlight)
  const pathRoutes: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    // [x1, y1, cx, cy, x2, y2, width]
    [490, 385, 510, 470, 560, 540, 78],  // Cottage door -> plaza
    [560, 540, 665, 515, 745, 455, 62],  // Plaza -> mailbox
    [745, 455, 815, 415, 860, 378, 56],  // Mailbox -> well
    [860, 378, 990, 385, 1110, 405, 54], // Well -> animal pen gate
    [560, 540, 625, 588, 705, 628, 60],  // Plaza -> picnic
    [705, 628, 835, 665, 955, 700, 60],  // Picnic -> farm bed
    [560, 540, 485, 585, 435, 650, 54],  // Plaza -> pond edge
    [560, 540, 565, 760, 560, 1045, 64], // Plaza -> south entry
  ];

  // Pass A: outer soft grass-dirt rim
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(138, 106, 70, 0.24)';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w + 14;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(560, 540, 96, 62, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(138, 106, 70, 0.22)';
  ctx.fill();

  // Pass B: warm sandy base
  ctx.strokeStyle = '#ebd5b0';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(560, 540, 88, 54, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ebd5b0';
  ctx.fill();

  // Pass C: soft sunlit cream center
  ctx.strokeStyle = '#f6e7cb';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = Math.max(24, w - 18);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(560, 540, 72, 42, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f6e7cb';
  ctx.fill();
  ctx.restore();

  // Cobblestone accents along paths
  const stones: ReadonlyArray<[number, number, number, number]> = [
    [495, 420, 15, 10], [520, 455, 18, 11], [545, 495, 16, 10],
    [560, 545, 20, 12], [610, 520, 16, 10], [660, 495, 15, 10],
    [710, 470, 18, 11], [775, 442, 15, 10], [830, 408, 16, 10],
    [605, 570, 16, 10], [655, 598, 15, 10], [740, 635, 17, 10],
    [810, 660, 16, 10], [878, 682, 18, 11], [558, 625, 17, 11],
    [558, 700, 18, 11], [562, 775, 16, 10], [560, 860, 18, 12],
    [560, 945, 16, 10], [500, 590, 15, 10], [450, 635, 16, 10],
  ];
  for (const [sx, sy, rx, ry] of stones) {
    ctx.fillStyle = '#d9c5a9';
    ctx.strokeStyle = 'rgba(130, 102, 76, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.beginPath();
    ctx.ellipse(sx - 3, sy - 2, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Animal pen warm pasture ground
  ctx.save();
  ctx.fillStyle = '#c4dc8e';
  roundRect(ctx, ANIMAL_PEN_RECT.x, ANIMAL_PEN_RECT.y, ANIMAL_PEN_RECT.w, ANIMAL_PEN_RECT.h, 28);
  ctx.fill();
  ctx.strokeStyle = '#92b361';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Hay patches
  ctx.fillStyle = 'rgba(235, 205, 118, 0.5)';
  ctx.beginPath();
  ctx.ellipse(ANIMAL_PEN_RECT.x + 85, ANIMAL_PEN_RECT.y + 80, 44, 24, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ANIMAL_PEN_RECT.x + 310, ANIMAL_PEN_RECT.y + 150, 52, 26, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Farm garden bed border + soil surround
  ctx.save();
  const fMinX = FARM_PLOT_COORDS[0]!.x - 62;
  const fMinY = FARM_PLOT_COORDS[0]!.y - 54;
  const fW = 3 * 96 + 124;
  const fH = 3 * 82 + 108;
  ctx.fillStyle = '#9a7048';
  roundRect(ctx, fMinX - 8, fMinY - 8, fW + 16, fH + 16, 26);
  ctx.fill();
  ctx.fillStyle = '#c9a67a';
  roundRect(ctx, fMinX, fMinY, fW, fH, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 61, 49, 0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 5. Cozy Pond with layered shallow/deep water & sandy shore
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  ctx.save();
  // Sandy rim
  ctx.fillStyle = '#e5cfa2';
  ctx.beginPath();
  ctx.ellipse(pCx, pCy, YARD_POND.w * 0.54, YARD_POND.h * 0.56, -0.05, 0, Math.PI * 2);
  ctx.fill();
  // Shallow turquoise rim
  ctx.fillStyle = '#73c6d6';
  ctx.beginPath();
  ctx.ellipse(pCx, pCy, YARD_POND.w * 0.48, YARD_POND.h * 0.49, -0.05, 0, Math.PI * 2);
  ctx.fill();
  // Deeper cozy blue
  const wGrad = ctx.createRadialGradient(pCx - 20, pCy - 18, 12, pCx, pCy, YARD_POND.w * 0.44);
  wGrad.addColorStop(0, '#62bdd6');
  wGrad.addColorStop(0.65, '#469ebd');
  wGrad.addColorStop(1, '#3986a6');
  ctx.fillStyle = wGrad;
  ctx.beginPath();
  ctx.ellipse(pCx, pCy + 2, YARD_POND.w * 0.42, YARD_POND.h * 0.41, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Lily pads & tiny pink lotus
  const lilies: ReadonlyArray<[number, number, number, boolean]> = [
    [pCx - 58, pCy - 16, 17, true],
    [pCx + 48, pCy + 24, 15, false],
    [pCx + 68, pCy - 20, 12, true],
    [pCx - 16, pCy + 34, 14, false],
  ];
  for (const [lx, ly, lr, hasFlower] of lilies) {
    ctx.fillStyle = '#5fa365';
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.72, 0.3, 0.25, Math.PI * 2 - 0.15);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();
    if (hasFlower) {
      ctx.fillStyle = '#ffb5cc';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(a) * 4, ly + Math.sin(a) * 3, 4, 2.2, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe582';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 6. Soft perimeter hedge shadow framing the cozy garden world
  ctx.strokeStyle = 'rgba(66, 108, 48, 0.45)';
  ctx.lineWidth = 34;
  ctx.strokeRect(10, 10, YARD_WIDTH - 20, YARD_HEIGHT - 20);

  tex.refresh();
  return key;
}

/**
 * Generates cozy wooden cottage interior floor & walls texture.
 */
export function buildHouseInteriorTexture(scene: Phaser.Scene): string {
  const key = 'tg_house_interior';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, HOUSE_WIDTH, HOUSE_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // Outer warm dark backdrop
  ctx.fillStyle = '#33242b';
  ctx.fillRect(0, 0, HOUSE_WIDTH, HOUSE_HEIGHT);

  const rX = 72;
  const rY = 72;
  const rW = HOUSE_WIDTH - 144;
  const rH = HOUSE_HEIGHT - 120;

  // Cream plaster back wall
  const wallH = 148;
  const wallGrad = ctx.createLinearGradient(0, rY, 0, rY + wallH);
  wallGrad.addColorStop(0, '#fff3e2');
  wallGrad.addColorStop(1, '#f4dec3');
  ctx.fillStyle = wallGrad;
  roundRect(ctx, rX, rY, rW, wallH + 20, 18);
  ctx.fill();

  // Wooden wainscoting trim along lower wall
  ctx.fillStyle = '#cfa780';
  ctx.fillRect(rX, rY + wallH - 36, rW, 38);
  ctx.strokeStyle = '#9c714d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rX, rY + wallH - 36);
  ctx.lineTo(rX + rW, rY + wallH - 36);
  ctx.moveTo(rX, rY + wallH);
  ctx.lineTo(rX + rW, rY + wallH);
  ctx.stroke();

  // Two sunlit windows on the back wall
  const drawWindow = (wx: number, wy: number) => {
    ctx.fillStyle = '#a4dcf5';
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.fill();
    // Soft sun rays
    ctx.fillStyle = 'rgba(255, 250, 224, 0.55)';
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy + 8);
    ctx.lineTo(wx + 48, wy + 8);
    ctx.lineTo(wx + 22, wy + 64);
    ctx.lineTo(wx + 8, wy + 64);
    ctx.closePath();
    ctx.fill();
    // Frame
    ctx.strokeStyle = '#8e6243';
    ctx.lineWidth = 7;
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx + 54, wy);
    ctx.lineTo(wx + 54, wy + 72);
    ctx.moveTo(wx, wy + 36);
    ctx.lineTo(wx + 108, wy + 36);
    ctx.stroke();
    // Cute pastel curtains
    ctx.fillStyle = '#f8c8d4';
    ctx.beginPath();
    ctx.moveTo(wx - 6, wy - 4);
    ctx.lineTo(wx + 22, wy - 4);
    ctx.quadraticCurveTo(wx + 8, wy + 40, wx + 18, wy + 78);
    ctx.lineTo(wx - 10, wy + 78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wx + 114, wy - 4);
    ctx.lineTo(wx + 86, wy - 4);
    ctx.quadraticCurveTo(wx + 100, wy + 40, wx + 90, wy + 78);
    ctx.lineTo(wx + 118, wy + 78);
    ctx.closePath();
    ctx.fill();
  };
  drawWindow(280, rY + 26);
  drawWindow(640, rY + 26);

  // Cute framed heart picture between windows
  ctx.fillStyle = '#fff9f2';
  ctx.strokeStyle = '#8e6243';
  ctx.lineWidth = 5;
  roundRect(ctx, 486, rY + 34, 68, 56, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f07c9b';
  drawHeart(ctx, 520, rY + 66, 16);

  // Floor area: warm honey oak planks
  const floorY = rY + wallH;
  const floorH = rH - wallH;
  ctx.fillStyle = '#d9b186';
  ctx.fillRect(rX, floorY, rW, floorH);

  const plankH = 38;
  for (let row = 0; row * plankH < floorH; row++) {
    const py = floorY + row * plankH;
    ctx.fillStyle = row % 2 === 0 ? '#dfb88d' : '#d5aa7e';
    ctx.fillRect(rX, py, rW, plankH);
    ctx.strokeStyle = 'rgba(130, 88, 54, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rX, py);
    ctx.lineTo(rX + rW, py);
    ctx.stroke();
    const offset = (row % 2) * 80;
    for (let px = rX + offset; px < rX + rW; px += 160) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, Math.min(py + plankH, floorY + floorH));
      ctx.stroke();
    }
  }

  // Kitchen area pastel mint-and-cream checkerboard tiles (top-left)
  const kW = 285;
  const kH = 148;
  const tile = 32;
  for (let ty = 0; ty < kH; ty += tile) {
    for (let tx = 0; tx < kW; tx += tile) {
      const even = ((tx / tile) + (ty / tile)) % 2 === 0;
      ctx.fillStyle = even ? '#f8f3eb' : '#d4eadf';
      ctx.fillRect(rX + tx, floorY + ty, Math.min(tile, kW - tx), Math.min(tile, kH - ty));
    }
  }
  ctx.strokeStyle = '#a38162';
  ctx.lineWidth = 3;
  ctx.strokeRect(rX, floorY, kW, kH);

  // Cozy round living room rug
  ctx.save();
  ctx.fillStyle = '#fae1e8';
  ctx.strokeStyle = '#ee9eb5';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(325, 480, 150, 95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f5bccd';
  drawHeart(ctx, 325, 488, 28);
  ctx.restore();

  // Bedroom soft lavender-cream rug
  ctx.save();
  ctx.fillStyle = '#f1ebf7';
  ctx.strokeStyle = '#cbbbe0';
  ctx.lineWidth = 5;
  roundRect(ctx, 645, 290, 270, 180, 26);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Outer timber wall border framing the cottage
  ctx.strokeStyle = '#6f4b37';
  ctx.lineWidth = 14;
  roundRect(ctx, rX, rY, rW, rH, 20);
  ctx.stroke();

  // Subtle floor doorway indicator at south center
  ctx.fillStyle = '#f2caa2';
  ctx.fillRect(468, rY + rH - 12, 104, 24);
  ctx.strokeStyle = '#6f4b37';
  ctx.lineWidth = 4;
  ctx.strokeRect(468, rY + rH - 12, 104, 24);

  tex.refresh();
  return key;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.45);
  ctx.bezierCurveTo(cx - size * 1.1, cy - size * 0.25, cx - size * 0.6, cy - size * 1.05, cx, cy - size * 0.45);
  ctx.bezierCurveTo(cx + size * 0.6, cy - size * 1.05, cx + size * 1.1, cy - size * 0.25, cx, cy + size * 0.45);
  ctx.closePath();
  ctx.fill();
}
