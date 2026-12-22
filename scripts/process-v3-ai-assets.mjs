/**
 * Processes the 14 hand-painted AI-generated v0.3.0 assets into spotless
 * transparent RGBA PNGs (and uniform 640x320 4x2 bottom-aligned pet sprite sheets).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ARTIFACT_DIR = process.argv[2] || 'C:\\Users\\minht\\.gemini\\antigravity\\brain\\168db19b-b92f-4737-8457-86703ea62646';
const SPRITE_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');
const PET_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'pets');

const AI_SHEETS = [
  { prefix: 'bunny_sheet_ai', out: path.join(PET_DIR, 'bunny_sheet.png'), name: 'bunny_sheet' },
  { prefix: 'panda_sheet_v2', out: path.join(PET_DIR, 'panda_sheet.png'), name: 'panda_sheet' },
  { prefix: 'baby_fox_sprite_sheet', out: path.join(PET_DIR, 'fox_sheet.png'), name: 'fox_sheet' },
];

const AI_SPRITES = [
  { prefix: 'cozy_cow_barn_silo', out: path.join(SPRITE_DIR, 'prop_cow_barn.png'), name: 'prop_cow_barn', maxW: 250, maxH: 230 },
  { prefix: 'chicken_coop_isometric', out: path.join(SPRITE_DIR, 'prop_coop.png'), name: 'prop_coop', maxW: 200, maxH: 180 },
  { prefix: 'windmill_tower_no_blades', out: path.join(SPRITE_DIR, 'factory_feed_mill.png'), name: 'factory_feed_mill', maxW: 195, maxH: 225 },
  { prefix: 'cozy_bakery_cottage', out: path.join(SPRITE_DIR, 'factory_bakery.png'), name: 'factory_bakery', maxW: 205, maxH: 195 },
  { prefix: 'dairy_creamery_cottage', out: path.join(SPRITE_DIR, 'factory_dairy.png'), name: 'factory_dairy', maxW: 205, maxH: 195 },
  { prefix: 'berry_jam_workshop_cottage', out: path.join(SPRITE_DIR, 'factory_jam.png'), name: 'factory_jam', maxW: 205, maxH: 195 },
  { prefix: 'roadside_farmers_market_stall', out: path.join(SPRITE_DIR, 'prop_market_stall.png'), name: 'prop_market_stall', maxW: 195, maxH: 170 },
  { prefix: 'cozy_wooden_fishing_dock_pier', out: path.join(SPRITE_DIR, 'prop_fishing_dock.png'), name: 'prop_fishing_dock', maxW: 210, maxH: 145 },
  { prefix: 'sakura_wooden_archway', out: path.join(SPRITE_DIR, 'deco_arch_flower.png'), name: 'deco_arch_flower', maxW: 210, maxH: 195 },
  { prefix: 'pastel_heart_fountain', out: path.join(SPRITE_DIR, 'deco_fountain.png'), name: 'deco_fountain', maxW: 160, maxH: 150 },
  { prefix: 'glamping_aframe_tent', out: path.join(SPRITE_DIR, 'deco_tent.png'), name: 'deco_tent', maxW: 195, maxH: 160 },
];

function findFile(prefix) {
  const files = fs
    .readdirSync(ARTIFACT_DIR)
    .filter((f) => f.toLowerCase().startsWith(prefix.toLowerCase()) && /\.(png|jpe?g|webp)$/i.test(f))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(ARTIFACT_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? path.join(ARTIFACT_DIR, files[0].name) : null;
}

function toDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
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

    window.__cutBg = (canvas, threshold = 236, soft = 26) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const w = canvas.width;
      const h = canvas.height;
      const id = ctx.getImageData(0, 0, w, h);
      const d = id.data;
      const isBg = (i) => {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        return lum >= threshold && sat < 0.14;
      };
      const vis = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0, tail = 0;
      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (vis[p]) return;
        if (!isBg(p * 4)) return;
        vis[p] = 1;
        q[tail++] = p;
      };
      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
      for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
      while (head < tail) {
        const p = q[head++];
        const x = p % w, y = (p - x) / w;
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
      }
      // Remove background pixels
      for (let p = 0; p < w * h; p++) {
        if (vis[p]) d[p * 4 + 3] = 0;
      }
      // Soft feather boundary pixels against near-white JPEG compression halos
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (vis[p]) continue;
          if (vis[p - 1] || vis[p + 1] || vis[p - w] || vis[p + w]) {
            const i = p * 4;
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            if (lum > threshold - soft) {
              d[i + 3] = Math.round(d[i + 3] * Math.max(0, (threshold - lum) / soft));
            }
          }
        }
      }
      ctx.putImageData(id, 0, 0);
    };

    window.__bbox = (canvas) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const w = canvas.width, h = canvas.height;
      const d = ctx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 28) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX) return { x: 0, y: 0, w, h };
      return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    };
  });

  const stats = [];

  // Process 4x2 pet sprite sheets -> 640x320 transparent RGBA bottom-aligned 160x160 cells
  for (const sheet of AI_SHEETS) {
    const file = findFile(sheet.prefix);
    if (!file) { console.warn(`⚠ Missing AI sheet: ${sheet.prefix}`); continue; }
    const uri = toDataUri(file);
    const outUrl = await page.evaluate(async (dataUri) => {
      const img = await window.__load(dataUri);
      const src = document.createElement('canvas');
      src.width = img.naturalWidth;
      src.height = img.naturalHeight;
      src.getContext('2d').drawImage(img, 0, 0);
      window.__cutBg(src, 238, 28);

      const cellW = Math.floor(src.width / 4);
      const cellH = Math.floor(src.height / 2);
      const out = document.createElement('canvas');
      out.width = 640;
      out.height = 320;
      const octx = out.getContext('2d');

      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const cell = document.createElement('canvas');
          cell.width = cellW;
          cell.height = cellH;
          const cctx = cell.getContext('2d', { willReadFrequently: true });
          cctx.drawImage(src, c * cellW, r * cellH, cellW, cellH, 0, 0, cellW, cellH);

          // Remove any tiny neighboring-cell paw/tail sliver touching the left/right edge
          const cd = cctx.getImageData(0, 0, cellW, cellH);
          const cw = cellW, ch = cellH, d = cd.data;
          const seen = new Uint8Array(cw * ch);
          const comps = [];
          for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
              const p = y * cw + x;
              if (seen[p] || d[p * 4 + 3] <= 28) continue;
              const stack = [p];
              seen[p] = 1;
              const pixels = [];
              let sumX = 0;
              while (stack.length) {
                const cur = stack.pop();
                pixels.push(cur);
                const cx = cur % cw, cy = (cur - cx) / cw;
                sumX += cx;
                if (cx > 0 && !seen[cur - 1] && d[(cur - 1) * 4 + 3] > 28) { seen[cur - 1] = 1; stack.push(cur - 1); }
                if (cx < cw - 1 && !seen[cur + 1] && d[(cur + 1) * 4 + 3] > 28) { seen[cur + 1] = 1; stack.push(cur + 1); }
                if (cy > 0 && !seen[cur - cw] && d[(cur - cw) * 4 + 3] > 28) { seen[cur - cw] = 1; stack.push(cur - cw); }
                if (cy < ch - 1 && !seen[cur + cw] && d[(cur + cw) * 4 + 3] > 28) { seen[cur + cw] = 1; stack.push(cur + cw); }
              }
              comps.push({ pixels, size: pixels.length, meanX: sumX / pixels.length });
            }
          }
          // Keep components that are big enough OR reasonably centered (drop tiny edge bleed flecks)
          const maxSize = Math.max(0, ...comps.map((k) => k.size));
          for (const k of comps) {
            const isTinyEdgeBleed = k.size < maxSize * 0.06 && (k.meanX < cw * 0.1 || k.meanX > cw * 0.9);
            if (isTinyEdgeBleed) {
              for (const p of k.pixels) d[p * 4 + 3] = 0;
            }
          }
          cctx.putImageData(cd, 0, 0);

          const bb = window.__bbox(cell);
          const pad = 6;
          const targetW = 148 - pad;
          const targetH = 146 - pad;
          const scale = Math.min(targetW / bb.w, targetH / bb.h);
          const dw = bb.w * scale;
          const dh = bb.h * scale;
          const dx = c * 160 + (160 - dw) / 2;
          // Exact bottom-center alignment at y = 152 matching cat_sheet / dog_sheet!
          const dy = r * 160 + (152 - dh);
          octx.drawImage(cell, bb.x, bb.y, bb.w, bb.h, dx, dy, dw, dh);
        }
      }
      return out.toDataURL('image/png');
    }, uri);
    const buf = Buffer.from(outUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
    fs.writeFileSync(sheet.out, buf);
    stats.push({ name: sheet.name, size: '640x320', kb: `${(buf.length / 1024).toFixed(1)} KB`, out: `game-assets/pets/${sheet.name}.png` });
    console.log(`✓ Processed AI pet sheet: ${sheet.name}.png (${(buf.length / 1024).toFixed(1)} KB)`);
  }

  // Process static AI sprites -> tightly cropped transparent RGBA PNGs
  for (const sp of AI_SPRITES) {
    const file = findFile(sp.prefix);
    if (!file) { console.warn(`⚠ Missing AI sprite: ${sp.prefix}`); continue; }
    const uri = toDataUri(file);
    const res = await page.evaluate(async ({ dataUri, maxW, maxH }) => {
      const img = await window.__load(dataUri);
      const src = document.createElement('canvas');
      src.width = img.naturalWidth;
      src.height = img.naturalHeight;
      src.getContext('2d').drawImage(img, 0, 0);
      window.__cutBg(src, 236, 28);
      const bb = window.__bbox(src);
      const scale = Math.min(maxW / bb.w, maxH / bb.h);
      const dw = Math.max(1, Math.round(bb.w * scale));
      const dh = Math.max(1, Math.round(bb.h * scale));
      const out = document.createElement('canvas');
      out.width = dw;
      out.height = dh;
      out.getContext('2d').drawImage(src, bb.x, bb.y, bb.w, bb.h, 0, 0, dw, dh);
      return { url: out.toDataURL('image/png'), w: dw, h: dh };
    }, { dataUri: uri, maxW: sp.maxW, maxH: sp.maxH });
    const buf = Buffer.from(res.url.replace(/^data:image\/png;base64,/, ''), 'base64');
    fs.writeFileSync(sp.out, buf);
    stats.push({ name: sp.name, size: `${res.w}x${res.h}`, kb: `${(buf.length / 1024).toFixed(1)} KB`, out: `game-assets/sprites/${sp.name}.png` });
    console.log(`✓ Processed AI sprite: ${sp.name}.png (${res.w}x${res.h}, ${(buf.length / 1024).toFixed(1)} KB)`);
  }

  // Merge asset-stats.json
  const statsPath = path.resolve(process.cwd(), 'public', 'game-assets', 'asset-stats.json');
  let existing = [];
  try { existing = JSON.parse(fs.readFileSync(statsPath, 'utf8')); } catch {}
  const byName = new Map(existing.map((e) => [e.name, e]));
  for (const s of stats) byName.set(s.name, s);
  fs.writeFileSync(statsPath, JSON.stringify([...byName.values()], null, 2));

  await browser.close();
  console.log(`🎉 Done processing ${stats.length} hand-painted AI v0.3.0 assets!`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
