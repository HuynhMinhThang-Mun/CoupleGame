import Phaser from 'phaser';
import {
  FACTORY_PLAZA_RECT,
  FARM_PLOT_COORDS,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
  YARD_HEIGHT,
  YARD_POND,
  YARD_WIDTH,
} from '../core/worldConfig';

/**
 * Generates rich 2.5D Isometric storybook painted terrain textures using Phaser CanvasTexture.
 * Together Garden 2.5D World Overhaul:
 *   - Isometric diamond grass grid modulation & terraced meadow elevation
 *   - Raised 3/4 wooden Pet Spa deck with visible front edge & planks
 *   - Stepped cobblestone courtyard plazas & warm winding garden walkways
 *   - Raised timber-framed farm bed terrace with front wall depth & corner posts
 *   - Layered lotus pond embankment with rocky rim, shallow/deep gradient & lily pads
 *   - Unified warm upper-left sunlight direction & soft golden atmospheric vignette
 */
export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain_v4_iso';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // 1. Warm meadow sunlit grass base gradient (bright upper-left -> rich lower-right)
  const grad = ctx.createLinearGradient(0, 0, YARD_WIDTH, YARD_HEIGHT);
  grad.addColorStop(0, '#b5e18e');
  grad.addColorStop(0.45, '#9ed178');
  grad.addColorStop(1, '#7fb960');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Subtle 2:1 isometric diamond turf tiling for unmistakable 2.5D ground plane
  const tileW = 128;
  const tileH = 64;
  ctx.save();
  for (let row = -1; row < Math.ceil(YARD_HEIGHT / tileH) + 2; row++) {
    for (let col = -1; col < Math.ceil(YARD_WIDTH / tileW) + 2; col++) {
      const cx = col * tileW + (row % 2 === 0 ? 0 : tileW * 0.5);
      const cy = row * tileH;
      const checker = (Math.abs(col) + Math.abs(row)) % 2 === 0;
      ctx.fillStyle = checker ? 'rgba(232, 248, 178, 0.14)' : 'rgba(72, 128, 52, 0.06)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - tileH * 0.5);
      ctx.lineTo(cx + tileW * 0.5, cy);
      ctx.lineTo(cx, cy + tileH * 0.5);
      ctx.lineTo(cx - tileW * 0.5, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Soft sunlit elevation hill contours for organic garden depth
  const patches: ReadonlyArray<[number, number, number, number, string]> = [
    [620, 490, 360, 200, 'rgba(222, 246, 162, 0.36)'],
    [980, 385, 270, 165, 'rgba(212, 240, 150, 0.28)'],
    [1460, 1080, 380, 230, 'rgba(138, 194, 98, 0.30)'],
    [320, 860, 330, 220, 'rgba(120, 178, 96, 0.28)'],
    [760, 770, 300, 160, 'rgba(220, 244, 164, 0.30)'],
    [1490, 380, 400, 190, 'rgba(190, 230, 138, 0.28)'],
    [255, 520, 260, 165, 'rgba(218, 244, 168, 0.34)'],
  ];
  for (const [x, y, rx, ry, color] of patches) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Northern gentle raised hillside terrace rim (creates 2.5D cliff backdrop feeling)
  ctx.save();
  ctx.fillStyle = 'rgba(104, 152, 68, 0.32)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(YARD_WIDTH, 0);
  ctx.lineTo(YARD_WIDTH, 118);
  for (let x = YARD_WIDTH; x >= 0; x -= 160) {
    ctx.quadraticCurveTo(x - 80, 140 + (Math.sin(x * 0.01) * 14), x - 160, 112);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Deterministic grass tufts & wildflowers
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 620; i++) {
    const gx = 40 + rand() * (YARD_WIDTH - 80);
    const gy = 40 + rand() * (YARD_HEIGHT - 80);
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(92, 144, 58, 0.42)' : 'rgba(228, 248, 178, 0.44)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 7 - rand() * 5);
    ctx.moveTo(gx + 3, gy + 1);
    ctx.lineTo(gx + 6, gy - 6 - rand() * 5);
    ctx.stroke();
  }

  const flowerColors = ['#ffd6e3', '#fff6b8', '#ffffff', '#e4d4ff', '#ffe2be'];
  for (let i = 0; i < 135; i++) {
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

  // 2. Raised 2.5D Wooden Spa Deck under pet bath (front wall thickness + shadow!)
  ctx.save();
  // Cast ground shadow to lower-right
  ctx.fillStyle = 'rgba(58, 76, 40, 0.24)';
  roundRect(ctx, 180, 396, 130, 96, 22);
  ctx.fill();
  // Deck front extruded timber side wall
  ctx.fillStyle = '#9e7045';
  roundRect(ctx, 174, 396, 128, 92, 22);
  ctx.fill();
  // Deck sunlit top surface
  const deckGrad = ctx.createLinearGradient(174, 382, 302, 474);
  deckGrad.addColorStop(0, '#edd0a4');
  deckGrad.addColorStop(1, '#d9b27e');
  ctx.fillStyle = deckGrad;
  roundRect(ctx, 174, 382, 128, 92, 22);
  ctx.fill();
  ctx.strokeStyle = '#7c5334';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Planks
  ctx.strokeStyle = 'rgba(124, 83, 52, 0.26)';
  ctx.lineWidth = 2;
  for (let py = 400; py < 466; py += 15) {
    ctx.beginPath();
    ctx.moveTo(186, py);
    ctx.lineTo(290, py);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Organic sunlit dirt courtyard paths connecting ALL 7 zones
  const pathRoutes: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    [605, 445, 625, 515, 665, 575, 84],     // Cottage door -> central plaza
    [665, 575, 765, 515, 855, 465, 64],     // Plaza -> mailbox
    [855, 465, 935, 425, 995, 395, 60],     // Mailbox -> well
    [995, 395, 1085, 455, 1185, 460, 58],   // Well -> animal pasture gate
    [665, 575, 520, 560, 425, 560, 62],     // Plaza -> pet playground
    [665, 575, 720, 640, 775, 685, 64],     // Plaza -> picnic table
    [775, 685, 955, 725, 1125, 745, 66],    // Picnic -> factory artisan row
    [775, 685, 855, 835, 965, 975, 68],     // Picnic -> market stall / farm road
    [965, 975, 1095, 1020, 1175, 1045, 64], // Market -> 4x4 crop field
    [665, 575, 635, 745, 565, 860, 62],     // Plaza -> fishing dock
    [665, 575, 675, 960, 650, 1290, 74],    // Plaza -> south entrance arch
    [520, 1135, 810, 1135, 1110, 1135, 62], // Delivery truck road
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Pass A: earthy recessed border shadow
  ctx.strokeStyle = 'rgba(116, 86, 54, 0.30)';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w + 18;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 116, 70, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(116, 86, 54, 0.24)'; ctx.fill();

  // Pass B: warm sandy ochre base
  ctx.strokeStyle = '#e7cfab';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 106, 60, 0, 0, Math.PI * 2); ctx.fillStyle = '#e7cfab'; ctx.fill();

  // Pass C: cream sunlit center highlight
  ctx.strokeStyle = '#f8ebd2';
  for (const [x1, y1, cx, cy, x2, y2, w] of pathRoutes) {
    ctx.lineWidth = Math.max(26, w - 22);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(665, 575, 86, 46, 0, 0, Math.PI * 2); ctx.fillStyle = '#f8ebd2'; ctx.fill();
  ctx.restore();

  // Isometric beveled cobblestone stepping stones with cast drop shadows
  const stones: ReadonlyArray<[number, number, number, number]> = [
    [618, 480, 17, 10], [648, 528, 19, 11], [665, 578, 24, 14],
    [735, 535, 17, 10], [805, 495, 18, 10], [918, 432, 17, 10],
    [1045, 428, 17, 10], [1115, 452, 17, 10], [568, 565, 17, 10],
    [495, 560, 16, 10], [728, 635, 17, 10], [888, 712, 19, 11],
    [1018, 735, 18, 10], [855, 818, 17, 10], [915, 905, 18, 11],
    [1040, 1005, 17, 10], [625, 708, 17, 10], [595, 792, 17, 10],
    [665, 760, 19, 11], [662, 885, 18, 11], [658, 1020, 19, 12],
    [652, 1165, 18, 11],
  ];
  for (const [sx, sy, rx, ry] of stones) {
    // 2.5D bevel base
    ctx.fillStyle = 'rgba(110, 84, 58, 0.36)';
    ctx.beginPath(); ctx.ellipse(sx + 1, sy + 4, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    // Stone top
    ctx.fillStyle = '#ddd0bc';
    ctx.strokeStyle = 'rgba(120, 92, 66, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Upper-left sunlight highlight
    ctx.fillStyle = 'rgba(255, 252, 244, 0.65)';
    ctx.beginPath(); ctx.ellipse(sx - 4, sy - 2.5, rx * 0.45, ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 4. Subtle pasture terrace highlight
  ctx.save();
  ctx.fillStyle = 'rgba(182, 224, 134, 0.24)';
  roundRect(ctx, 1110, 150, 810, 440, 36);
  ctx.fill();
  ctx.restore();

  // 5. Raised 2.5D Isometric Brick/Stone Artisan Plaza (under factory row)
  ctx.save();
  const apX = FACTORY_PLAZA_RECT.x;
  const apY = FACTORY_PLAZA_RECT.y;
  const apW = FACTORY_PLAZA_RECT.w;
  const apH = FACTORY_PLAZA_RECT.h;
  // Drop shadow & side bevel
  ctx.fillStyle = 'rgba(92, 72, 48, 0.22)';
  roundRect(ctx, apX + 4, apY + 12, apW, apH, 28);
  ctx.fill();
  ctx.fillStyle = '#c4a882';
  roundRect(ctx, apX, apY + 8, apW, apH, 28);
  ctx.fill();
  // Plaza top surface
  ctx.fillStyle = '#efe0cb';
  roundRect(ctx, apX, apY, apW, apH, 28);
  ctx.fill();
  // Subtle isometric paving diamond pattern inside plaza
  ctx.save();
  roundRect(ctx, apX, apY, apW, apH, 28);
  ctx.clip();
  ctx.strokeStyle = 'rgba(156, 126, 94, 0.20)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 12; row++) {
    for (let col = -1; col < 22; col++) {
      const dx = apX + col * 64 + (row % 2) * 32;
      const dy = apY + row * 32;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 16);
      ctx.lineTo(dx + 32, dy);
      ctx.lineTo(dx, dy + 16);
      ctx.lineTo(dx - 32, dy);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(130, 96, 68, 0.34)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, apX, apY, apW, apH, 28);
  ctx.stroke();
  ctx.restore();

  // 6. Raised 2.5D Farm Garden Bed Terrace (3/4 front wooden retaining wall + corner posts!)
  ctx.save();
  const fMinX = FARM_PLOT_COORDS[0]!.x - 72;
  const fMinY = FARM_PLOT_COORDS[0]!.y - 62;
  const fW = 3 * 114 + 144;
  const fH = 3 * 88 + 122;
  // Ground cast shadow
  ctx.fillStyle = 'rgba(54, 72, 34, 0.28)';
  roundRect(ctx, fMinX - 8, fMinY + 12, fW + 24, fH + 18, 28);
  ctx.fill();
  // Front vertical retaining timber edge (thickness = 16px)
  ctx.fillStyle = '#7c5334';
  roundRect(ctx, fMinX - 10, fMinY + 4, fW + 20, fH + 16, 26);
  ctx.fill();
  // Top timber lip
  ctx.fillStyle = '#b48657';
  roundRect(ctx, fMinX - 10, fMinY - 10, fW + 20, fH + 16, 26);
  ctx.fill();
  // Inner warm soil bed terrace
  const bedGrad = ctx.createLinearGradient(fMinX, fMinY, fMinX + fW, fMinY + fH);
  bedGrad.addColorStop(0, '#d9b98f');
  bedGrad.addColorStop(1, '#c49d70');
  ctx.fillStyle = bedGrad;
  roundRect(ctx, fMinX, fMinY, fW, fH, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(84, 54, 34, 0.34)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Corner timber posts for crisp 2.5D framing
  const cornerPosts: ReadonlyArray<[number, number]> = [
    [fMinX - 2, fMinY - 2],
    [fMinX + fW + 2, fMinY - 2],
    [fMinX - 2, fMinY + fH - 2],
    [fMinX + fW + 2, fMinY + fH - 2],
  ];
  for (const [px, py] of cornerPosts) {
    ctx.fillStyle = '#6b452a';
    ctx.fillRect(px - 8, py - 14, 16, 24);
    ctx.fillStyle = '#9c6e45';
    ctx.beginPath(); ctx.ellipse(px, py - 14, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // 7. Layered 2.5D Lotus Pond Embankment (recessed water depth + sandy rim + rocks)
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  ctx.save();
  // Sandy outer bank
  ctx.fillStyle = '#e7d3aa';
  ctx.beginPath(); ctx.ellipse(pCx, pCy, YARD_POND.w * 0.55, YARD_POND.h * 0.57, -0.04, 0, Math.PI * 2); ctx.fill();
  // Recessed embankment drop-lip (shows water sits BELOW ground surface!)
  ctx.fillStyle = '#9f8760';
  ctx.beginPath(); ctx.ellipse(pCx, pCy - 3, YARD_POND.w * 0.50, YARD_POND.h * 0.51, -0.04, 0, Math.PI * 2); ctx.fill();
  // Turquoise shallow shelf
  ctx.fillStyle = '#73cbd9';
  ctx.beginPath(); ctx.ellipse(pCx, pCy + 4, YARD_POND.w * 0.49, YARD_POND.h * 0.49, -0.04, 0, Math.PI * 2); ctx.fill();
  // Deep cobalt water body
  const wGrad = ctx.createRadialGradient(pCx - 30, pCy - 18, 16, pCx, pCy + 6, YARD_POND.w * 0.45);
  wGrad.addColorStop(0, '#62c4dd');
  wGrad.addColorStop(0.58, '#419cbc');
  wGrad.addColorStop(1, '#2f7ea0');
  ctx.fillStyle = wGrad;
  ctx.beginPath(); ctx.ellipse(pCx, pCy + 8, YARD_POND.w * 0.44, YARD_POND.h * 0.42, -0.04, 0, Math.PI * 2); ctx.fill();

  // Gentle shoreline foam crescent along upper embankment
  ctx.strokeStyle = 'rgba(235, 252, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(pCx, pCy + 5, YARD_POND.w * 0.46, YARD_POND.h * 0.45, -0.04, Math.PI * 1.05, Math.PI * 1.92);
  ctx.stroke();

  // Lily pads & pink lotus flowers
  const lilies: ReadonlyArray<[number, number, number, boolean]> = [
    [pCx - 92, pCy - 24, 21, true],
    [pCx - 48, pCy + 58, 17, false],
    [pCx + 16, pCy - 58, 16, true],
    [pCx - 110, pCy + 30, 15, false],
    [pCx + 76, pCy + 66, 15, true],
  ];
  for (const [lx, ly, lr, hasFlower] of lilies) {
    // Lily pad shadow on water
    ctx.fillStyle = 'rgba(28, 76, 98, 0.28)';
    ctx.beginPath();
    ctx.ellipse(lx + 2, ly + 4, lr, lr * 0.72, 0.3, 0.25, Math.PI * 2 - 0.15);
    ctx.fill();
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

  // 8. Golden-hour atmospheric warmth & perimeter hedge depth framing
  const sunGlow = ctx.createRadialGradient(260, 180, 80, 420, 320, 960);
  sunGlow.addColorStop(0, 'rgba(255, 248, 206, 0.20)');
  sunGlow.addColorStop(1, 'rgba(255, 248, 206, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  ctx.strokeStyle = 'rgba(58, 98, 42, 0.44)';
  ctx.lineWidth = 38;
  ctx.strokeRect(10, 10, YARD_WIDTH - 20, YARD_HEIGHT - 20);

  tex.refresh();
  return key;
}

/**
 * Generates cozy wooden cottage interior floor & walls texture with 2.5D depth & sunbeams.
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
  wallGrad.addColorStop(0, '#fff4e4');
  wallGrad.addColorStop(1, '#f3dbc0');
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
    ctx.fillStyle = 'rgba(255, 250, 224, 0.58)';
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

  // Soft ambient wall-to-floor shadow for 2.5D vertical grounding
  const aoGrad = ctx.createLinearGradient(0, floorY, 0, floorY + 28);
  aoGrad.addColorStop(0, 'rgba(72, 46, 28, 0.24)');
  aoGrad.addColorStop(1, 'rgba(72, 46, 28, 0)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(rX, floorY, rW, 28);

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

  // Diagonal warm sunbeams streaming from both windows onto the honey-oak floor
  ctx.save();
  ctx.fillStyle = 'rgba(255, 248, 210, 0.16)';
  ctx.beginPath();
  ctx.moveTo(280, floorY);
  ctx.lineTo(388, floorY);
  ctx.lineTo(486, floorY + 210);
  ctx.lineTo(334, floorY + 210);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(640, floorY);
  ctx.lineTo(748, floorY);
  ctx.lineTo(846, floorY + 210);
  ctx.lineTo(694, floorY + 210);
  ctx.closePath();
  ctx.fill();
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
