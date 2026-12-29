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
 * Together Garden v1.1 — Studio-Grade Hand-Painted Watercolor Storybook Terrain
 *
 * Designed around Ghibli × Hay Day × Cozy Grove 2D environment art principles:
 *   - Seamless tiled gouache meadow grass carpet + cold-press watercolor paper grain
 *   - Rolling sunlit hillside contour terraces & soft NW→SE morning light wash
 *   - Layered atmospheric distant woodland hedges framing North/West/East borders
 *   - Alpha-masked continuous dirt trails filled with real painted soil/gravel texture
 *     (ZERO overlapping ellipse seams, ZERO rigid H-pipes, ZERO naked fountain blotches!)
 *   - Natural irregular mossy limestone artisan courtyard (wide enough for all 4 workshops)
 *   - Lush terraced 4×4 cottage kitchen garden with mossy stone edging & stepping paths
 *   - Rich multi-layered watercolor lotus pond with caustics, boulders, reeds & veined pads
 *   - Cozy textured cottage interior with hand-glazed sage tiles, braided rose rug & sunbeams
 *   - Baked ONCE into WebGL-friendly CanvasTextures (`tg_yard_terrain_v11`, `tg_house_interior_v3`).
 */

// ── Deterministic PRNG & Smooth Value Noise ──────────────────────────────────
function makeRand(seedInit: number): () => number {
  let s = seedInit % 2147483647;
  if (s <= 0) s = 12345;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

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
    smoothNoise(x, y) * 0.54 +
    smoothNoise(x * 2.13 + 7.1, y * 2.07 + 3.4) * 0.30 +
    smoothNoise(x * 4.31 + 1.9, y * 4.19 + 11.2) * 0.16
  );
}

/**
 * Tileable periodic noise so 256/512 pattern canvases repeat with ZERO visible seams.
 */
function periodicHash(ix: number, iy: number, period: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  return hash2(wx + 13.7, wy + 29.3);
}

function periodicSmoothNoise(x: number, y: number, period: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = periodicHash(ix, iy, period);
  const b = periodicHash(ix + 1, iy, period);
  const c = periodicHash(ix, iy + 1, period);
  const d = periodicHash(ix + 1, iy + 1, period);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function makeOffscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ── Seamless Hand-Painted Texture Tile Generators ────────────────────────────

/** Cold-press watercolor paper grain (subtle warm tactile tooth unifying all art). */
function createWatercolorPaperTile(size = 256): HTMLCanvasElement {
  const c = makeOffscreen(size, size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = makeRand(7331);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const coarse = periodicSmoothNoise((x / size) * 8, (y / size) * 8, 8);
      const fine = periodicSmoothNoise((x / size) * 32, (y / size) * 32, 32);
      const tooth = (rand() - 0.5) * 0.28;
      const v = Math.max(0, Math.min(255, Math.round(128 + (coarse - 0.5) * 34 + (fine - 0.5) * 26 + tooth * 36)));
      const i = (y * size + x) * 4;
      data[i] = Math.min(255, v + 4); // slightly warm paper fiber
      data[i + 1] = v + 1;
      data[i + 2] = Math.max(0, v - 5);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Seamless 512×512 gouache sunlit meadow grass carpet (zero flat lime slab!). */
function createMeadowGrassTile(size = 512): HTMLCanvasElement {
  const c = makeOffscreen(size, size);
  const ctx = c.getContext('2d')!;
  const rand = makeRand(2401);

  ctx.fillStyle = '#92c363';
  ctx.fillRect(0, 0, size, size);

  // Seamless low-frequency watercolor washes (wrapped across edges!)
  const stampWrap = (x: number, y: number, r: number, draw: (ox: number, oy: number) => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = x + dx;
        const py = y + dy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        draw(px, py);
      }
    }
  };

  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 42 + rand() * 68;
    const tone = i % 3 === 0 ? 'rgba(182, 218, 114, 0.24)' : i % 3 === 1 ? 'rgba(112, 166, 72, 0.20)' : 'rgba(154, 200, 96, 0.18)';
    stampWrap(x, y, r, (ox, oy) => {
      const g = ctx.createRadialGradient(ox, oy, 4, ox, oy, r);
      g.addColorStop(0, tone);
      g.addColorStop(1, 'rgba(146, 195, 99, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Painterly angled gouache brush dabs & soft grass carpets (no polka-dots!)
  const strokeCols = [
    'rgba(196, 228, 128, 0.30)',
    'rgba(164, 206, 102, 0.28)',
    'rgba(116, 168, 70, 0.26)',
    'rgba(96, 148, 60, 0.22)',
    'rgba(214, 236, 144, 0.22)',
  ];
  ctx.lineCap = 'round';
  for (let i = 0; i < 1150; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 14;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.1;
    const lw = 1.6 + rand() * 2.4;
    const col = strokeCols[Math.floor(rand() * strokeCols.length)]!;
    const dxEnd = Math.cos(ang) * len;
    const dyEnd = Math.sin(ang) * len;
    stampWrap(x, y, len + 4, (ox, oy) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(ox + dxEnd * 0.45 + 1.5, oy + dyEnd * 0.6, ox + dxEnd, oy + dyEnd);
      ctx.stroke();
    });
  }

  // Delicate tiny clover leaf whispers tucked organically into meadow
  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sc = 0.65 + rand() * 0.55;
    stampWrap(x, y, 8, (ox, oy) => {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 146, 62, 0.28)' : 'rgba(130, 182, 78, 0.28)';
      for (let p = 0; p < 3; p++) {
        const a = (p / 3) * Math.PI * 2 - 0.5;
        ctx.beginPath();
        ctx.arc(ox + Math.cos(a) * 2.8 * sc, oy + Math.sin(a) * 2.1 * sc, 2.2 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  return c;
}

/** Seamless 256×256 warm golden-ochre packed dirt & gravel texture. */
function createDirtSoilTile(size = 256): HTMLCanvasElement {
  const c = makeOffscreen(size, size);
  const ctx = c.getContext('2d')!;
  const rand = makeRand(3119);

  ctx.fillStyle = '#d4b282';
  ctx.fillRect(0, 0, size, size);

  const stampWrap = (x: number, y: number, r: number, draw: (ox: number, oy: number) => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = x + dx;
        const py = y + dy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        draw(px, py);
      }
    }
  };

  // Soft watercolor earth mottling
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 34;
    const col = i % 3 === 0 ? 'rgba(238, 218, 178, 0.28)' : i % 3 === 1 ? 'rgba(176, 134, 88, 0.24)' : 'rgba(198, 160, 112, 0.20)';
    stampWrap(x, y, r, (ox, oy) => {
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(212, 178, 130, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Fine sand grain & smooth rounded pebbles
  for (let i = 0; i < 290; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.4 + rand() * 3.2;
    const ry = rx * (0.55 + rand() * 0.28);
    const rot = rand() * Math.PI;
    const col =
      i % 5 === 0
        ? 'rgba(255, 248, 232, 0.44)'
        : i % 3 === 0
          ? 'rgba(136, 102, 68, 0.28)'
          : 'rgba(168, 134, 92, 0.24)';
    stampWrap(x, y, rx + 2, (ox, oy) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Larger occasional flat warm river gravel stones
  for (let i = 0; i < 26; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 3.8 + rand() * 3.6;
    const ry = rx * 0.68;
    const rot = rand() * Math.PI;
    stampWrap(x, y, rx + 3, (ox, oy) => {
      ctx.fillStyle = 'rgba(116, 88, 56, 0.22)';
      ctx.beginPath();
      ctx.ellipse(ox + 1, oy + 1.2, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rand() > 0.5 ? '#c9b393' : '#dfd0b8';
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return c;
}

/** Seamless 256×256 refined mossy limestone flagstone courtyard texture (soft watercolor harmony). */
function createCobblestoneTile(size = 256): HTMLCanvasElement {
  const c = makeOffscreen(size, size);
  const ctx = c.getContext('2d')!;
  const rand = makeRand(4909);

  // Warm sandy-moss mortar bed (less stark contrast so workshops POP cleanly!)
  ctx.fillStyle = '#c5ba9b';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 28;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(136, 158, 92, 0.30)' : 'rgba(182, 162, 128, 0.32)');
    g.addColorStop(1, 'rgba(197, 186, 155, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const palette = ['#e4d5bc', '#dac8aa', '#e9dec8', '#d3c0a2', '#dfd1b6', '#d8c5a8'];
  const drawStone = (cx: number, cy: number, rx: number, ry: number, rot: number, col: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    // Subtle warm mortar depression shadow
    ctx.fillStyle = 'rgba(84, 72, 48, 0.16)';
    roundRect(ctx, -rx + 1.2, -ry + 1.5, rx * 2, ry * 2, Math.min(rx, ry) * 0.48);
    ctx.fill();
    // Main organic limestone paver (soft thin edge)
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(112, 92, 66, 0.18)';
    ctx.lineWidth = 0.9;
    roundRect(ctx, -rx, -ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.48);
    ctx.fill();
    ctx.stroke();
    // Gentle sunlit NW bevel highlight
    ctx.fillStyle = 'rgba(255, 250, 236, 0.30)';
    roundRect(ctx, -rx * 0.72, -ry * 0.70, rx * 1.12, ry * 0.50, Math.min(rx, ry) * 0.28);
    ctx.fill();
    ctx.restore();
  };

  // Tightly fitted staggered flagstones (eliminates oversized floating pebble dots!)
  const rows = 8;
  const cols = 7;
  const rowH = size / rows;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (colW * 0.5);
    for (let k = 0; k < cols; k++) {
      const cx = ((k * colW + off + (rand() - 0.5) * 4) + size) % size;
      const cy = ((r * rowH + rowH * 0.5 + (rand() - 0.5) * 3) + size) % size;
      const rx = colW * (0.43 + rand() * 0.05);
      const ry = rowH * (0.41 + rand() * 0.05);
      const rot = (rand() - 0.5) * 0.1;
      const col = palette[(r * 3 + k + Math.floor(rand() * 2)) % palette.length]!;
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          const sx = cx + dx;
          const sy = cy + dy;
          if (sx + rx < -4 || sx - rx > size + 4 || sy + ry < -4 || sy - ry > size + 4) continue;
          drawStone(sx, sy, rx, ry, rot, col);
        }
      }
    }
  }
  return c;
}

// ── Main Yard Terrain Builder (`tg_yard_terrain_v12`) ────────────────────────

export function buildYardTerrainTexture(scene: Phaser.Scene): string {
  const key = 'tg_yard_terrain_v12';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, YARD_WIDTH, YARD_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;
  const rand = makeRand(9187);

  // Build seamless hand-painted brush tiles once
  const meadowTile = createMeadowGrassTile(512);
  const dirtTile = createDirtSoilTile(256);
  const cobbleTile = createCobblestoneTile(256);
  const paperTile = createWatercolorPaperTile(256);

  // =========================================================================
  // 1. SEAMLESS GOUACHE MEADOW CARPET + SUNLIT NW→SE TOPOGRAPHY
  // =========================================================================
  const meadowPattern = ctx.createPattern(meadowTile, 'repeat');
  if (meadowPattern) {
    ctx.fillStyle = meadowPattern;
    ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);
  } else {
    ctx.fillStyle = '#92c363';
    ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);
  }

  // Broad warm morning sunlight gradient across valley (NW bright golden -> SE cool sage)
  const sunWash = ctx.createLinearGradient(0, 0, YARD_WIDTH * 0.9, YARD_HEIGHT);
  sunWash.addColorStop(0, 'rgba(255, 248, 198, 0.22)');
  sunWash.addColorStop(0.38, 'rgba(232, 242, 168, 0.08)');
  sunWash.addColorStop(0.75, 'rgba(84, 130, 62, 0.08)');
  sunWash.addColorStop(1, 'rgba(62, 102, 48, 0.20)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Soft painterly contour terraces (subtle elevation depth instead of flat table!)
  drawRollingHillContours(ctx);

  // Warm sunlit focal clearings (draws the eye gently to Cottage, Pet Lawn, Crossroads & Farm)
  const clearings: ReadonlyArray<[number, number, number, number, number]> = [
    [690, 465, 420, 245, 0.22], // cottage sunny lawn
    [350, 560, 310, 205, 0.20], // pet spa & clover yard
    [1010, 825, 320, 195, 0.16], // central meadow heart
    [1685, 425, 510, 265, 0.22], // golden-clover animal pasture
    [1810, 855, 540, 185, 0.14], // artisan terrace warmth
    [1690, 1215, 440, 250, 0.16], // sunny kitchen garden
  ];
  for (const [x, y, rx, ry, a] of clearings) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, 24, 0, 0, rx);
    rg.addColorStop(0, `rgba(244, 248, 178, ${a})`);
    rg.addColorStop(0.62, `rgba(214, 232, 146, ${a * 0.42})`);
    rg.addColorStop(1, 'rgba(196, 222, 128, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Lush golden-olive meadow tint anchoring the entire animal pasture region
  drawPastureMeadowBlend(ctx, ANIMAL_PEN_RECT.x - 40, ANIMAL_PEN_RECT.y - 24, ANIMAL_PEN_RECT.w + 90, ANIMAL_PEN_RECT.h + 56, rand);

  // =========================================================================
  // 2. LAYER 1 — LUSH WATERCOLOR HILLS & WOODLAND HEDGE FRAMING
  // =========================================================================
  drawWoodlandValleyFraming(ctx, rand);

  // Grassy meadow verge south of perimeter fence + soft fence grounding AO strips
  ctx.save();
  const southVerge = ctx.createLinearGradient(0, YARD_SOUTH_FENCE_Y - 10, 0, YARD_HEIGHT);
  southVerge.addColorStop(0, 'rgba(98, 146, 62, 0.25)');
  southVerge.addColorStop(0.3, 'rgba(130, 178, 86, 0.18)');
  southVerge.addColorStop(1, 'rgba(72, 114, 52, 0.30)');
  ctx.fillStyle = southVerge;
  ctx.fillRect(0, YARD_SOUTH_FENCE_Y, YARD_WIDTH, YARD_HEIGHT - YARD_SOUTH_FENCE_Y);
  // Subtle north perimeter fence shadow strip grounding posts firmly into grass
  const nFenceAO = ctx.createLinearGradient(0, 112, 0, 140);
  nFenceAO.addColorStop(0, 'rgba(54, 72, 34, 0.05)');
  nFenceAO.addColorStop(0.42, 'rgba(48, 62, 28, 0.26)');
  nFenceAO.addColorStop(1, 'rgba(48, 62, 28, 0)');
  ctx.fillStyle = nFenceAO;
  ctx.fillRect(90, 112, YARD_WIDTH - 180, 28);
  // South perimeter fence shadow strip (skipping Main Gate opening!)
  const sFenceAO = ctx.createLinearGradient(0, YARD_SOUTH_FENCE_Y - 12, 0, YARD_SOUTH_FENCE_Y + 18);
  sFenceAO.addColorStop(0, 'rgba(48, 62, 28, 0)');
  sFenceAO.addColorStop(0.48, 'rgba(48, 62, 28, 0.25)');
  sFenceAO.addColorStop(1, 'rgba(48, 62, 28, 0)');
  ctx.fillStyle = sFenceAO;
  ctx.fillRect(80, YARD_SOUTH_FENCE_Y - 12, MAIN_GATE.x - MAIN_GATE.halfOpenWidth - 88, 30);
  ctx.fillRect(MAIN_GATE.x + MAIN_GATE.halfOpenWidth + 8, YARD_SOUTH_FENCE_Y - 12, YARD_WIDTH - (MAIN_GATE.x + MAIN_GATE.halfOpenWidth + 88), 30);
  ctx.restore();

  // =========================================================================
  // 3. CONTINUOUS ALPHA-MASKED DIRT TRAILS (real soil texture, ZERO seams!)
  // =========================================================================
  // Notice: NO rigid H-grid plumbing pipes across the animal pens AND NO naked
  // brown blotch at (1020, 864) under the movable Heart Fountain!
  const organicRoutes: ReadonlyArray<[number, number, number, number, number, number, number, number?, number?]> = [
    // Cottage front door -> gentle S-curve past picnic table -> open heart crossroads
    [664, 462, 686, 578, 756, 680, 62, 1, 1],
    [756, 680, 818, 764, 882, 846, 56, 1, 1],
    // Cottage front lawn -> mailbox -> wishing well -> tapers smoothly into golden pasture meadow
    [682, 488, 825, 496, 922, 468, 48, 1, 1],
    [922, 468, 1020, 434, 1106, 434, 44, 1, 1],
    [1106, 434, 1236, 430, 1348, 458, 40, 1, 0.35],
    // Gentle winding eastern garden path from wishing well down to artisan courtyard
    [1142, 436, 1228, 568, 1244, 688, 42, 1, 1],
    [1244, 688, 1252, 782, 1336, 846, 50, 1, 1],
    // Cottage front lawn -> west curve toward pet bowls, clover lawn & spa deck (tapers gently!)
    [676, 548, 560, 588, 412, 608, 48, 1, 0.72],
    [412, 608, 336, 582, 266, 506, 36, 0.72, 0.45],
    // Central garden walkway -> east curve directly into artisan courtyard
    [882, 846, 1045, 868, 1190, 858, 52, 1, 1],
    [1190, 858, 1265, 852, 1346, 852, 56, 1, 1],
    // Central spine -> smoothly continues into a welcoming market crossroads & delivery driveway
    [882, 846, 916, 1018, 956, 1134, 56, 1, 1],
    [956, 1134, 962, 1204, 960, 1280, 66, 1, 1],
    // Gentle curved aprons uniting Order Board & Market Stall seamlessly (no rigid '+' cross!)
    [940, 1130, 880, 1146, 824, 1132, 46, 1, 0.72],
    [972, 1130, 1044, 1144, 1110, 1130, 48, 1, 1],
    // Market courtyard -> east winding trail to tool station & kitchen garden
    [1110, 1130, 1214, 1184, 1326, 1214, 46, 1, 1],
    // Lakeside trail connected RIGHT INTO central spine -> tucks under fishing dock!
    [900, 912, 748, 932, 582, 966, 46, 1, 0.85],
    // Artisan terrace south-east curve down to red Barn & right edge of farm bed
    [1945, 922, 2008, 1036, 2066, 1196, 48, 1, 1],
  ];

  drawTexturedDirtPaths(ctx, organicRoutes, dirtTile, rand);

  // Subtle compact earthen landing pads beneath permanent fixed entrances
  drawEarthenLanding(ctx, 668, 482, 88, 42, dirtTile, rand); // cottage front stoop
  drawEarthenLanding(ctx, 1108, 1122, 74, 34, dirtTile, rand); // market stall base
  drawEarthenLanding(ctx, 2070, 1222, 92, 42, dirtTile, rand); // red barn door
  drawEarthenLanding(ctx, 1322, 1216, 56, 30, dirtTile, rand); // tool station base

  // Clean curved carriage driveway & South Country Road using real dirtTile texture!
  drawDeliveryDrivewayAndRoad(ctx, dirtTile, rand);

  // =========================================================================
  // 4. WIDE ORGANIC MOSSY LIMESTONE ARTISAN COURTYARD
  // =========================================================================
  drawArtisanStoneCourtyard(
    ctx,
    FACTORY_PLAZA_RECT.x,
    FACTORY_PLAZA_RECT.y,
    FACTORY_PLAZA_RECT.w,
    FACTORY_PLAZA_RECT.h,
    cobbleTile,
    rand
  );

  // =========================================================================
  // 5. PET SPA CEDAR DECK & COZY CLOVER LAWN
  // =========================================================================
  drawPetSpaDeck(ctx, 178, 412, 136, 98, rand);
  drawCloverLawnPatch(ctx, 378, 608, 178, 92, rand);

  // =========================================================================
  // 6. HAND-LAID MOSSY LIMESTONE STEPPING STONES (leading eye along trails!)
  // =========================================================================
  const steppingStones: ReadonlyArray<[number, number, number, number, number]> = [
    [664, 488, 16, 9, 0.12],
    [682, 524, 15, 8.5, -0.08],
    [418, 606, 15, 8.5, 0.08],
    [364, 588, 14, 8, -0.15],
    [312, 536, 15, 8.5, 0.18],
    [274, 508, 14, 8, -0.1],
    [716, 882, 16, 9, -0.2],
    [672, 924, 15, 8.5, 0.12],
    [630, 956, 16, 9, -0.08],
    [1018, 444, 14, 8, 0.1],
    [1070, 440, 14, 8, -0.12],
    [1246, 1202, 16, 9, 0.06],
    [1288, 1216, 15, 8.5, -0.08],
    // Gentle stepping stone trail hinting entrance into the northern pasture meadow
    [1440, 456, 15, 8.5, 0.06],
    [1510, 450, 14, 8, -0.08],
    [1585, 446, 15, 8.5, 0.04],
    [1682, 682, 15, 8.5, -0.05],
    [1686, 720, 16, 9, 0.08],
  ];
  for (const [sx, sy, rx, ry, rot] of steppingStones) {
    drawSteppingStone(ctx, sx, sy, rx, ry, rot);
  }

  // =========================================================================
  // 7. COZY TERRACED 4×4 COTTAGE KITCHEN GARDEN (NO boxy cardboard tray!)
  // =========================================================================
  drawCottageKitchenGarden(ctx, dirtTile, rand);

  // =========================================================================
  // 8. BREATHTAKING HAND-PAINTED WATERCOLOR LOTUS POND
  // =========================================================================
  drawWatercolorLotusPond(ctx, rand);

  // =========================================================================
  // 9. GROUND STORYTELLING DECALS (fallen petals, oak leaves, moss cushions)
  // =========================================================================
  drawIntentionalGroundDecals(ctx, rand);

  // =========================================================================
  // 10. LUSH HAND-PAINTED GRASS TUFTS & WILDFLOWER DRIFTS
  // =========================================================================
  drawRichMeadowFoliage(ctx, rand);

  // =========================================================================
  // 11. COLD-PRESS WATERCOLOR PAPER GRAIN OVERLAY (unifies whole 2D world!)
  // =========================================================================
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.075;
  const paperPat = ctx.createPattern(paperTile, 'repeat');
  if (paperPat) {
    ctx.fillStyle = paperPat;
    ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);
  }
  ctx.restore();

  // Ultra-gentle warm sunlit edge framing (NO heavy dark green vignette!)
  ctx.save();
  const outerV = ctx.createRadialGradient(
    YARD_WIDTH * 0.48,
    YARD_HEIGHT * 0.46,
    YARD_WIDTH * 0.42,
    YARD_WIDTH * 0.5,
    YARD_HEIGHT * 0.5,
    YARD_WIDTH * 0.72
  );
  outerV.addColorStop(0, 'rgba(255, 250, 224, 0)');
  outerV.addColorStop(1, 'rgba(54, 86, 40, 0.11)');
  ctx.fillStyle = outerV;
  ctx.fillRect(0, 0, YARD_WIDTH, YARD_HEIGHT);
  ctx.restore();

  tex.refresh();
  return key;
}

function drawRollingHillContours(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Soft rolling sunlit hill contour 1 (NW cottage rise)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1280, 0);
  ctx.bezierCurveTo(1180, 260, 1020, 480, 740, 560);
  ctx.bezierCurveTo(440, 640, 220, 670, 0, 720);
  ctx.closePath();
  const g1 = ctx.createRadialGradient(540, 280, 80, 600, 320, 780);
  g1.addColorStop(0, 'rgba(232, 245, 168, 0.22)');
  g1.addColorStop(1, 'rgba(180, 218, 120, 0)');
  ctx.fillStyle = g1;
  ctx.fill();

  // Soft sunlit ridge curve framing upper pasture
  ctx.strokeStyle = 'rgba(232, 244, 166, 0.24)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(1200, 180);
  ctx.bezierCurveTo(1540, 150, 1980, 160, 2420, 240);
  ctx.stroke();

  // Soft low-elevation shadow basin around pond (makes water feel sunken!)
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  ctx.translate(pCx, pCy);
  ctx.scale(1, 0.72);
  const pb = ctx.createRadialGradient(0, 0, 150, 0, 0, 360);
  pb.addColorStop(0, 'rgba(56, 104, 52, 0.24)');
  pb.addColorStop(1, 'rgba(56, 104, 52, 0)');
  ctx.fillStyle = pb;
  ctx.beginPath();
  ctx.arc(0, 0, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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
  // Soft sunlit clover & warm hay-tinted meadow washes unifying the pasture zone
  for (let i = 0; i < 28; i++) {
    const px = x + 50 + rand() * (w - 100);
    const py = y + 40 + rand() * (h - 80);
    const r = 100 + rand() * 88;
    const rg = ctx.createRadialGradient(px, py, 14, px, py, r);
    rg.addColorStop(
      0,
      i % 3 === 0 ? 'rgba(220, 224, 134, 0.28)' : i % 3 === 1 ? 'rgba(188, 222, 120, 0.24)' : 'rgba(202, 214, 124, 0.22)'
    );
    rg.addColorStop(1, 'rgba(176, 210, 114, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWoodlandValleyFraming(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  // Far misty sage-green valley hills behind the north fence (atmospheric depth!)
  const layers: ReadonlyArray<{ y: number; h: number; col: string; alpha: number; step: number }> = [
    { y: 38, h: 68, col: '#699a5c', alpha: 0.34, step: 145 },
    { y: 74, h: 58, col: '#5c8f4c', alpha: 0.40, step: 108 },
    { y: 102, h: 42, col: '#538642', alpha: 0.34, step: 82 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.col;
    ctx.globalAlpha = layer.alpha;
    for (let x = -50; x <= YARD_WIDTH + 60; x += layer.step) {
      const r = layer.h + rand() * 26;
      const y = layer.y + (rand() - 0.5) * 20;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.4, r * 0.85, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
      ctx.fill();
      // Subtle sunlit crest highlight along top-left rim of each canopy mound
      ctx.fillStyle = '#a6d27a';
      ctx.globalAlpha = layer.alpha * 0.4;
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.22, r * 0.72, r * 0.36, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = layer.col;
      ctx.globalAlpha = layer.alpha;
    }
  }
  ctx.globalAlpha = 1;

  // Soft mossy woodland edge shading along West & East edges (NO hard border!)
  const westEdge = ctx.createLinearGradient(0, 0, 110, 0);
  westEdge.addColorStop(0, 'rgba(62, 102, 46, 0.28)');
  westEdge.addColorStop(0.55, 'rgba(78, 120, 54, 0.09)');
  westEdge.addColorStop(1, 'rgba(78, 120, 54, 0)');
  ctx.fillStyle = westEdge;
  ctx.fillRect(0, 0, 110, YARD_SOUTH_FENCE_Y);

  const eastEdge = ctx.createLinearGradient(YARD_WIDTH, 0, YARD_WIDTH - 110, 0);
  eastEdge.addColorStop(0, 'rgba(62, 102, 46, 0.28)');
  eastEdge.addColorStop(0.55, 'rgba(78, 120, 54, 0.09)');
  eastEdge.addColorStop(1, 'rgba(78, 120, 54, 0)');
  ctx.fillStyle = eastEdge;
  ctx.fillRect(YARD_WIDTH - 110, 0, 110, YARD_SOUTH_FENCE_Y);

  // Soft foliage cushions tucked naturally along outer edges
  for (let y = 140; y < YARD_SOUTH_FENCE_Y - 40; y += 112 + Math.round(rand() * 58)) {
    for (const side of ['w', 'e'] as const) {
      const bx = side === 'w' ? 4 + rand() * 20 : YARD_WIDTH - 4 - rand() * 20;
      const r = 34 + rand() * 22;
      const g = ctx.createRadialGradient(bx, y, 4, bx, y, r);
      g.addColorStop(0, rand() > 0.4 ? 'rgba(66, 110, 48, 0.42)' : 'rgba(94, 140, 62, 0.36)');
      g.addColorStop(1, 'rgba(84, 126, 54, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Renders ALL dirt trails onto an offscreen mask canvas, fills the entire connected
 * road network seamlessly with our painted `dirtTile` CanvasPattern (zero seams
 * between overlapping circles!), then softens edges with warm sienna shading,
 * sunlit center track, pebbles & overhanging grass tufts!
 */
function drawTexturedDirtPaths(
  ctx: CanvasRenderingContext2D,
  routes: ReadonlyArray<[number, number, number, number, number, number, number, number?, number?]>,
  dirtTile: HTMLCanvasElement,
  rand: () => number
): void {
  const sampleRoute = (
    r: [number, number, number, number, number, number, number, number?, number?],
    stepPx = 8
  ) => {
    const [x1, y1, cx, cy, x2, y2, w, startMul = 1, endMul = 1] = r;
    const len = Math.hypot(cx - x1, cy - y1) + Math.hypot(x2 - cx, y2 - cy);
    const steps = Math.max(14, Math.ceil(len / stepPx));
    const pts: Array<{ x: number; y: number; w: number; nx: number; ny: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
      const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
      const dx = 2 * inv * (cx - x1) + 2 * t * (x2 - cx);
      const dy = 2 * inv * (cy - y1) + 2 * t * (y2 - cy);
      const d = Math.hypot(dx, dy) || 1;
      // Smooth endpoint taper so branch paths blend gently into meadow instead of hard sausage caps
      const taper = startMul + (endMul - startMul) * t;
      const edgeNoise = (smoothNoise(px * 0.022, py * 0.022) - 0.5) * 14;
      const widthMod = 0.88 + smoothNoise(px * 0.015 + 9, py * 0.015) * 0.28;
      pts.push({
        x: px,
        y: py,
        w: Math.max(14, (w + edgeNoise) * widthMod * taper),
        nx: -dy / d,
        ny: dx / d,
      });
    }
    return pts;
  };

  const allPts = routes.map((r) => sampleRoute(r, 8));

  // Pass A: Soft mossy-soil ambient shadow transition halo directly on main canvas
  ctx.save();
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = 'rgba(78, 112, 48, 0.14)';
      ctx.beginPath();
      ctx.ellipse(p.x + p.nx * 1.5, p.y + 2, p.w * 0.66, p.w * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Pass B: Build continuous connected silhouette on a 0.5x offscreen canvas (4x faster on mobile
  // + natural wet-on-wet watercolor edge softness!) and fill with real soil texture!
  const maskScale = 0.5;
  const mw = Math.round(YARD_WIDTH * maskScale);
  const mh = Math.round(YARD_HEIGHT * maskScale);
  const maskCanvas = makeOffscreen(mw, mh);
  const mctx = maskCanvas.getContext('2d')!;
  mctx.save();
  mctx.scale(maskScale, maskScale);
  mctx.fillStyle = '#000000';
  for (const pts of allPts) {
    for (const p of pts) {
      mctx.beginPath();
      mctx.ellipse(p.x, p.y, p.w * 0.50, p.w * 0.45, 0, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  mctx.restore();
  mctx.globalCompositeOperation = 'source-in';
  const dirtPat = mctx.createPattern(dirtTile, 'repeat');
  if (dirtPat) {
    mctx.fillStyle = dirtPat;
    mctx.fillRect(0, 0, mw, mh);
  } else {
    mctx.fillStyle = '#d4b282';
    mctx.fillRect(0, 0, mw, mh);
  }

  // Paint delicate sunlit inner highlight pass inside 0.5x mask
  const centerMask = makeOffscreen(mw, mh);
  const cctx = centerMask.getContext('2d')!;
  cctx.save();
  cctx.scale(maskScale, maskScale);
  cctx.fillStyle = 'rgba(246, 228, 192, 0.34)';
  for (const pts of allPts) {
    for (const p of pts) {
      cctx.beginPath();
      cctx.ellipse(p.x - 1, p.y - 1, p.w * 0.28, p.w * 0.24, 0, 0, Math.PI * 2);
      cctx.fill();
    }
  }
  cctx.restore();

  // Very soft feathered sandy-sienna outer rim (NO harsh brown hot-dog outline!)
  ctx.save();
  ctx.globalAlpha = 0.26;
  for (const pts of allPts) {
    for (const p of pts) {
      ctx.fillStyle = '#b49262';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, p.w * 0.55, p.w * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(maskCanvas, 0, 0, YARD_WIDTH, YARD_HEIGHT);
  ctx.drawImage(centerMask, 0, 0, YARD_WIDTH, YARD_HEIGHT);

  // Pass C: Lush overhanging grass tufts, tiny clover & wildflowers hugging path borders!
  for (const pts of allPts) {
    for (let i = 1; i < pts.length - 1; i += 2) {
      const p = pts[i]!;
      if (rand() > 0.38) {
        const side = rand() > 0.5 ? 1 : -1;
        const gx = p.x + p.nx * p.w * (0.50 + rand() * 0.08) * side;
        const gy = p.y + p.ny * p.w * (0.48 + rand() * 0.08) * side;
        drawMiniGrassTuft(ctx, gx, gy, 0.72 + rand() * 0.38, rand);
      }
      if (rand() > 0.88) {
        const side = rand() > 0.5 ? 1 : -1;
        const fx = p.x + p.nx * p.w * 0.62 * side;
        const fy = p.y + p.ny * p.w * 0.58 * side;
        drawTinyFlower(ctx, fx, fy, rand() > 0.5 ? '#ffffff' : '#fff2b0');
      }
      if (rand() > 0.86) {
        // Embedded tiny flat path pebble
        const ox = (rand() - 0.5) * p.w * 0.58;
        const oy = (rand() - 0.5) * p.w * 0.46;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(138, 108, 72, 0.30)' : 'rgba(255, 248, 228, 0.42)';
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, 2.8 + rand() * 3, 1.8 + rand() * 1.8, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawEarthenLanding(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  dirtTile: HTMLCanvasElement,
  rand: () => number
): void {
  ctx.save();
  const lobes = 16;
  const trace = (scale: number) => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const wob = 0.90 + smoothNoise(Math.cos(a) * 1.8 + cx * 0.01, Math.sin(a) * 1.8 + cy * 0.01) * 0.18;
      pts.push({ x: cx + Math.cos(a) * rx * scale * wob, y: cy + Math.sin(a) * ry * scale * wob });
    }
    ctx.beginPath();
    ctx.moveTo((pts[pts.length - 1]!.x + pts[0]!.x) * 0.5, (pts[pts.length - 1]!.y + pts[0]!.y) * 0.5);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const next = pts[(i + 1) % pts.length]!;
      ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) * 0.5, (p.y + next.y) * 0.5);
    }
    ctx.closePath();
  };

  ctx.fillStyle = 'rgba(118, 96, 56, 0.20)';
  trace(1.06);
  ctx.fill();

  ctx.save();
  trace(0.96);
  ctx.clip();
  const pat = ctx.createPattern(dirtTile, 'repeat');
  ctx.fillStyle = pat ?? '#d4b282';
  ctx.fillRect(cx - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
  ctx.fillStyle = 'rgba(246, 228, 192, 0.34)';
  ctx.fillRect(cx - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
  ctx.restore();

  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2;
    drawMiniGrassTuft(ctx, cx + Math.cos(a) * rx * 0.96, cy + Math.sin(a) * ry * 0.96, 0.72, rand);
  }
  ctx.restore();
}

function drawDeliveryDrivewayAndRoad(
  ctx: CanvasRenderingContext2D,
  dirtTile: HTMLCanvasElement,
  rand: () => number
): void {
  const topY = 1564;
  const h = 148;
  const midY = topY + h * 0.5;
  const dirtPat = ctx.createPattern(dirtTile, 'repeat');

  // 1. Curved textured carriage driveway loop (NO naked gravel oval floating over truck bed!)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokeLoop = (style: string | CanvasPattern, lw: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(MAIN_GATE.x + 48, 1582);
    ctx.quadraticCurveTo(MAIN_GATE.x + 36, 1538, 990, 1492);
    ctx.bezierCurveTo(1068, 1424, 1098, 1304, 960, 1272);
    ctx.bezierCurveTo(822, 1304, 852, 1424, 930, 1492);
    ctx.quadraticCurveTo(MAIN_GATE.x - 36, 1538, MAIN_GATE.x - 48, 1582);
    ctx.stroke();
  };
  strokeLoop('rgba(76, 106, 48, 0.14)', 92);
  strokeLoop('#b8986c', 76);
  strokeLoop(dirtPat ?? '#d5b586', 64);
  strokeLoop('rgba(148, 118, 82, 0.20)', 22); // subtle worn tire tracks

  // Soft shaded gravel pad sized strictly beneath the parked delivery truck tires (y = 1272)
  ctx.fillStyle = 'rgba(136, 106, 70, 0.20)';
  ctx.beginPath();
  ctx.ellipse(960, 1278, 108, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lush roundabout flower island framed by mossy limestone curbing
  ctx.fillStyle = 'rgba(54, 78, 36, 0.24)';
  ctx.beginPath();
  ctx.ellipse(962, 1388, 56, 37, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#92c468';
  ctx.beginPath();
  ctx.ellipse(960, 1384, 52, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const sx = 960 + Math.cos(a) * 51;
    const sy = 1384 + Math.sin(a) * 33;
    ctx.fillStyle = i % 2 === 0 ? '#d8ccb6' : '#c6b89f';
    ctx.strokeStyle = 'rgba(92, 74, 54, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 8, 5.2, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#aed87e';
  ctx.beginPath();
  ctx.ellipse(958, 1381, 36, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rand() * 0.35;
    drawTinyFlower(
      ctx,
      960 + Math.cos(a) * (10 + rand() * 16),
      1382 + Math.sin(a) * (6 + rand() * 9),
      i % 3 === 0 ? '#ffd0e2' : i % 3 === 1 ? '#fff2b0' : '#ffffff'
    );
  }

  // Cobblestone threshold apron directly underneath the Main Gate swinging leaves
  const cobbleCols = ['#d4c7b0', '#c4b69e', '#dcd0bc', '#bcad94'];
  for (let row = 0; row < 2; row++) {
    for (let gx = MAIN_GATE.x - 82; gx <= MAIN_GATE.x + 68; gx += 22) {
      const ox = row === 1 ? 10 : 0;
      ctx.fillStyle = cobbleCols[Math.floor(rand() * cobbleCols.length)]!;
      ctx.strokeStyle = 'rgba(84, 68, 50, 0.42)';
      ctx.lineWidth = 1.3;
      roundRect(ctx, gx + ox - 4, MAIN_GATE.y - 10 + row * 13, 19, 11, 4);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2. Textured South Country Highway
  ctx.save();
  const topRim = ctx.createLinearGradient(0, topY - 14, 0, topY + 6);
  topRim.addColorStop(0, 'rgba(66, 98, 42, 0)');
  topRim.addColorStop(1, 'rgba(84, 108, 52, 0.36)');
  ctx.fillStyle = topRim;
  ctx.fillRect(0, topY - 14, YARD_WIDTH, 20);

  ctx.fillStyle = '#b4946c';
  ctx.fillRect(0, topY, YARD_WIDTH, h);

  ctx.fillStyle = dirtPat ?? '#dcc59e';
  ctx.fillRect(0, topY + 8, YARD_WIDTH, h - 16);

  // Subtle sunlit warmth across middle of road
  const roadGlow = ctx.createLinearGradient(0, topY + 8, 0, topY + h - 8);
  roadGlow.addColorStop(0, 'rgba(130, 96, 62, 0.14)');
  roadGlow.addColorStop(0.5, 'rgba(255, 244, 214, 0.16)');
  roadGlow.addColorStop(1, 'rgba(120, 88, 54, 0.18)');
  ctx.fillStyle = roadGlow;
  ctx.fillRect(0, topY + 8, YARD_WIDTH, h - 16);

  // Seamless bell-curve driveway flare joining Main Gate into country highway
  ctx.fillStyle = dirtPat ?? '#dcc59e';
  ctx.beginPath();
  ctx.moveTo(MAIN_GATE.x - 164, topY + 12);
  ctx.quadraticCurveTo(MAIN_GATE.x - 90, topY + 8, MAIN_GATE.x - 68, topY - 82);
  ctx.lineTo(MAIN_GATE.x + 68, topY - 82);
  ctx.quadraticCurveTo(MAIN_GATE.x + 90, topY + 8, MAIN_GATE.x + 164, topY + 12);
  ctx.lineTo(MAIN_GATE.x + 164, topY + 26);
  ctx.lineTo(MAIN_GATE.x - 164, topY + 26);
  ctx.closePath();
  ctx.fill();

  // Soft wheel ruts
  ctx.strokeStyle = 'rgba(148, 118, 82, 0.22)';
  ctx.lineWidth = 8;
  for (const ty of [1590, 1614, 1660, 1684]) {
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(YARD_WIDTH, ty);
    ctx.stroke();
  }

  // Soft worn dashed center lane divider
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.44)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([28, 28]);
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(MAIN_GATE.x - 135, midY);
  ctx.moveTo(MAIN_GATE.x + 135, midY);
  ctx.lineTo(YARD_WIDTH, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curb stones & soft grass tufts along both highway shoulders
  for (let x = 22; x < YARD_WIDTH; x += 62) {
    if (Math.abs(x - MAIN_GATE.x) < 142) continue;
    ctx.fillStyle = 'rgba(156, 140, 116, 0.56)';
    ctx.beginPath();
    ctx.ellipse(x, topY + 2, 11 + rand() * 5, 4.5, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 24, topY + h - 2, 11 + rand() * 5, 4.5, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (rand() > 0.30) drawMiniGrassTuft(ctx, x + 18, topY - 2, 0.78, rand);
    if (rand() > 0.40) drawMiniGrassTuft(ctx, x + 6, topY + h + 4, 0.78, rand);
  }
  ctx.restore();
}

/**
 * Wide organic artisan limestone courtyard filled seamlessly with `cobbleTile`
 * plus individual feathered stepping stones dissolving naturally into the meadow!
 */
function drawArtisanStoneCourtyard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cobbleTile: HTMLCanvasElement,
  rand: () => number
): void {
  ctx.save();
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  const traceOrganic = (pad: number) => {
    const rx = w * 0.5 + pad;
    const ry = h * 0.5 + pad;
    ctx.beginPath();
    const n = 44;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.54);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.54);
      const wob = 0.96 + smoothNoise(ca * 2.4 + 4.1, sa * 2.4 + 6.7) * 0.085;
      const px = cx + sx * rx * wob;
      const py = cy + sy * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Soft mossy soil halo fading seamlessly into surrounding lawn
  ctx.fillStyle = 'rgba(72, 108, 46, 0.14)';
  traceOrganic(14);
  ctx.fill();
  ctx.fillStyle = 'rgba(154, 134, 96, 0.22)';
  traceOrganic(3);
  ctx.fill();

  // Fill organic courtyard with seamless hand-painted limestone cobblestone pattern
  ctx.save();
  traceOrganic(-4);
  ctx.clip();
  const cobPat = ctx.createPattern(cobbleTile, 'repeat');
  ctx.fillStyle = cobPat ?? '#d8c5a8';
  ctx.fillRect(x - 30, y - 30, w + 60, h + 60);
  // Warm sunlit morning wash across NW edge of courtyard
  const cGlow = ctx.createLinearGradient(x, y, x + w, y + h);
  cGlow.addColorStop(0, 'rgba(255, 248, 224, 0.20)');
  cGlow.addColorStop(0.55, 'rgba(255, 248, 224, 0.04)');
  cGlow.addColorStop(1, 'rgba(84, 72, 48, 0.14)');
  ctx.fillStyle = cGlow;
  ctx.fillRect(x - 30, y - 30, w + 60, h + 60);
  ctx.restore();

  // Individual feathered perimeter flagstones spilling organically into grass (NO hard pill edge!)
  const spillCols = ['#e6d6bc', '#d8c2a1', '#eadcc4', '#ceba9a'];
  for (let gx = x + 48; gx < x + w - 48; gx += 58) {
    for (const sy of [y - 4, y + h + 4]) {
      if (rand() > 0.38) {
        const rx = 11 + rand() * 8;
        const ry = 6.5 + rand() * 4;
        ctx.save();
        ctx.translate(gx + (rand() - 0.5) * 20, sy + (rand() - 0.5) * 8);
        ctx.rotate((rand() - 0.5) * 0.24);
        ctx.fillStyle = 'rgba(78, 66, 44, 0.20)';
        ctx.beginPath();
        ctx.ellipse(1.5, 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = spillCols[Math.floor(rand() * spillCols.length)]!;
        ctx.strokeStyle = 'rgba(104, 86, 62, 0.32)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (rand() > 0.32) drawMiniGrassTuft(ctx, gx + (rand() - 0.5) * 22, sy + (sy < cy ? -6 : 8), 0.85, rand);
      if (rand() > 0.82) drawTinyFlower(ctx, gx + 10, sy + (sy < cy ? -10 : 12), rand() > 0.5 ? '#fff2b0' : '#ffffff');
    }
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
  ctx.fillStyle = 'rgba(54, 46, 26, 0.24)';
  roundRect(ctx, x + 5, y + 7, w, h, 18);
  ctx.fill();
  ctx.fillStyle = '#9b6d42';
  roundRect(ctx, x, y + 4, w, h - 2, 16);
  ctx.fill();
  ctx.fillStyle = '#d8ae7c';
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.clip();
  const plankCols = ['#d9b07f', '#cfa472', '#e0ba8a', '#c99c68'];
  for (let py = y, row = 0; py < y + h - 4; py += 16, row++) {
    ctx.fillStyle = plankCols[row % plankCols.length]!;
    ctx.fillRect(x, py, w, 15.5);
    ctx.strokeStyle = 'rgba(96, 66, 38, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, py);
    ctx.lineTo(x + w, py);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 88, 50, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 6, py + 6);
    ctx.quadraticCurveTo(x + w * 0.5, py + 8 + (rand() - 0.5) * 3, x + w - 6, py + 6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(84, 58, 36, 0.48)';
    ctx.beginPath();
    ctx.arc(x + 12, py + 8, 1.5, 0, Math.PI * 2);
    ctx.arc(x + w - 12, py + 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(90, 62, 36, 0.52)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h - 4, 16);
  ctx.stroke();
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
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 18, 0, 0, rx);
  g.addColorStop(0, 'rgba(208, 236, 148, 0.54)');
  g.addColorStop(0.68, 'rgba(176, 218, 122, 0.30)');
  g.addColorStop(1, 'rgba(154, 200, 102, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 0.85;
    drawClover(ctx, cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 0.82 + rand() * 0.45);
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
  ctx.fillStyle = 'rgba(62, 58, 38, 0.24)';
  ctx.beginPath();
  ctx.ellipse(2, 2.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d6c8b0';
  ctx.strokeStyle = 'rgba(104, 84, 60, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 250, 236, 0.52)';
  ctx.beginPath();
  ctx.ellipse(-2.5, -2, rx * 0.5, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Lush terraced cottage kitchen garden — REPLACES the ugly flat brown cardboard rectangle!
 * Feathered rich-loam clearing framed by mossy rounded river stones, low rustic corner
 * posts wrapped in ivy/daisies, and soft grassy borders!
 */
function drawCottageKitchenGarden(
  ctx: CanvasRenderingContext2D,
  dirtTile: HTMLCanvasElement,
  rand: () => number
): void {
  ctx.save();
  const firstPlot = FARM_PLOT_COORDS[0]!;
  const lastPlot = FARM_PLOT_COORDS[FARM_PLOT_COORDS.length - 1]!;
  const minX = firstPlot.x - 74;
  const minY = firstPlot.y - 54;
  const fW = lastPlot.x - firstPlot.x + 148;
  const fH = lastPlot.y - firstPlot.y + 108;

  // Soft sunlit mossy-earth terrace halo blending organically into meadow
  ctx.fillStyle = 'rgba(72, 108, 46, 0.22)';
  roundRect(ctx, minX - 24, minY - 18, fW + 50, fH + 40, 38);
  ctx.fill();

  // Warm lush clover-earth garden bed interior (textured with subtle soil pattern!)
  ctx.save();
  roundRect(ctx, minX - 6, minY - 6, fW + 12, fH + 12, 26);
  ctx.clip();
  const pat = ctx.createPattern(dirtTile, 'repeat');
  ctx.fillStyle = pat ?? '#c9a374';
  ctx.fillRect(minX - 10, minY - 10, fW + 20, fH + 20);
  // Subtle lush warm moss-and-grass wash inside aisles so crop plots POP vividly!
  const bedGrad = ctx.createLinearGradient(minX, minY, minX + fW, minY + fH);
  bedGrad.addColorStop(0, 'rgba(136, 178, 86, 0.42)');
  bedGrad.addColorStop(0.5, 'rgba(156, 186, 98, 0.30)');
  bedGrad.addColorStop(1, 'rgba(116, 148, 72, 0.44)');
  ctx.fillStyle = bedGrad;
  ctx.fillRect(minX - 10, minY - 10, fW + 20, fH + 20);

  // Subtle warm gravel stepping pads between plot columns/rows
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const px = firstPlot.x + c * 122 + 61;
      const py = firstPlot.y + r * 86 + 43;
      drawSteppingStone(ctx, px, py, 9 + rand() * 3, 5.5 + rand() * 2, (rand() - 0.5) * 0.4);
    }
  }
  ctx.restore();

  // Gentle weathered garden edge sleepers (replaces uniform grey marble-bead ring!)
  const drawTimberSleeper = (sx: number, sy: number, sw: number, sh: number, rot: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    // Soft mossy SE drop shadow
    ctx.fillStyle = 'rgba(48, 52, 28, 0.22)';
    roundRect(ctx, -sw * 0.5 + 2, -sh * 0.5 + 2.5, sw, sh, 4);
    ctx.fill();
    // Warm aged oak timber beam
    const g = ctx.createLinearGradient(0, -sh * 0.5, 0, sh * 0.5);
    g.addColorStop(0, '#c89b6b');
    g.addColorStop(0.55, '#a87849');
    g.addColorStop(1, '#8a5f36');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(84, 54, 30, 0.52)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 4);
    ctx.fill();
    ctx.stroke();
    // Subtle wood grain & sunlit edge highlight
    ctx.strokeStyle = 'rgba(246, 222, 186, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.42, -sh * 0.2);
    ctx.lineTo(sw * 0.42, -sh * 0.2);
    ctx.stroke();
    ctx.restore();
  };

  for (let gx = minX + 34; gx <= minX + fW - 22; gx += 62) {
    drawTimberSleeper(gx, minY - 7, 56, 11, (rand() - 0.5) * 0.025);
    drawTimberSleeper(gx, minY + fH + 7, 56, 11, (rand() - 0.5) * 0.025);
  }
  for (let gy = minY + 32; gy <= minY + fH - 22; gy += 58) {
    drawTimberSleeper(minX - 7, gy, 11, 52, (rand() - 0.5) * 0.025);
    drawTimberSleeper(minX + fW + 7, gy, 11, 52, (rand() - 0.5) * 0.025);
  }
  // Occasional mossy accent stones resting beside garden corners
  const accentStones: ReadonlyArray<[number, number, number, number]> = [
    [minX + 18, minY - 12, 11, 6.5],
    [minX + fW - 24, minY - 11, 10, 6],
    [minX - 13, minY + fH - 36, 9, 5.5],
    [minX + fW + 14, minY + 42, 10, 6],
  ];
  for (const [ax, ay, arx, ary] of accentStones) {
    drawSteppingStone(ctx, ax, ay, arx, ary, (rand() - 0.5) * 0.35);
  }

  // Sturdy rustic cedar corner posts with ivy leaves & tiny blossoms
  const corners = [
    [minX - 8, minY - 8],
    [minX + fW + 8, minY - 8],
    [minX - 8, minY + fH + 8],
    [minX + fW + 8, minY + fH + 8],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = 'rgba(46, 36, 20, 0.28)';
    ctx.beginPath();
    ctx.arc(cx! + 3, cy! + 3.5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b5c34';
    ctx.strokeStyle = '#52341c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx!, cy!, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(232, 194, 148, 0.45)';
    ctx.beginPath();
    ctx.arc(cx! - 2.5, cy! - 2.5, 4, 0, Math.PI * 2);
    ctx.fill();
    // Tiny corner grass & daisy cluster
    drawMiniGrassTuft(ctx, cx! + (cx! < minX + fW * 0.5 ? -10 : 10), cy! + 6, 0.95, rand);
    drawTinyFlower(ctx, cx! + (cx! < minX + fW * 0.5 ? -14 : 14), cy! - 2, '#fff2b0');
  }

  // Grass tufts peeking along garden borders
  for (let gx = minX + 36; gx < minX + fW - 20; gx += 62) {
    if (rand() > 0.25) drawMiniGrassTuft(ctx, gx, minY - 12, 0.85, rand);
    if (rand() > 0.25) drawMiniGrassTuft(ctx, gx + 14, minY + fH + 13, 0.88, rand);
  }
  ctx.restore();
}

/**
 * Hand-painted watercolor Lotus Pond (layered depth washes, soft caustics, sky reflection,
 * wet undercut rim, mossy river boulders, detailed notched veined lily pads & lotus blooms).
 */
function drawWatercolorLotusPond(ctx: CanvasRenderingContext2D, rand: () => number): void {
  const pCx = YARD_POND.x + YARD_POND.w * 0.5;
  const pCy = YARD_POND.y + YARD_POND.h * 0.5;
  const rx = YARD_POND.w * 0.5;
  const ry = YARD_POND.h * 0.5;

  const tracePond = (scaleX: number, scaleY: number, ox = 0, oy = 0) => {
    const n = 36;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const wob =
        0.95 +
        Math.sin(a * 3 + 0.6) * 0.06 +
        Math.cos(a * 5 - 1.1) * 0.032 +
        Math.sin(a * 2 + 2.0) * 0.038;
      const px = pCx + ox + Math.cos(a) * rx * scaleX * wob;
      const py = pCy + oy + Math.sin(a) * ry * scaleY * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.save();
  // 1. Lush damp mossy grass depression encircling pond
  ctx.fillStyle = 'rgba(64, 114, 56, 0.36)';
  tracePond(1.19, 1.24, 0, 2);
  ctx.fill();

  // 2. Soft sandy-pebble beach bank
  ctx.fillStyle = '#decba0';
  tracePond(1.10, 1.13, 0, 1);
  ctx.fill();

  // 3. Rich dark wet-earth undercut rim (anchors water visibly below grass level!)
  ctx.fillStyle = '#a68f68';
  tracePond(1.03, 1.045, 0, 1);
  ctx.fill();

  // 4. Translucent shallow seafoam-jade shelf
  ctx.fillStyle = '#7ad0d4';
  tracePond(0.985, 0.99, 0, 2);
  ctx.fill();

  // 5. Layered deep cerulean-emerald watercolor pond body
  const wGrad = ctx.createRadialGradient(pCx - 48, pCy - 36, 16, pCx + 12, pCy + 10, rx * 0.98);
  wGrad.addColorStop(0, '#6ed0dc');
  wGrad.addColorStop(0.36, '#48a6bf');
  wGrad.addColorStop(0.76, '#2e7e9d');
  wGrad.addColorStop(1, '#23617d');
  ctx.fillStyle = wGrad;
  tracePond(0.91, 0.90, 2, 4);
  ctx.fill();

  // 6. Clipped interior water details: watercolor sky reflections, caustics & bank shadow
  ctx.save();
  tracePond(0.91, 0.90, 2, 4);
  ctx.clip();

  // Soft cloudy sky wash reflected on water surface
  const skyGlint = ctx.createLinearGradient(pCx - 140, pCy - 105, pCx + 60, pCy + 45);
  skyGlint.addColorStop(0, 'rgba(255, 252, 236, 0.30)');
  skyGlint.addColorStop(0.45, 'rgba(186, 240, 248, 0.12)');
  skyGlint.addColorStop(1, 'rgba(186, 240, 248, 0)');
  ctx.fillStyle = skyGlint;
  ctx.beginPath();
  ctx.ellipse(pCx - 56, pCy - 48, 128, 62, -0.34, 0, Math.PI * 2);
  ctx.fill();

  // Painterly curved caustic shimmer wisps
  ctx.strokeStyle = 'rgba(218, 250, 255, 0.22)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const cx = pCx + (rand() - 0.5) * rx * 1.1;
    const cy = pCy + (rand() - 0.5) * ry * 1.05;
    ctx.beginPath();
    ctx.arc(cx, cy, 18 + rand() * 28, -0.6, 0.9);
    ctx.stroke();
  }

  // Soft ambient deep shadow under NW overhanging bank (real depth!)
  ctx.strokeStyle = 'rgba(22, 62, 82, 0.38)';
  ctx.lineWidth = 14;
  tracePond(0.92, 0.91, 0, 2);
  ctx.stroke();
  // Soft foam rim tracing NW shoreline
  ctx.strokeStyle = 'rgba(232, 252, 255, 0.36)';
  ctx.lineWidth = 2.6;
  tracePond(0.94, 0.935, 1, 2);
  ctx.stroke();
  ctx.restore();

  // 7. Mossy rounded river boulders + overhanging grass & ferns (East dock bank kept clear!)
  const stoneCols = ['#bab19e', '#a39986', '#cdc5b4', '#928c7c'];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 + rand() * 0.14;
    if (Math.abs(a) < 0.30 || Math.abs(a - Math.PI * 2) < 0.30) continue;
    const wob =
      0.95 +
      Math.sin(a * 3 + 0.6) * 0.06 +
      Math.cos(a * 5 - 1.1) * 0.032 +
      Math.sin(a * 2 + 2.0) * 0.038;
    const rad = 1.02 + rand() * 0.085;
    const sx = pCx + Math.cos(a) * rx * rad * wob;
    const sy = pCy + Math.sin(a) * ry * rad * wob;
    const sr = 5.5 + rand() * 7.5;
    ctx.fillStyle = 'rgba(32, 54, 48, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sx + 1.5, sy + 2.5, sr, sr * 0.65, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stoneCols[Math.floor(rand() * stoneCols.length)]!;
    ctx.strokeStyle = 'rgba(72, 64, 54, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr, sr * 0.64, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sunlit stone highlight
    ctx.fillStyle = 'rgba(255, 250, 236, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sx - sr * 0.25, sy - sr * 0.2, sr * 0.38, sr * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    if (rand() > 0.5) drawMiniGrassTuft(ctx, sx + Math.cos(a) * 14, sy + Math.sin(a) * 10, 0.85, rand);
  }

  // Soft water drop shadow beneath fishing dock
  ctx.fillStyle = 'rgba(18, 48, 64, 0.36)';
  ctx.beginPath();
  ctx.ellipse(YARD_POND.x + YARD_POND.w - 30, pCy + 20, 76, 36, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // 8. Detailed shaded watercolor lily pads with delicate veins + blooming multi-petal lotuses
  const lilies: ReadonlyArray<[number, number, number, string | null]> = [
    [pCx - 114, pCy - 30, 24, '#ffb6cd'],
    [pCx - 60, pCy + 64, 21, null],
    [pCx + 18, pCy - 74, 20, '#ffd4e4'],
    [pCx - 128, pCy + 34, 18, null],
    [pCx + 76, pCy + 76, 19, '#ffb6cd'],
    [pCx + 114, pCy - 28, 17, '#fff4d4'],
    [pCx - 16, pCy + 82, 16, null],
    [pCx - 54, pCy - 66, 15, null],
  ];
  for (const [lx, ly, lr, flowerColor] of lilies) {
    // Deep water shadow beneath pad
    ctx.fillStyle = 'rgba(18, 56, 72, 0.34)';
    ctx.beginPath();
    ctx.ellipse(lx + 3.5, ly + 4.5, lr, lr * 0.72, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Leaf gradient
    const lg = ctx.createRadialGradient(lx - lr * 0.25, ly - lr * 0.2, 2, lx, ly, lr);
    lg.addColorStop(0, '#78be66');
    lg.addColorStop(0.65, '#4e9650');
    lg.addColorStop(1, '#397542');
    ctx.fillStyle = lg;
    ctx.strokeStyle = 'rgba(34, 72, 40, 0.50)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr, lr * 0.72, 0.3, 0.28, Math.PI * 2 - 0.14);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Delicate radial leaf veins
    ctx.strokeStyle = 'rgba(196, 232, 154, 0.34)';
    ctx.lineWidth = 1;
    for (let v = 0; v < 5; v++) {
      const va = 0.7 + v * 1.0;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(va) * lr * 0.72, ly + Math.sin(va) * lr * 0.52);
      ctx.stroke();
    }
    if (flowerColor) {
      // Back outer petals
      ctx.fillStyle = flowerColor;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(a) * 6, ly + Math.sin(a) * 4, 6.2, 3, a, 0, Math.PI * 2);
        ctx.fill();
      }
      // Inner lighter petals
      ctx.fillStyle = 'rgba(255, 250, 244, 0.85)';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.ellipse(lx + Math.cos(a) * 3.4, ly + Math.sin(a) * 2.4, 4, 2, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f5cb52';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9. Graceful lakeside cattails & reed clusters
  const reedClusters: ReadonlyArray<[number, number, number]> = [
    [YARD_POND.x + 18, YARD_POND.y + 48, 1.1],
    [YARD_POND.x + 48, YARD_POND.y + 18, 0.95],
    [YARD_POND.x + 56, YARD_POND.y + YARD_POND.h - 14, 1.08],
    [YARD_POND.x + 18, YARD_POND.y + YARD_POND.h - 56, 0.88],
    [YARD_POND.x + YARD_POND.w - 42, YARD_POND.y + YARD_POND.h - 12, 1.02],
    [YARD_POND.x + YARD_POND.w - 64, YARD_POND.y + 16, 0.92],
  ];
  for (const [rxp, ryp, sc] of reedClusters) {
    ctx.fillStyle = 'rgba(34, 62, 34, 0.28)';
    ctx.beginPath();
    ctx.ellipse(rxp + 4, ryp + 3, 18 * sc, 7 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#477f42';
    ctx.lineWidth = 3 * sc;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(rxp + i * 5.5 * sc, ryp);
      ctx.quadraticCurveTo(rxp + i * 7.5 * sc, ryp - 16 * sc, rxp + i * 9.5 * sc, ryp - (23 + (2 - Math.abs(i)) * 6) * sc);
      ctx.stroke();
    }
    ctx.fillStyle = '#7c4f2e';
    ctx.beginPath();
    ctx.ellipse(rxp - 2 * sc, ryp - 23 * sc, 3.2 * sc, 7.8 * sc, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rxp + 7 * sc, ryp - 19 * sc, 2.8 * sc, 6.4 * sc, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawIntentionalGroundDecals(ctx: CanvasRenderingContext2D, rand: () => number): void {
  ctx.save();
  // Fallen sakura petals drifting beneath sakura trees
  for (const [tx, ty] of [[1020, 212], [195, 1372], [2395, 672]] as ReadonlyArray<[number, number]>) {
    ctx.fillStyle = 'rgba(116, 138, 76, 0.16)';
    ctx.beginPath();
    ctx.ellipse(tx + 10, ty + 4, 86, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 28; i++) {
      const a = rand() * Math.PI * 2;
      const d = 12 + rand() * 82;
      ctx.fillStyle = i % 3 === 0 ? '#ffc4d6' : i % 3 === 1 ? '#ffe0ec' : '#ffaec7';
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.45, 3.2, 2.0, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Golden-amber oak leaves beneath oak & fruit trees
  for (const [tx, ty] of [[245, 260], [425, 1400], [2365, 270], [2345, 1270], [2215, 1412]] as ReadonlyArray<[number, number]>) {
    ctx.fillStyle = 'rgba(66, 98, 42, 0.18)';
    ctx.beginPath();
    ctx.ellipse(tx + 8, ty + 4, 74, 31, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 2;
      const d = 14 + rand() * 72;
      ctx.fillStyle = i % 3 === 0 ? '#c89e48' : i % 3 === 1 ? '#a88438' : '#85a24a';
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.44, 3.6, 2.1, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRichMeadowFoliage(ctx: CanvasRenderingContext2D, rand: () => number): void {
  const isBlocked = (fx: number, fy: number) => {
    if (fy > 1534 && fy < 1732) return true;
    if (fx > 1345 && fx < 1965 && fy > 1010 && fy < 1470) return true;
    if (
      fx > FACTORY_PLAZA_RECT.x - 12 &&
      fx < FACTORY_PLAZA_RECT.x + FACTORY_PLAZA_RECT.w + 12 &&
      fy > FACTORY_PLAZA_RECT.y - 12 &&
      fy < FACTORY_PLAZA_RECT.y + FACTORY_PLAZA_RECT.h + 12
    )
      return true;
    if (
      fx > YARD_POND.x - 32 &&
      fx < YARD_POND.x + YARD_POND.w + 52 &&
      fy > YARD_POND.y - 24 &&
      fy < YARD_POND.y + YARD_POND.h + 34
    )
      return true;
    if (fx > 170 && fx < 328 && fy > 400 && fy < 520) return true;
    if (fx > 835 && fx < 1090 && fy > 1200 && fy < 1545) return true;
    return false;
  };

  // Multi-blade natural meadow grass tufts (organic density via fbm!)
  for (let i = 0; i < 680; i++) {
    const gx = 38 + rand() * (YARD_WIDTH - 76);
    const gy = 86 + rand() * (YARD_HEIGHT - 130);
    if (isBlocked(gx, gy)) continue;
    if (fbm(gx * 0.008, gy * 0.008) < 0.34) continue; // natural breathing room clearings
    drawMiniGrassTuft(ctx, gx, gy, 0.72 + rand() * 0.56, rand);
  }

  // Lush wildflower meadow drifts (clustered bouquets of 4-7 blossoms!)
  const flowerPalettes = ['#ffd4e2', '#fff2a8', '#ffffff', '#e4d0ff', '#ffdab4'];
  for (let c = 0; c < 48; c++) {
    const cx = 74 + rand() * (YARD_WIDTH - 148);
    const cy = 128 + rand() * (YARD_SOUTH_FENCE_Y - 170);
    if (isBlocked(cx, cy)) continue;
    const baseColor = flowerPalettes[c % flowerPalettes.length]!;
    const count = 4 + Math.floor(rand() * 4);
    for (let j = 0; j < count; j++) {
      const fx = cx + (rand() - 0.5) * 48;
      const fy = cy + (rand() - 0.5) * 32;
      if (rand() > 0.32) drawClover(ctx, fx + 4, fy + 3, 0.78);
      drawTinyFlower(ctx, fx, fy, j < 2 ? baseColor : flowerPalettes[(c + j) % flowerPalettes.length]!);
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
  const blades = 3 + (rand() > 0.55 ? 1 : 0);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.7 * scale;
  ctx.strokeStyle = rand() > 0.4 ? 'rgba(72, 118, 48, 0.44)' : 'rgba(92, 138, 56, 0.40)';
  for (let i = 0; i < blades; i++) {
    const spread = (i - (blades - 1) * 0.5) * 3.6 * scale;
    const h = (7 + rand() * 5.5) * scale;
    ctx.beginPath();
    ctx.moveTo(x + spread * 0.35, y);
    ctx.quadraticCurveTo(x + spread * 0.7, y - h * 0.6, x + spread * 1.15, y - h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(222, 242, 162, 0.46)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(x - 1 * scale, y);
  ctx.quadraticCurveTo(x - 3 * scale, y - 5 * scale, x - 4.2 * scale, y - 8 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawClover(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(88, 142, 58, 0.44)';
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
  ctx.fillStyle = 'rgba(54, 88, 36, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 2, 4.4, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 3.0, y + Math.sin(a) * 2.6, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2bc48';
  ctx.beginPath();
  ctx.arc(x, y, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ── Cozy Hand-Painted Cottage Interior (`tg_house_interior_v3`) ──────────────

export function buildHouseInteriorTexture(scene: Phaser.Scene): string {
  const key = 'tg_house_interior_v4';
  if (scene.textures.exists(key)) return key;

  const tex = scene.textures.createCanvas(key, HOUSE_WIDTH, HOUSE_HEIGHT);
  if (!tex) return key;
  const ctx = tex.context;
  const rand = makeRand(4073);
  const paperTile = createWatercolorPaperTile(256);

  // Warm cozy twilight outer frame backdrop
  const outerBg = ctx.createRadialGradient(HOUSE_WIDTH * 0.5, HOUSE_HEIGHT * 0.48, 220, HOUSE_WIDTH * 0.5, HOUSE_HEIGHT * 0.5, 680);
  outerBg.addColorStop(0, '#4f393b');
  outerBg.addColorStop(1, '#2b1e23');
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, HOUSE_WIDTH, HOUSE_HEIGHT);

  const rX = 72;
  const rY = 72;
  const rW = HOUSE_WIDTH - 144;
  const rH = HOUSE_HEIGHT - 120;

  // Soft outer drop shadow framing cottage room
  ctx.fillStyle = 'rgba(18, 10, 14, 0.46)';
  roundRect(ctx, rX - 6, rY + 8, rW + 20, rH + 14, 24);
  ctx.fill();

  // Warm cream plaster back wall with subtle sunlit wash
  const wallH = 148;
  const wallGrad = ctx.createLinearGradient(0, rY, 0, rY + wallH);
  wallGrad.addColorStop(0, '#fff4e4');
  wallGrad.addColorStop(0.65, '#f6e1c6');
  wallGrad.addColorStop(1, '#e8caa8');
  ctx.fillStyle = wallGrad;
  roundRect(ctx, rX, rY, rW, wallH + 20, 18);
  ctx.fill();

  // Delicate sage-cream botanical wallpaper stripe wash
  ctx.fillStyle = 'rgba(214, 184, 152, 0.14)';
  for (let wx = rX + 20; wx < rX + rW - 10; wx += 42) {
    ctx.fillRect(wx, rY + 8, 15, wallH - 44);
  }

  // Timber wainscoting paneling with subtle beveled plank seams
  ctx.fillStyle = '#cca278';
  ctx.fillRect(rX, rY + wallH - 40, rW, 42);
  ctx.fillStyle = 'rgba(252, 232, 200, 0.36)';
  ctx.fillRect(rX, rY + wallH - 40, rW, 5);
  ctx.strokeStyle = 'rgba(128, 86, 52, 0.24)';
  ctx.lineWidth = 2;
  for (let px = rX + 28; px < rX + rW; px += 46) {
    ctx.beginPath();
    ctx.moveTo(px, rY + wallH - 36);
    ctx.lineTo(px, rY + wallH);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8b613e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rX, rY + wallH - 40);
  ctx.lineTo(rX + rW, rY + wallH - 40);
  ctx.moveTo(rX, rY + wallH);
  ctx.lineTo(rX + rW, rY + wallH);
  ctx.stroke();

  const drawWindow = (wx: number, wy: number) => {
    ctx.fillStyle = 'rgba(104, 72, 48, 0.20)';
    roundRect(ctx, wx + 2, wy + 5, 112, 74, 14);
    ctx.fill();
    const sky = ctx.createLinearGradient(wx, wy, wx, wy + 72);
    sky.addColorStop(0, '#8ad0f0');
    sky.addColorStop(0.62, '#c8ecfb');
    sky.addColorStop(1, '#c8e4b6');
    ctx.fillStyle = sky;
    roundRect(ctx, wx, wy, 108, 72, 14);
    ctx.fill();
    // Distant green hill silhouette seen outside window
    ctx.fillStyle = '#9cc97a';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 72);
    ctx.quadraticCurveTo(wx + 42, wy + 44, wx + 108, wy + 60);
    ctx.lineTo(wx + 108, wy + 72);
    ctx.closePath();
    ctx.fill();
    // Soft puffy cloud peeking outside
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(wx + 32, wy + 24, 11, 0, Math.PI * 2);
    ctx.arc(wx + 44, wy + 22, 13, 0, Math.PI * 2);
    ctx.arc(wx + 56, wy + 25, 10, 0, Math.PI * 2);
    ctx.fill();
    // Mullions & warm wooden frame
    ctx.strokeStyle = '#85593b';
    ctx.lineWidth = 6.5;
    roundRect(ctx, wx, wy, 108, 72, 14);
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
    // Soft blush-pink linen curtains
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
    ctx.strokeStyle = '#754b2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx - 16, wy - 4);
    ctx.lineTo(wx + 124, wy - 4);
    ctx.stroke();
  };
  drawWindow(280, rY + 26);
  drawWindow(640, rY + 26);

  // Cute framed love art centered between windows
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

  // Small wooden wall shelf with trailing pothos vine
  ctx.fillStyle = '#b48052';
  roundRect(ctx, 818, rY + 64, 78, 8, 3);
  ctx.fill();
  ctx.fillStyle = '#d98c6c';
  roundRect(ctx, 834, rY + 48, 18, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#6da856';
  ctx.beginPath();
  ctx.arc(843, rY + 44, 10, 0, Math.PI * 2);
  ctx.arc(834, rY + 52, 5.5, 0, Math.PI * 2);
  ctx.arc(848, rY + 58, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8ee';
  ctx.strokeStyle = '#8c6244';
  ctx.lineWidth = 2.5;
  roundRect(ctx, 862, rY + 38, 22, 26, 3);
  ctx.fill();
  ctx.stroke();

  // Warm honey-oak wooden floor with rich grain & beveled plank joints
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
    // Subtle sunlit bevel along top of each plank
    ctx.fillStyle = 'rgba(255, 240, 210, 0.16)';
    ctx.fillRect(rX, py + 1, rW, 3);
    ctx.strokeStyle = 'rgba(116, 76, 44, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rX, py);
    ctx.lineTo(rX + rW, py);
    ctx.stroke();
    const offset = (row % 2) * 84 + (row % 3) * 28;
    for (let px = rX + offset; px < rX + rW; px += 176) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, Math.min(py + plankH, floorY + floorH));
      ctx.stroke();
    }
  }

  // Wall-to-floor ambient occlusion
  const floorWallAO = ctx.createLinearGradient(0, floorY, 0, floorY + 38);
  floorWallAO.addColorStop(0, 'rgba(66, 42, 22, 0.28)');
  floorWallAO.addColorStop(1, 'rgba(66, 42, 22, 0)');
  ctx.fillStyle = floorWallAO;
  ctx.fillRect(rX, floorY, rW, 38);

  // Hand-glazed watercolor sage-mint & cream kitchen tiles (top-left)
  const kW = 288;
  const kH = 148;
  const tile = 32;
  for (let ty = 0; ty < kH; ty += tile) {
    for (let tx = 0; tx < kW; tx += tile) {
      const even = (tx / tile + ty / tile) % 2 === 0;
      const jitter = (rand() - 0.5) * 6;
      ctx.fillStyle = even
        ? `rgb(${246 + jitter}, ${240 + jitter}, ${228 + jitter})`
        : `rgb(${198 + jitter}, ${226 + jitter}, ${212 + jitter})`;
      ctx.fillRect(rX + tx, floorY + ty, Math.min(tile, kW - tx), Math.min(tile, kH - ty));
      // Subtle ceramic glaze highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(rX + tx + 2, floorY + ty + 2, Math.min(tile, kW - tx) - 10, 4);
    }
  }
  ctx.strokeStyle = 'rgba(120, 98, 76, 0.24)';
  ctx.lineWidth = 1.2;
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
  ctx.strokeStyle = '#926f4e';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(rX, floorY, kW, kH);

  // Braided watercolor rose-and-cream oval living room rug (concentric woven rings!)
  ctx.save();
  ctx.fillStyle = 'rgba(72, 46, 28, 0.16)';
  ctx.beginPath();
  ctx.ellipse(328, 486, 154, 98, 0, 0, Math.PI * 2);
  ctx.fill();
  const braidCols = ['#e6b6c4', '#f8e6ec', '#efc8d4', '#fdf2f5', '#e4b2c2', '#f7e4ea'];
  for (let i = 0; i < braidCols.length; i++) {
    const f = 1 - i * 0.13;
    ctx.fillStyle = braidCols[i]!;
    ctx.strokeStyle = 'rgba(164, 108, 124, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(325, 480, 150 * f, 95 * f, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(226, 148, 172, 0.62)';
  drawHeart(ctx, 325, 488, 22);
  ctx.restore();

  // Cozy herringbone lavender-and-cream bedroom area rug with knotted fringe tassels
  ctx.save();
  ctx.fillStyle = 'rgba(72, 46, 28, 0.15)';
  roundRect(ctx, 648, 294, 270, 182, 24);
  ctx.fill();
  const bRug = ctx.createLinearGradient(645, 290, 915, 470);
  bRug.addColorStop(0, '#f3edf9');
  bRug.addColorStop(1, '#e2d4f0');
  ctx.fillStyle = bRug;
  ctx.strokeStyle = '#bda5d6';
  ctx.lineWidth = 3.5;
  roundRect(ctx, 645, 290, 270, 180, 24);
  ctx.fill();
  ctx.stroke();
  // Subtle woven stripes inside bedroom rug
  ctx.save();
  roundRect(ctx, 658, 302, 244, 156, 16);
  ctx.clip();
  ctx.strokeStyle = 'rgba(168, 140, 200, 0.20)';
  ctx.lineWidth = 6;
  for (let sy = 308; sy < 462; sy += 22) {
    ctx.beginPath();
    ctx.moveTo(650, sy);
    ctx.lineTo(910, sy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(168, 140, 198, 0.50)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  roundRect(ctx, 661, 304, 238, 152, 16);
  ctx.stroke();
  ctx.setLineDash([]);
  // Cream knotted fringe tassels
  ctx.strokeStyle = '#f5eadc';
  ctx.lineWidth = 3;
  for (let ty = 314; ty <= 448; ty += 12) {
    ctx.beginPath();
    ctx.moveTo(645, ty);
    ctx.lineTo(633, ty);
    ctx.moveTo(915, ty);
    ctx.lineTo(927, ty);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle soft window sill daylight wash (dynamic directional sunbeams render ONCE in HouseScene to prevent white blowout!)
  ctx.save();
  for (const wx of [280, 640]) {
    const sillWash = ctx.createLinearGradient(wx + 20, floorY, wx + 100, floorY + 70);
    sillWash.addColorStop(0, 'rgba(255, 248, 212, 0.14)');
    sillWash.addColorStop(1, 'rgba(255, 248, 212, 0)');
    ctx.fillStyle = sillWash;
    ctx.beginPath();
    ctx.moveTo(wx + 4, floorY);
    ctx.lineTo(wx + 108, floorY);
    ctx.lineTo(wx + 132, floorY + 70);
    ctx.lineTo(wx + 16, floorY + 70);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Cold-press watercolor paper grain unifying interior with hand-painted pets
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.065;
  const paperPat = ctx.createPattern(paperTile, 'repeat');
  if (paperPat) {
    ctx.fillStyle = paperPat;
    ctx.fillRect(rX, rY, rW, rH);
  }
  ctx.restore();

  // Outer carved timber wall frame
  ctx.strokeStyle = '#684430';
  ctx.lineWidth = 14;
  roundRect(ctx, rX, rY, rW, rH, 20);
  ctx.stroke();

  // Door threshold step at bottom center (aligned flush under door_exit mat at x=520)
  const doorStepX = 460;
  const doorStepW = 120;
  const doorStepY = rY + rH - 8;
  ctx.fillStyle = 'rgba(42, 24, 18, 0.28)';
  roundRect(ctx, doorStepX - 3, doorStepY + 5, doorStepW + 6, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#e3b384';
  roundRect(ctx, doorStepX, doorStepY, doorStepW, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#f2cfa8';
  roundRect(ctx, doorStepX + 4, doorStepY + 3, doorStepW - 8, 5, 3);
  ctx.fill();
  ctx.strokeStyle = '#684430';
  ctx.lineWidth = 3.5;
  roundRect(ctx, doorStepX, doorStepY, doorStepW, 20, 7);
  ctx.stroke();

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
