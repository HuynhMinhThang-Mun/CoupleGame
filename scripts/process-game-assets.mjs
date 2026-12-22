/**
 * Asset Pipeline Processor for Together Garden 2D Game.
 * Uses headless Chromium (Playwright) HTML5 Canvas to:
 *   1. Remove pure white backgrounds via edge-seeded flood-fill + anti-halo feathering
 *      (preserving white fur, white sheep wool, white pillows & sparkles inside outlines!).
 *   2. Split spacious 2x2 and 3x2 AI-generated sprite sheets by explicit grid cell + tight alpha trim.
 *   3. Align animation frames for Cat & Dog onto uniform 128x128 RGBA cells with
 *      exact bottom-center baseline anchor (no jitter, no overlap, no misalignment).
 *   4. Emit optimized PNG sprites & sheets into public/game-assets/.
 *
 * Run: node scripts/process-game-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ARTIFACT_DIR = process.argv[2] || '';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'game-assets');

if (!ARTIFACT_DIR || !fs.existsSync(ARTIFACT_DIR)) {
  console.error('Usage: node scripts/process-game-assets.mjs <artifact-dir>');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'sprites'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'pets'), { recursive: true });

function findLatest(prefix) {
  const files = fs
    .readdirSync(ARTIFACT_DIR)
    .filter((f) => f.toLowerCase().startsWith(prefix.toLowerCase()) && /\.(png|jpe?g|webp)$/i.test(f))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(ARTIFACT_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? path.join(ARTIFACT_DIR, files[0].name) : null;
}

const manifestPath = path.join(process.cwd(), 'scripts', 'asset-sources.json');
if (!fs.existsSync(manifestPath)) {
  console.error('Missing scripts/asset-sources.json');
  process.exit(1);
}

const sources = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

function toDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();

  await page.setContent(`<!doctype html><html><body><canvas id="c"></canvas></body></html>`);

  /**
   * Browser-side helper functions for clean flood-fill alpha cutout and tight frame alignment.
   */
  await page.evaluate(() => {
    window.__tgLoadImage = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    /**
     * Flood-fill background removal starting from image borders.
     * Any near-white pixel reachable from the border becomes transparent.
     * Softly feathers 1px boundary pixels to eliminate white halos against grass.
     */
    window.__tgRemoveWhiteBg = (canvas, threshold = 240, softRange = 22) => {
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
        return lum >= threshold && sat < 0.12;
      };

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        const idx = p * 4;
        if (!isNearWhite(idx)) return;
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

      // Softly feather pixels directly touching transparent background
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
            data[idx + 3] = Math.round(data[idx + 3] * factor * 0.55);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
    };

    /**
     * Find tight bounding box of non-transparent pixels inside a sub-rectangle.
     */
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

    window.__tgCropAndResize = (img, sx, sy, sw, sh, maxDim, threshold = 238, padPx = 6, bottomAlign = false, fixedW = 0, fixedH = 0) => {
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
        const col = i % cols;
        const row = Math.floor(i / cols);
        ctx.drawImage(img, col * frameW, row * frameH);
      }
      return { dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height };
    };
  });

  const stats = [];

  // Process static single/grid sprites
  for (const spec of sources.sprites) {
    const srcPath = path.isAbsolute(spec.file) ? spec.file : path.join(ARTIFACT_DIR, spec.file);
    if (!fs.existsSync(srcPath)) {
      console.warn('SKIP missing source:', srcPath);
      continue;
    }
    const uri = toDataUri(srcPath);
    const cols = spec.cols || 1;
    const rows = spec.rows || 1;
    const imgInfo = await page.evaluate(async (u) => {
      const img = await window.__tgLoadImage(u);
      window.__tgCurImg = img;
      return { w: img.naturalWidth, h: img.naturalHeight };
    }, uri);

    const cellW = imgInfo.w / cols;
    const cellH = imgInfo.h / rows;

    for (const item of spec.items) {
      const sx = Math.round(item.col * cellW);
      const sy = Math.round(item.row * cellH);
      const res = await page.evaluate(
        ({ sx, sy, sw, sh, maxDim, threshold }) =>
          window.__tgCropAndResize(window.__tgCurImg, sx, sy, sw, sh, maxDim, threshold, 4, false, 0, 0),
        { sx, sy, sw: Math.round(cellW), sh: Math.round(cellH), maxDim: item.maxDim || 192, threshold: item.threshold || 236 }
      );
      if (!res) {
        console.warn('Empty cutout for:', item.out);
        continue;
      }
      const b64 = res.dataUrl.replace(/^data:image\/png;base64,/, '');
      const outPath = path.join(OUT_DIR, 'sprites', `${item.out}.png`);
      fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      stats.push({ name: item.out, size: `${res.width}x${res.height}`, kb: `${kb} KB`, out: `game-assets/sprites/${item.out}.png` });
      console.log(`✓ sprite ${item.out}.png (${res.width}x${res.height}, ${kb} KB)`);
    }
  }

  // Process animated pet sprite sheets (4x2 = 8 frames of 160x160 bottom-aligned!)
  for (const petSpec of sources.pets) {
    const frames = [];
    const frameSize = petSpec.frameSize || 160;
    for (const srcEntry of petSpec.sources) {
      const srcPath = path.isAbsolute(srcEntry.file) ? srcEntry.file : path.join(ARTIFACT_DIR, srcEntry.file);
      if (!fs.existsSync(srcPath)) {
        console.warn('SKIP missing pet sheet:', srcPath);
        continue;
      }
      const uri = toDataUri(srcPath);
      const imgInfo = await page.evaluate(async (u) => {
        const img = await window.__tgLoadImage(u);
        window.__tgCurImg = img;
        return { w: img.naturalWidth, h: img.naturalHeight };
      }, uri);
      const cellW = imgInfo.w / srcEntry.cols;
      const cellH = imgInfo.h / srcEntry.rows;

      for (const cell of srcEntry.order) {
        const sx = Math.round(cell.col * cellW);
        const sy = Math.round(cell.row * cellH);
        const res = await page.evaluate(
          ({ sx, sy, sw, sh, frameSize, threshold, padPx }) =>
            window.__tgCropAndResize(
              window.__tgCurImg,
              sx,
              sy,
              sw,
              sh,
              frameSize,
              threshold,
              padPx,
              true, // bottom-aligned foot anchor!
              frameSize,
              frameSize
            ),
          { sx, sy, sw: Math.round(cellW), sh: Math.round(cellH), frameSize, threshold: cell.threshold || 236, padPx: 8 }
        );
        frames.push(res ? res.dataUrl : null);
      }
    }

    const packed = await page.evaluate(
      ({ frames, frameSize }) => window.__tgPackSheet(frames, frameSize, frameSize, 4, 2),
      { frames, frameSize }
    );
    const b64 = packed.dataUrl.replace(/^data:image\/png;base64,/, '');
    const outPath = path.join(OUT_DIR, 'pets', `${petSpec.out}.png`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    stats.push({ name: petSpec.out, size: `${packed.width}x${packed.height}`, kb: `${kb} KB`, out: `game-assets/pets/${petSpec.out}.png` });
    console.log(`✓ pet sheet ${petSpec.out}.png (${packed.width}x${packed.height}, 8 frames, ${kb} KB)`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'asset-stats.json'), JSON.stringify(stats, null, 2));
  await browser.close();
  console.log(`\nDone! Processed ${stats.length} assets into public/game-assets/`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
