/**
 * Cozy Hand-Shaded Prop, Furniture, Crop & VFX PNG Generator.
 * Matches the exact warm brown outline (#624030) and pastel hand-painted palette
 * of the AI-generated house, trees, barn, cat, and shiba sprites.
 * Emits transparent RGBA PNGs into public/game-assets/sprites/ and updates asset-stats.json.
 * (Used for props/furniture because image-generator hit HTTP 429 quota.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body></body></html>`);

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

    function heart(ctx, cx, cy, s, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.45);
      ctx.bezierCurveTo(cx - s * 1.15, cy - s * 0.25, cx - s * 0.65, cy - s * 1.1, cx, cy - s * 0.42);
      ctx.bezierCurveTo(cx + s * 0.65, cy - s * 1.1, cx + s * 1.15, cy - s * 0.25, cx, cy + s * 0.45);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.5; ctx.stroke(); }
    }

    // 1. Food Bowl (pastel pink ceramic + golden kibble)
    make('prop_food_bowl', 92, 68, (ctx) => {
      const g = ctx.createLinearGradient(16, 28, 76, 56);
      g.addColorStop(0, '#f9c8d5'); g.addColorStop(1, '#e890a9');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(14, 32); ctx.quadraticCurveTo(16, 58, 46, 58); ctx.quadraticCurveTo(76, 58, 78, 32);
      ctx.closePath();
      ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#fde6ec';
      ctx.beginPath(); ctx.ellipse(46, 30, 32, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Kibble mound
      ctx.fillStyle = '#c48647';
      ctx.beginPath(); ctx.ellipse(46, 29, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
      for (const [kx, ky, c] of [[36, 26, '#dba05f'], [46, 23, '#b57338'], [56, 27, '#e2ab68'], [41, 31, '#a86730'], [51, 31, '#dca362'], [31, 30, '#c98847'], [60, 30, '#b9783c']]) {
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(kx, ky, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#734824'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      heart(ctx, 46, 48, 6, '#fff5f7');
    });

    // 2. Water Bowl (pastel sky-blue ceramic + shimmering water)
    make('prop_water_bowl', 88, 64, (ctx) => {
      const g = ctx.createLinearGradient(14, 26, 74, 54);
      g.addColorStop(0, '#c2e8f8'); g.addColorStop(1, '#6eb7dc');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(14, 30); ctx.quadraticCurveTo(16, 54, 44, 54); ctx.quadraticCurveTo(72, 54, 74, 30);
      ctx.closePath();
      ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#e5f6fc';
      ctx.beginPath(); ctx.ellipse(44, 28, 30, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const wg = ctx.createRadialGradient(38, 26, 2, 44, 29, 24);
      wg.addColorStop(0, '#a8e8ff'); wg.addColorStop(1, '#4ea6d1');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.ellipse(44, 29, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(36, 26, 7, 2.5, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(52, 31, 4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
    });

    // 3. Fluffy Pet Bed
    make('prop_pet_bed', 128, 86, (ctx) => {
      const rim = ctx.createRadialGradient(54, 34, 8, 64, 46, 60);
      rim.addColorStop(0, '#fff3e2'); rim.addColorStop(1, '#ecc0a1');
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.ellipse(64, 46, 56, 33, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
      // Inner cushion
      const inner = ctx.createRadialGradient(60, 42, 4, 64, 46, 40);
      inner.addColorStop(0, '#ffeef3'); inner.addColorStop(1, '#f3b7c8');
      ctx.fillStyle = inner;
      ctx.beginPath(); ctx.ellipse(64, 47, 38, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b97b8e'; ctx.lineWidth = 2; ctx.stroke();
      // Tiny quilted seams
      ctx.strokeStyle = 'rgba(130, 82, 62, 0.25)'; ctx.lineWidth = 2;
      for (const a of [0.3, 0.9, 1.6, 2.3, 3.0, 3.8, 4.6, 5.4]) {
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 38, 46 + Math.sin(a) * 21);
        ctx.lineTo(64 + Math.cos(a) * 53, 46 + Math.sin(a) * 30);
        ctx.stroke();
      }
      heart(ctx, 64, 47, 9, '#ffffff', '#e88da8');
    });

    // 4. Striped Play Ball
    make('prop_ball', 68, 68, (ctx) => {
      const g = ctx.createRadialGradient(26, 24, 4, 34, 34, 28);
      g.addColorStop(0, '#fff2e8'); g.addColorStop(0.55, '#f47b8f'); g.addColorStop(1, '#c94f6c');
      ctx.save();
      ctx.beginPath(); ctx.arc(34, 34, 25, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = g; ctx.fillRect(0, 0, 68, 68);
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath(); ctx.ellipse(34, 34, 28, 10, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fcba4';
      ctx.beginPath(); ctx.ellipse(46, 22, 16, 12, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(34, 34, 25, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.ellipse(24, 22, 7, 4, -0.6, 0, Math.PI * 2); ctx.fill();
    });

    // 5. Cat Scratching Post
    make('prop_scratch_post', 92, 128, (ctx) => {
      // Base platform
      ctx.fillStyle = '#e8c49a';
      rr(ctx, 14, 92, 64, 26, 10); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f6dfbe';
      rr(ctx, 14, 86, 64, 18, 9); ctx.fill(); ctx.stroke();
      // Sisal post
      const pg = ctx.createLinearGradient(34, 22, 58, 22);
      pg.addColorStop(0, '#c99b63'); pg.addColorStop(0.5, '#e8c38d'); pg.addColorStop(1, '#b68750');
      ctx.fillStyle = pg;
      rr(ctx, 35, 22, 22, 72, 6); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#996d3f'; ctx.lineWidth = 2;
      for (let y = 30; y < 88; y += 7) {
        ctx.beginPath(); ctx.moveTo(36, y); ctx.lineTo(56, y - 3); ctx.stroke();
      }
      // Top perch
      ctx.fillStyle = '#f8cdd9';
      ctx.beginPath(); ctx.ellipse(46, 22, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      // Dangling string & pom-pom
      ctx.beginPath(); ctx.moveTo(64, 25); ctx.quadraticCurveTo(72, 42, 68, 56); ctx.stroke();
      ctx.fillStyle = '#fff5e2';
      ctx.beginPath(); ctx.arc(68, 58, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    // 6. Outdoor Wooden Picnic Table with teapot
    make('prop_picnic', 164, 128, (ctx) => {
      // Two stools
      for (const sx of [26, 138]) {
        ctx.fillStyle = '#b98254';
        ctx.fillRect(sx - 10, 74, 6, 22); ctx.fillRect(sx + 4, 74, 6, 22);
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.strokeRect(sx - 10, 74, 6, 22); ctx.strokeRect(sx + 4, 74, 6, 22);
        ctx.fillStyle = '#dfb080';
        ctx.beginPath(); ctx.ellipse(sx, 72, 18, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Table legs
      ctx.fillStyle = '#a36e45';
      ctx.fillRect(58, 66, 10, 38); ctx.fillRect(96, 66, 10, 38);
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.strokeRect(58, 66, 10, 38); ctx.strokeRect(96, 66, 10, 38);
      // Table top
      ctx.fillStyle = '#d49d6b';
      ctx.beginPath(); ctx.ellipse(82, 60, 50, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ecc89e';
      ctx.beginPath(); ctx.ellipse(82, 54, 49, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Cute lace doily & teapot
      ctx.fillStyle = 'rgba(255,245,248,0.9)';
      ctx.beginPath(); ctx.ellipse(82, 53, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f49eb5';
      ctx.beginPath(); ctx.arc(82, 46, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd6e2';
      ctx.beginPath(); ctx.arc(82, 37, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Tiny cups
      for (const cx of [66, 98]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(cx, 54, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    });

    // 7. Cream Cloud Sofa (Interior)
    make('furn_sofa', 176, 112, (ctx) => {
      // Backrest
      const bg = ctx.createLinearGradient(0, 14, 0, 62);
      bg.addColorStop(0, '#fff9f0'); bg.addColorStop(1, '#e8d8c4');
      ctx.fillStyle = bg;
      rr(ctx, 20, 14, 136, 52, 22); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
      // Legs
      ctx.fillStyle = '#9b6a42';
      for (const lx of [28, 136]) { rr(ctx, lx, 86, 12, 16, 4); ctx.fill(); ctx.stroke(); }
      // Seat cushions
      ctx.fillStyle = '#fdf4e7';
      rr(ctx, 18, 52, 140, 38, 14); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(88, 54); ctx.lineTo(88, 88); ctx.strokeStyle = 'rgba(130,90,65,0.4)'; ctx.stroke();
      // Armrests
      ctx.fillStyle = '#f2e4d3'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rr(ctx, 8, 36, 26, 52, 13); ctx.fill(); ctx.stroke();
      rr(ctx, 142, 36, 26, 52, 13); ctx.fill(); ctx.stroke();
      // Throw pillows
      for (const [px, rot, c] of [[44, -0.18, '#f7b9ca'], [132, 0.16, '#cde8d8']]) {
        ctx.save(); ctx.translate(px, 46); ctx.rotate(rot);
        ctx.fillStyle = c; rr(ctx, -16, -14, 32, 28, 8); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    });

    // 8. Cozy Wooden Double Bed
    make('furn_bed', 168, 168, (ctx) => {
      // Headboard
      ctx.fillStyle = '#c48d5f';
      rr(ctx, 18, 14, 132, 42, 14); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.fillStyle = '#dfa97b';
      rr(ctx, 28, 22, 112, 24, 8); ctx.fill();
      // Bed frame & mattress
      ctx.fillStyle = '#b47c50';
      rr(ctx, 16, 48, 136, 108, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff9f2';
      rr(ctx, 24, 52, 120, 92, 10); ctx.fill(); ctx.stroke();
      // Pillows
      for (const px of [32, 90]) {
        ctx.fillStyle = '#fffdf9';
        rr(ctx, px, 56, 46, 28, 10); ctx.fill(); ctx.stroke();
        heart(ctx, px + 23, 70, 5, '#f4b5c6');
      }
      // Puffy pastel rose quilt
      const qg = ctx.createLinearGradient(0, 82, 0, 148);
      qg.addColorStop(0, '#f9cad6'); qg.addColorStop(1, '#e898ae');
      ctx.fillStyle = qg;
      rr(ctx, 22, 82, 124, 66, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffeef2';
      rr(ctx, 22, 78, 124, 16, 8); ctx.fill(); ctx.stroke();
      // Footboard
      ctx.fillStyle = '#c48d5f';
      rr(ctx, 18, 142, 132, 16, 7); ctx.fill(); ctx.stroke();
    });

    // 9. Small Oak Coffee Table with vase
    make('furn_table', 120, 86, (ctx) => {
      ctx.fillStyle = '#9c683e';
      ctx.fillRect(20, 52, 10, 24); ctx.fillRect(90, 52, 10, 24);
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.strokeRect(20, 52, 10, 24); ctx.strokeRect(90, 52, 10, 24);
      ctx.fillStyle = '#d39d6a';
      rr(ctx, 10, 32, 100, 30, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ecc9a0';
      rr(ctx, 10, 24, 100, 26, 12); ctx.fill(); ctx.stroke();
      // Book
      ctx.fillStyle = '#a7cde4';
      rr(ctx, 26, 30, 28, 14, 3); ctx.fill(); ctx.stroke();
      // Little flower vase
      ctx.fillStyle = '#f8e6ea';
      ctx.beginPath(); ctx.ellipse(76, 36, 9, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f282a2';
      ctx.beginPath(); ctx.arc(72, 22, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f9cf5d';
      ctx.beginPath(); ctx.arc(80, 23, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#73b56c';
      ctx.beginPath(); ctx.arc(76, 26, 4, 0, Math.PI * 2); ctx.fill();
    });

    // 10. Wardrobe Closet
    make('furn_wardrobe', 118, 148, (ctx) => {
      ctx.fillStyle = '#d9b58e';
      rr(ctx, 14, 16, 90, 120, 10); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.fillStyle = '#faeedc';
      rr(ctx, 22, 24, 74, 104, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(59, 24); ctx.lineTo(59, 128); ctx.stroke();
      // Top crown
      ctx.fillStyle = '#c48f60';
      rr(ctx, 8, 8, 102, 16, 7); ctx.fill(); ctx.stroke();
      // Brass knobs
      ctx.fillStyle = '#eab858';
      ctx.beginPath(); ctx.arc(51, 76, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(67, 76, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    // 11. Standing Floor Lamp
    make('furn_lamp', 76, 136, (ctx) => {
      ctx.fillStyle = '#d9a46c';
      ctx.beginPath(); ctx.ellipse(38, 122, 20, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#b47d4e';
      ctx.fillRect(34, 48, 8, 72); ctx.strokeRect(34, 48, 8, 72);
      // Warm glow halo
      const glow = ctx.createRadialGradient(38, 34, 6, 38, 34, 34);
      glow.addColorStop(0, 'rgba(255, 242, 190, 0.7)'); glow.addColorStop(1, 'rgba(255, 242, 190, 0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(38, 34, 34, 0, Math.PI * 2); ctx.fill();
      // Shade
      const sg = ctx.createLinearGradient(16, 14, 60, 50);
      sg.addColorStop(0, '#fff7dc'); sg.addColorStop(1, '#f4c794');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(22, 14); ctx.lineTo(54, 14); ctx.lineTo(62, 50); ctx.lineTo(14, 50); ctx.closePath();
      ctx.fill(); ctx.stroke();
    });

    // 12. Kitchen Counter with Mint Stove & Kettle
    make('furn_kitchen', 168, 120, (ctx) => {
      ctx.fillStyle = '#c89262';
      rr(ctx, 10, 38, 148, 72, 10); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
      // Countertop
      ctx.fillStyle = '#fbf6ee';
      rr(ctx, 6, 26, 156, 20, 8); ctx.fill(); ctx.stroke();
      // Mint cabinet doors
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#cbe6d8';
        rr(ctx, 18 + i * 46, 52, 40, 48, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e7b95c';
        ctx.beginPath(); ctx.arc(38 + i * 46, 68, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      // Stove top + kettle
      ctx.fillStyle = '#6d6268';
      rr(ctx, 22, 28, 52, 14, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f28da8';
      ctx.beginPath(); ctx.arc(48, 22, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd6e2';
      ctx.beginPath(); ctx.arc(48, 11, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Cutting board + bread
      ctx.fillStyle = '#e6bd88';
      rr(ctx, 98, 28, 42, 12, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d9984e';
      ctx.beginPath(); ctx.ellipse(119, 26, 13, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    // 13. Welcome Door Mat
    make('prop_door_mat', 110, 56, (ctx) => {
      ctx.fillStyle = '#dfae7c';
      rr(ctx, 8, 8, 94, 40, 12); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#b98353'; ctx.lineWidth = 2;
      rr(ctx, 15, 14, 80, 28, 8); ctx.stroke();
      heart(ctx, 55, 29, 8, '#f48fa8');
    });

    // 14. Crop Plots (Dry, Wet, Locked)
    const makePlot = (name, fill, inner, border, locked) => {
      make(name, 88, 68, (ctx) => {
        ctx.fillStyle = border;
        rr(ctx, 4, 6, 80, 56, 14); ctx.fill();
        ctx.fillStyle = fill;
        rr(ctx, 8, 10, 72, 48, 11); ctx.fill();
        ctx.strokeStyle = locked ? 'rgba(90,70,55,0.45)' : 'rgba(90,60,35,0.35)';
        ctx.lineWidth = 2;
        if (!locked) {
          for (let y = 22; y <= 46; y += 12) {
            ctx.strokeStyle = inner; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(72, y); ctx.stroke();
          }
        } else {
          ctx.setLineDash([6, 4]);
          rr(ctx, 12, 14, 64, 40, 8); ctx.stroke();
          ctx.setLineDash([]);
        }
      });
    };
    makePlot('plot_dry', '#b88254', '#9e6c42', '#7e5332', false);
    makePlot('plot_wet', '#875736', '#694025', '#5d3921', false);
    makePlot('plot_locked', '#b5b8a3', '#a0a38f', '#898d78', true);

    // 15. Growth Stages & Crops
    make('crop_sprout', 52, 52, (ctx) => {
      ctx.strokeStyle = '#538a42'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(26, 44); ctx.quadraticCurveTo(26, 30, 26, 22); ctx.stroke();
      ctx.fillStyle = '#89cc62'; ctx.strokeStyle = '#477237'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(18, 22, 10, 6, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(34, 22, 10, 6, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    make('crop_growing', 64, 64, (ctx) => {
      for (const [x, y, r, rot] of [[20, 38, 12, -0.5], [44, 38, 12, 0.5], [32, 26, 13, 0], [24, 28, 10, -0.3], [40, 28, 10, 0.3]]) {
        ctx.fillStyle = rot === 0 ? '#7fc45a' : '#6cb44a';
        ctx.strokeStyle = '#416931'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    });
    make('crop_carrot', 68, 68, (ctx) => {
      ctx.fillStyle = '#6db84d'; ctx.strokeStyle = '#3f6e2f'; ctx.lineWidth = 2;
      for (const [dx, rot] of [[-10, -0.45], [0, 0], [10, 0.45]]) {
        ctx.beginPath(); ctx.ellipse(34 + dx, 24, 6, 14, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#f58b42'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(34, 42, 13, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffbe82';
      ctx.beginPath(); ctx.ellipse(29, 38, 3.5, 6, -0.2, 0, Math.PI * 2); ctx.fill();
    });
    make('crop_wheat', 68, 68, (ctx) => {
      for (const [bx, lean] of [[24, -10], [34, 0], [44, 10]]) {
        ctx.strokeStyle = '#c49635'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx, 58); ctx.quadraticCurveTo(bx + lean * 0.4, 34, bx + lean, 16); ctx.stroke();
        ctx.fillStyle = '#f4c958'; ctx.strokeStyle = '#8c6622'; ctx.lineWidth = 1.6;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath(); ctx.ellipse(bx + lean * (0.4 + k * 0.16), 40 - k * 7, 5, 3.5, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
    });
    make('crop_sunflower', 76, 80, (ctx) => {
      ctx.strokeStyle = '#4f8f3b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(38, 74); ctx.lineTo(38, 34); ctx.stroke();
      ctx.fillStyle = '#6db84d'; ctx.strokeStyle = '#3b6a2c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(26, 56, 11, 6, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(50, 52, 11, 6, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = '#f8c942'; ctx.strokeStyle = '#b4811f'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(38 + Math.cos(a) * 16, 28 + Math.sin(a) * 16, 9, 4.5, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#73482b'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(38, 28, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    // 16. Particle VFX (Heart, Sparkle, Bubble, Zzz, Sakura Petal)
    make('fx_heart', 32, 32, (ctx) => heart(ctx, 16, 17, 11, '#f46d91', '#b44362'));
    make('fx_sparkle', 28, 28, (ctx) => {
      ctx.fillStyle = '#ffec8b'; ctx.strokeStyle = '#e0a938'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, 2); ctx.lineTo(17.5, 10.5); ctx.lineTo(26, 14); ctx.lineTo(17.5, 17.5);
      ctx.lineTo(14, 26); ctx.lineTo(10.5, 17.5); ctx.lineTo(2, 14); ctx.lineTo(10.5, 10.5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });
    make('fx_bubble', 28, 28, (ctx) => {
      const g = ctx.createRadialGradient(10, 10, 2, 14, 14, 11);
      g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.7, 'rgba(145,216,245,0.55)'); g.addColorStop(1, 'rgba(98,180,224,0.85)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(14, 14, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
    make('fx_zzz', 36, 28, (ctx) => {
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeText('zZ', 18, 14);
      ctx.fillStyle = '#7e6bc4'; ctx.fillText('zZ', 18, 14);
    });
    make('fx_petal', 20, 16, (ctx) => {
      ctx.fillStyle = '#ffc1d3'; ctx.strokeStyle = '#e594ae'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(10, 8, 7, 4, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    return results;
  });

  const statsPath = path.resolve(process.cwd(), 'public', 'game-assets', 'asset-stats.json');
  const existing = fs.existsSync(statsPath) ? JSON.parse(fs.readFileSync(statsPath, 'utf8')) : [];
  const existingMap = new Map(existing.map((e) => [e.name, e]));

  for (const a of assets) {
    const b64 = a.dataUrl.replace(/^data:image\/png;base64,/, '');
    const outPath = path.join(OUT_DIR, `${a.name}.png`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    existingMap.set(a.name, { name: a.name, size: `${a.w}x${a.h}`, kb: `${kb} KB`, out: `game-assets/sprites/${a.name}.png` });
    console.log(`✓ crafted ${a.name}.png (${a.w}x${a.h}, ${kb} KB)`);
  }

  fs.writeFileSync(statsPath, JSON.stringify([...existingMap.values()], null, 2));
  await browser.close();
  console.log(`\nDone! Generated ${assets.length} crafted props, furniture, crops & VFX sprites.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
