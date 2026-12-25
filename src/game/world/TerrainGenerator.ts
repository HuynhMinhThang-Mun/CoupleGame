import Phaser from 'phaser';
import {
  ANIMAL_PEN_RECT,
  FACTORY_PLAZA_RECT,
  FARM_PLOT_COORDS,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
  MAIN_GATE,
  YARD_HEIGHT,
  YARD_POND,
  YARD_SOUTH_FENCE_Y,
  YARD_WIDTH,
} from '../core/worldConfig';

/**
 * Together Garden v0.8.0 — Painterly Cozy 2D Valley Terrain Generator
 *
 * Layered watercolor/storybook meadow with:
 *   - Dappled sunlight washes, clover fields & wildflower clusters
 *   - 4 distinct road tiers:
 *       1) Exterior Country Delivery Highway (with soft twin tracks & grassy verge)
 *       2) Curved Teardrop Delivery Driveway (Parking Bay <-> Main Gate <-> Country Road)
 *       3) Graceful organic curved dirt walkways connecting all 6 zones
 *       4) Delicate flat stepping stones to the spa deck, dock & well
 *   - Irregular flagstone artisan plaza (no harsh rectangular block!)
 *   - Wooden pet spa deck + cedar-framed raised 4x4 crop bed
 *   - Multi-layered lotus pond with sandy shore, reeds & blooming lotuses
 */
export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain_v8';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // Deterministic PRNG for organic repeatability
  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Lush warm meadow base gradient
  const grad = ctx.createLinearGradient(0, 0, YARD_WIDTH, YARD_HEIGHT);
  grad.addColorStop(0, '#b6df8f');
  grad.addColorStop(0.35, '#9ed178');
  grad.addColorStop(0.72, '#8ec66c');
  grad.addColorStop(1, '#7eb75f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Soft sunlit meadow pools for organic depth & gentle rolling feel
  const sunlitPatches: ReadonlyArray<[number, number, number, number, string]> = [
    [680, 480, 420, 230, 'rgba(222, 246, 166, 0.38)'],
    [1080, 410, 310, 190, 'rgba(216, 244, 158, 0.32)'],
    [320, 560, 290, 210, 'rgba(214, 242, 160, 0.34)'],
    [940, 860, 360, 200, 'rgba(220, 242, 164, 0.30)'],
    [1720, 410, 540, 270, 'rgba(186, 228, 134, 0.32)'],
    [1820, 850, 520, 185, 'rgba(202, 232, 146, 0.25)'],
    [1740, 1260, 470, 250, 'rgba(164, 214, 118, 0.28)'],
    [330, 1020, 360, 240, 'rgba(128, 188, 104, 0.25)'],
    [2240, 1260, 300, 240, 'rgba(148, 204, 112, 0.26)'],
    [1260, 1630, 1280, 160, 'rgba(116, 174, 88, 0.22)'],
  ];
  for (const [x, y, rx, ry, color] of sunlitPatches) {
    ctx.save();
    const rg = ctx.createRadialGradient(x, y, 20, x, y, Math.max(rx, ry));
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(160, 210, 118, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Rolling pasture meadow tint (softly anchors the 4 animal paddocks)
  ctx.save();
  ctx.fillStyle = 'rgba(186, 228, 130, 0.30)';
  roundRect(ctx, ANIMAL_PEN_RECT.x, ANIMAL_PEN_RECT.y, ANIMAL_PEN_RECT.w, ANIMAL_PEN_RECT.h, 48);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 176, 86, 0.22)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 14]);
  ctx.stroke();
  ctx.restore();

  // Gentle grass texture tufts (skip exterior road)
  for (let i = 0; i < 820; i++) {
    const gx = 30 + rand() * (YARD_WIDTH - 60);
    const gy = 30 + rand() * (YARD_HEIGHT - 60);
    if (gy > 1545 && gy < 1720) continue;
    const h = 6 + rand() * 6;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(92, 144, 58, 0.34)' : 'rgba(226, 246, 178, 0.38)';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2.6, gy - h);
    ctx.moveTo(gx + 3, gy + 1);
    ctx.lineTo(gx + 5.8, gy - h * 0.85);
    ctx.stroke();
  }

  // Subtle exterior grass verge band outside south perimeter fence
  ctx.save();
  ctx.fillStyle = '#89bf68';
  ctx.fillRect(0, YARD_SOUTH_FENCE_Y + 4, YARD_WIDTH, YARD_HEIGHT - YARD_SOUTH_FENCE_Y - 4);
  ctx.restore();

  // 3. TIER 3: Organic curved interior garden paths (smooth S-curves, zero stiff T-stubs!)
  const mainPaths: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    // Cottage terrace -> central heart curve -> picnic lawn
    [680, 468, 690, 560, 742, 650, 78],
    [742, 650, 795, 735, 815, 830, 72],
    // Cottage courtyard -> mailbox -> wishing well -> sweeping curve to pasture meadow
    [695, 515, 855, 518, 922, 480, 60],
    [922, 480, 1020, 438, 1110, 436, 56],
    [1110, 436, 1218, 432, 1308, 470, 52],
    // Sweeping gentle S-curve from well/pasture lane south to artisan flagstone plaza
    [1178, 444, 1255, 565, 1232, 720, 52],
    [1232, 720, 1222, 830, 1345, 858, 60],
    // Central courtyard -> west curve to pet lawn & spa deck
    [680, 565, 565, 595, 455, 608, 60],
    // Picnic & fountain curve -> artisan flagstone plaza
    [790, 748, 985, 874, 1345, 858, 66],
    // Vertical spine: picnic -> order board & market plaza
    [815, 830, 848, 965, 945, 1095, 74],
    // Market plaza -> curving softly east to Farm Tool Station & 4x4 crop field
    [1020, 1135, 1190, 1195, 1310, 1225, 64],
    // Branch down to pond dock
    [785, 825, 695, 925, 610, 965, 54],
    // Farm north walkway linking artisan plaza down to barn & crop entrance
    [1760, 918, 1895, 1000, 2030, 1125, 54],
  ];

  drawOrganicDirtPathSet(ctx, mainPaths, rand);

  // Soft courtyard apron directly under cottage front door & market/order plaza
  drawSoftPlazaBlob(ctx, 685, 505, 118, 62, rand);
  drawSoftPlazaBlob(ctx, 960, 1160, 195, 80, rand);

  // 4. TIER 2: Curved Delivery Truck Driveway Loop (flared seamlessly into country road!)
  drawDeliveryDrivewayLoop(ctx, rand);

  // Draw Tier 1 Country Road AFTER driveway ends so gravel lanes merge cleanly with zero stub tips!
  drawCountryRoad(ctx, true);

  // 5. Rounded Flagstone Artisan Courtyard (hand-laid stone pavers — organic feel!)
  drawArtisanFlagstonePlaza(ctx, FACTORY_PLAZA_RECT.x, FACTORY_PLAZA_RECT.y, FACTORY_PLAZA_RECT.w, FACTORY_PLAZA_RECT.h, rand);

  // 6. Pet Spa Cedar Wooden Deck (under bubble bath tub!)
  drawPetSpaDeck(ctx, 182, 412, 132, 96);

  // Subtle cozy clover rug beneath pet bed & bowls
  ctx.save();
  ctx.fillStyle = 'rgba(218, 240, 182, 0.56)';
  ctx.beginPath();
  ctx.ellipse(382, 610, 175, 88, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 174, 96, 0.25)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.restore();

  // 7. TIER 4: Flat mossy stepping stones along gentle footpath accents
  const steppingStones: ReadonlyArray<[number, number, number, number, number]> = [
    [682, 488, 18, 10, 0.1], [696, 526, 16, 10, -0.1],
    [418, 608, 16, 10, 0.08], [365, 590, 15, 9, -0.15], [312, 540, 16, 10, 0.2], [272, 508, 15, 9, -0.1],
    [712, 875, 17, 10, -0.2], [670, 922, 16, 10, 0.12], [630, 956, 17, 10, -0.08],
    [1020, 444, 16, 10, 0.1], [1072, 440, 15, 9, -0.12],
    [1255, 1205, 17, 10, 0.05], [1292, 1218, 16, 10, -0.08],
  ];
  for (const [sx, sy, rx, ry, rot] of steppingStones) {
    drawSteppingStone(ctx, sx, sy, rx, ry, rot);
  }

  // 8. Spacious Cedar-Framed Raised Farm Garden Bed (4x4 crop field!)
  drawFarmGardenBed(ctx);

  // 9. Cozy Lotus Pond with sandy shore, mossy rim, water gradients, reeds & lotuses
  drawLotusPond(ctx);

  // 10. Scatter delicate pastel wildflowers strictly on open grass (never on roads/beds/plazas!)
  const flowerColors = ['#ffd4e2', '#fff4b0', '#ffffff', '#e6d4ff', '#ffdcb8'];
  for (let i = 0; i < 185; i++) {
    const fx = 50 + rand() * (YARD_WIDTH - 100);
    const fy = 50 + rand() * (YARD_HEIGHT - 100);
    if (fy > 1530 && fy < 1735) continue;
    if (fx > 1340 && fx < 1960 && fy > 1015 && fy < 1465) continue;
    if (fx > FACTORY_PLAZA_RECT.x - 20 && fx < FACTORY_PLAZA_RECT.x + FACTORY_PLAZA_RECT.w + 20 && fy > FACTORY_PLAZA_RECT.y - 16 && fy < FACTORY_PLAZA_RECT.y + FACTORY_PLAZA_RECT.h + 16) continue;
    if (fx > ANIMAL_PEN_RECT.x && fx < ANIMAL_PEN_RECT.x + ANIMAL_PEN_RECT.w && fy > ANIMAL_PEN_RECT.y && fy < ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h) continue;
    if (fx > YARD_POND.x - 36 && fx < YARD_POND.x + YARD_POND.w + 56 && fy > YARD_POND.y - 26 && fy < YARD_POND.y + YARD_POND.h + 36) continue;
    if (fx > 780 && fx < 1140 && fy > 1190 && fy < 1545) continue;
    if (fx > 165 && fx < 330 && fy > 395 && fy < 525) continue;

    const fc = flowerColors[i % flowerColors.length]!;
    ctx.fillStyle = fc;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f4be4c';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle lush West/East hedge border framing the valley (clean, continuous, no lonely bars)
  ctx.save();
  ctx.fillStyle = 'rgba(72, 120, 52, 0.28)';
  ctx.fillRect(0, 0, 56, YARD_SOUTH_FENCE_Y);
  ctx.fillRect(YARD_WIDTH - 56, 0, 56, YARD_SOUTH_FENCE_Y);
  ctx.fillStyle = 'rgba(92, 148, 62, 0.44)';
  for (let y = 135; y < YARD_SOUTH_FENCE_Y - 12; y += 52) {
    ctx.beginPath(); ctx.ellipse(26, y, 28, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(YARD_WIDTH - 26, y, 28, 30, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // 11. Subtle lush forest-edge framing shadow along map borders
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 98, 42, 0.34)';
  ctx.lineWidth = 44;
  ctx.strokeRect(8, 8, YARD_WIDTH - 16, YARD_HEIGHT - 16);
  ctx.restore();

  tex.refresh();
  return key;
}

function drawOrganicDirtPathSet(
  ctx: CanvasRenderingContext2D,
  routes: ReadonlyArray<[number, number, number, number, number, number, number]>,
  rand: () => number
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Soft mossy earthy border shadow
  ctx.strokeStyle = 'rgba(116, 102, 62, 0.28)';
  for (const [x1, y1, cx, cy, x2, y2, w] of routes) {
    ctx.lineWidth = w + 18;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }

  // Pass 2: Warm sandy packed earth base
  ctx.strokeStyle = '#e5cfa9';
  for (const [x1, y1, cx, cy, x2, y2, w] of routes) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }

  // Pass 3: Sunlit cream center wear track
  ctx.strokeStyle = '#f5e6ca';
  for (const [x1, y1, cx, cy, x2, y2, w] of routes) {
    ctx.lineWidth = Math.max(24, w - 22);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }

  // Pass 4: Delicate subtle gravel flecks for painted texture (NOT ugly dots!)
  for (const [x1, y1, cx, cy, x2, y2, w] of routes) {
    for (let s = 0; s < 14; s++) {
      const t = rand();
      const inv = 1 - t;
      const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
      const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
      const ox = (rand() - 0.5) * w * 0.72;
      const oy = (rand() - 0.5) * w * 0.62;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(176, 146, 108, 0.28)' : 'rgba(255, 250, 238, 0.48)';
      ctx.beginPath();
      ctx.ellipse(px + ox, py + oy, 2.5 + rand() * 3, 1.8 + rand() * 1.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSoftPlazaBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(116, 102, 62, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 8, ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5cfa9';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5e6ca';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 14, ry - 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // A few subtle edge pebbles
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2;
    const d = 0.3 + rand() * 0.62;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(182, 154, 118, 0.26)' : 'rgba(255, 249, 236, 0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 5 + rand() * 4, 3 + rand() * 2, rand(), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCountryRoad(ctx: CanvasRenderingContext2D, flareApron = false): void {
  const topY = 1564;
  const h = 148;
  const midY = topY + h * 0.5;

  ctx.save();
  // Grassy shoulder trim
  ctx.fillStyle = 'rgba(92, 134, 58, 0.35)';
  ctx.fillRect(0, topY - 12, YARD_WIDTH, h + 24);
  // Warm outer gravel rim
  ctx.fillStyle = '#c8af89';
  ctx.fillRect(0, topY, YARD_WIDTH, h);
  // Packed earth roadbed
  const roadGrad = ctx.createLinearGradient(0, topY, 0, topY + h);
  roadGrad.addColorStop(0, '#dbc49f');
  roadGrad.addColorStop(0.5, '#e6d3b2');
  roadGrad.addColorStop(1, '#d5bc96');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, topY + 8, YARD_WIDTH, h - 16);

  // Seamless bell-curve driveway apron merging from Main Gate into the country highway!
  if (flareApron) {
    ctx.fillStyle = '#e6d3b2';
    ctx.beginPath();
    ctx.moveTo(MAIN_GATE.x - 168, topY + 12);
    ctx.quadraticCurveTo(MAIN_GATE.x - 90, topY + 8, MAIN_GATE.x - 68, topY - 82);
    ctx.lineTo(MAIN_GATE.x + 68, topY - 82);
    ctx.quadraticCurveTo(MAIN_GATE.x + 90, topY + 8, MAIN_GATE.x + 168, topY + 12);
    ctx.lineTo(MAIN_GATE.x + 168, topY + 26);
    ctx.lineTo(MAIN_GATE.x - 168, topY + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Faint twin sandy tire tracks for Eastbound & Westbound lanes
  ctx.strokeStyle = 'rgba(176, 146, 108, 0.28)';
  ctx.lineWidth = 8;
  for (const ty of [1590, 1614, 1660, 1684]) {
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(YARD_WIDTH, ty);
    ctx.stroke();
  }

  // Soft dashed center lane divider (skip directly across gate turnout intersection)
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.52)';
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 26]);
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(MAIN_GATE.x - 135, midY);
  ctx.moveTo(MAIN_GATE.x + 135, midY);
  ctx.lineTo(YARD_WIDTH, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curb edging stones softly spaced along top/bottom road edge
  ctx.fillStyle = 'rgba(166, 148, 122, 0.45)';
  for (let x = 24; x < YARD_WIDTH; x += 68) {
    if (Math.abs(x - MAIN_GATE.x) < 138) continue;
    ctx.beginPath();
    ctx.ellipse(x, topY + 2, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 24, topY + h - 2, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDeliveryDrivewayLoop(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLoopPath = (strokeStyle: string, lineWidth: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(MAIN_GATE.x + 48, 1582);
    ctx.quadraticCurveTo(MAIN_GATE.x + 36, 1538, 988, 1492);
    ctx.bezierCurveTo(1065, 1430, 1090, 1315, 960, 1272);
    ctx.bezierCurveTo(830, 1315, 855, 1430, 928, 1492);
    ctx.quadraticCurveTo(MAIN_GATE.x - 36, 1538, MAIN_GATE.x - 48, 1582);
    ctx.stroke();
  };

  drawLoopPath('rgba(116, 102, 62, 0.28)', 84);
  drawLoopPath('#d8c09a', 68);
  drawLoopPath('#ebd9ba', 48);

  // Cute lush garden island inside the oval turnaround loop (drawn clearly!)
  ctx.fillStyle = '#9fd378';
  ctx.beginPath();
  ctx.ellipse(960, 1384, 52, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 110, 78, 0.40)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#b9e393';
  ctx.beginPath();
  ctx.ellipse(960, 1382, 38, 23, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny wildflowers on the driveway roundabout island
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.3;
    const fx = 960 + Math.cos(a) * 20;
    const fy = 1382 + Math.sin(a) * 11;
    ctx.fillStyle = i % 2 === 0 ? '#ffd8e6' : '#fff5b8';
    ctx.beginPath();
    ctx.arc(fx, fy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gate threshold cobblestone strip right under the wooden gate leaves
  ctx.fillStyle = '#cfc0aa';
  roundRect(ctx, MAIN_GATE.x - 86, MAIN_GATE.y - 10, 172, 26, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(98, 76, 56, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let gx = MAIN_GATE.x - 74; gx <= MAIN_GATE.x + 62; gx += 26) {
    ctx.strokeStyle = 'rgba(98, 76, 56, 0.22)';
    ctx.strokeRect(gx, MAIN_GATE.y - 6, 20, 18);
  }
  ctx.restore();
}

function drawArtisanFlagstonePlaza(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number
): void {
  ctx.save();
  // Soft sandy mortar base (rounded pill-like organic courtyard, NOT harsh sharp rect)
  ctx.fillStyle = 'rgba(148, 128, 96, 0.26)';
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 48);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 218, 194, 0.72)';
  roundRect(ctx, x, y, w, h, 44);
  ctx.fill();

  // Clip inside courtyard and draw warm hand-laid flagstone pavers
  roundRect(ctx, x + 8, y + 8, w - 16, h - 16, 40);
  ctx.clip();
  const stonePalette = ['#efe1c8', '#e5d3b7', '#f4e9d6', '#ded0ba'];
  for (let py = y + 12; py < y + h - 8; py += 32) {
    const rowOff = Math.floor(py / 32) % 2 === 0 ? 0 : 22;
    for (let px = x + rowOff; px < x + w; px += 46) {
      const sw = 36 + (rand() - 0.5) * 6;
      const sh = 24 + (rand() - 0.5) * 4;
      ctx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)]!;
      ctx.strokeStyle = 'rgba(138, 114, 86, 0.22)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, px + 3, py + 3, sw, sh, 8);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPetSpaDeck(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(92, 66, 42, 0.20)';
  roundRect(ctx, x + 4, y + 6, w, h, 20);
  ctx.fill();
  ctx.fillStyle = '#d9b385';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(116, 80, 48, 0.42)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Horizontal wooden planks
  ctx.strokeStyle = 'rgba(116, 80, 48, 0.28)';
  ctx.lineWidth = 2;
  for (let py = y + 18; py < y + h - 8; py += 18) {
    ctx.beginPath();
    ctx.moveTo(x + 8, py);
    ctx.lineTo(x + w - 8, py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSteppingStone(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  ry: number,
  rot: number
): void {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rot);
  ctx.fillStyle = '#d4c3aa';
  ctx.strokeStyle = 'rgba(120, 98, 72, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 250, 240, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-2, -2, rx * 0.48, ry * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFarmGardenBed(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const minX = FARM_PLOT_COORDS[0]!.x - 74;
  const minY = FARM_PLOT_COORDS[0]!.y - 62;
  const fW = 3 * 122 + 148;
  const fH = 3 * 94 + 124;

  // Soft garden shadow
  ctx.fillStyle = 'rgba(72, 54, 34, 0.22)';
  roundRect(ctx, minX - 10, minY - 6, fW + 24, fH + 22, 30);
  ctx.fill();
  // Warm cedar timber frame
  ctx.fillStyle = '#9a6e45';
  roundRect(ctx, minX - 12, minY - 12, fW + 24, fH + 24, 28);
  ctx.fill();
  // Rich tilled light soil bed
  ctx.fillStyle = '#cfa97c';
  roundRect(ctx, minX, minY, fW, fH, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 62, 38, 0.34)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle corner timber posts
  ctx.fillStyle = '#754e2c';
  const corners = [
    [minX - 6, minY - 6],
    [minX + fW + 6, minY - 6],
    [minX - 6, minY + fH + 6],
    [minX + fW + 6, minY + fH + 6],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx!, cy!, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLotusPond(ctx: CanvasRenderingContext2D): void {
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  ctx.save();
  // Soft grassy depression
  ctx.fillStyle = 'rgba(84, 134, 72, 0.28)';
  ctx.beginPath();
  ctx.ellipse(pCx, pCy, YARD_POND.w * 0.58, YARD_POND.h * 0.60, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // Warm sandy beach
  ctx.fillStyle = '#e8d5ac';
  ctx.beginPath();
  ctx.ellipse(pCx, pCy, YARD_POND.w * 0.54, YARD_POND.h * 0.55, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // Shallow turquoise ring
  ctx.fillStyle = '#79cbd9';
  ctx.beginPath();
  ctx.ellipse(pCx, pCy, YARD_POND.w * 0.49, YARD_POND.h * 0.49, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // Deep cerulean water gradient
  const wGrad = ctx.createRadialGradient(pCx - 34, pCy - 24, 20, pCx, pCy, YARD_POND.w * 0.46);
  wGrad.addColorStop(0, '#66c4dc');
  wGrad.addColorStop(0.6, '#449fbe');
  wGrad.addColorStop(1, '#317ea0');
  ctx.fillStyle = wGrad;
  ctx.beginPath();
  ctx.ellipse(pCx, pCy + 2, YARD_POND.w * 0.44, YARD_POND.h * 0.43, -0.04, 0, Math.PI * 2);
  ctx.fill();

  // Lily pads & blooming pink/cream lotuses
  const lilies: ReadonlyArray<[number, number, number, string | null]> = [
    [pCx - 110, pCy - 34, 22, '#ffb5cc'],
    [pCx - 58, pCy + 64, 19, null],
    [pCx + 22, pCy - 72, 18, '#ffd4e4'],
    [pCx - 125, pCy + 34, 16, null],
    [pCx + 84, pCy + 72, 17, '#ffb5cc'],
    [pCx + 116, pCy - 24, 15, '#fff5d6'],
  ];
  for (const [lx, ly, lr, flowerColor] of lilies) {
    ctx.fillStyle = '#5da462';
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.72, 0.3, 0.25, Math.PI * 2 - 0.15);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();
    if (flowerColor) {
      ctx.fillStyle = flowerColor;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(a) * 5, ly + Math.sin(a) * 3.5, 4.8, 2.5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe582';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute lakeside reeds/cattails on NW & SW banks
  const reedClusters: ReadonlyArray<[number, number]> = [
    [YARD_POND.x + 18, YARD_POND.y + 42],
    [YARD_POND.x + 42, YARD_POND.y + 22],
    [YARD_POND.x + 56, YARD_POND.y + YARD_POND.h - 14],
    [YARD_POND.x + YARD_POND.w - 38, YARD_POND.y + YARD_POND.h - 12],
  ];
  for (const [rx, ry] of reedClusters) {
    ctx.strokeStyle = '#4e8a4a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(rx + i * 7, ry);
      ctx.quadraticCurveTo(rx + i * 9, ry - 18, rx + i * 11, ry - 26 - Math.abs(i) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#7e5232';
    ctx.beginPath();
    ctx.ellipse(rx, ry - 22, 3.2, 7.5, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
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
