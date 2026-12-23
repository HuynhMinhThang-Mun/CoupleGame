/**
 * Together Garden — 2.5D Isometric Asset Processor
 *
 * Uses headless Chromium (Playwright) HTML5 Canvas to:
 *   1. Remove pure white backgrounds via edge-seeded flood-fill + anti-halo feathering
 *      (preserving white fur, white pillows, cream paint, ceramic sheen & sparkles).
 *   2. Slice multi-item sheets with tight alpha trim.
 *   3. Pack the floppy-eared puppy `dog_sheet.png` (4x2, 160x160 bottom-aligned) matching
 *      existing `shiba_sheet.png`, `cat_sheet.png`, `bunny_sheet.png`, `panda_sheet.png`, `fox_sheet.png`.
 *   4. Overwrite flat 2D placeholders with matching hand-painted 3/4 isometric PNGs in `public/game-assets/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ARTIFACT_DIR = process.argv[2] || '';
if (!ARTIFACT_DIR || !fs.existsSync(ARTIFACT_DIR)) {
  console.error('Usage: node scripts/process-2.5d-assets.mjs <artifact-dir>');
  process.exit(1);
}

const OUT_DIR = path.resolve(process.cwd(), 'public', 'game-assets');
fs.mkdirSync(path.join(OUT_DIR, 'sprites'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'pets'), { recursive: true });

function toDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

function findFile(prefix) {
  const files = fs
    .readdirSync(ARTIFACT_DIR)
    .filter((f) => f.toLowerCase().startsWith(prefix.toLowerCase()) && /\.(png|jpe?g|webp)$/i.test(f))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(ARTIFACT_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? path.join(ARTIFACT_DIR, files[0].name) : null;
}

async function run() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }))
    .catch(() => chromium.launch({ headless: true }));

  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body></body></html>`);

  await page.evaluate(() => {
    window.__tgLoadImage = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    window.__tgRemoveWhiteBg = (canvas, threshold = 236, softRange = 24) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const w = canvas.width;
      const h = canvas.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      const isNearWhite = (idx) => {
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        return lum >= threshold && sat < 0.13;
      };

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        if (!isNearWhite(p * 4)) return;
        visited[p] = 1;
        queue[tail++] = p;
      };

      for (let x = 0; x < w; x++) {
        push(x, 0);
        push(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        push(0, y);
        push(w - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        const x = p % w;
        const y = (p - x) / w;
        data[p * 4 + 3] = 0;
        if (x > 0) push(x - 1, y);
        if (x + 1 < w) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y + 1 < h) push(x, y + 1);
      }

      // Soft anti-halo feather on 1px transparent boundary
      const alphaCopy = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) alphaCopy[i] = data[i * 4 + 3];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (alphaCopy[p] === 0) continue;
          const touchesBg =
            alphaCopy[p - 1] === 0 ||
            alphaCopy[p + 1] === 0 ||
            alphaCopy[p - w] === 0 ||
            alphaCopy[p + w] === 0;
          if (!touchesBg) continue;
          const idx = p * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum > threshold - softRange) {
            const factor = Math.max(0, Math.min(1, (threshold - lum) / softRange));
            data[idx + 3] = Math.round(data[idx + 3] * factor * 0.5);
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    };

    window.__tgTightBounds = (canvas, minAlpha = 20) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const w = canvas.width;
      const h = canvas.height;
      const data = ctx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] >= minAlpha) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;
      return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    };

    window.__tgCropAndResize = (img, sx, sy, sw, sh, maxDim, threshold = 236, padPx = 4, bottomAlign = false, fixedW = 0, fixedH = 0) => {
      const work = document.createElement('canvas');
      work.width = Math.round(sw);
      work.height = Math.round(sh);
      const wctx = work.getContext('2d');
      wctx.drawImage(img, sx, sy, sw, sh, 0, 0, work.width, work.height);
      window.__tgRemoveWhiteBg(work, threshold, 24);
      const bounds = window.__tgTightBounds(work, 24);
      if (!bounds) return null;

      const innerMax = maxDim - padPx * 2;
      const scale = Math.min(innerMax / bounds.w, innerMax / bounds.h);
      const drawW = Math.max(1, Math.round(bounds.w * scale));
      const drawH = Math.max(1, Math.round(bounds.h * scale));

      const out = document.createElement('canvas');
      out.width = fixedW || drawW + padPx * 2;
      out.height = fixedH || drawH + padPx * 2;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      const dx = Math.round((out.width - drawW) / 2);
      const dy = bottomAlign ? out.height - drawH - padPx : Math.round((out.height - drawH) / 2);
      octx.drawImage(work, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, drawW, drawH);
      return { dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height };
    };

    window.__tgPackSheet = async (frameDataUrls, frameW, frameH, cols, rows) => {
      const out = document.createElement('canvas');
      out.width = frameW * cols;
      out.height = frameH * rows;
      const ctx = out.getContext('2d');
      for (let i = 0; i < frameDataUrls.length; i++) {
        if (!frameDataUrls[i]) continue;
        const img = await window.__tgLoadImage(frameDataUrls[i]);
        ctx.drawImage(img, (i % cols) * frameW, Math.floor(i / cols) * frameH);
      }
      return { dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height };
    };
  });

  // 1. Single & grid static sprites
  const spriteSpecs = [
    {
      prefix: 'farm_delivery_truck_sprite',
      cols: 1, rows: 1,
      items: [{ col: 0, row: 0, out: 'prop_delivery_truck', maxDim: 220, threshold: 234 }],
    },
    {
      prefix: 'barn_storage_sprite',
      cols: 1, rows: 1,
      items: [{ col: 0, row: 0, out: 'prop_barn_storage', maxDim: 184, threshold: 234 }],
    },
    {
      prefix: 'soil_plot_tiles_3x1_sheet_v2',
      cols: 3, rows: 1,
      items: [
        { col: 0, row: 0, out: 'plot_dry', maxDim: 112, threshold: 236 },
        { col: 1, row: 0, out: 'plot_wet', maxDim: 112, threshold: 236 },
        { col: 2, row: 0, out: 'plot_locked', maxDim: 112, threshold: 236 },
      ],
    },
    {
      prefix: 'farm_stations_2x1_spritesheet',
      cols: 2, rows: 1,
      items: [
        { col: 0, row: 0, out: 'prop_order_board', maxDim: 164, threshold: 236 },
        { col: 1, row: 0, out: 'prop_farm_tool_station', maxDim: 148, threshold: 236 },
      ],
    },
    {
      prefix: 'pet_playground_garden_props_sheet',
      cols: 3, rows: 2,
      items: [
        { col: 0, row: 0, out: 'prop_food_bowl', maxDim: 92, threshold: 236 },
        { col: 1, row: 0, out: 'prop_water_bowl', maxDim: 88, threshold: 236 },
        { col: 2, row: 0, out: 'prop_pet_bed', maxDim: 132, threshold: 236 },
        { col: 0, row: 1, out: 'prop_ball', maxDim: 68, threshold: 236 },
        { col: 1, row: 1, out: 'prop_scratch_post', maxDim: 128, threshold: 236 },
        { col: 2, row: 1, out: 'prop_picnic', maxDim: 168, threshold: 236 },
      ],
    },
    {
      prefix: 'cozy_interior_furniture_3x2_spritesheet',
      cols: 3, rows: 2,
      items: [
        { col: 0, row: 0, out: 'furn_sofa', maxDim: 176, threshold: 236 },
        { col: 1, row: 0, out: 'furn_bed', maxDim: 176, threshold: 236 },
        { col: 2, row: 0, out: 'furn_table', maxDim: 124, threshold: 236 },
        { col: 0, row: 1, out: 'furn_wardrobe', maxDim: 152, threshold: 236 },
        { col: 1, row: 1, out: 'furn_lamp', maxDim: 136, threshold: 236 },
        { col: 2, row: 1, out: 'furn_kitchen', maxDim: 172, threshold: 236 },
      ],
    },
  ];

  let processed = 0;
  for (const spec of spriteSpecs) {
    const filePath = findFile(spec.prefix);
    if (!filePath) {
      console.warn('SKIP (not found yet):', spec.prefix);
      continue;
    }
    const uri = toDataUri(filePath);
    const info = await page.evaluate(async (u) => {
      const img = await window.__tgLoadImage(u);
      window.__tgCurImg = img;
      return { w: img.naturalWidth, h: img.naturalHeight };
    }, uri);
    const cellW = info.w / spec.cols;
    const cellH = info.h / spec.rows;
    for (const item of spec.items) {
      const res = await page.evaluate(
        ({ sx, sy, sw, sh, maxDim, threshold }) =>
          window.__tgCropAndResize(window.__tgCurImg, sx, sy, sw, sh, maxDim, threshold, 4, false, 0, 0),
        {
          sx: Math.round(item.col * cellW),
          sy: Math.round(item.row * cellH),
          sw: Math.round(cellW),
          sh: Math.round(cellH),
          maxDim: item.maxDim,
          threshold: item.threshold,
        }
      );
      if (!res) {
        console.warn('Empty cutout:', item.out);
        continue;
      }
      const outPath = path.join(OUT_DIR, 'sprites', `${item.out}.png`);
      fs.writeFileSync(outPath, Buffer.from(res.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      console.log(`✓ sprite ${item.out}.png (${res.width}x${res.height}, ${kb} KB)`);
      processed++;
    }
  }

  // 2. Puppy Dog 4x2 sprite sheet (160x160 bottom-aligned, distinct from Shiba!)
  const dogFile = findFile('puppy_dog_sprite_sheet');
  if (dogFile) {
    const uri = toDataUri(dogFile);
    const info = await page.evaluate(async (u) => {
      const img = await window.__tgLoadImage(u);
      window.__tgCurImg = img;
      return { w: img.naturalWidth, h: img.naturalHeight };
    }, uri);
    const cellW = info.w / 4;
    const cellH = info.h / 2;
    const frames = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const res = await page.evaluate(
          ({ sx, sy, sw, sh }) =>
            window.__tgCropAndResize(window.__tgCurImg, sx, sy, sw, sh, 160, 236, 8, true, 160, 160),
          {
            sx: Math.round(col * cellW) + (col === 2 ? 0 : col === 3 ? 14 : 0),
            sy: Math.round(row * cellH),
            sw: Math.round(cellW) - (col === 2 ? 14 : col === 3 ? 14 : 0),
            sh: Math.round(cellH),
          }
        );
        frames.push(res ? res.dataUrl : null);
      }
    }
    const packed = await page.evaluate(
      (fsArr) => window.__tgPackSheet(fsArr, 160, 160, 4, 2),
      frames
    );
    const outPath = path.join(OUT_DIR, 'pets', 'dog_sheet.png');
    fs.writeFileSync(outPath, Buffer.from(packed.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`✓ pet sheet dog_sheet.png (${packed.width}x${packed.height}, 8 frames, ${kb} KB)`);
    processed++;
  } else {
    console.warn('SKIP dog_sheet (not found)');
  }

  await browser.close();
  console.log(`\nDone! Processed ${processed} 2.5D assets.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
