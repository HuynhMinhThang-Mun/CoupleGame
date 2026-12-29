/**
 * Together Garden Phase 2 — Asset Pipeline & Integrity Audit
 * Scans public/game-assets/ for:
 *  - Dimensions, file sizes, total footprint
 *  - Exact duplicate files (SHA-256)
 *  - Naming convention compliance
 *  - Referenced vs unreferenced textures across src/game/scenes/PreloadScene.ts
 *  - PNG alpha channel presence, transparent margin waste & white-halo edge check
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const ASSET_DIR = path.join(ROOT, 'public', 'game-assets');
const PRELOAD_PATH = path.join(ROOT, 'src', 'game', 'scenes', 'PreloadScene.ts');
const PET_REGISTRY_PATH = path.join(ROOT, 'src', 'game', 'pets', 'petAssetRegistry.ts');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function readPngHeader(buf) {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length < 26 || buf[0] !== 0x89 || buf[1] !== 0x50) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25]; // 6 = RGBA, 4 = Gray+Alpha, 2 = RGB, 3 = Indexed
  const hasAlpha = colorType === 6 || colorType === 4;
  return { width, height, bitDepth, colorType, hasAlpha };
}

function analyzePngPixels(buf, hdr) {
  if (!hdr || hdr.colorType !== 6 || hdr.bitDepth !== 8) {
    return { skipped: true };
  }
  const idatChunks = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idatChunks.push(buf.subarray(off + 8, off + 8 + len));
    if (type === 'IEND') break;
    off += 12 + len;
  }
  if (idatChunks.length === 0) return { skipped: true };
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idatChunks));
  } catch {
    return { skipped: true };
  }
  const { width, height } = hdr;
  const stride = width * 4;
  const recon = Buffer.alloc(height * stride);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[src++];
      const a = x >= 4 ? recon[rowStart + x - 4] : 0;
      const b = y > 0 ? recon[rowStart - stride + x] : 0;
      const c = x >= 4 && y > 0 ? recon[rowStart - stride + x - 4] : 0;
      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 0xff;
      recon[rowStart + x] = out;
    }
  }

  let minX = width, minY = height, maxX = -1, maxY = -1;
  let opaqueCount = 0;
  let whiteHaloCount = 0;
  let borderOpaque = 0;
  let warmBrownInk = 0;
  let pureBlackInk = 0;

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    for (let x = 0; x < width; x++) {
      const i = rowStart + x * 4;
      const r = recon[i], g = recon[i + 1], b = recon[i + 2], a = recon[i + 3];
      if (a > 16) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) borderOpaque++;
        // Check semi-transparent white fringe (anti-aliasing over white bg)
        if (a < 220 && r > 235 && g > 235 && b > 235) whiteHaloCount++;
        // Ink hue telemetry (dark pixels)
        if (a > 200 && r < 120 && g < 95 && b < 75) {
          if (r > g + 8 && g >= b - 4 && r >= 55) warmBrownInk++;
          else if (r < 28 && g < 28 && b < 28) pureBlackInk++;
        }
      }
    }
  }

  const total = width * height;
  const trimmedW = maxX >= minX ? maxX - minX + 1 : 0;
  const trimmedH = maxY >= minY ? maxY - minY + 1 : 0;
  const padTop = minY;
  const padBottom = maxY >= 0 ? height - 1 - maxY : height;
  const padLeft = minX;
  const padRight = maxX >= 0 ? width - 1 - maxX : width;
  const emptyRatio = 1 - (trimmedW * trimmedH) / total;

  return {
    skipped: false,
    opaqueRatio: +(opaqueCount / total).toFixed(3),
    bbox: { minX, minY, maxX, maxY, w: trimmedW, h: trimmedH },
    padding: { top: padTop, right: padRight, bottom: padBottom, left: padLeft },
    emptyRatio: +emptyRatio.toFixed(3),
    whiteHaloRatio: opaqueCount ? +(whiteHaloCount / opaqueCount).toFixed(4) : 0,
    borderOpaque,
    warmBrownInk,
    pureBlackInk,
  };
}

const files = walk(ASSET_DIR).sort();
const preloadSrc =
  fs.readFileSync(PRELOAD_PATH, 'utf8') +
  '\n' +
  (fs.existsSync(PET_REGISTRY_PATH) ? fs.readFileSync(PET_REGISTRY_PATH, 'utf8') : '');
const hashMap = new Map();
const results = [];
let totalBytes = 0;

const VALID_NAME_RE = /^(animal|crop|deco|factory|fish|furn|fx|nature|plot|prop|tree)_[a-z0-9_]+\.png$|^(cat|dog|bunny|fox|panda)_sheet\.png$/;

for (const file of files) {
  const rel = path.relative(ASSET_DIR, file).replace(/\\/g, '/');
  if (!rel.endsWith('.png')) continue;
  const buf = fs.readFileSync(file);
  totalBytes += buf.length;
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
  if (!hashMap.has(hash)) hashMap.set(hash, []);
  hashMap.get(hash).push(rel);

  const base = path.basename(rel);
  const hdr = readPngHeader(buf);
  const px = analyzePngPixels(buf, hdr);
  const referenced = preloadSrc.includes(`./game-assets/${rel}`) || preloadSrc.includes(`'${rel}'`);
  const namingOk = VALID_NAME_RE.test(base);

  results.push({
    file: rel,
    bytes: buf.length,
    kb: +(buf.length / 1024).toFixed(1),
    w: hdr?.width ?? 0,
    h: hdr?.height ?? 0,
    colorType: hdr?.colorType ?? -1,
    hasAlpha: hdr?.hasAlpha ?? false,
    referenced,
    namingOk,
    ...px,
  });
}

const duplicates = [...hashMap.entries()].filter(([, arr]) => arr.length > 1);
const unreferenced = results.filter((r) => !r.referenced);
const badNames = results.filter((r) => !r.namingOk);
const noAlpha = results.filter((r) => !r.hasAlpha);
const highHalo = results.filter((r) => !r.skipped && r.whiteHaloRatio > 0.015);
const excessPad = results.filter((r) => !r.skipped && r.emptyRatio > 0.45);
const borderTouch = results.filter((r) => !r.skipped && r.borderOpaque > 20 && !r.file.includes('sheet.png'));
const largest = [...results].sort((a, b) => b.bytes - a.bytes).slice(0, 12);
const totalWarmInk = results.reduce((s, r) => s + (r.warmBrownInk || 0), 0);
const totalBlackInk = results.reduce((s, r) => s + (r.pureBlackInk || 0), 0);

const summary = {
  totalPngs: results.length,
  totalBytes,
  totalMB: +(totalBytes / 1024 / 1024).toFixed(2),
  duplicates,
  unreferenced: unreferenced.map((r) => r.file),
  badNames: badNames.map((r) => r.file),
  noAlpha: noAlpha.map((r) => r.file),
  highWhiteHalo: highHalo.map((r) => ({ file: r.file, ratio: r.whiteHaloRatio, kb: r.kb })),
  excessTransparentPadding: excessPad.map((r) => ({ file: r.file, emptyRatio: r.emptyRatio, padding: r.padding, w: r.w, h: r.h })),
  borderTouch: borderTouch.map((r) => ({ file: r.file, borderOpaque: r.borderOpaque })),
  inkProfile: { warmBrownInk: totalWarmInk, pureBlackInk: totalBlackInk },
  largest: largest.map((r) => ({ file: r.file, dim: `${r.w}x${r.h}`, kb: r.kb })),
};

console.log(JSON.stringify(summary, null, 2));
