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
  const cell = 56;
  for (let y = 0; y < YARD_HEIGHT; y += cell) {
    for (let x = 0; x < YARD_WIDTH; x += cell) {
      const n = fbm(x * 0.0022, y * 0.0022);
      const n2 = fbm(x * 0.0062 + 21.3, y * 0.0058 + 8.7);
      const cx = x + (n2 - 0.5) * 44;
      const cy = y + (n - 0.5) * 44;
      const r = 68 + n * 64;
      let col: string;
      if (n > 0.60) col = `rgba(216, 238, 140, ${(n - 0.56) * 0.72})`; // sunlit golden-green meadow
      else if (n < 0.42) col = `rgba(82, 128, 56, ${(0.45 - n) * 0.76})`; // cool olive moss shade
      else col = `rgba(150, 196, 98, 0.16)`; // warm mid painterly blend
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(145, 194, 102, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hand-brushed gouache meadow strokes (eliminates flat zoomed-in green slab!)
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 1600; i++) {
    const bx = rand() * YARD_WIDTH;
    const by = rand() * YARD_HEIGHT;
    const len = 10 + rand() * 18;
    const ang = -0.35 + (rand() - 0.5) * 0.55;
    const n = fbm(bx * 0.003, by * 0.003);
    ctx.strokeStyle =
      n > 0.56
        ? 'rgba(218, 238, 144, 0.14)'
        : n < 0.43
          ? 'rgba(68, 108, 46, 0.14)'
          : 'rgba(124, 174, 80, 0.12)';
    ctx.lineWidth = 2.6 + rand() * 3.8;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len * 0.55);
    ctx.stroke();
  }
  ctx.restore();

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

  // Soft grassy meadow verge south of perimeter fence + warm grounded fence base shadow!
  ctx.save();
  const southVerge = ctx.createLinearGradient(0, YARD_SOUTH_FENCE_Y - 12, 0, YARD_HEIGHT);
  southVerge.addColorStop(0, '#689948');
  southVerge.addColorStop(0.32, '#7db05a');
  southVerge.addColorStop(1, '#649246');
  ctx.fillStyle = southVerge;
  ctx.fillRect(0, YARD_SOUTH_FENCE_Y + 2, YARD_WIDTH, YARD_HEIGHT - YARD_SOUTH_FENCE_Y - 2);
  // Directional SE shadow strip grounding the entire south perimeter fence
  const fenceShadow = ctx.createLinearGradient(0, YARD_SOUTH_FENCE_Y - 4, 0, YARD_SOUTH_FENCE_Y + 18);
  fenceShadow.addColorStop(0, 'rgba(46, 54, 24, 0.34)');
  fenceShadow.addColorStop(0.5, 'rgba(54, 62, 28, 0.15)');
  fenceShadow.addColorStop(1, 'rgba(54, 62, 28, 0)');
  ctx.fillStyle = fenceShadow;
  ctx.fillRect(0, YARD_SOUTH_FENCE_Y - 4, MAIN_GATE.x - 102, 22);
  ctx.fillRect(MAIN_GATE.x + 102, YARD_SOUTH_FENCE_Y - 4, YARD_WIDTH - MAIN_GATE.x - 102, 22);
  ctx.restore();

  // =========================================================================
  // 2. LAYER 1 — DISTANT BACKGROUND BORDER HILLS & TREELINE SILHOUETTES
  // =========================================================================
  drawDistantBorderFoliage(ctx, rand);

  // =========================================================================
  // 3. ORGANIC FEATHERED DIRT PATHS (variable-width painterly brush!)
  // =========================================================================
  const pathRoutes: ReadonlyArray<[number, number, number, number, number, number, number]> = [
    // Cottage terrace -> heart curve -> picnic lawn -> central fountain
    [665, 456, 680, 565, 748, 665, 76],
    [748, 665, 810, 745, 838, 845, 68],
    // Cottage door -> mailbox -> wishing well -> chicken coop front gate
    [690, 492, 835, 498, 922, 468, 56],
    [922, 468, 1020, 434, 1110, 432, 50],
    [1110, 432, 1275, 422, 1440, 404, 46],
    // Gentle branch from well south to artisan flagstone plaza (smooth S-sweep, no sharp angle!)
    [1175, 448, 1228, 592, 1248, 725, 46],
    [1248, 725, 1265, 815, 1345, 850, 54],
    // Courtyard -> west gentle arc toward pet clover lawn & spa deck
    [680, 565, 565, 588, 455, 608, 54],
    // Central fountain loop -> artisan plaza
    [838, 845, 965, 875, 1085, 868, 58],
    [1085, 868, 1210, 862, 1345, 855, 60],
    // Central spine: fountain crossroads -> market / order courtyard
    [838, 845, 865, 968, 945, 1115, 64],
    // Market courtyard -> east path to tool station & 4x4 farm entrance
    [1025, 1152, 1180, 1198, 1318, 1222, 54],
    // Gentle branch from central spine down to pond fishing dock
    [800, 865, 700, 932, 606, 966, 50],
    // Artisan plaza -> curving farm road to barn & crop bed
    [1765, 916, 1898, 1005, 2035, 1138, 52],
    // Organic gently swaying central pasture lane linking artisan plaza to all 4 paddock gates
    [1682, 752, 1664, 596, 1680, 412, 42],
    [1440, 396, 1560, 426, 1680, 416, 38],
    [1920, 396, 1800, 426, 1680, 416, 38],
    [1440, 666, 1562, 690, 1676, 678, 38],
    [1920, 666, 1798, 690, 1676, 678, 38],
  ];

  drawPainterlyDirtPaths(ctx, pathRoutes, rand);

  // Tighter natural worn earthen aprons (NO giant washed-out ovals!)
  drawOrganicApron(ctx, 680, 488, 92, 42, rand, 14); // cottage front door
  drawOrganicApron(ctx, 1024, 870, 74, 46, rand, 16); // fountain base dirt blend
  drawFountainCobbleRing(ctx, 1024, 870, 114, 70, rand); // charming dressed cobblestone circle under Heart Fountain!
  drawOrganicApron(ctx, 960, 1142, 116, 42, rand, 16); // order board + market yard (tighter!)
  drawOrganicApron(ctx, 1110, 1130, 74, 34, rand, 12); // market stall base
  drawOrganicApron(ctx, 2070, 1222, 92, 42, rand, 12); // barn front yard
  drawOrganicApron(ctx, 1320, 1222, 56, 32, rand, 10); // tool station base
  drawOrganicApron(ctx, 1680, 416, 56, 36, rand, 12); // soft pastoral paddock junction
  drawOrganicApron(ctx, 1680, 678, 62, 34, rand, 12); // soft southern paddock junction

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
  // Soft rolling muted countryside hills behind north fence (atmospheric depth!)
  const hillLayers: ReadonlyArray<[number, number, string, number]> = [
    [48, 34, '#5a8744', 0.48],
    [68, 28, '#6a9d52', 0.56],
    [92, 22, '#7cb15f', 0.42],
  ];
  for (const [baseY, amp, col, alpha] of hillLayers) {
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(-40, 0);
    for (let x = -40; x <= YARD_WIDTH + 60; x += 48) {
      const h = baseY + Math.sin(x * 0.004 + baseY) * amp + Math.cos(x * 0.011) * (amp * 0.45);
      ctx.lineTo(x, h);
    }
    ctx.lineTo(YARD_WIDTH + 60, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Soft forest edge shadow vignette framing West & East borders (ZERO repetitive semicircle bumps!)
  const leftEdge = ctx.createLinearGradient(0, 0, 86, 0);
  leftEdge.addColorStop(0, 'rgba(48, 78, 36, 0.52)');
  leftEdge.addColorStop(0.55, 'rgba(66, 102, 46, 0.18)');
  leftEdge.addColorStop(1, 'rgba(66, 102, 46, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 86, YARD_SOUTH_FENCE_Y);

  const rightEdge = ctx.createLinearGradient(YARD_WIDTH, 0, YARD_WIDTH - 86, 0);
  rightEdge.addColorStop(0, 'rgba(48, 78, 36, 0.52)');
  rightEdge.addColorStop(0.55, 'rgba(66, 102, 46, 0.18)');
  rightEdge.addColorStop(1, 'rgba(66, 102, 46, 0)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(YARD_WIDTH - 86, 0, 86, YARD_SOUTH_FENCE_Y);

  // Irregular asymmetric organic woodland canopy silhouettes tucked naturally along margins
  const leafCols = ['#4f7e3c', '#5e9045', '#6ea24f', '#467035'];
  for (let i = 0; i < 42; i++) {
    const isLeft = i % 2 === 0;
    const baseY = 90 + (i / 42) * (YARD_SOUTH_FENCE_Y - 120) + (rand() - 0.5) * 65;
    const r = 24 + rand() * 32;
    const cx = isLeft ? -8 + rand() * 24 : YARD_WIDTH + 8 - rand() * 24;
    ctx.globalAlpha = 0.52 + rand() * 0.24;
    ctx.fillStyle = leafCols[Math.floor(rand() * leafCols.length)]!;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, r * (0.78 + rand() * 0.45), r * (0.9 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    // Sunlit inner leaf puff on upper-left edge
    ctx.fillStyle = 'rgba(154, 198, 98, 0.24)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.22, baseY - r * 0.22, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawFountainCobbleRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rand: () => number
): void {
  ctx.save();
  // Soft warm mortar wash beneath flagstones
  const g = ctx.createRadialGradient(cx, cy, rx * 0.25, cx, cy, rx * 1.05);
  g.addColorStop(0, 'rgba(222, 206, 178, 0.78)');
  g.addColorStop(0.75, 'rgba(196, 178, 146, 0.52)');
  g.addColorStop(1, 'rgba(176, 160, 128, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.06, ry * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  const stoneCols = ['#efe3cb', '#e2d2b5', '#d5c3a4', '#f4ebd7'];
  // Concentric curved flagstones radiating gently around the heart fountain
  for (const ring of [0.58, 0.84]) {
    const count = ring < 0.7 ? 14 : 20;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const sx = cx + Math.cos(a) * rx * ring;
      const sy = cy + Math.sin(a) * ry * ring;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.fillStyle = 'rgba(104, 84, 60, 0.24)';
      ctx.beginPath();
      ctx.ellipse(1.5, 2, 11 + rand() * 3, 6.5 + rand() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = stoneCols[Math.floor(rand() * stoneCols.length)]!;
      ctx.strokeStyle = 'rgba(122, 98, 70, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5 + rand() * 3, 6.2 + rand() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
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
  // Pass 2: Shaded outer packed-earth rim
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = '#c9ad82';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.52, p.w * 0.49, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 3: Warm mid dirt roadbed
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = '#dec49c';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.44, p.w * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pass 4: Sunlit worn cream center track (softly shifted toward top-left sun!)
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = 'rgba(244, 229, 198, 0.85)';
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
  // Soft feathered radial earthen blend (eliminates hard concentric oval rims on path intersections)
  const maxR = Math.max(rx, ry);
  const grad = ctx.createRadialGradient(cx, cy, maxR * 0.12, cx, cy, maxR * 1.08);
  grad.addColorStop(0, 'rgba(244, 229, 198, 0.86)');
  grad.addColorStop(0.55, 'rgba(222, 196, 156, 0.68)');
  grad.addColorStop(0.84, 'rgba(201, 173, 130, 0.34)');
  grad.addColorStop(1, 'rgba(201, 173, 130, 0)');
  ctx.fillStyle = grad;
  trace(1.06);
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
    ctx.bezierCurveTo(1065, 1430, 1090, 1315, 960, 1272);
    ctx.bezierCurveTo(830, 1315, 855, 1430, 928, 1492);
    ctx.quadraticCurveTo(MAIN_GATE.x - 36, 1538, MAIN_GATE.x - 48, 1582);
    ctx.stroke();
  };

  drawLoop('rgba(96, 106, 56, 0.25)', 86);
  drawLoop('#c9ad82', 70);
  drawLoop('#e4cfa9', 50);

  // Subtle tire grooves inside loop
  drawLoop('rgba(168, 138, 98, 0.22)', 22);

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
  // Soft organic mossy earth base fading gently into surrounding meadow
  const traceOrg = (pad: number) => {
    ctx.beginPath();
    roundRect(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, 52 + pad);
  };
  ctx.fillStyle = 'rgba(86, 108, 52, 0.22)';
  traceOrg(10);
  ctx.fill();
  ctx.fillStyle = 'rgba(182, 162, 126, 0.62)';
  traceOrg(2);
  ctx.fill();
  ctx.fillStyle = 'rgba(218, 200, 168, 0.85)';
  traceOrg(-4);
  ctx.fill();

  // Clip inside courtyard and paint hand-dressed irregular natural flagstones
  ctx.save();
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 42);
  ctx.clip();
  const stonePalette = ['#efe1c6', '#e3d0b0', '#f3e7d0', '#d8c5a8', '#e8d8bc'];
  for (let py = y + 8; py < y + h - 4; py += 30) {
    const rowIdx = Math.floor(py / 30);
    const rowOff = rowIdx % 2 === 0 ? 0 : 21;
    for (let px = x + rowOff - 10; px < x + w; px += 44) {
      // Leave occasional soft mossy/organic variation gaps at edges
      if (rand() < 0.04) continue;
      const sw = 32 + rand() * 11;
      const sh = 20 + rand() * 7;
      const ox = (rand() - 0.5) * 4;
      const oy = (rand() - 0.5) * 3;
      const rot = (rand() - 0.5) * 0.06;
      ctx.save();
      ctx.translate(px + sw * 0.5 + ox, py + sh * 0.5 + oy);
      ctx.rotate(rot);
      // Lower-right mortar shadow bevel
      ctx.fillStyle = 'rgba(116, 94, 68, 0.28)';
      roundRect(ctx, -sw * 0.5 + 1.8, -sh * 0.5 + 2.2, sw, sh, 7);
      ctx.fill();
      // Main natural limestone paver
      ctx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)]!;
      ctx.strokeStyle = 'rgba(128, 102, 72, 0.30)';
      ctx.lineWidth = 1.4;
      roundRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 7);
      ctx.fill();
      ctx.stroke();
      // Top-left warm sunlit bevel highlight
      ctx.fillStyle = 'rgba(255, 250, 238, 0.42)';
      roundRect(ctx, -sw * 0.44, -sh * 0.42, sw * 0.72, sh * 0.32, 4);
      ctx.fill();
      ctx.restore();

      // Tiny moss cushion in random paver crevices
      if (rand() > 0.86) {
        ctx.fillStyle = 'rgba(112, 152, 68, 0.55)';
        ctx.beginPath();
        ctx.ellipse(px + 2, py + sh + 2, 4 + rand() * 3, 2.5 + rand() * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Natural grass tufts creeping softly over stone courtyard perimeter
  for (let gx = x + 28; gx < x + w - 28; gx += 46) {
    if (rand() > 0.35) drawMiniGrassTuft(ctx, gx + (rand() - 0.5) * 14, y - 2, 0.8, rand);
    if (rand() > 0.35) drawMiniGrassTuft(ctx, gx + (rand() - 0.5) * 14, y + h + 2, 0.82, rand);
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
  const minX = FARM_PLOT_COORDS[0]!.x - 74;
  const minY = FARM_PLOT_COORDS[0]!.y - 62;
  const fW = 3 * 122 + 148;
  const fH = 3 * 94 + 124;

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

  // 7. Mossy river pebbles scattered naturally along pond bank
  const stoneCols = ['#b9b09e', '#9f9685', '#c9c1b0', '#8f8b7a'];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.16;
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
  for (let i = 0; i < 920; i++) {
    const gx = 38 + rand() * (YARD_WIDTH - 76);
    const gy = 86 + rand() * (YARD_HEIGHT - 130);
    if (isBlocked(gx, gy)) continue;
    drawMiniGrassTuft(ctx, gx, gy, 0.72 + rand() * 0.56, rand);
  }

  // Organic wildflower drifts (clusters of 3-5, NOT isolated polka-dots!)
  const flowerPalettes = ['#ffd4e2', '#fff2a8', '#ffffff', '#e4d0ff', '#ffdab4'];
  for (let c = 0; c < 64; c++) {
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
  ctx.moveTo(rX, rY + wallH - 36);
  ctx.lineTo(rX + rW, rY + wallH - 36);
  ctx.moveTo(rX, rY + wallH);
  ctx.lineTo(rX + rW, rY + wallH);
  ctx.stroke();

  const drawWindow = (wx: number, wy: number) => {
    ctx.fillStyle = '#a4dcf5';
    roundRect(ctx, wx, wy, 108, 72, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 224, 0.55)';
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy + 8);
    ctx.lineTo(wx + 48, wy + 8);
    ctx.lineTo(wx + 22, wy + 64);
    ctx.lineTo(wx + 8, wy + 64);
    ctx.closePath();
    ctx.fill();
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

  ctx.fillStyle = '#fff9f2';
  ctx.strokeStyle = '#8e6243';
  ctx.lineWidth = 5;
  roundRect(ctx, 486, rY + 34, 68, 56, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f07c9b';
  drawHeart(ctx, 520, rY + 66, 16);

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

  const kW = 285,
    kH = 148,
    tile = 32;
  for (let ty = 0; ty < kH; ty += tile) {
    for (let tx = 0; tx < kW; tx += tile) {
      const even = (tx / tile + ty / tile) % 2 === 0;
      ctx.fillStyle = even ? '#f8f3eb' : '#d4eadf';
      ctx.fillRect(rX + tx, floorY + ty, Math.min(tile, kW - tx), Math.min(tile, kH - ty));
    }
  }
  ctx.strokeStyle = '#a38162';
  ctx.lineWidth = 3;
  ctx.strokeRect(rX, floorY, kW, kH);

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

  ctx.save();
  ctx.fillStyle = '#f1ebf7';
  ctx.strokeStyle = '#cbbbe0';
  ctx.lineWidth = 5;
  roundRect(ctx, 645, 290, 270, 180, 26);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#6f4b37';
  ctx.lineWidth = 14;
  roundRect(ctx, rX, rY, rW, rH, 20);
  ctx.stroke();

  ctx.fillStyle = '#f2caa2';
  ctx.fillRect(468, rY + rH - 12, 104, 24);
  ctx.strokeStyle = '#6f4b37';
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
