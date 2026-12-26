/**
 * Together Garden v1.0 / Art Overhaul — Hand-Painted 2x2 Grid Asset Processor
 *
 * Cuts 10 generated 2x2 watercolor/sepia-ink grids into 39 spotless RGBA PNG sprites:
 *   - Edge-seeded flood-fill white background removal + anti-halo feathering
 *   - Optional enclosed-hole removal ONLY for open-frame/plant silhouettes so white
 *     fur/eggs/milk/wool/duck feathers/cream petals stay 100% opaque!
 *   - Progressive high-quality downscale to preserve crisp sepia-ink linework
 *   - Tight alpha trim with 4px safety margin
 *
 * Run: node scripts/process-v10-overhaul-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ARTIFACT_DIR = 'C:\\Users\\minht\\.gemini\\antigravity\\brain\\e8d6230a-6b21-4fad-8710-a547e311f09b';
const SPRITE_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');
fs.mkdirSync(SPRITE_DIR, { recursive: true });

/**
 * Each entry maps a 2x2 grid image to up to 4 quadrants:
 * [row, col]: { name, maxW, maxH, holes?: boolean, threshold?: number, holeThreshold?: number, trimMinAlpha?: number }
 */
const GRIDS = [
  {
    file: 'cozy_farm_animals_grid_1798257463303.jpg',
    cells: [
      { r: 0, c: 0, name: 'animal_pig', maxW: 112, maxH: 96, holes: true, holeThreshold: 244 },
      { r: 0, c: 1, name: 'animal_duck', maxW: 86, maxH: 88, holes: false },
      { r: 1, c: 0, name: 'animal_goat', maxW: 110, maxH: 108, holes: true, holeThreshold: 244 },
    ],
  },
  {
    file: 'pet_playground_props_grid_1798257464414.jpg',
    cells: [
      { r: 0, c: 0, name: 'prop_food_bowl', maxW: 96, maxH: 76, holes: false },
      { r: 0, c: 1, name: 'prop_water_bowl', maxW: 94, maxH: 74, holes: false },
      { r: 1, c: 0, name: 'prop_pet_bed', maxW: 142, maxH: 100, holes: false },
      { r: 1, c: 1, name: 'prop_ball', maxW: 74, maxH: 74, holes: false },
    ],
  },
  {
    file: 'cozy_farm_props_2x2_1798257465481.jpg',
    cells: [
      { r: 0, c: 0, name: 'prop_scratch_post', maxW: 102, maxH: 142, holes: true, holeThreshold: 242 },
      { r: 0, c: 1, name: 'prop_care_station', maxW: 120, maxH: 132, holes: true, holeThreshold: 242 },
      { r: 1, c: 0, name: 'deco_swing', maxW: 164, maxH: 152, holes: true, holeThreshold: 240 },
      { r: 1, c: 1, name: 'prop_door_mat', maxW: 126, maxH: 74, holes: false },
    ],
  },
  {
    file: 'farm_crops_2x2_grid_1798257504244.jpg',
    cells: [
      { r: 0, c: 0, name: 'crop_sprout', maxW: 68, maxH: 68, holes: true, holeThreshold: 242 },
      { r: 0, c: 1, name: 'crop_growing', maxW: 84, maxH: 76, holes: true, holeThreshold: 242 },
      { r: 1, c: 0, name: 'crop_wheat', maxW: 96, maxH: 96, holes: true, holeThreshold: 240 },
      { r: 1, c: 1, name: 'crop_corn', maxW: 96, maxH: 108, holes: true, holeThreshold: 240 },
    ],
  },
  {
    file: 'crops_grid_2x2_v2_1798257520451.jpg',
    cells: [
      { r: 0, c: 0, name: 'crop_carrot', maxW: 92, maxH: 88, holes: true, holeThreshold: 240 },
      { r: 0, c: 1, name: 'crop_soybean', maxW: 92, maxH: 90, holes: true, holeThreshold: 240 },
      { r: 1, c: 0, name: 'crop_sugarcane', maxW: 96, maxH: 106, holes: true, holeThreshold: 240 },
      { r: 1, c: 1, name: 'crop_radish', maxW: 90, maxH: 84, holes: true, holeThreshold: 242 },
    ],
  },
  {
    file: 'farm_crops_2x2_grid_1798257503962.jpg',
    cells: [
      { r: 0, c: 0, name: 'crop_tomato', maxW: 96, maxH: 88, holes: true, holeThreshold: 240 },
      { r: 0, c: 1, name: 'crop_tulip', maxW: 92, maxH: 92, holes: true, holeThreshold: 242 },
      { r: 1, c: 0, name: 'crop_pumpkin', maxW: 96, maxH: 82, holes: true, holeThreshold: 242 },
      { r: 1, c: 1, name: 'crop_sunflower', maxW: 96, maxH: 102, holes: true, holeThreshold: 240 },
    ],
  },
  {
    file: 'farm_animal_product_pickups_grid_1798257514073.jpg',
    cells: [
      { r: 0, c: 0, name: 'drop_egg', maxW: 52, maxH: 46, holes: false },
      { r: 0, c: 1, name: 'drop_duck_egg', maxW: 52, maxH: 46, holes: false },
      { r: 1, c: 0, name: 'drop_milk', maxW: 40, maxH: 54, holes: false },
      { r: 1, c: 1, name: 'drop_goat_milk', maxW: 48, maxH: 52, holes: true, holeThreshold: 251 },
    ],
  },
  {
    file: 'cozy_farm_items_2x2_grid_1798257515273.jpg',
    cells: [
      { r: 0, c: 0, name: 'drop_wool', maxW: 54, maxH: 46, holes: false },
      { r: 0, c: 1, name: 'drop_pork', maxW: 56, maxH: 52, holes: true, holeThreshold: 242 },
      { r: 1, c: 0, name: 'deco_barrel_cluster', maxW: 156, maxH: 132, holes: true, holeThreshold: 243 },
      { r: 1, c: 1, name: 'deco_wheelbarrow', maxW: 162, maxH: 136, holes: true, holeThreshold: 240 },
    ],
  },
  {
    file: 'cottage_furniture_2x2_grid_1798257515685.jpg',
    cells: [
      { r: 0, c: 0, name: 'furn_sofa', maxW: 196, maxH: 138, holes: false },
      { r: 0, c: 1, name: 'furn_bed', maxW: 196, maxH: 192, holes: true, holeThreshold: 246 },
      { r: 1, c: 0, name: 'furn_table', maxW: 146, maxH: 120, holes: true, holeThreshold: 244 },
      { r: 1, c: 1, name: 'furn_wardrobe', maxW: 142, maxH: 178, holes: false },
    ],
  },
  {
    file: 'cottage_garden_props_2x2_v2_1798257538968.jpg',
    cells: [
      { r: 0, c: 0, name: 'furn_lamp', maxW: 102, maxH: 160, holes: true, holeThreshold: 242 },
      { r: 0, c: 1, name: 'furn_kitchen', maxW: 184, maxH: 148, holes: true, holeThreshold: 244 },
      { r: 1, c: 0, name: 'deco_herb_pots', maxW: 138, maxH: 122, holes: true, holeThreshold: 242 },
      { r: 1, c: 1, name: 'deco_signpost', maxW: 118, maxH: 138, holes: true, holeThreshold: 242 },
    ],
  },
];

function toDataUri(filePath) {
  return `data:image/jpeg;base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function run() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body></body></html>`);

  await page.evaluate(() => {
    window.__load = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    window.__processCell = (srcCanvas, opts) => {
      const w = srcCanvas.width;
      const h = srcCanvas.height;
      const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      const threshold = opts.threshold ?? 236;
      const soft = 26;
      const isBgColor = (i, thr) => {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        return lum >= thr && sat < 0.11;
      };

      // 1. Edge-seeded flood fill
      const bgMask = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0, tail = 0;
      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (bgMask[p]) return;
        if (!isBgColor(p * 4, threshold)) return;
        bgMask[p] = 1;
        q[tail++] = p;
      };
      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
      for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
      while (head < tail) {
        const p = q[head++];
        const x = p % w, y = (p - x) / w;
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
      }

      // 2. Optional enclosed pure-white hole cleanup (for frames, stems, between legs, handles)
      if (opts.holes) {
        const hThr = opts.holeThreshold ?? 242;
        const seen = new Uint8Array(w * h);
        for (let start = 0; start < w * h; start++) {
          if (bgMask[start] || seen[start]) continue;
          if (!isBgColor(start * 4, hThr)) continue;
          // BFS connected near-pure-white region
          const comp = [];
          let ch = 0;
          seen[start] = 1;
          comp.push(start);
          let hasVeryPureWhite = false;
          while (ch < comp.length) {
            const p = comp[ch++];
            const x = p % w, y = (p - x) / w;
            const i = p * 4;
            if (d[i] >= 250 && d[i + 1] >= 250 && d[i + 2] >= 250) hasVeryPureWhite = true;
            const nb = [p - 1, p + 1, p - w, p + w];
            for (const np of nb) {
              if (np < 0 || np >= w * h) continue;
              const nx = np % w;
              if (Math.abs(nx - x) > 1) continue;
              if (bgMask[np] || seen[np]) continue;
              if (isBgColor(np * 4, hThr)) {
                seen[np] = 1;
                comp.push(np);
              }
            }
          }
          // Only punch enclosed holes if they contain pure background white (>=250) and aren't tiny specular glints
          if (hasVeryPureWhite && comp.length >= 24) {
            for (const p of comp) bgMask[p] = 1;
          }
        }
      }

      // 3. Apply alpha & subtle anti-halo feather on 1px rim
      for (let p = 0; p < w * h; p++) {
        if (bgMask[p]) d[p * 4 + 3] = 0;
      }
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (bgMask[p]) continue;
          if (bgMask[p - 1] || bgMask[p + 1] || bgMask[p - w] || bgMask[p + w]) {
            const i = p * 4;
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const maxC = Math.max(d[i], d[i + 1], d[i + 2]);
            const minC = Math.min(d[i], d[i + 1], d[i + 2]);
            const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
            if (lum > threshold - soft && sat < 0.16) {
              d[i + 3] = Math.round(d[i + 3] * Math.max(0, (threshold - lum) / soft));
              // Slight warm de-fringe so remaining edge pixels blend naturally over grass
              d[i] = Math.max(0, Math.round(d[i] * 0.90));
              d[i + 1] = Math.max(0, Math.round(d[i + 1] * 0.87));
              d[i + 2] = Math.max(0, Math.round(d[i + 2] * 0.83));
            }
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // 4. Find tight alpha bbox (ignoring stray compression dust)
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 38) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX) return null;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;

      // Crop tight
      const crop = document.createElement('canvas');
      crop.width = bw;
      crop.height = bh;
      crop.getContext('2d').drawImage(srcCanvas, minX, minY, bw, bh, 0, 0, bw, bh);

      // 5. Progressive bicubic-like downscale so sepia linework stays crisp
      const pad = 3;
      const targetScale = Math.min((opts.maxW - pad * 2) / bw, (opts.maxH - pad * 2) / bh, 1);
      const finalW = Math.max(1, Math.round(bw * targetScale));
      const finalH = Math.max(1, Math.round(bh * targetScale));

      let cur = crop;
      while (cur.width * 0.55 > finalW && cur.height * 0.55 > finalH) {
        const next = document.createElement('canvas');
        next.width = Math.max(finalW, Math.round(cur.width * 0.55));
        next.height = Math.max(finalH, Math.round(cur.height * 0.55));
        const nctx = next.getContext('2d');
        nctx.imageSmoothingEnabled = true;
        nctx.imageSmoothingQuality = 'high';
        nctx.drawImage(cur, 0, 0, next.width, next.height);
        cur = next;
      }

      const out = document.createElement('canvas');
      out.width = finalW + pad * 2;
      out.height = finalH + pad * 2;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(cur, pad, pad, finalW, finalH);

      return { dataUrl: out.toDataURL('image/png'), w: out.width, h: out.height };
    };
  });

  let count = 0;
  for (const grid of GRIDS) {
    const filePath = path.join(ARTIFACT_DIR, grid.file);
    if (!fs.existsSync(filePath)) {
      console.error('MISSING:', filePath);
      continue;
    }
    const uri = toDataUri(filePath);
    const results = await page.evaluate(async ({ dataUri, cells }) => {
      const img = await window.__load(dataUri);
      const cw = Math.floor(img.naturalWidth / 2);
      const ch = Math.floor(img.naturalHeight / 2);
      const out = [];
      for (const cell of cells) {
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        c.getContext('2d').drawImage(img, cell.c * cw, cell.r * ch, cw, ch, 0, 0, cw, ch);
        const res = window.__processCell(c, cell);
        out.push({ name: cell.name, res });
      }
      return out;
    }, { dataUri: uri, cells: grid.cells });

    for (const { name, res } of results) {
      if (!res) {
        console.warn('EMPTY CELL:', name);
        continue;
      }
      const b64 = res.dataUrl.replace(/^data:image\/png;base64,/, '');
      const buf = Buffer.from(b64, 'base64');
      const outPath = path.join(SPRITE_DIR, `${name}.png`);
      fs.writeFileSync(outPath, buf);
      count++;
      console.log(`✓ ${name.padEnd(24)} ${String(res.w + 'x' + res.h).padEnd(9)} ${(buf.length / 1024).toFixed(1).padStart(5)} KB`);
    }
  }

  console.log(`\nProcessed ${count} hand-painted RGBA sprites into ${SPRITE_DIR}`);
  await browser.close();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
