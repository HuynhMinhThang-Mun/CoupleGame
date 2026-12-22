/**
 * Generates crisp hand-shaded RGBA PNG sprites for CoupleGame v0.4.0
 * (Order Board, Delivery Truck, Corn, Soybean, Sugarcane, Radish, Tomato, Tulip, Pumpkin)
 * matching the exact warm brown ink outline (#624030) and cozy pastel palette.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function run() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body></body></html>');

  const assets = await page.evaluate(() => {
    const INK = '#624030';
    const results = [];

    function make(name, w, h, drawFn) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawFn(ctx, w, h);
      results.push({ name, w, h, dataUrl: c.toDataURL('image/png') });
    }

    function rr(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function heart(ctx, cx, cy, s, fill) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.45);
      ctx.bezierCurveTo(cx - s * 1.15, cy - s * 0.25, cx - s * 0.65, cy - s * 1.05, cx, cy - s * 0.42);
      ctx.bezierCurveTo(cx + s * 0.65, cy - s * 1.05, cx + s * 1.15, cy - s * 0.25, cx, cy + s * 0.45);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    // 1. Order Board (wooden frame + pinned pastel order tickets + cute awning)
    make('prop_order_board', 124, 132, (ctx) => {
      // Posts
      ctx.fillStyle = '#9c6844';
      rr(ctx, 20, 48, 12, 76, 4); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      rr(ctx, 92, 48, 12, 76, 4); ctx.fill(); ctx.stroke();
      // Main wooden board
      const bg = ctx.createLinearGradient(12, 22, 112, 88);
      bg.addColorStop(0, '#c88f5e'); bg.addColorStop(1, '#a97044');
      ctx.fillStyle = bg;
      rr(ctx, 10, 24, 104, 70, 10); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      // Cork inner panel
      ctx.fillStyle = '#e8c499';
      rr(ctx, 18, 32, 88, 54, 6); ctx.fill(); ctx.strokeStyle = '#8b5c3b'; ctx.lineWidth = 2; ctx.stroke();
      // Awning roof
      ctx.fillStyle = '#e86f8c';
      rr(ctx, 6, 12, 112, 18, 8); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#fff5f7';
      for (const sx of [22, 54, 86]) {
        ctx.fillRect(sx, 14, 14, 14);
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      rr(ctx, 6, 12, 112, 18, 8); ctx.stroke();
      // Pinned paper orders
      const notes = [
        [24, 38, '#fffdf5', -0.06, '#e55e82'],
        [52, 41, '#fff6e8', 0.05, '#f0a641'],
        [76, 37, '#f2fbf5', -0.04, '#5ca674'],
      ];
      for (const [nx, ny, fill, rot, pin] of notes) {
        ctx.save();
        ctx.translate(nx + 12, ny + 15);
        ctx.rotate(rot);
        ctx.fillStyle = fill;
        rr(ctx, -12, -15, 24, 30, 3); ctx.fill();
        ctx.strokeStyle = '#b99b7c'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#d3b89b';
        ctx.fillRect(-7, -3, 14, 2.5);
        ctx.fillRect(-7, 2, 11, 2.5);
        ctx.fillRect(-7, 7, 13, 2.5);
        ctx.fillStyle = pin;
        ctx.beginPath(); ctx.arc(0, -10, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });

    // 2. Cute Cozy Delivery Truck (side view facing right!)
    make('prop_delivery_truck', 180, 116, (ctx) => {
      // Wooden cargo bed (back left)
      const bed = ctx.createLinearGradient(14, 30, 102, 78);
      bed.addColorStop(0, '#deb07e'); bed.addColorStop(1, '#ba8352');
      ctx.fillStyle = bed;
      rr(ctx, 14, 30, 86, 48, 8); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      // Bed plank lines
      ctx.strokeStyle = '#926139'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(18, 46); ctx.lineTo(96, 46); ctx.moveTo(18, 62); ctx.lineTo(96, 62); ctx.stroke();
      // Farm crate inside bed
      ctx.fillStyle = '#f2c14e';
      rr(ctx, 24, 14, 32, 22, 5); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = '#e56f8c';
      rr(ctx, 56, 18, 28, 18, 5); ctx.fill(); ctx.stroke();
      // Cab body (mint pastel + cream roof)
      const cab = ctx.createLinearGradient(96, 26, 166, 82);
      cab.addColorStop(0, '#8ad3b1'); cab.addColorStop(1, '#5fb08b');
      ctx.fillStyle = cab;
      ctx.beginPath();
      ctx.moveTo(96, 78);
      ctx.lineTo(96, 30);
      ctx.quadraticCurveTo(96, 20, 108, 20);
      ctx.lineTo(132, 20);
      ctx.quadraticCurveTo(142, 20, 146, 32);
      ctx.lineTo(152, 48);
      ctx.lineTo(164, 52);
      ctx.quadraticCurveTo(170, 54, 170, 64);
      ctx.lineTo(170, 78);
      ctx.closePath();
      ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      // Cream stripe
      ctx.fillStyle = '#fff5e6';
      ctx.fillRect(98, 58, 70, 8);
      // Windshield
      ctx.fillStyle = '#c5eefc';
      ctx.beginPath();
      ctx.moveTo(108, 28); ctx.lineTo(132, 28); ctx.lineTo(142, 48); ctx.lineTo(108, 48); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.moveTo(114, 31); ctx.lineTo(123, 31); ctx.lineTo(117, 45); ctx.lineTo(111, 45); ctx.closePath(); ctx.fill();
      // Headlight & cute heart decal
      ctx.fillStyle = '#ffe582';
      rr(ctx, 162, 60, 10, 11, 4); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      heart(ctx, 122, 67, 6.5, '#f26f94');
      // Bumper
      ctx.fillStyle = '#e5dcd2';
      rr(ctx, 10, 74, 162, 12, 6); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      // Wheels
      for (const wx of [48, 134]) {
        ctx.fillStyle = '#473634';
        ctx.beginPath(); ctx.arc(wx, 86, 17, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#fff2e2';
        ctx.beginPath(); ctx.arc(wx, 86, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#9c785c'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#d8b498';
        ctx.beginPath(); ctx.arc(wx, 86, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 3. Corn (tall lush stalks + bright golden corn cobs)
    make('crop_corn', 76, 84, (ctx) => {
      ctx.strokeStyle = '#5f9a44'; ctx.lineWidth = 5;
      for (const sx of [26, 38, 50]) {
        ctx.beginPath(); ctx.moveTo(sx, 76); ctx.quadraticCurveTo(sx + (sx === 38 ? 0 : sx < 38 ? -4 : 4), 40, sx, 16); ctx.stroke();
      }
      // Leaves
      ctx.fillStyle = '#79be54'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      for (const [lx, ly, dx, dy] of [[24, 52, -16, -12], [52, 48, 16, -12], [36, 36, -15, -16], [40, 34, 15, -16]]) {
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.quadraticCurveTo(lx + dx, ly + dy, lx + dx * 1.15, ly + 4); ctx.quadraticCurveTo(lx + dx * 0.4, ly + 4, lx, ly); ctx.fill(); ctx.stroke();
      }
      // Corn cobs
      for (const [cx, cy, ang] of [[29, 44, -0.35], [47, 42, 0.35], [38, 30, 0]]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        ctx.fillStyle = '#f8cb3e';
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.fillStyle = '#ffe985';
        ctx.beginPath(); ctx.ellipse(-2, -3, 2.5, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });

    // 4. Soybean (bushy green plant + plump green pods)
    make('crop_soybean', 76, 70, (ctx) => {
      ctx.fillStyle = '#6db350'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      for (const [bx, by, r] of [[24, 42, 16], [52, 42, 16], [38, 28, 18], [38, 46, 17]]) {
        ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#97d46c';
      for (const [bx, by, r] of [[30, 30, 8], [46, 32, 7], [38, 22, 7]]) {
        ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      }
      // Plump bean pods
      for (const [px, py, rot] of [[24, 46, -0.4], [50, 44, 0.5], [37, 48, 0.1]]) {
        ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
        ctx.fillStyle = '#c8e878'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9dc84a';
        ctx.beginPath(); ctx.arc(-4.5, 0, 2.5, 0, Math.PI * 2); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.arc(4.5, 0, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });

    // 5. Sugarcane (tall jointed green/gold stalks)
    make('crop_sugarcane', 76, 86, (ctx) => {
      const stalks = [[24, 78, 20, 18], [38, 78, 38, 10], [52, 78, 56, 16]];
      for (const [x1, y1, x2, y2] of stalks) {
        ctx.strokeStyle = INK; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = '#95c965'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        // Joints
        ctx.strokeStyle = '#62903b'; ctx.lineWidth = 2;
        for (const t of [0.25, 0.5, 0.75]) {
          const jx = x1 + (x2 - x1) * t;
          const jy = y1 + (y2 - y1) * t;
          ctx.beginPath(); ctx.moveTo(jx - 4, jy); ctx.lineTo(jx + 4, jy); ctx.stroke();
        }
      }
      // Top feathery leaves
      ctx.fillStyle = '#5eb054'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      for (const [lx, ly, dx] of [[22, 22, -16], [38, 14, -18], [38, 14, 18], [54, 20, 16]]) {
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.quadraticCurveTo(lx + dx * 0.6, ly - 14, lx + dx, ly - 4); ctx.quadraticCurveTo(lx + dx * 0.4, ly - 2, lx, ly); ctx.fill(); ctx.stroke();
      }
    });

    // 6. Radish
    make('crop_radish', 72, 70, (ctx) => {
      ctx.fillStyle = '#68b85b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      for (const [dx, rot] of [[-12, -0.5], [0, 0], [12, 0.5]]) {
        ctx.save(); ctx.translate(36 + dx, 28); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0, -10, 8, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#fffaf5'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.ellipse(36, 46, 17, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f28cab';
      ctx.beginPath(); ctx.ellipse(36, 37, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
    });

    // 7. Tomato
    make('crop_tomato', 74, 72, (ctx) => {
      ctx.fillStyle = '#5da84e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      for (const [bx, by, r] of [[24, 40, 15], [50, 40, 15], [37, 28, 18]]) {
        ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      for (const [tx, ty, r] of [[25, 44, 10], [49, 44, 10], [37, 36, 11]]) {
        ctx.fillStyle = '#ee5858'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.ellipse(tx - 3, ty - 4, 3.2, 2, -0.4, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 8. Tulip
    make('crop_tulip', 72, 74, (ctx) => {
      ctx.strokeStyle = '#559c48'; ctx.lineWidth = 4;
      for (const [bx, tx, ty] of [[26, 22, 30], [36, 36, 20], [46, 50, 32]]) {
        ctx.beginPath(); ctx.moveTo(bx, 66); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = '#f282ae'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx - 9, ty);
        ctx.quadraticCurveTo(tx - 10, ty - 16, tx - 3, ty - 10);
        ctx.lineTo(tx, ty - 16);
        ctx.lineTo(tx + 3, ty - 10);
        ctx.quadraticCurveTo(tx + 10, ty - 16, tx + 9, ty);
        ctx.quadraticCurveTo(tx, ty + 8, tx - 9, ty);
        ctx.fill(); ctx.stroke();
      }
    });

    // 9. Pumpkin
    make('crop_pumpkin', 76, 68, (ctx) => {
      ctx.strokeStyle = '#6c8f3d'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(38, 22); ctx.quadraticCurveTo(44, 10, 50, 14); ctx.stroke();
      ctx.fillStyle = '#f0863a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      for (const [px, rx] of [[24, 13], [52, 13], [38, 16]]) {
        ctx.beginPath(); ctx.ellipse(px, 42, rx, 19, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,220,165,0.45)';
      ctx.beginPath(); ctx.ellipse(34, 34, 5, 11, -0.2, 0, Math.PI * 2); ctx.fill();
    });

    return results;
  });

  for (const a of assets) {
    const b64 = a.dataUrl.replace(/^data:image\/png;base64,/, '');
    const outPath = path.join(OUT_DIR, `${a.name}.png`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    console.log(`✓ Generated ${a.name}.png (${a.w}x${a.h})`);
  }

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
