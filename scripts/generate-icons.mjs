/**
 * Pure-Node PNG icon generator for Together Garden PWA icons.
 * Generates valid RGBA PNG files with zlib deflation (zero native dependencies).
 * Outputs:
 *   - public/icons/icon-192.png
 *   - public/icons/icon-512.png
 *   - public/icons/icon-maskable-512.png
 *   - public/icons/apple-touch-icon.png (180x180)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function blend(dst, r, g, b, a) {
  const sa = Math.max(0, Math.min(1, a));
  const da = 1 - sa;
  dst[0] = Math.round(r * sa + dst[0] * da);
  dst[1] = Math.round(g * sa + dst[1] * da);
  dst[2] = Math.round(b * sa + dst[2] * da);
  dst[3] = 255;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function renderIcon(size, maskable = false) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const px = [0, 0, 0, 255];

  const padScale = maskable ? 0.72 : 0.92;
  const radius = maskable ? 0 : size * 0.24;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter type None

    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const ny = y / (size - 1);

      // Soft pastel diagonal gradient background: pink -> cream -> mint
      const t = (nx * 0.55 + ny * 0.45);
      let r, g, b;
      if (t < 0.55) {
        const k = t / 0.55;
        r = 255 + (255 - 255) * k;
        g = 213 + (235 - 213) * k;
        b = 223 + (214 - 223) * k;
      } else {
        const k = (t - 0.55) / 0.45;
        r = 255 + (214 - 255) * k;
        g = 235 + (240 - 235) * k;
        b = 214 + (221 - 214) * k;
      }

      px[0] = Math.round(r);
      px[1] = Math.round(g);
      px[2] = Math.round(b);
      px[3] = 255;

      // Normalized coordinate centered at (0.5, 0.5) inside safe zone
      const cx = (nx - 0.5) / padScale;
      const cy = (ny - 0.5) / padScale;

      // Soft white halo behind emblem
      const haloD = Math.hypot(cx, cy + 0.02);
      if (haloD < 0.42) {
        const a = (1 - smoothstep(0.28, 0.42, haloD)) * 0.45;
        blend(px, 255, 255, 255, a);
      }

      // Ground mound ellipse
      const mx = cx / 0.34;
      const my = (cy - 0.25) / 0.11;
      const mD = Math.hypot(mx, my);
      if (mD < 1.04) {
        const a = 1 - smoothstep(0.95, 1.04, mD);
        blend(px, 134, 198, 146, a);
      }
      const m2x = cx / 0.27;
      const m2y = (cy - 0.23) / 0.075;
      const m2D = Math.hypot(m2x, m2y);
      if (m2D < 1.05) {
        const a = 1 - smoothstep(0.94, 1.05, m2D);
        blend(px, 174, 222, 180, a);
      }

      // Stem
      if (cy > -0.1 && cy < 0.24) {
        const stemX = Math.abs(cx);
        const w = 0.024;
        if (stemX < w + 0.01) {
          const a = 1 - smoothstep(w - 0.004, w + 0.008, stemX);
          blend(px, 78, 154, 102, a);
        }
      }

      // Left leaf (rotated ellipse)
      {
        const lx = cx + 0.11;
        const ly = cy - 0.01;
        const rx = lx * Math.cos(-0.55) - ly * Math.sin(-0.55);
        const ry = lx * Math.sin(-0.55) + ly * Math.cos(-0.55);
        const ld = Math.hypot(rx / 0.13, ry / 0.07);
        if (ld < 1.05) {
          const a = 1 - smoothstep(0.92, 1.05, ld);
          blend(px, 112, 185, 126, a);
        }
      }

      // Right leaf (rotated ellipse)
      {
        const rx0 = cx - 0.11;
        const ry0 = cy + 0.02;
        const rx = rx0 * Math.cos(0.55) - ry0 * Math.sin(0.55);
        const ry = rx0 * Math.sin(0.55) + ry0 * Math.cos(0.55);
        const rd = Math.hypot(rx / 0.13, ry / 0.07);
        if (rd < 1.05) {
          const a = 1 - smoothstep(0.92, 1.05, rd);
          blend(px, 93, 169, 112, a);
        }
      }

      // Heart blossom (implicit heart curve)
      {
        const hx = cx / 0.17;
        const hy = -(cy + 0.17) / 0.17;
        const v = hx * hx + hy * hy - 1;
        const heart = v * v * v - hx * hx * hy * hy * hy;
        if (heart < 0.15) {
          const a = 1 - smoothstep(-0.08, 0.12, heart);
          const shade = Math.max(0, Math.min(1, (hy + 1) * 0.5));
          blend(
            px,
            238 + 17 * shade,
            107 + 36 * shade,
            138 + 30 * shade,
            a
          );
        }
        // Highlight dot on heart
        const hd = Math.hypot((cx + 0.055) / 0.032, (cy + 0.21) / 0.025);
        if (hd < 1.0) {
          blend(px, 255, 224, 232, (1 - hd) * 0.72);
        }
      }

      // Rounded corners for non-maskable icons
      if (radius > 0) {
        const dx = Math.max(0, Math.abs(x - (size - 1) / 2) - (size / 2 - radius));
        const dy = Math.max(0, Math.abs(y - (size - 1) / 2) - (size / 2 - radius));
        const cd = Math.hypot(dx, dy);
        if (cd > radius) {
          px[3] = 0;
        } else if (cd > radius - 1.2) {
          px[3] = Math.round(255 * (1 - (cd - (radius - 1.2)) / 1.2));
        }
      }

      const off = rowStart + 1 + x * 4;
      raw[off] = px[0];
      raw[off + 1] = px[1];
      raw[off + 2] = px[2];
      raw[off + 3] = px[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: true },
];

for (const t of targets) {
  const buf = renderIcon(t.size, t.maskable);
  const filePath = path.join(outDir, t.name);
  fs.writeFileSync(filePath, buf);
  console.log(`Generated ${t.name} (${t.size}x${t.size}, ${buf.length} bytes)`);
}
