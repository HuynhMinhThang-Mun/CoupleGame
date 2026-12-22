import Phaser from 'phaser';
import {
  ANIMAL_PEN_RECT,
  FACTORY_PLAZA_RECT,
  FARM_PLOT_COORDS,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
  YARD_HEIGHT,
  YARD_POND,
  YARD_WIDTH,
} from '../core/worldConfig';

/**
 * Generates high-craft cozy painted terrain textures using Phaser CanvasTexture.
 * Together Garden v0.3.0: Spacious Hay Day × Animal Crossing zone zoning
 * with sunlit lawns, pet spa deck, brick artisan plaza, pasture, pond & cobblestone roads.
 */
export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain_v3';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // 1. Warm meadow grass base gradient
  const grad = ctx.createLinearGradient(0, 0, YARD_WIDTH, YARD_HEIGHT);
  grad.addColorStop(0, '#aedb8a');
  grad.addColorStop(0.5, '#99ce76');
  grad.addColorStop(1, '#84be65');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Soft sunlit meadow patches for organic depth
  const patches: ReadonlyArray<[number, number, number, number, string]> = [
    [620, 500, 340, 190, 'rgba(208, 238, 152, 0.42)'],
    [980, 390, 260, 160, 'rgba(202, 234, 146, 0.32)'],
    [1460, 1080, 360, 220, 'rgba(155, 208, 114, 0.34)'],
    [320, 860, 310, 210, 'rgba(130, 188, 104, 0.28)'],
    [760, 780, 290, 155, 'rgba(216, 240, 160, 0.34)'],
    [1480, 390, 380, 180, 'rgba(182, 224, 134, 0.3)'],
    [260, 520, 250, 160, 'rgba(214, 242, 162, 0.36)'],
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

  for (let i = 0; i < 580; i++) {
    const gx = 40 + rand() * (YARD_WIDTH - 80);
    const gy = 40 + rand() * (YARD_HEIGHT - 80);
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(98, 150, 62, 0.4)' : 'rgba(224, 244, 174, 0.42)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 7 - rand() * 5);
    ctx.moveTo(gx + 3, gy + 1);
    ctx.lineTo(gx + 6, gy - 6 - rand() * 5);
    ctx.stroke();
  }

  // Tiny scattered pastel wildflowers (skip farm bed & factory plaza)
  const flowerColors = ['#ffd6e3', '#fff6b8', '#ffffff', '#e4d4ff', '#ffe2be'];
  for (let i = 0; i < 120; i++) {
    const fx = 55 + rand() * (YARD_WIDTH - 110);
    const fy = 55 + rand() * (YARD_HEIGHT - 110);
    if (fx > 1130 && fx < 1700 && fy > 880 && fy < 1290) continue;
    if (fx > 1090 && fx < 1945 && fy > 605 && fy < 815) continue;
    if (fx > 1130 && fx < 1860 && fy > 320 && fy < 565) continue;
    const fc = flowerColors[i % flowerColors.length]!;
    ctx.fillStyle = fc;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 3.5, fy + Math.sin(a) * 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f5be4e';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Pet Care Wooden Spa Deck (soft pastel lawn frame under bath & bowls)
  ctx.save();
  ctx.fillStyle = 'rgba(229, 200, 160, 0.55)';
  roundRect(ctx, 175, 385, 125, 92, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 112, 76, 0.32)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Cute wooden deck planks
  ctx.strokeStyle = 'rgba(148, 112, 76, 0.2)';
  ctx.lineWidth = 2;
  for (let py = 404; py < 465; py += 16) {
    ctx.beginPath();
    ctx.moveTo(186, py);
    ctx.lineTo(290, py);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Organic seamless dirt courtyard paths connecting ALL 6 zones!
  const pathRoutes: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    [605, 445, 625, 515, 665, 575, 80],    // Cottage door -> central plaza
    [665, 575, 765, 515, 855, 465, 62],    // Plaza -> mailbox
    [855, 465, 935, 425, 995, 395, 58],    // Mailbox -> well
    [995, 395, 1085, 455, 1185, 460, 56],  // Well -> animal pasture gate
    [665, 575, 520, 560, 425, 560, 58],    // Plaza -> pet playground
    [665, 575, 720, 640, 775, 685, 62],    // Plaza -> picnic table
    [775, 685, 955, 725, 1125, 745, 64],   // Picnic -> factory artisan row
    [775, 685, 855, 835, 965, 975, 66],    // Picnic -> market stall / farm road
    [965, 975, 1095, 1020, 1175, 1045, 62],// Market -> 4x4 crop field
    [665, 575, 635, 745, 565, 860, 60],    // Plaza -> fishing dock
    [665, 575, 675, 960, 650, 1290, 70],   // Plaza -> south entrance arch
    [520, 1135, 810, 1135, 1110, 1135, 58],// East-West delivery truck lane!
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Pass A: soft rim
  ctx.strokeStyle = 'rgba(138, 106, 70, 0.24)';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w + 16;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 108, 66, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(138, 106, 70, 0.2)'; ctx.fill();

  // Pass B: warm sandy base
  ctx.strokeStyle = '#ebd5b0';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 98, 56, 0, 0, Math.PI * 2); ctx.fillStyle = '#ebd5b0'; ctx.fill();

  // Pass C: cream sunlit center
  ctx.strokeStyle = '#f8e9cf';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = Math.max(26, w - 20);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 80, 44, 0, 0, Math.PI * 2); ctx.fillStyle = '#f8e9cf'; ctx.fill();
  ctx.restore();

  // Cobblestone accents along paths
  const stones: ReadonlyArray<[number, number, number, number]> = [
    [618, 480, 16, 10], [648, 528, 18, 11], [665, 578, 22, 13],
    [735, 535, 16, 10], [805, 495, 17, 10], [918, 432, 16, 10],
    [1045, 428, 16, 10], [1115, 452, 16, 10], [568, 565, 16, 10],
    [495, 560, 15, 10], [728, 635, 16, 10], [888, 712, 18, 11],
    [1018, 735, 17, 10], [855, 818, 16, 10], [915, 905, 17, 11],
    [1040, 1005, 16, 10], [625, 708, 16, 10], [595, 792, 16, 10],
    [665, 760, 18, 11], [662, 885, 17, 11], [658, 1020, 18, 12],
    [652, 1165, 17, 11],
  ];
  for (const [sx, sy, rx, ry] of stones) {
    ctx.fillStyle = '#d9c5a9';
    ctx.strokeStyle = 'rgba(130, 102, 76, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.beginPath(); ctx.ellipse(sx - 3, sy - 2, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 4. Animal Pasture warm meadow enclosure (strictly south of barn & coop roofs)
  ctx.save();
  ctx.fillStyle = '#c4df90';
  roundRect(ctx, ANIMAL_PEN_RECT.x, ANIMAL_PEN_RECT.y, ANIMAL_PEN_RECT.w, ANIMAL_PEN_RECT.h, 30);
  ctx.fill();
  ctx.strokeStyle = '#92b361';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Hay patches
  ctx.fillStyle = 'rgba(235, 205, 118, 0.48)';
  ctx.beginPath(); ctx.ellipse(ANIMAL_PEN_RECT.x + 120, ANIMAL_PEN_RECT.y + 110, 56, 28, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ANIMAL_PEN_RECT.x + 540, ANIMAL_PEN_RECT.y + 135, 64, 30, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 5. Artisan Factory Brick Plaza (Hay Day-style production lane!)
  ctx.save();
  ctx.fillStyle = '#d5b99a';
  roundRect(ctx, FACTORY_PLAZA_RECT.x - 6, FACTORY_PLAZA_RECT.y - 6, FACTORY_PLAZA_RECT.w + 12, FACTORY_PLAZA_RECT.h + 12, 28);
  ctx.fill();
  ctx.fillStyle = '#efe0cb';
  roundRect(ctx, FACTORY_PLAZA_RECT.x, FACTORY_PLAZA_RECT.y, FACTORY_PLAZA_RECT.w, FACTORY_PLAZA_RECT.h, 24);
  ctx.fill();
  // Subtle brick paving grid lines
  ctx.strokeStyle = 'rgba(155, 120, 88, 0.18)';
  ctx.lineWidth = 2;
  for (let py = FACTORY_PLAZA_RECT.y + 28; py < FACTORY_PLAZA_RECT.y + FACTORY_PLAZA_RECT.h; py += 28) {
    ctx.beginPath();
    ctx.moveTo(FACTORY_PLAZA_RECT.x + 14, py);
    ctx.lineTo(FACTORY_PLAZA_RECT.x + FACTORY_PLAZA_RECT.w - 14, py);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(130, 96, 68, 0.35)';
  ctx.lineWidth = 3;
  roundRect(ctx, FACTORY_PLAZA_RECT.x, FACTORY_PLAZA_RECT.y, FACTORY_PLAZA_RECT.w, FACTORY_PLAZA_RECT.h, 24);
  ctx.stroke();
  ctx.restore();

  // 6. Farm garden bed border + rich soil surround (wide 4x4 grid!)
  ctx.save();
  const fMinX = FARM_PLOT_COORDS[0]!.x - 68;
  const fMinY = FARM_PLOT_COORDS[0]!.y - 58;
  const fW = 3 * 114 + 136;
  const fH = 3 * 88 + 116;
  ctx.fillStyle = '#9a7048';
  roundRect(ctx, fMinX - 10, fMinY - 10, fW + 20, fH + 20, 28);
  ctx.fill();
  ctx.fillStyle = '#cca97e';
  roundRect(ctx, fMinX, fMinY, fW, fH, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 61, 49, 0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 7. Cozy Lotus Pond with layered shallow/deep water & sandy shore
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  ctx.save();
  ctx.fillStyle = '#e8d4aa';
  ctx.beginPath(); ctx.ellipse(pCx, pCy, YARD_POND.w * 0.54, YARD_POND.h * 0.56, -0.04, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#73c8d8';
  ctx.beginPath(); ctx.ellipse(pCx, pCy, YARD_POND.w * 0.49, YARD_POND.h * 0.5, -0.04, 0, Math.PI * 2); ctx.fill();
  const wGrad = ctx.createRadialGradient(pCx - 28, pCy - 20, 18, pCx, pCy, YARD_POND.w * 0.45);
  wGrad.addColorStop(0, '#62c0d8');
  wGrad.addColorStop(0.62, '#45a0bf');
  wGrad.addColorStop(1, '#3685a6');
  ctx.fillStyle = wGrad;
  ctx.beginPath(); ctx.ellipse(pCx, pCy + 2, YARD_POND.w * 0.44, YARD_POND.h * 0.43, -0.04, 0, Math.PI * 2); ctx.fill();

  // Lily pads & pink lotus flowers
  const lilies: ReadonlyArray<[number, number, number, boolean]> = [
    [pCx - 92, pCy - 28, 20, true],
    [pCx - 48, pCy + 56, 17, false],
    [pCx + 16, pCy - 62, 16, true],
    [pCx - 110, pCy + 28, 15, false],
    [pCx + 76, pCy + 64, 15, true],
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
        ctx.beginPath(); ctx.ellipse(lx + Math.cos(a) * 4.5, ly + Math.sin(a) * 3.2, 4.5, 2.4, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffe582';
      ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // 8. Soft perimeter hedge shadow framing the cozy garden world
  ctx.strokeStyle = 'rgba(66, 108, 48, 0.42)';
  ctx.lineWidth = 36;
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

  ctx.fillStyle = '#33242b';
  ctx.fillRect(0, 0, HOUSE_WIDTH, HOUSE_HEIGHT);

  const rX = 72;
  const rY = 72;
  const rW = HOUSE_WIDTH - 144;
  const rH = HOUSE_HEIGHT - 120;

  const wallH = 148;
  const wallGrad = ctx.createLinearGradient(0, rY, 0, rY + wallH);
  wallGrad.addColorStop(0, '#fff3e2');
  wallGrad.addColorStop(1, '#f4dec3');
  ctx.fillStyle = wallGrad;
  roundRect(ctx, rX, rY, rW, wallH + 20, 18);
  ctx.fill();

  ctx.fillStyle = '#cfa780';
  ctx.fillRect(rX, rY + wallH - 36, rW, 38);
  ctx.strokeStyle = '#9c714d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rX, rY + wallH - 36); ctx.lineTo(rX + rW, rY + wallH - 36);
  ctx.moveTo(rX, rY + wallH); ctx.lineTo(rX + rW, rY + wallH);
  ctx.stroke();

  const drawWindow = (wx: number, wy: number) => {
    ctx.fillStyle = '#a4dcf5';
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 224, 0.55)';
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy + 8); ctx.lineTo(wx + 48, wy + 8);
    ctx.lineTo(wx + 22, wy + 64); ctx.lineTo(wx + 8, wy + 64);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8e6243'; ctx.lineWidth = 7;
    roundRect(ctx, wx, wy, 108, 72, 12); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx + 54, wy); ctx.lineTo(wx + 54, wy + 72);
    ctx.moveTo(wx, wy + 36); ctx.lineTo(wx + 108, wy + 36);
    ctx.stroke();
    ctx.fillStyle = '#f8c8d4';
    ctx.beginPath();
    ctx.moveTo(wx - 6, wy - 4); ctx.lineTo(wx + 22, wy - 4);
    ctx.quadraticCurveTo(wx + 8, wy + 40, wx + 18, wy + 78);
    ctx.lineTo(wx - 10, wy + 78); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wx + 114, wy - 4); ctx.lineTo(wx + 86, wy - 4);
    ctx.quadraticCurveTo(wx + 100, wy + 40, wx + 90, wy + 78);
    ctx.lineTo(wx + 118, wy + 78); ctx.closePath(); ctx.fill();
  };
  drawWindow(280, rY + 26);
  drawWindow(640, rY + 26);

  ctx.fillStyle = '#fff9f2'; ctx.strokeStyle = '#8e6243'; ctx.lineWidth = 5;
  roundRect(ctx, 486, rY + 34, 68, 56, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f07c9b'; drawHeart(ctx, 520, rY + 66, 16);

  const floorY = rY + wallH;
  const floorH = rH - wallH;
  ctx.fillStyle = '#d9b186';
  ctx.fillRect(rX, floorY, rW, floorH);

  const plankH = 38;
  for (let row = 0; row * plankH < floorH; row++) {
    const py = floorY + row * plankH;
    ctx.fillStyle = row % 2 === 0 ? '#dfb88d' : '#d5aa7e';
    ctx.fillRect(rX, py, rW, plankH);
    ctx.strokeStyle = 'rgba(130, 88, 54, 0.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(rX, py); ctx.lineTo(rX + rW, py); ctx.stroke();
    const offset = (row % 2) * 80;
    for (let px = rX + offset; px < rX + rW; px += 160) {
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, Math.min(py + plankH, floorY + floorH)); ctx.stroke();
    }
  }

  const kW = 285, kH = 148, tile = 32;
  for (let ty = 0; ty < kH; ty += tile) {
    for (let tx = 0; tx < kW; tx += tile) {
      const even = (tx / tile + ty / tile) % 2 === 0;
      ctx.fillStyle = even ? '#f8f3eb' : '#d4eadf';
      ctx.fillRect(rX + tx, floorY + ty, Math.min(tile, kW - tx), Math.min(tile, kH - ty));
    }
  }
  ctx.strokeStyle = '#a38162'; ctx.lineWidth = 3;
  ctx.strokeRect(rX, floorY, kW, kH);

  ctx.save();
  ctx.fillStyle = '#fae1e8'; ctx.strokeStyle = '#ee9eb5'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(325, 480, 150, 95, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f5bccd'; drawHeart(ctx, 325, 488, 28);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#f1ebf7'; ctx.strokeStyle = '#cbbbe0'; ctx.lineWidth = 5;
  roundRect(ctx, 645, 290, 270, 180, 26); ctx.fill(); ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#6f4b37'; ctx.lineWidth = 14;
  roundRect(ctx, rX, rY, rW, rH, 20); ctx.stroke();

  ctx.fillStyle = '#f2caa2';
  ctx.fillRect(468, rY + rH - 12, 104, 24);
  ctx.strokeStyle = '#6f4b37'; ctx.lineWidth = 4;
  ctx.strokeRect(468, rY + rH - 12, 104, 24);

  tex.refresh();
  return key;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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
