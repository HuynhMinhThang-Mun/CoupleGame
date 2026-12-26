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
 * Together Garden v0.9.0 — Hand-Painted Storybook Valley Terrain Generator
 *
 * Designed around cozy watercolor 2D environment art principles:
 *   - Unified warm morning sunlight from upper-left (NW -> SE shadows)
 *   - Multi-octave value-noise meadow variation (zero flat green slab!)
 *   - Layer 1 distant countryside hills & soft treeline beyond farm borders
 *   - Irregular feathered variable-width dirt paths & smooth crossroads
 *   - Natural dressed-limestone flagstone artisan courtyard with mossy seams
 *   - Hand-drawn organic lotus pond shoreline with wet rim, pebbles & reeds
 *   - Intentional ground decals (grass tufts, clover, moss, fallen oak/sakura
 *     leaves, worn aprons, straw wisps, pebbles, wildflower drifts)
 *   - All baked ONCE into a single WebGL-friendly CanvasTexture (`tg_yard_terrain_v9`).
 */

// Smooth 2D deterministic hash / value noise for organic painting
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    smoothNoise(x, y) * 0.55 +
    smoothNoise(x * 2.13 + 7.1, y * 2.07 + 3.4) * 0.30 +
    smoothNoise(x * 4.31 + 1.9, y * 4.19 + 11.2) * 0.15
  );
}

export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain_v10';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // Deterministic PRNG for organic repeatability across partners & reloads
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // =========================================================================
  // 1. MULTI-OCTAVE PAINTERLY MEADOW BASE (warm, soft, rich value variation)
  // =========================================================================
  const meadowGrad = ctx.createLinearGradient(0, 0, YARD_WIDTH * 0.85, YARD_HEIGHT);
  meadowGrad.addColorStop(0, '#a8d379');
  meadowGrad.addColorStop(0.32, '#91c266');
  meadowGrad.addColorStop(0.68, '#81b45a');
  meadowGrad.addColorStop(1, '#6fa24d');
  ctx.fillStyle = meadowGrad;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Paint soft organic watercolor meadow patches via low-frequency FBM grid
  const cell = 64;
  for (let y = 0; y < YARD_HEIGHT; y += cell) {
    for (let x = 0; x < YARD_WIDTH; x += cell) {
      const n = fbm(x * 0.0024, y * 0.0024);
      const n2 = fbm(x * 0.0055 + 21.3, y * 0.0055 + 8.7);
      const cx = x + (n2 - 0.5) * 42;
      const cy = y + (n - 0.5) * 42;
      const r = 74 + n * 58;
      let col: string;
      if (n > 0.62) col = `rgba(208, 232, 138, ${(n - 0.58) * 0.68})`; // sunlit yellow-green meadow
      else if (n < 0.40) col = `rgba(92, 138, 62, ${(0.44 - n) * 0.72})`; // cool moss shade
      else col = `rgba(154, 198, 102, 0.14)`; // mid painterly blend
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(145, 194, 102, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sunlit clearing highlights (NW morning sun warming key focal zones)
  const sunlitClearings: ReadonlyArray<[number, number, number, number, number]> = [
    [690, 470, 390, 220, 0.28], // cottage front lawn
    [350, 565, 295, 195, 0.25], // pet playground
    [1015, 845, 290, 175, 0.22], // central fountain heart
    [1720, 410, 500, 250, 0.20], // animal pasture sun wash
    [1790, 845, 510, 165, 0.18], // artisan plaza warmth
    [1740, 1235, 440, 235, 0.16], // farm garden bed warmth
  ];
  for (const [x, y, rx, ry, a] of sunlitClearings) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, 20, 0, 0, rx);
    rg.addColorStop(0, `rgba(232, 245, 172, ${a})`);
    rg.addColorStop(0.65, `rgba(206, 232, 142, ${a * 0.45})`);
    rg.addColorStop(1, 'rgba(190, 220, 120, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle ambient shadow framing along North fence line & outer hedges
  const northShade = ctx.createLinearGradient(0, 0, 0, 190);
  northShade.addColorStop(0, 'rgba(58, 92, 42, 0.34)');
  northShade.addColorStop(0.55, 'rgba(68, 106, 48, 0.12)');
  northShade.addColorStop(1, 'rgba(68, 106, 48, 0)');
  ctx.fillStyle = northShade;
  ctx.fillRect(0, 0, YARD_WIDTH, 190);

  // Soft pastoral dry-grass meadow blend anchoring the 4 animal paddocks (NO harsh dashed rect!)
  drawPastureMeadowBlend(ctx, ANIMAL_PEN_RECT.x, ANIMAL_PEN_RECT.y, ANIMAL_PEN_RECT.w, ANIMAL_PEN_RECT.h, rand);

  // Subtle grassy meadow verge south of perimeter fence
  ctx.save();
  const southVerge = ctx.createLinearGradient(0, YARD_SOUTH_FENCE_Y - 12, 0, YARD_HEIGHT);
  southVerge.addColorStop(0, '#72a452');
  southVerge.addColorStop(0.35, '#82b460');
  southVerge.addColorStop(1, '#689649');
  ctx.fillStyle = southVerge;
  ctx.fillRect(0, YARD_SOUTH_FENCE_Y + 2, YARD_WIDTH, YARD_HEIGHT - YARD_SOUTH_FENCE_Y - 2);
  ctx.restore();

  // =========================================================================
  // 2. LAYER 1 — DISTANT BACKGROUND BORDER HILLS & TREELINE SILHOUETTES
  // =========================================================================
  drawDistantBorderFoliage(ctx, rand);

  // =========================================================================
  // 3. ORGANIC FEATHERED DIRT PATHS (curved, warm ochre-sand storybook palette)
  // =========================================================================
  const pathRoutes: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    // Cottage terrace -> gentle heart curve -> picnic lawn -> central fountain
    [665, 456, 682, 565, 748, 665, 72],
    [748, 665, 812, 745, 856, 845, 64],
    // Cottage door -> mailbox -> wishing well -> curving gently to chicken coop gate
    [690, 492, 825, 496, 922, 468, 52],
    [922, 468, 1022, 434, 1108, 432, 48],
    [1108, 432, 1272, 424, 1440, 404, 44],
    // Winding branch from well down to artisan flagstone plaza (no stiff T-junction!)
    [1168, 442, 1244, 575, 1252, 706, 46],
    [1252, 706, 1262, 804, 1345, 848, 52],
    // Courtyard -> west gentle arc toward pet clover lawn & spa deck
    [680, 565, 565, 588, 455, 608, 52],
    // Central fountain loop -> artisan plaza
    [856, 845, 975, 872, 1095, 864, 56],
    [1095, 864, 1218, 858, 1345, 852, 58],
    // Central spine: fountain crossroads -> curving smoothly into delivery/market yard
    [856, 845, 898, 978, 960, 1122, 62],
    // Market courtyard -> east path to tool station & 4x4 farm entrance
    [1045, 1138, 1185, 1186, 1318, 1216, 54],
    // Gentle branch from central spine down to pond fishing dock
    [806, 868, 704, 932, 606, 966, 50],
    // Artisan plaza -> curving farm road to barn & crop bed
    [1765, 916, 1906, 998, 2048, 1138, 52],
    // Soft meandering pasture trail linking artisan plaza to all 4 paddock gates (NO rigid grid!)
    [1682, 760, 1712, 624, 1684, 502, 42],
    [1684, 502, 1662, 434, 1684, 398, 38],
    [1440, 394, 1554, 428, 1684, 412, 36],
    [1920, 394, 1806, 424, 1684, 412, 36],
    [1440, 666, 1562, 694, 1692, 678, 36],
    [1920, 666, 1802, 692, 1692, 678, 36],
  ];

  drawPainterlyDirtPaths(ctx, pathRoutes, rand);

  // Compact grounded earthen aprons under entrances & focal props (NO oversized pale blotches!)
  drawOrganicApron(ctx, 680, 488, 96, 48, rand, 12); // cottage front door
  drawOrganicApron(ctx, 1020, 864, 102, 58, rand, 14); // heart fountain crossroads
  drawOrganicApron(ctx, 960, 1168, 98, 44, rand, 12); // compact bridge connecting order board to truck bay
  drawOrganicApron(ctx, 1110, 1126, 78, 40, rand, 10); // market stall base
  drawOrganicApron(ctx, 2070, 1222, 102, 48, rand, 12); // barn front yard
  drawOrganicApron(ctx, 1322, 1218, 62, 36, rand, 8); // tool station base

  // Curved teardrop delivery driveway + seamless South Country Highway
  drawDeliveryDrivewayLoop(ctx, rand);
  drawCountryRoad(ctx, true, rand);

  // =========================================================================
  // 4. ORGANIC DRESSED-LIMESTONE ARTISAN PLAZA
  // =========================================================================
  drawArtisanFlagstonePlaza(
    ctx,
    FACTORY_PLAZA_RECT.x,
    FACTORY_PLAZA_RECT.y,
    FACTORY_PLAZA_RECT.w,
    FACTORY_PLAZA_RECT.h,
    rand
  );

  // =========================================================================
  // 5. PET SPA CEDAR DECK & COZY CLOVER LAWN
  // =========================================================================
  drawPetSpaDeck(ctx, 178, 412, 136, 98, rand);
  drawCloverLawnPatch(ctx, 378, 608, 178, 92, rand);

  // =========================================================================
  // 6. HAND-LAID MOSSY STEPPING STONES
  // =========================================================================
  const steppingStones: ReadonlyArray<[number, number, number, number, number]> = [
    [676, 486, 17, 10, 0.12],
    [694, 524, 16, 9, -0.08],
    [418, 606, 16, 9, 0.08],
    [364, 588, 15, 9, -0.15],
    [312, 536, 16, 9, 0.18],
    [274, 508, 15, 9, -0.1],
    [716, 876, 17, 10, -0.2],
    [672, 920, 16, 9, 0.12],
    [630, 956, 17, 10, -0.08],
    [1018, 444, 15, 9, 0.1],
    [1070, 440, 15, 9, -0.12],
    [1246, 1206, 17, 10, 0.06],
    [1288, 1218, 16, 9, -0.08],
  ];
  for (const [sx, sy, rx, ry, rot] of steppingStones) {
    drawSteppingStone(ctx, sx, sy, rx, ry, rot);
  }

  // =========================================================================
  // 7. HANDCRAFTED CEDAR RAISED 4x4 FARM GARDEN BED
  // =========================================================================
  drawFarmGardenBed(ctx, rand);

  // =========================================================================
  // 8. ORGANIC HAND-DRAWN LOTUS POND
  // =========================================================================
  drawOrganicLotusPond(ctx, rand);

  // =========================================================================
  // 9. GROUND DECALS: Grass tufts, clover, moss, pebbles, fallen leaves, soil
  // =========================================================================
  drawIntentionalGroundDecals(ctx, rand);

  // =========================================================================
  // 10. LUSH GRASS TUFTS & WILDFLOWER DRIFTS (natural, never uniform grid!)
  // =========================================================================
  drawRichMeadowFoliage(ctx, rand);

  // Soft warm vignette framing very outer edge (subtle depth, never harsh border)
  ctx.save();
  const outerV = ctx.createRadialGradient(
    YARD_WIDTH * 0.5,
    YARD_HEIGHT * 0.48,
    YARD_WIDTH * 0.36,
    YARD_WIDTH * 0.5,
    YARD_HEIGHT * 0.5,
    YARD_WIDTH * 0.7
  );
  outerV.addColorStop(0, 'rgba(255, 250, 225, 0)');
  outerV.addColorStop(1, 'rgba(46, 74, 34, 0.22)');
  ctx.fillStyle = outerV;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);
  ctx.restore();

  tex.refresh();
  return key;
}

function drawPastureMeadowBlend(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number
): void {
  ctx.save();
  // Organic soft golden-olive meadow tint under the entire pasture zone
  for (let i = 0; i < 22; i++) {
    const px = x + 60 + rand() * (w - 120);
    const py = y + 50 + rand() * (h - 100);
    const r = 110 + rand() * 85;
    const rg = ctx.createRadialGradient(px, py, 16, px, py, r);
    rg.addColorStop(0, i % 3 === 0 ? 'rgba(212, 218, 134, 0.26)' : 'rgba(182, 216, 118, 0.26)');
    rg.addColorStop(1, 'rgba(170, 206, 110, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDistantBorderFoliage(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  // Soft distant hill shadows behind north fence (low contrast atmospheric depth)
  const hillCols = ['#6c9e52', '#78ac5a', '#608e4a'];
  for (let x = -40; x <= YARD_WIDTH + 40; x += 82) {
    const r = 46 + rand() * 32;
    const y = 62 + (rand() - 0.5) * 26;
    ctx.fillStyle = hillCols[Math.floor(rand() * hillCols.length)]!;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.35, r * 0.78, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle organic meadow edge shade on West & East (NO scalloped repeating bubble stripes!)
  const westEdge = ctx.createLinearGradient(0, 0, 74, 0);
  westEdge.addColorStop(0, 'rgba(58, 92, 42, 0.34)');
  westEdge.addColorStop(0.55, 'rgba(72, 112, 48, 0.12)');
  westEdge.addColorStop(1, 'rgba(72, 112, 48, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = westEdge;
  ctx.fillRect(0, 0, 74, YARD_SOUTH_FENCE_Y);

  const eastEdge = ctx.createLinearGradient(YARD_WIDTH, 0, YARD_WIDTH - 74, 0);
  eastEdge.addColorStop(0, 'rgba(58, 92, 42, 0.34)');
  eastEdge.addColorStop(0.55, 'rgba(72, 112, 48, 0.12)');
  eastEdge.addColorStop(1, 'rgba(72, 112, 48, 0)');
  ctx.fillStyle = eastEdge;
  ctx.fillRect(YARD_WIDTH - 74, 0, 74, YARD_SOUTH_FENCE_Y);

  // Sparse irregular distant shrub clusters tucked near outer borders (natural rhythm)
  for (let y = 160; y < YARD_SOUTH_FENCE_Y - 60; y += 135 + Math.round(rand() * 70)) {
    for (const side of ['w', 'e'] as const) {
      const bx = side === 'w' ? 8 + rand() * 14 : YARD_WIDTH - 8 - rand() * 14;
      const g = ctx.createRadialGradient(bx, y, 4, bx, y, 36 + rand() * 20);
      g.addColorStop(0, rand() > 0.4 ? 'rgba(66, 108, 46, 0.38)' : 'rgba(84, 126, 54, 0.34)');
      g.addColorStop(1, 'rgba(84, 126, 54, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, y, 42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Samples quadratic curves into overlapping irregular painterly earth stamps
 * so dirt paths have organic frayed grassy borders, warm sunlit centers,
 * subtle pebbles, and encroaching grass blades (no stiff tubes!).
 */
function drawPainterlyDirtPaths(
  ctx: CanvasRenderingContext2D,
  routes: ReadonlyArray<[number, number, number, number, number, number, number]>,
  rand: () => number
): void {
  const sampleRoute = (
    r: [number, number, number, number, number, number, number],
    stepPx = 10
  ) => {
    const [x1, y1, cx, cy, x2, y2, w] = r;
    const len = Math.hypot(cx - x1, cy - y1) + Math.hypot(x2 - cx, y2 - cy);
    const steps = Math.max(10, Math.ceil(len / stepPx));
    const pts: Array<{ x: number; y: number; w: number; nx: number; ny: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
      const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
      const dx = 2 * inv * (cx - x1) + 2 * t * (x2 - cx);
      const dy = 2 * inv * (cy - y1) + 2 * t * (y2 - cy);
      const d = Math.hypot(dx, dy) || 1;
      const wobble = (smoothNoise(px * 0.025, py * 0.025) - 0.5) * 12;
      const widthMod = 0.88 + smoothNoise(px * 0.018 + 9, py * 0.018) * 0.28;
      pts.push({ x: px, y: py, w: (w + wobble) * widthMod, nx: -dy / d, ny: dx / d });
    }
    return pts;
  };

  const allPts = routes.map((r) => sampleRoute(r, 9));

  ctx.save();
  // Pass 1: Soft mossy-soil shaded transition halo
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = 'rgba(104, 118, 56, 0.22)';
      ctx.beginPath();
      ctx.ellipse(p.x + p.nx * 2, p.y + p.ny * 2 + 2, p.w * 0.62, p.w * 0.56, rand() * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 2: Shaded outer packed-earth rim (warm golden-ochre matching cottage & barns!)
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = '#ba9666';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.52, p.w * 0.49, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 3: Warm mid dirt roadbed
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = '#d3b282';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.44, p.w * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 4: Sunlit worn sandy-cream center track (soft, never stark white tape!)
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = 'rgba(232, 210, 172, 0.78)';
      ctx.beginPath();
      ctx.ellipse(p.x - 1.5, p.y - 1.5, p.w * 0.30, p.w * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 5: Subtle organic dirt variation, tiny pebbles & edge grass tufts!
  for (const pts of allPts) {
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i]!;
      // Edge grass wisps framing outer path borders (never blocking worn center track!)
      if (rand() > 0.52) {
        const side = rand() > 0.5 ? 1 : -1;
        const gx = p.x + p.nx * p.w * 0.56 * side;
        const gy = p.y + p.ny * p.w * 0.56 * side;
        drawMiniGrassTuft(ctx, gx, gy, 0.65 + rand() * 0.35, rand);
      }
      // Delicate pebble/gravel flecks
      if (rand() > 0.4) {
        const ox = (rand() - 0.5) * p.w * 0.66;
        const oy = (rand() - 0.5) * p.w * 0.58;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(154, 126, 92, 0.34)' : 'rgba(255, 248, 232, 0.5)';
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, 2.2 + rand() * 2.8, 1.5 + rand() * 1.8, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle footprints in worn track
      if (rand() > 0.88) {
        const ox = (rand() - 0.5) * p.w * 0.3;
        const oy = (rand() - 0.5) * p.w * 0.28;
        ctx.fillStyle = 'rgba(156, 128, 92, 0.16)';
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, 3.2, 2.0, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawOrganicApron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number,
  lobes = 20
): void {
  ctx.save();
  // Smooth quadratic-curve organic earthen courtyard (zero hard polygon corners!)
  const trace = (scale: number, ox = 0, oy = 0) => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const wob = 0.90 + smoothNoise(Math.cos(a) * 1.6 + cx * 0.01, Math.sin(a) * 1.6 + cy * 0.01) * 0.18;
      pts.push({
        x: cx + ox + Math.cos(a) * rx * scale * wob,
        y: cy + oy + Math.sin(a) * ry * scale * wob,
      });
    }
    ctx.beginPath();
    const firstMidX = (pts[pts.length - 1]!.x + pts[0]!.x) * 0.5;
    const firstMidY = (pts[pts.length - 1]!.y + pts[0]!.y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const next = pts[(i + 1) % pts.length]!;
      ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) * 0.5, (p.y + next.y) * 0.5);
    }
    ctx.closePath();
  };
  // Soft feathered radial earthen blend matching warm ochre dirt paths
  const maxR = Math.max(rx, ry);
  const grad = ctx.createRadialGradient(cx, cy, maxR * 0.14, cx, cy, maxR * 1.05);
  grad.addColorStop(0, 'rgba(232, 210, 172, 0.78)');
  grad.addColorStop(0.55, 'rgba(211, 178, 130, 0.62)');
  grad.addColorStop(0.84, 'rgba(186, 150, 102, 0.26)');
  grad.addColorStop(1, 'rgba(186, 150, 102, 0)');
  ctx.fillStyle = grad;
  trace(1.04);
  ctx.fill();

  // Scattered subtle stones & soil texture
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const d = 0.15 + rand() * 0.72;
    const px = cx + Math.cos(a) * rx * d;
    const py = cy + Math.sin(a) * ry * d;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(164, 134, 98, 0.28)' : 'rgba(255, 250, 236, 0.44)';
    ctx.beginPath();
    ctx.ellipse(px, py, 3.2 + rand() * 4, 2.0 + rand() * 2.2, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCountryRoad(ctx: CanvasRenderingContext2D, flareApron: boolean, rand: () => number): void {
  const topY = 1564;
  const h = 148;
  const midY = topY + h * 0.5;

  ctx.save();
  // Soft grassy ditch shadow trim along both sides of road
  const topRim = ctx.createLinearGradient(0, topY - 16, 0, topY + 6);
  topRim.addColorStop(0, 'rgba(66, 98, 42, 0)');
  topRim.addColorStop(1, 'rgba(84, 108, 52, 0.38)');
  ctx.fillStyle = topRim;
  ctx.fillRect(0, topY - 16, YARD_WIDTH, 22);

  // Outer gravel shoulder
  ctx.fillStyle = '#bda37c';
  ctx.fillRect(0, topY, YARD_WIDTH, h);
  // Warm packed roadbed gradient
  const roadGrad = ctx.createLinearGradient(0, topY, 0, topY + h);
  roadGrad.addColorStop(0, '#d0b68e');
  roadGrad.addColorStop(0.5, '#e2cea9');
  roadGrad.addColorStop(1, '#c8ac82');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, topY + 8, YARD_WIDTH, h - 16);

  // Seamless bell-curve driveway flare joining Main Gate into country highway
  if (flareApron) {
    ctx.fillStyle = '#e2cea9';
    ctx.beginPath();
    ctx.moveTo(MAIN_GATE.x - 168, topY + 12);
    ctx.quadraticCurveTo(MAIN_GATE.x - 90, topY + 8, MAIN_GATE.x - 68, topY - 82);
    ctx.lineTo(MAIN_GATE.x + 68, topY - 82);
    ctx.quadraticCurveTo(MAIN_GATE.x + 90, topY + 8, MAIN_GATE.x + 168, topY + 12);
    ctx.lineTo(MAIN_GATE.x + 168, topY + 28);
    ctx.lineTo(MAIN_GATE.x - 168, topY + 28);
    ctx.closePath();
    ctx.fill();
  }

  // Soft wheel ruts for Eastbound & Westbound lanes
  ctx.strokeStyle = 'rgba(148, 118, 82, 0.28)';
  ctx.lineWidth = 9;
  for (const ty of [1590, 1614, 1660, 1684]) {
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(YARD_WIDTH, ty);
    ctx.stroke();
  }

  // Painterly gravel flecks across road surface
  for (let i = 0; i < 240; i++) {
    const gx = rand() * YARD_WIDTH;
    const gy = topY + 10 + rand() * (h - 20);
    ctx.fillStyle = rand() > 0.45 ? 'rgba(144, 116, 82, 0.25)' : 'rgba(255, 248, 232, 0.36)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2 + rand() * 3.5, 1.4 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft worn dashed center lane divider
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.48)';
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 28]);
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(MAIN_GATE.x - 135, midY);
  ctx.moveTo(MAIN_GATE.x + 135, midY);
  ctx.lineTo(YARD_WIDTH, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curb stones & soft grass tufts along both highway shoulders
  for (let x = 22; x < YARD_WIDTH; x += 64) {
    if (Math.abs(x - MAIN_GATE.x) < 142) continue;
    ctx.fillStyle = 'rgba(148, 134, 110, 0.5)';
    ctx.beginPath();
    ctx.ellipse(x, topY + 2, 11 + rand() * 5, 4.5, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 24, topY + h - 2, 11 + rand() * 5, 4.5, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (rand() > 0.35) drawMiniGrassTuft(ctx, x + 18, topY - 2, 0.72, rand);
    if (rand() > 0.45) drawMiniGrassTuft(ctx, x + 6, topY + h + 4, 0.72, rand);
  }
  ctx.restore();
}

function drawDeliveryDrivewayLoop(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLoop = (strokeStyle: string, lineWidth: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(MAIN_GATE.x + 48, 1582);
    ctx.quadraticCurveTo(MAIN_GATE.x + 36, 1538, 988, 1492);
    ctx.bezierCurveTo(1065, 1426, 1096, 1300, 960, 1262);
    ctx.bezierCurveTo(824, 1300, 855, 1426, 928, 1492);
    ctx.quadraticCurveTo(MAIN_GATE.x - 36, 1538, MAIN_GATE.x - 48, 1582);
    ctx.stroke();
  };

  drawLoop('rgba(96, 106, 56, 0.24)', 94);
  drawLoop('#ba9666', 78);
  drawLoop('#d5b586', 58);

  // Subtle tire grooves inside loop
  drawLoop('rgba(148, 118, 82, 0.24)', 24);

  // Dedicated wide gravel parking apron directly beneath the Delivery Truck (y = 1272)!
  ctx.fillStyle = '#ba9666';
  ctx.beginPath();
  ctx.ellipse(960, 1274, 126, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dbc094';
  ctx.beginPath();
  ctx.ellipse(960, 1272, 112, 37, 0, 0, Math.PI * 2);
  ctx.fill();
  // Soft subtle parking gravel texture flecks
  for (let i = 0; i < 36; i++) {
    const gx = 960 + (rand() - 0.5) * 196;
    const gy = 1272 + (rand() - 0.5) * 56;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(138, 108, 72, 0.28)' : 'rgba(255, 246, 224, 0.42)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2.5 + rand() * 2.5, 1.5 + rand() * 1.4, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cozy lush garden roundabout island with stone curbing
  ctx.fillStyle = 'rgba(72, 92, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(962, 1387, 56, 37, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#92c468';
  ctx.beginPath();
  ctx.ellipse(960, 1384, 52, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Dressed stone border pebbles around roundabout island
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const sx = 960 + Math.cos(a) * 51;
    const sy = 1384 + Math.sin(a) * 33;
    ctx.fillStyle = i % 2 === 0 ? '#cec1ab' : '#bfb199';
    ctx.strokeStyle = 'rgba(92, 74, 54, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 8, 5.2, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#add77e';
  ctx.beginPath();
  ctx.ellipse(958, 1381, 36, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.35;
    const fx = 960 + Math.cos(a) * (12 + rand() * 14);
    const fy = 1382 + Math.sin(a) * (7 + rand() * 8);
    drawTinyFlower(ctx, fx, fy, i % 3 === 0 ? '#ffd2e2' : i % 3 === 1 ? '#fff2b0' : '#ffffff');
  }

  // Cobblestone threshold apron directly underneath the Main Gate swinging leaves
  const cobbleCols = ['#cbc0aa', '#bfb29c', '#d5c9b5', '#b8aa94'];
  for (let row = 0; row < 2; row++) {
    for (let gx = MAIN_GATE.x - 82; gx <= MAIN_GATE.x + 68; gx += 22) {
      const ox = row === 1 ? 10 : 0;
      ctx.fillStyle = cobbleCols[Math.floor(rand() * cobbleCols.length)]!;
      ctx.strokeStyle = 'rgba(84, 68, 50, 0.42)';
      ctx.lineWidth = 1.4;
      roundRect(ctx, gx + ox - 4, MAIN_GATE.y - 10 + row * 13, 19, 11, 4);
      ctx.fill();
      ctx.stroke();
    }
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
  // Soft irregular organic mossy earth wash fading naturally into meadow (NO sterile grey pill box!)
  const traceWobble = (pad: number) => {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const rx = w * 0.5 + pad;
    const ry = h * 0.5 + pad;
    ctx.beginPath();
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      // Squircle shape gently modulated by noise so it hugs the 4 workshops organically
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.62);
      const wob = 0.96 + smoothNoise(ca * 2.1 + 3.2, sa * 2.1 + 7.4) * 0.075;
      const px = cx + sx * rx * wob;
      const py = cy + sy * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.fillStyle = 'rgba(84, 114, 50, 0.24)';
  traceWobble(12);
  ctx.fill();
  ctx.fillStyle = 'rgba(176, 148, 108, 0.48)';
  traceWobble(2);
  ctx.fill();
  ctx.fillStyle = 'rgba(206, 182, 142, 0.66)';
  traceWobble(-6);
  ctx.fill();

  // Clip inside irregular organic courtyard and paint warm hand-dressed sandstone/terracotta pavers
  ctx.save();
  traceWobble(-8);
  ctx.clip();
  const stonePalette = ['#e7d3b2', '#d9bf98', '#ecdcc0', '#d1b58d', '#dfcaa5', '#d9c0a2'];
  for (let py = y + 6; py < y + h; py += 28) {
    const rowIdx = Math.floor(py / 28);
    const rowOff = rowIdx % 2 === 0 ? 0 : 19;
    for (let px = x + rowOff - 12; px < x + w + 8; px += 42) {
      // Soft mossy gaps near perimeter edges so plaza dissolves naturally into grass!
      const edgeDist = Math.min(px - x, x + w - px, py - y, y + h - py);
      if (edgeDist < 24 && rand() < 0.32) continue;
      if (rand() < 0.06) continue;
      const sw = 28 + rand() * 14;
      const sh = 18 + rand() * 9;
      const ox = (rand() - 0.5) * 6;
      const oy = (rand() - 0.5) * 4;
      const rot = (rand() - 0.5) * 0.1;
      ctx.save();
      ctx.translate(px + sw * 0.5 + ox, py + sh * 0.5 + oy);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(108, 82, 54, 0.24)';
      roundRect(ctx, -sw * 0.5 + 1.5, -sh * 0.5 + 2, sw, sh, 8);
      ctx.fill();
      ctx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)]!;
      ctx.strokeStyle = 'rgba(116, 88, 56, 0.28)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 232, 0.38)';
      roundRect(ctx, -sw * 0.44, -sh * 0.4, sw * 0.68, sh * 0.3, 4);
      ctx.fill();
      ctx.restore();

      if (rand() > 0.78) {
        ctx.fillStyle = 'rgba(106, 148, 62, 0.48)';
        ctx.beginPath();
        ctx.ellipse(px + rand() * 10, py + sh + 1, 4.5 + rand() * 3.5, 2.5 + rand() * 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Natural creeping grass tufts & tiny daisies hugging courtyard edges
  for (let gx = x + 36; gx < x + w - 36; gx += 44) {
    if (rand() > 0.28) drawMiniGrassTuft(ctx, gx + (rand() - 0.5) * 18, y + (rand() - 0.5) * 10, 0.85, rand);
    if (rand() > 0.28) drawMiniGrassTuft(ctx, gx + (rand() - 0.5) * 18, y + h + (rand() - 0.5) * 10, 0.88, rand);
    if (rand() > 0.84) drawTinyFlower(ctx, gx, y + h + 8 + rand() * 6, '#fff2b0');
  }
  ctx.restore();
}

function drawPetSpaDeck(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number
): void {
  ctx.save();
  // Cast SE deck shadow
  ctx.fillStyle = 'rgba(58, 48, 28, 0.24)';
  roundRect(ctx, x + 5, y + 7, w, h, 18);
  ctx.fill();
  // Base deck thickness rim
  ctx.fillStyle = '#9c6e42';
  roundRect(ctx, x, y + 4, w, h - 2, 16);
  ctx.fill();
  // Warm cedar top deck
  ctx.fillStyle = '#d8ae7c';
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.clip();
  // Individual plank tones + wood grain + nail dots
  const plankCols = ['#d9b07f', '#cfa472', '#e0ba8a', '#c99c68'];
  for (let py = y, row = 0; py < y + h - 4; py += 16, row++) {
    ctx.fillStyle = plankCols[row % plankCols.length]!;
    ctx.fillRect(x, py, w, 15.5);
    ctx.strokeStyle = 'rgba(96, 66, 38, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, py);
    ctx.lineTo(x + w, py);
    ctx.stroke();
    // Subtle grain lines
    ctx.strokeStyle = 'rgba(130, 88, 50, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 6, py + 5);
    ctx.quadraticCurveTo(x + w * 0.5, py + 7 + (rand() - 0.5) * 3, x + w - 6, py + 5);
    ctx.stroke();
    // Nail heads
    ctx.fillStyle = 'rgba(84, 58, 36, 0.5)';
    ctx.beginPath();
    ctx.arc(x + 12, py + 8, 1.5, 0, Math.PI * 2);
    ctx.arc(x + w - 12, py + 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(90, 62, 36, 0.55)';
  ctx.lineWidth = 2.4;
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.stroke();
  // Cute moss & grass blades framing outer deck corners
  drawMiniGrassTuft(ctx, x - 4, y + 18, 0.9, rand);
  drawMiniGrassTuft(ctx, x + w + 2, y + h - 14, 0.9, rand);
  ctx.restore();
}

function drawCloverLawnPatch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number
): void {
  ctx.save();
  // Soft sunlit feathered clover patch (no harsh dashed oval!)
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 18, 0, 0, rx);
  g.addColorStop(0, 'rgba(202, 232, 146, 0.62)');
  g.addColorStop(0.68, 'rgba(176, 218, 122, 0.36)');
  g.addColorStop(1, 'rgba(154, 200, 102, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Delicate painted clover sprigs & daisies
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 0.85;
    const fx = cx + Math.cos(a) * rx * d;
    const fy = cy + Math.sin(a) * ry * d;
    drawClover(ctx, fx, fy, 0.8 + rand() * 0.45);
  }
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
  // SE contact shadow
  ctx.fillStyle = 'rgba(72, 60, 40, 0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 2.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfc0a5';
  ctx.strokeStyle = 'rgba(104, 84, 60, 0.40)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 250, 236, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-2.5, -2, rx * 0.5, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFarmGardenBed(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  const firstPlot = FARM_PLOT_COORDS[0]!;
  const lastPlot = FARM_PLOT_COORDS[FARM_PLOT_COORDS.length - 1]!;
  const minX = firstPlot.x - 74;
  const minY = firstPlot.y - 54;
  const fW = lastPlot.x - firstPlot.x + 148;
  const fH = lastPlot.y - firstPlot.y + 108;

  // Soft grass wear halo around garden bed
  ctx.fillStyle = 'rgba(76, 98, 42, 0.20)';
  roundRect(ctx, minX - 24, minY - 18, fW + 52, fH + 46, 36);
  ctx.fill();

  // Grounded SE cast shadow from cedar timber frame
  ctx.fillStyle = 'rgba(54, 44, 24, 0.28)';
  roundRect(ctx, minX - 4, minY - 2, fW + 24, fH + 26, 28);
  ctx.fill();

  // Outer weathered cedar timber beam frame
  const woodGrad = ctx.createLinearGradient(minX, minY, minX + fW, minY + fH);
  woodGrad.addColorStop(0, '#b58454');
  woodGrad.addColorStop(0.5, '#9d6e42');
  woodGrad.addColorStop(1, '#7e5430');
  ctx.fillStyle = woodGrad;
  roundRect(ctx, minX - 14, minY - 14, fW + 28, fH + 28, 24);
  ctx.fill();
  ctx.strokeStyle = '#5a3a22';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Wood plank seam dashes around cedar border
  ctx.strokeStyle = 'rgba(78, 48, 26, 0.35)';
  ctx.lineWidth = 1.6;
  for (let px = minX + 40; px < minX + fW - 20; px += 92) {
    ctx.beginPath();
    ctx.moveTo(px, minY - 14);
    ctx.lineTo(px, minY);
    ctx.moveTo(px, minY + fH);
    ctx.lineTo(px, minY + fH + 14);
    ctx.stroke();
  }

  // Rich organic sandy-loam interior bed
  const soilGrad = ctx.createLinearGradient(minX, minY, minX, minY + fH);
  soilGrad.addColorStop(0, '#d2af82');
  soilGrad.addColorStop(0.5, '#c69f70');
  soilGrad.addColorStop(1, '#b68c5e');
  ctx.fillStyle = soilGrad;
  roundRect(ctx, minX, minY, fW, fH, 16);
  ctx.fill();

  // Inner ambient occlusion shadow cast by top/left cedar wall onto the soil
  ctx.save();
  roundRect(ctx, minX, minY, fW, fH, 16);
  ctx.clip();
  const topAO = ctx.createLinearGradient(0, minY, 0, minY + 28);
  topAO.addColorStop(0, 'rgba(70, 44, 22, 0.36)');
  topAO.addColorStop(1, 'rgba(70, 44, 22, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(minX, minY, fW, 28);
  const leftAO = ctx.createLinearGradient(minX, 0, minX + 22, 0);
  leftAO.addColorStop(0, 'rgba(70, 44, 22, 0.28)');
  leftAO.addColorStop(1, 'rgba(70, 44, 22, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(minX, minY, 22, fH);

  // Subtle organic earth speckles & straw flecks between crop plots
  for (let i = 0; i < 160; i++) {
    const sx = minX + 12 + rand() * (fW - 24);
    const sy = minY + 12 + rand() * (fH - 24);
    ctx.fillStyle = rand() > 0.45 ? 'rgba(128, 92, 54, 0.22)' : 'rgba(240, 212, 174, 0.30)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 2 + rand() * 3.8, 1.3 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Sturdy iron-capped corner posts with sunlit highlight
  const corners = [
    [minX - 8, minY - 8],
    [minX + fW + 8, minY - 8],
    [minX - 8, minY + fH + 8],
    [minX + fW + 8, minY + fH + 8],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = 'rgba(46, 32, 18, 0.26)';
    ctx.beginPath();
    ctx.arc(cx! + 2.5, cy! + 3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7b522e';
    ctx.strokeStyle = '#4e311a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx!, cy!, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(232, 192, 144, 0.42)';
    ctx.beginPath();
    ctx.arc(cx! - 2.5, cy! - 2.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny grass tufts hugging exterior cedar planks so bed sits naturally in meadow
  for (let gx = minX + 18; gx < minX + fW; gx += 58) {
    if (rand() > 0.3) drawMiniGrassTuft(ctx, gx, minY - 14, 0.9, rand);
    if (rand() > 0.3) drawMiniGrassTuft(ctx, gx + 16, minY + fH + 17, 0.92, rand);
  }
  for (let gy = minY + 34; gy < minY + fH; gy += 62) {
    drawMiniGrassTuft(ctx, minX - 18, gy, 0.85, rand);
    drawMiniGrassTuft(ctx, minX + fW + 18, gy, 0.85, rand);
  }
  ctx.restore();
}

function drawOrganicLotusPond(ctx: CanvasRenderingContext2D, rand: () => number): void {
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  const rx = YARD_POND.w * 0.5;
  const ry = YARD_POND.h * 0.5;

  // Irregular hand-drawn curved organic pond silhouette (NOT geometric oval!)
  const tracePond = (scaleX: number, scaleY: number, ox = 0, oy = 0) => {
    const n = 28;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const wob =
        0.96 +
        Math.sin(a * 3 + 0.6) * 0.055 +
        Math.cos(a * 5 - 1.1) * 0.03 +
        Math.sin(a * 2 + 2.0) * 0.04;
      const px = pCx + ox + Math.cos(a) * rx * scaleX * wob;
      const py = pCy + oy + Math.sin(a) * ry * scaleY * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  // 1. Soft damp grass bank depression
  ctx.fillStyle = 'rgba(72, 120, 62, 0.34)';
  tracePond(1.18, 1.22, 0, 2);
  ctx.fill();

  // 2. Warm sandy pebble shoreline
  ctx.fillStyle = '#dec99e';
  tracePond(1.10, 1.12, 0, 1);
  ctx.fill();

  // 3. Dark wet shoreline rim (anchors water deeply below grass!)
  ctx.fillStyle = '#b49e76';
  tracePond(1.03, 1.04, 0, 1);
  ctx.fill();

  // 4. Shallow glowing turquoise ring
  ctx.fillStyle = '#7ecbd5';
  tracePond(0.98, 0.98, 0, 2);
  ctx.fill();

  // 5. Layered deep cerulean water gradient
  const wGrad = ctx.createRadialGradient(pCx - 48, pCy - 34, 18, pCx + 10, pCy + 10, rx * 0.96);
  wGrad.addColorStop(0, '#6dc8dc');
  wGrad.addColorStop(0.45, '#47a2be');
  wGrad.addColorStop(0.85, '#2e7d9d');
  wGrad.addColorStop(1, '#266987');
  ctx.fillStyle = wGrad;
  tracePond(0.90, 0.89, 2, 4);
  ctx.fill();

  // 6. Soft sunlit sky reflection shimmer & subtle caustics inside pond
  ctx.save();
  tracePond(0.88, 0.87, 2, 4);
  ctx.clip();
  const skyGlint = ctx.createLinearGradient(pCx - 120, pCy - 90, pCx + 40, pCy + 30);
  skyGlint.addColorStop(0, 'rgba(255, 252, 232, 0.24)');
  skyGlint.addColorStop(0.45, 'rgba(180, 238, 248, 0.08)');
  skyGlint.addColorStop(1, 'rgba(180, 238, 248, 0)');
  ctx.fillStyle = skyGlint;
  ctx.beginPath();
  ctx.ellipse(pCx - 58, pCy - 46, 118, 56, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Subtle shoreline inner water shadow on top-left bank (depth!)
  ctx.strokeStyle = 'rgba(28, 72, 92, 0.34)';
  ctx.lineWidth = 10;
  tracePond(0.91, 0.90, 0, 0);
  ctx.stroke();
  ctx.restore();

  // 7. Mossy river pebbles + overhanging shoreline grass tufts for hand-painted bank!
  const stoneCols = ['#b9b09e', '#9f9685', '#c9c1b0', '#8f8b7a'];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + rand() * 0.16;
    if (Math.abs(a) < 0.28 || Math.abs(a - Math.PI * 2) < 0.28) continue; // keep fishing dock bank clean!
    const wob =
      0.96 +
      Math.sin(a * 3 + 0.6) * 0.055 +
      Math.cos(a * 5 - 1.1) * 0.03 +
      Math.sin(a * 2 + 2.0) * 0.04;
    const rad = 1.03 + rand() * 0.08;
    const sx = pCx + Math.cos(a) * rx * rad * wob;
    const sy = pCy + Math.sin(a) * ry * rad * wob;
    ctx.fillStyle = stoneCols[Math.floor(rand() * stoneCols.length)]!;
    ctx.strokeStyle = 'rgba(72, 66, 56, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 5 + rand() * 7, 3.2 + rand() * 4, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (rand() > 0.56) {
      drawMiniGrassTuft(ctx, sx + Math.cos(a) * 14, sy + Math.sin(a) * 10, 0.78, rand);
    }
  }

  // 8. Soft contact shadow in water beneath fishing dock
  ctx.fillStyle = 'rgba(24, 56, 72, 0.32)';
  ctx.beginPath();
  ctx.ellipse(YARD_POND.x + YARD_POND.w - 30, pCy + 20, 74, 34, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // 9. Floating lily pads (with subtle dark water shadow beneath each!) & blooming lotuses
  const lilies: ReadonlyArray<[number, number, number, string | null]> = [
    [pCx - 114, pCy - 30, 22, '#ffb6cd'],
    [pCx - 62, pCy + 64, 19, null],
    [pCx + 18, pCy - 74, 18, '#ffd4e4'],
    [pCx - 128, pCy + 34, 16, null],
    [pCx + 76, pCy + 76, 17, '#ffb6cd'],
    [pCx + 114, pCy - 28, 15, '#fff4d4'],
    [pCx - 16, pCy + 82, 14, null],
  ];
  for (const [lx, ly, lr, flowerColor] of lilies) {
    // Water drop shadow slightly SE
    ctx.fillStyle = 'rgba(24, 62, 78, 0.30)';
    ctx.beginPath();
    ctx.ellipse(lx + 3, ly + 4, lr, lr * 0.72, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Leaf body
    ctx.fillStyle = '#569c58';
    ctx.strokeStyle = 'rgba(42, 82, 44, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.72, 0.3, 0.25, Math.PI * 2 - 0.15);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sunlit top-left leaf highlight
    ctx.fillStyle = 'rgba(156, 212, 128, 0.45)';
    ctx.beginPath();
    ctx.ellipse(lx - lr * 0.22, ly - lr * 0.18, lr * 0.42, lr * 0.24, 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (flowerColor) {
      ctx.fillStyle = flowerColor;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(a) * 5.2, ly + Math.sin(a) * 3.6, 5.2, 2.7, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe57a';
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 10. Lush lakeside cattails & reed clusters on NW, SW, N & SE edges
  const reedClusters: ReadonlyArray<[number, number, number]> = [
    [YARD_POND.x + 18, YARD_POND.y + 48, 1.1],
    [YARD_POND.x + 48, YARD_POND.y + 18, 0.95],
    [YARD_POND.x + 56, YARD_POND.y + YARD_POND.h - 14, 1.05],
    [YARD_POND.x + 18, YARD_POND.y + YARD_POND.h - 56, 0.85],
    [YARD_POND.x + YARD_POND.w - 42, YARD_POND.y + YARD_POND.h - 12, 1.0],
    [YARD_POND.x + YARD_POND.w - 64, YARD_POND.y + 16, 0.9],
  ];
  for (const [rxp, ryp, sc] of reedClusters) {
    ctx.fillStyle = 'rgba(42, 68, 36, 0.25)';
    ctx.beginPath();
    ctx.ellipse(rxp + 4, ryp + 3, 18 * sc, 7 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#477f42';
    ctx.lineWidth = 3 * sc;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(rxp + i * 5.5 * sc, ryp);
      ctx.quadraticCurveTo(
        rxp + i * 7.5 * sc,
        ryp - 16 * sc,
        rxp + i * 9.5 * sc,
        ryp - (22 + (2 - Math.abs(i)) * 6) * sc
      );
      ctx.stroke();
    }
    // Warm brown cattail heads
    ctx.fillStyle = '#7c4f2e';
    ctx.beginPath();
    ctx.ellipse(rxp - 2 * sc, ryp - 23 * sc, 3.2 * sc, 7.6 * sc, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rxp + 7 * sc, ryp - 19 * sc, 2.8 * sc, 6.2 * sc, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawIntentionalGroundDecals(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  // Fallen sakura petals around every sakura tree
  const sakuraTrees: ReadonlyArray<[number, number]> = [
    [1020, 212],
    [195, 1372],
    [2395, 672],
  ];
  for (const [tx, ty] of sakuraTrees) {
    // Soft canopy ambient tint on grass directly beneath sakura
    ctx.fillStyle = 'rgba(130, 146, 86, 0.14)';
    ctx.beginPath();
    ctx.ellipse(tx + 10, ty + 4, 82, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 24; i++) {
      const a = rand() * Math.PI * 2;
      const d = 14 + rand() * 78;
      ctx.fillStyle = i % 3 === 0 ? '#ffc4d6' : i % 3 === 1 ? '#ffdce8' : '#ffaec7';
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.45, 3.2, 2.0, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fallen golden-amber oak leaves & mossy root cushions around every oak tree
  const oakTrees: ReadonlyArray<[number, number]> = [
    [245, 260],
    [425, 1400],
    [2365, 270],
    [2345, 1270],
    [2215, 1412],
  ];
  for (const [tx, ty] of oakTrees) {
    ctx.fillStyle = 'rgba(72, 102, 46, 0.18)';
    ctx.beginPath();
    ctx.ellipse(tx + 8, ty + 4, 72, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2;
      const d = 14 + rand() * 68;
      ctx.fillStyle = i % 3 === 0 ? '#c89e48' : i % 3 === 1 ? '#a88438' : '#85a24a';
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.44, 3.6, 2.1, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Damp moss cushions & grass tufts framing key landmarks
  const mossSpots: ReadonlyArray<[number, number, number]> = [
    [690, 428, 38],
    [1085, 378, 30],
    [545, 1185, 26],
    [115, 1130, 28],
    [1995, 1415, 24],
    [2235, 1160, 24],
  ];
  for (const [mx, my, mr] of mossSpots) {
    ctx.fillStyle = 'rgba(92, 138, 56, 0.22)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 2, mr, mr * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRichMeadowFoliage(ctx: CanvasRenderingContext2D, rand: () => number): void {
  const isBlocked = (fx: number, fy: number) => {
    if (fy > 1532 && fy < 1732) return true;
    if (fx > 1340 && fx < 1965 && fy > 1015 && fy < 1475) return true;
    if (
      fx > FACTORY_PLAZA_RECT.x - 16 &&
      fx < FACTORY_PLAZA_RECT.x + FACTORY_PLAZA_RECT.w + 16 &&
      fy > FACTORY_PLAZA_RECT.y - 12 &&
      fy < FACTORY_PLAZA_RECT.y + FACTORY_PLAZA_RECT.h + 12
    )
      return true;
    if (
      fx > YARD_POND.x - 36 &&
      fx < YARD_POND.x + YARD_POND.w + 56 &&
      fy > YARD_POND.y - 26 &&
      fy < YARD_POND.y + YARD_POND.h + 36
    )
      return true;
    if (fx > 170 && fx < 328 && fy > 400 && fy < 520) return true;
    if (fx > 835 && fx < 1090 && fy > 1200 && fy < 1545) return true;
    return false;
  };

  // Multi-blade painterly grass tufts across the open meadow
  for (let i = 0; i < 640; i++) {
    const gx = 38 + rand() * (YARD_WIDTH - 76);
    const gy = 86 + rand() * (YARD_HEIGHT - 130);
    if (isBlocked(gx, gy)) continue;
    drawMiniGrassTuft(ctx, gx, gy, 0.72 + rand() * 0.52, rand);
  }

  // Organic wildflower drifts (clusters of 3-5, NOT isolated polka-dots!)
  const flowerPalettes = ['#ffd4e2', '#fff2a8', '#ffffff', '#e4d0ff', '#ffdab4'];
  for (let c = 0; c < 44; c++) {
    const cx = 72 + rand() * (YARD_WIDTH - 144);
    const cy = 128 + rand() * (YARD_SOUTH_FENCE_Y - 170);
    if (isBlocked(cx, cy)) continue;
    if (
      cx > ANIMAL_PEN_RECT.x &&
      cx < ANIMAL_PEN_RECT.x + ANIMAL_PEN_RECT.w &&
      cy > ANIMAL_PEN_RECT.y &&
      cy < ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h
    )
      continue;
    const baseColor = flowerPalettes[c % flowerPalettes.length]!;
    const count = 3 + Math.floor(rand() * 4);
    for (let j = 0; j < count; j++) {
      const fx = cx + (rand() - 0.5) * 42;
      const fy = cy + (rand() - 0.5) * 28;
      if (rand() > 0.35) drawClover(ctx, fx + 4, fy + 3, 0.72);
      drawTinyFlower(ctx, fx, fy, j === 0 ? baseColor : flowerPalettes[(c + j) % flowerPalettes.length]!);
    }
  }
}

function drawMiniGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rand: () => number
): void {
  const blades = 3 + (rand() > 0.65 ? 1 : 0);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.8 * scale;
  // Base shadow blade
  ctx.strokeStyle = rand() > 0.4 ? 'rgba(72, 118, 48, 0.42)' : 'rgba(92, 138, 56, 0.38)';
  for (let i = 0; i < blades; i++) {
    const spread = (i - (blades - 1) * 0.5) * 3.8 * scale;
    const h = (7 + rand() * 5) * scale;
    ctx.beginPath();
    ctx.moveTo(x + spread * 0.35, y);
    ctx.quadraticCurveTo(x + spread * 0.7, y - h * 0.6, x + spread * 1.15, y - h);
    ctx.stroke();
  }
  // Tiny sunlit highlight blade
  ctx.strokeStyle = 'rgba(220, 240, 158, 0.44)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(x - 1 * scale, y);
  ctx.quadraticCurveTo(x - 3 * scale, y - 5 * scale, x - 4.2 * scale, y - 8 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawClover(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(94, 148, 62, 0.46)';
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2 - Math.PI * 0.5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 2.8 * scale, y + Math.sin(a) * 2.2 * scale, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTinyFlower(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.save();
  // Tiny contact dot shadow
  ctx.fillStyle = 'rgba(54, 88, 36, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 2, 4.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 3.1, y + Math.sin(a) * 2.7, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2bc48';
  ctx.beginPath();
  ctx.arc(x, y, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Generates cozy wooden cottage interior floor & walls texture.
 */
export function buildHouseInteriorTexture(scene: Phaser.Scene): string {
  const key = 'tg_house_interior_v2';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, HOUSE_WIDTH, HOUSE_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;

  // Deterministic seed for wood knots & woven rug grain
  let hSeed = 4073;
  const rand = () => {
    hSeed = (hSeed * 16807) % 2147483647;
    return (hSeed - 1) / 2147483646;
  };

  // Warm cozy dusk outer frame backdrop
  const outerBg = ctx.createRadialGradient(HOUSE_WIDTH * 0.5, HOUSE_HEIGHT * 0.48, 220, HOUSE_WIDTH * 0.5, HOUSE_HEIGHT * 0.5, 680);
  outerBg.addColorStop(0, '#4a3538');
  outerBg.addColorStop(1, '#2b1e23');
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, HOUSE_WIDTH, HOUSE_HEIGHT);

  const rX = 72;
  const rY = 72;
  const rW = HOUSE_WIDTH - 144;
  const rH = HOUSE_HEIGHT - 120;

  // Soft outer drop shadow framing the cottage room
  ctx.fillStyle = 'rgba(18, 10, 14, 0.45)';
  roundRect(ctx, rX - 6, rY + 8, rW + 20, rH + 14, 24);
  ctx.fill();

  // Warm cream plaster back wall with subtle vertical sunlight gradient
  const wallH = 148;
  const wallGrad = ctx.createLinearGradient(0, rY, 0, rY + wallH);
  wallGrad.addColorStop(0, '#fff2df');
  wallGrad.addColorStop(0.65, '#f6e1c6');
  wallGrad.addColorStop(1, '#e8caa8');
  ctx.fillStyle = wallGrad;
  roundRect(ctx, rX, rY, rW, wallH + 20, 18);
  ctx.fill();

  // Delicate cream wallpaper botanical stripe wash
  ctx.fillStyle = 'rgba(222, 186, 152, 0.14)';
  for (let wx = rX + 20; wx < rX + rW - 10; wx += 44) {
    ctx.fillRect(wx, rY + 8, 16, wallH - 44);
  }

  // Timber wainscoting paneling with subtle plank seams
  ctx.fillStyle = '#cca278';
  ctx.fillRect(rX, rY + wallH - 40, rW, 42);
  ctx.fillStyle = 'rgba(248, 224, 192, 0.32)';
  ctx.fillRect(rX, rY + wallH - 40, rW, 5);
  ctx.strokeStyle = 'rgba(128, 86, 52, 0.25)';
  ctx.lineWidth = 2;
  for (let px = rX + 28; px < rX + rW; px += 46) {
    ctx.beginPath();
    ctx.moveTo(px, rY + wallH - 36);
    ctx.lineTo(px, rY + wallH);
    ctx.stroke();
  }
  ctx.strokeStyle = '#926744';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rX, rY + wallH - 40);
  ctx.lineTo(rX + rW, rY + wallH - 40);
  ctx.moveTo(rX, rY + wallH);
  ctx.lineTo(rX + rW, rY + wallH);
  ctx.stroke();

  const drawWindow = (wx: number, wy: number) => {
    // Window frame outer soft shadow
    ctx.fillStyle = 'rgba(104, 72, 48, 0.20)';
    roundRect(ctx, wx + 2, wy + 5, 112, 74, 12);
    ctx.fill();
    // Morning sky gradient
    const sky = ctx.createLinearGradient(wx, wy, wx, wy + 72);
    sky.addColorStop(0, '#8ad0f0');
    sky.addColorStop(0.7, '#c7ecfb');
    sky.addColorStop(1, '#e8f7e4');
    ctx.fillStyle = sky;
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.fill();
    // Soft puffy cloud peeking outside
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(wx + 32, wy + 24, 11, 0, Math.PI * 2);
    ctx.arc(wx + 44, wy + 22, 13, 0, Math.PI * 2);
    ctx.arc(wx + 56, wy + 25, 10, 0, Math.PI * 2);
    ctx.fill();
    // Window sill glass sheen
    ctx.fillStyle = 'rgba(255, 250, 224, 0.45)';
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy + 8);
    ctx.lineTo(wx + 46, wy + 8);
    ctx.lineTo(wx + 20, wy + 64);
    ctx.lineTo(wx + 8, wy + 64);
    ctx.closePath();
    ctx.fill();
    // Timber mullions
    ctx.strokeStyle = '#85593b';
    ctx.lineWidth = 6.5;
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(wx + 54, wy);
    ctx.lineTo(wx + 54, wy + 72);
    ctx.moveTo(wx, wy + 36);
    ctx.lineTo(wx + 108, wy + 36);
    ctx.stroke();
    // Window sill ledge
    ctx.fillStyle = '#c89668';
    ctx.strokeStyle = '#7c5234';
    ctx.lineWidth = 2;
    roundRect(ctx, wx - 6, wy + 70, 120, 10, 4);
    ctx.fill();
    ctx.stroke();
    // Soft linen pastel curtains with warm fold shadows
    const cGrad = ctx.createLinearGradient(wx - 10, wy, wx + 22, wy);
    cGrad.addColorStop(0, '#e8aebf');
    cGrad.addColorStop(0.55, '#f9cdd9');
    cGrad.addColorStop(1, '#efb7c8');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.moveTo(wx - 8, wy - 4);
    ctx.lineTo(wx + 22, wy - 4);
    ctx.quadraticCurveTo(wx + 8, wy + 40, wx + 18, wy + 78);
    ctx.lineTo(wx - 10, wy + 78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wx + 116, wy - 4);
    ctx.lineTo(wx + 86, wy - 4);
    ctx.quadraticCurveTo(wx + 100, wy + 40, wx + 90, wy + 78);
    ctx.lineTo(wx + 118, wy + 78);
    ctx.closePath();
    ctx.fill();
    // Wooden curtain rod
    ctx.strokeStyle = '#754b2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx - 16, wy - 4);
    ctx.lineTo(wx + 124, wy - 4);
    ctx.stroke();
  };
  drawWindow(280, rY + 26);
  drawWindow(640, rY + 26);

  // Cute framed love art + flanking tiny botanical shelf frame
  ctx.fillStyle = 'rgba(104, 72, 48, 0.22)';
  roundRect(ctx, 488, rY + 38, 68, 56, 8);
  ctx.fill();
  ctx.fillStyle = '#fff9f2';
  ctx.strokeStyle = '#8e6243';
  ctx.lineWidth = 4.5;
  roundRect(ctx, 486, rY + 34, 68, 56, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f07c9b';
  drawHeart(ctx, 520, rY + 66, 16);

  // Small cozy wooden wall shelf right of wardrobe spot
  ctx.fillStyle = '#b48052';
  roundRect(ctx, 818, rY + 64, 78, 8, 3);
  ctx.fill();
  // Little trailing pothos pot on wall shelf
  ctx.fillStyle = '#d98c6c';
  roundRect(ctx, 834, rY + 48, 18, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#6da856';
  ctx.beginPath();
  ctx.arc(843, rY + 44, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(834, rY + 52, 5, 0, Math.PI * 2);
  ctx.fill();
  // Little framed leaf photo
  ctx.fillStyle = '#fff8ee';
  ctx.strokeStyle = '#8c6244';
  ctx.lineWidth = 2.5;
  roundRect(ctx, 862, rY + 38, 22, 26, 3);
  ctx.fill();
  ctx.stroke();

  // Warm honey-oak wooden floor with plank grain, knots & beveled joints
  const floorY = rY + wallH;
  const floorH = rH - wallH;
  ctx.fillStyle = '#d8ae82';
  ctx.fillRect(rX, floorY, rW, floorH);

  const plankH = 38;
  const plankShades = ['#ddb589', '#d2a679', '#e2bc91', '#cfa173'];
  for (let row = 0; row * plankH < floorH; row++) {
    const py = floorY + row * plankH;
    const hClip = Math.min(plankH, floorY + floorH - py);
    ctx.fillStyle = plankShades[row % plankShades.length]!;
    ctx.fillRect(rX, py, rW, hClip);
    // Subtle wood grain waves per plank
    ctx.strokeStyle = 'rgba(138, 92, 52, 0.14)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 2; g++) {
      const gy = py + 11 + g * 14;
      if (gy >= floorY + floorH - 2) continue;
      ctx.beginPath();
      ctx.moveTo(rX, gy);
      ctx.quadraticCurveTo(rX + rW * 0.35, gy + (rand() - 0.5) * 6, rX + rW, gy + (rand() - 0.5) * 3);
      ctx.stroke();
    }
    // Horizontal plank bevel seam
    ctx.strokeStyle = 'rgba(116, 76, 44, 0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(rX, py);
    ctx.lineTo(rX + rW, py);
    ctx.stroke();
    // Staggered vertical plank joints
    const offset = (row % 2) * 84 + ((row % 3) * 28);
    for (let px = rX + offset; px < rX + rW; px += 176) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, Math.min(py + plankH, floorY + floorH));
      ctx.stroke();
    }
  }

  // Cozy wall-to-floor ambient occlusion shadow along back wall & corners
  const floorWallAO = ctx.createLinearGradient(0, floorY, 0, floorY + 34);
  floorWallAO.addColorStop(0, 'rgba(72, 46, 26, 0.26)');
  floorWallAO.addColorStop(1, 'rgba(72, 46, 26, 0)');
  ctx.fillStyle = floorWallAO;
  ctx.fillRect(rX, floorY, rW, 34);

  // Checkered sage-cream kitchen ceramic tiles with delicate grout lines
  const kW = 285,
    kH = 148,
    tile = 32;
  for (let ty = 0; ty < kH; ty += tile) {
    for (let tx = 0; tx < kW; tx += tile) {
      const even = (tx / tile + ty / tile) % 2 === 0;
      ctx.fillStyle = even ? '#f8f2e6' : '#cbe4d8';
      ctx.fillRect(rX + tx, floorY + ty, Math.min(tile, kW - tx), Math.min(tile, kH - ty));
    }
  }
  ctx.strokeStyle = 'rgba(130, 108, 86, 0.22)';
  ctx.lineWidth = 1;
  for (let tx = 0; tx <= kW; tx += tile) {
    ctx.beginPath();
    ctx.moveTo(rX + tx, floorY);
    ctx.lineTo(rX + tx, floorY + kH);
    ctx.stroke();
  }
  for (let ty = 0; ty <= kH; ty += tile) {
    ctx.beginPath();
    ctx.moveTo(rX, floorY + ty);
    ctx.lineTo(rX + kW, floorY + ty);
    ctx.stroke();
  }
  ctx.strokeStyle = '#9c7858';
  ctx.lineWidth = 3;
  ctx.strokeRect(rX, floorY, kW, kH);

  // Soft woven living-room oval rug (rich textured threads, stitched border, NO flat blob!)
  ctx.save();
  ctx.fillStyle = 'rgba(78, 52, 34, 0.14)';
  ctx.beginPath();
  ctx.ellipse(328, 485, 152, 96, 0, 0, Math.PI * 2);
  ctx.fill();
  const lRug = ctx.createRadialGradient(318, 466, 18, 325, 480, 154);
  lRug.addColorStop(0, '#fdf0f3');
  lRug.addColorStop(0.75, '#f6dce4');
  lRug.addColorStop(1, '#ecc6d2');
  ctx.fillStyle = lRug;
  ctx.strokeStyle = '#dca2b5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(325, 480, 150, 95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Stitched inner braided ring
  ctx.strokeStyle = 'rgba(222, 134, 160, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.ellipse(325, 480, 134, 82, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(236, 168, 188, 0.55)';
  drawHeart(ctx, 325, 488, 24);
  ctx.restore();

  // Warm woven bedroom area rug with cute cream fringe tassels!
  ctx.save();
  ctx.fillStyle = 'rgba(78, 52, 34, 0.14)';
  roundRect(ctx, 648, 294, 270, 182, 24);
  ctx.fill();
  const bRug = ctx.createLinearGradient(645, 290, 915, 470);
  bRug.addColorStop(0, '#f4eff9');
  bRug.addColorStop(1, '#e6dbf2');
  ctx.fillStyle = bRug;
  ctx.strokeStyle = '#c5b1dc';
  ctx.lineWidth = 3.5;
  roundRect(ctx, 645, 290, 270, 180, 24);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(176, 152, 204, 0.52)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  roundRect(ctx, 661, 304, 238, 152, 16);
  ctx.stroke();
  ctx.setLineDash([]);
  // Subtle cream fringe tassels on left & right edges
  ctx.strokeStyle = '#f5eadc';
  ctx.lineWidth = 3;
  for (let ty = 314; ty <= 448; ty += 12) {
    ctx.beginPath();
    ctx.moveTo(645, ty);
    ctx.lineTo(634, ty);
    ctx.moveTo(915, ty);
    ctx.lineTo(926, ty);
    ctx.stroke();
  }
  ctx.restore();

  // Warm diagonal morning sunbeams streaming through BOTH windows onto the oak floor!
  ctx.save();
  for (const wx of [280, 640]) {
    const beam = ctx.createLinearGradient(wx + 20, rY + 95, wx + 185, floorY + 260);
    beam.addColorStop(0, 'rgba(255, 248, 204, 0.24)');
    beam.addColorStop(0.55, 'rgba(255, 248, 204, 0.11)');
    beam.addColorStop(1, 'rgba(255, 248, 204, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(wx + 4, floorY);
    ctx.lineTo(wx + 108, floorY);
    ctx.lineTo(wx + 218, floorY + 275);
    ctx.lineTo(wx + 92, floorY + 275);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Outer carved timber wall frame
  ctx.strokeStyle = '#684430';
  ctx.lineWidth = 14;
  roundRect(ctx, rX, rY, rW, rH, 20);
  ctx.stroke();

  // Door threshold step at bottom center
  ctx.fillStyle = '#e8be92';
  ctx.fillRect(468, rY + rH - 12, 104, 24);
  ctx.strokeStyle = '#684430';
  ctx.lineWidth = 4;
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
  ctx.bezierCurveTo(cx - size, cy - size * 0.25, cx - size * 0.55, cy - size, cx, cy - size * 0.35);
  ctx.bezierCurveTo(cx + size * 0.55, cy - size, cx + size, cy - size * 0.25, cx, cy + size * 0.45);
  ctx.closePath();
  ctx.fill();
}
