/**
 * Together Garden — Soft Storybook 2D Sprite Upgrade (Pure 2D, RGBA PNG)
 *
 * Upgrades flat thick-outlined interior furniture & pet-care props to match
 * the warm sepia-ink (#664636), softly shaded watercolor storybook style of
 * house_exterior, trees, barns, factories, and pet sprite sheets.
 * Preserves EXACT pixel dimensions so all colliders, origins, and anchors match 1:1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');

async function run() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body></body></html>`);

  const assets = await page.evaluate(() => {
    const INK = 'rgba(96, 66, 48, 0.72)';
    const INK_SOFT = 'rgba(104, 72, 52, 0.44)';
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
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
    }

    function woodGrain(ctx, x, y, w, h, alpha = 0.14) {
      ctx.save();
      rr(ctx, x, y, w, h, 4);
      ctx.clip();
      ctx.strokeStyle = `rgba(98, 62, 34, ${alpha})`;
      ctx.lineWidth = 1.2;
      for (let gy = y + 5; gy < y + h; gy += 6) {
        ctx.beginPath();
        ctx.moveTo(x - 2, gy);
        ctx.quadraticCurveTo(x + w * 0.4, gy + 2, x + w + 2, gy - 1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle fabric texture stipple
    function fabricNoise(ctx, x, y, w, h, count = 40, seedInit = 11) {
      let s = seedInit;
      const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      ctx.save();
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,252,245,0.28)' : 'rgba(130,92,72,0.08)';
        ctx.fillRect(x + rand() * w, y + rand() * h, 1.6, 1.6);
      }
      ctx.restore();
    }

    // 1. Food Bowl (92x68) — hand-painted cream-terracotta ceramic bowl + warm kibble
    make('prop_food_bowl', 92, 68, (ctx) => {
      const g = ctx.createLinearGradient(14, 24, 78, 58);
      g.addColorStop(0, '#fae0e6');
      g.addColorStop(0.5, '#eeb4c2');
      g.addColorStop(1, '#d38a9e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(14, 31);
      ctx.quadraticCurveTo(16, 58, 46, 58);
      ctx.quadraticCurveTo(76, 58, 78, 31);
      ctx.closePath();
      ctx.fill();
      // Subtle ceramic glaze highlight on NW side
      ctx.fillStyle = 'rgba(255, 250, 248, 0.52)';
      ctx.beginPath();
      ctx.ellipse(27, 41, 7, 11, -0.35, 0, Math.PI * 2);
      ctx.fill();
      // Base AO rim
      ctx.strokeStyle = 'rgba(116, 62, 74, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(46, 46, 28, 0.3, Math.PI - 0.3);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(14, 31);
      ctx.quadraticCurveTo(16, 58, 46, 58);
      ctx.quadraticCurveTo(76, 58, 78, 31);
      ctx.closePath();
      ctx.stroke();
      // Rim
      const rg = ctx.createLinearGradient(14, 18, 78, 42);
      rg.addColorStop(0, '#fff7f2');
      rg.addColorStop(1, '#ecd6d2');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(46, 30, 32, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Inner well
      ctx.fillStyle = '#8b5e3c';
      ctx.beginPath(); ctx.ellipse(46, 29, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
      // Organic shaded kibble mound
      for (const [kx, ky, c, r] of [
        [34, 29, '#b87942', 5.2], [44, 24, '#c98a4e', 5.4], [55, 26, '#d99e60', 5.2],
        [62, 30, '#a86b36', 4.6], [39, 32, '#cfa060', 4.8], [50, 31, '#b5743c', 5.0],
        [46, 28, '#e3b172', 5.0], [29, 30, '#c28348', 4.4],
      ]) {
        const kg = ctx.createRadialGradient(kx - 1.5, ky - 1.5, 0.8, kx, ky, r);
        kg.addColorStop(0, '#f2c98e');
        kg.addColorStop(0.55, c);
        kg.addColorStop(1, '#784822');
        ctx.fillStyle = kg;
        ctx.beginPath(); ctx.ellipse(kx, ky, r, r * 0.78, 0.2, 0, Math.PI * 2); ctx.fill();
      }
      heart(ctx, 46, 48, 5.5, '#fff6f8', 'rgba(182, 112, 128, 0.45)');
    });

    // 2. Water Bowl (88x64) — hand-painted pastel celadon-blue stoneware + sparkling water
    make('prop_water_bowl', 88, 64, (ctx) => {
      const g = ctx.createLinearGradient(14, 24, 74, 54);
      g.addColorStop(0, '#d5eef4');
      g.addColorStop(0.5, '#92cadc');
      g.addColorStop(1, '#619db4');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(14, 30);
      ctx.quadraticCurveTo(16, 54, 44, 54);
      ctx.quadraticCurveTo(72, 54, 74, 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(26, 39, 6.5, 10, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.fillStyle = '#f2f9fa';
      ctx.beginPath(); ctx.ellipse(44, 28, 30, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const wg = ctx.createRadialGradient(37, 25, 2, 44, 29, 25);
      wg.addColorStop(0, '#b5ecf8');
      wg.addColorStop(0.6, '#62b4d0');
      wg.addColorStop(1, '#3f849e');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.ellipse(44, 29, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      // Gentle surface caustics
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(42, 28, 13, 4.5, -0.1, 0.2, Math.PI - 0.2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.beginPath(); ctx.ellipse(34, 25, 6, 2.2, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(54, 31, 2, 0, Math.PI * 2); ctx.fill();
    });

    // 3. Cozy Quilted Pet Bed (128x86) — soft linen bolsters + plush rose cushion
    make('prop_pet_bed', 128, 86, (ctx) => {
      const rim = ctx.createRadialGradient(50, 28, 10, 64, 46, 62);
      rim.addColorStop(0, '#fff7ea');
      rim.addColorStop(0.6, '#e8c9a8');
      rim.addColorStop(1, '#c59876');
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.ellipse(64, 46, 56, 33, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
      fabricNoise(ctx, 18, 22, 92, 48, 55, 3);
      // Soft pillow seams
      ctx.strokeStyle = 'rgba(130, 88, 62, 0.22)'; ctx.lineWidth = 1.5;
      for (const a of [0.3, 0.95, 1.6, 2.25, 2.95, 3.7, 4.55, 5.45]) {
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 38, 46 + Math.sin(a) * 21);
        ctx.lineTo(64 + Math.cos(a) * 53, 46 + Math.sin(a) * 30);
        ctx.stroke();
      }
      // Inner recessed cushion with AO rim
      const inner = ctx.createRadialGradient(58, 40, 4, 64, 47, 40);
      inner.addColorStop(0, '#fff3f6');
      inner.addColorStop(0.68, '#f0becc');
      inner.addColorStop(1, '#cf90a4');
      ctx.fillStyle = inner;
      ctx.beginPath(); ctx.ellipse(64, 47, 38, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(148, 92, 108, 0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
      heart(ctx, 64, 47, 8.5, '#fff8fa', 'rgba(202, 126, 148, 0.45)');
    });

    // 4. Hand-stitched Cloth Play Ball (68x68)
    make('prop_ball', 68, 68, (ctx) => {
      ctx.save();
      ctx.beginPath(); ctx.arc(34, 34, 24, 0, Math.PI * 2); ctx.clip();
      const base = ctx.createRadialGradient(25, 22, 3, 34, 34, 28);
      base.addColorStop(0, '#ffd8d2');
      base.addColorStop(0.55, '#e88b98');
      base.addColorStop(1, '#b85c6e');
      ctx.fillStyle = base; ctx.fillRect(0, 0, 68, 68);
      const mid = ctx.createLinearGradient(10, 20, 58, 48);
      mid.addColorStop(0, '#fff8e8'); mid.addColorStop(1, '#e6d4b8');
      ctx.fillStyle = mid;
      ctx.beginPath(); ctx.ellipse(34, 34, 28, 9.5, -0.48, 0, Math.PI * 2); ctx.fill();
      const sage = ctx.createRadialGradient(42, 18, 2, 46, 22, 18);
      sage.addColorStop(0, '#b9e0c2'); sage.addColorStop(1, '#68a67e');
      ctx.fillStyle = sage;
      ctx.beginPath(); ctx.ellipse(46, 20, 16, 12, 0.48, 0, Math.PI * 2); ctx.fill();
      // Soft cloth seam stitches
      ctx.strokeStyle = 'rgba(110, 68, 54, 0.25)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.ellipse(34, 34, 28, 9.5, -0.48, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(34, 34, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,252,245,0.62)';
      ctx.beginPath(); ctx.ellipse(24, 22, 6.5, 3.8, -0.6, 0, Math.PI * 2); ctx.fill();
    });

    // 5. Cat Scratching Post (92x128) — warm sisal rope & plush linen perch
    make('prop_scratch_post', 92, 128, (ctx) => {
      // Base platform
      const bg = ctx.createLinearGradient(14, 86, 78, 118);
      bg.addColorStop(0, '#f2d9b4'); bg.addColorStop(1, '#c89b6e');
      ctx.fillStyle = bg;
      rr(ctx, 14, 92, 64, 26, 10); ctx.fill();
      woodGrain(ctx, 14, 92, 64, 26, 0.14);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9;
      rr(ctx, 14, 92, 64, 26, 10); ctx.stroke();
      const top = ctx.createLinearGradient(14, 84, 78, 102);
      top.addColorStop(0, '#fbf0dc'); top.addColorStop(1, '#e5c69e');
      ctx.fillStyle = top;
      rr(ctx, 14, 85, 64, 18, 9); ctx.fill(); ctx.stroke();
      // Coiled sisal post
      const pg = ctx.createLinearGradient(35, 22, 57, 22);
      pg.addColorStop(0, '#b58652'); pg.addColorStop(0.45, '#e8c694'); pg.addColorStop(1, '#9e6f3d');
      ctx.fillStyle = pg;
      rr(ctx, 35, 22, 22, 71, 6); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(122, 82, 42, 0.42)'; ctx.lineWidth = 1.4;
      for (let y = 29; y < 88; y += 5.5) {
        ctx.beginPath(); ctx.moveTo(36, y); ctx.lineTo(56, y - 2.5); ctx.stroke();
      }
      // Plush rose perch
      const pr = ctx.createRadialGradient(38, 18, 3, 46, 22, 24);
      pr.addColorStop(0, '#fff2f4'); pr.addColorStop(1, '#e3a5b6');
      ctx.fillStyle = pr;
      ctx.beginPath(); ctx.ellipse(46, 22, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      // Twine & wool pom-pom
      ctx.strokeStyle = 'rgba(140, 102, 68, 0.72)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(64, 25); ctx.quadraticCurveTo(73, 42, 68, 56); ctx.stroke();
      const pom = ctx.createRadialGradient(66, 56, 1, 68, 58, 7.5);
      pom.addColorStop(0, '#fffaf0'); pom.addColorStop(1, '#e6cfb8');
      ctx.fillStyle = pom;
      ctx.beginPath(); ctx.arc(68, 58, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.4; ctx.stroke();
    });

    // 6. Cream Linen Cloud Sofa (176x112) — painterly interior furniture
    make('furn_sofa', 176, 112, (ctx) => {
      // Turned oak legs
      for (const lx of [28, 136]) {
        ctx.fillStyle = '#8b5e38';
        rr(ctx, lx, 86, 12, 16, 4); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke();
      }
      // Backrest with warm top sunlight
      const bg = ctx.createLinearGradient(0, 12, 0, 62);
      bg.addColorStop(0, '#fffaf2');
      bg.addColorStop(0.55, '#f4e6d2');
      bg.addColorStop(1, '#d8c2aa');
      ctx.fillStyle = bg;
      rr(ctx, 20, 14, 136, 52, 20); ctx.fill();
      fabricNoise(ctx, 28, 18, 120, 42, 60, 7);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
      // Subtle tuft buttons
      for (const tx of [56, 88, 120]) {
        ctx.fillStyle = 'rgba(130, 96, 72, 0.32)';
        ctx.beginPath(); ctx.arc(tx, 38, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      // Seat cushions
      const sg = ctx.createLinearGradient(0, 50, 0, 90);
      sg.addColorStop(0, '#fff9f0');
      sg.addColorStop(0.7, '#efe0cb');
      sg.addColorStop(1, '#d2baa0');
      ctx.fillStyle = sg;
      rr(ctx, 18, 52, 140, 38, 14); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 90, 65, 0.32)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(88, 54); ctx.lineTo(88, 88); ctx.stroke();
      // Soft piping shadow on front edge
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.65)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(30, 56); ctx.lineTo(146, 56); ctx.stroke();
      // Plush armrests
      for (const ax of [8, 142]) {
        const ag = ctx.createLinearGradient(ax, 36, ax + 26, 86);
        ag.addColorStop(0, '#faf0e2'); ag.addColorStop(1, '#d6bfa6');
        ctx.fillStyle = ag;
        rr(ctx, ax, 36, 26, 52, 13); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      }
      // Soft shaded throw pillows
      for (const [px, rot, c1, c2] of [
        [44, -0.18, '#fde0e7', '#df9fb2'],
        [132, 0.16, '#dff2e6', '#9cc8ad'],
      ]) {
        ctx.save(); ctx.translate(px, 46); ctx.rotate(rot);
        const pg = ctx.createRadialGradient(-4, -5, 2, 0, 0, 22);
        pg.addColorStop(0, c1); pg.addColorStop(1, c2);
        ctx.fillStyle = pg;
        rr(ctx, -16, -14, 32, 28, 9); ctx.fill();
        ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      }
    });

    // 7. Cozy Honey-Oak Double Bed (168x168)
    make('furn_bed', 168, 168, (ctx) => {
      // Headboard
      const hb = ctx.createLinearGradient(18, 14, 150, 56);
      hb.addColorStop(0, '#cc9869'); hb.addColorStop(1, '#986942');
      ctx.fillStyle = hb;
      rr(ctx, 18, 14, 132, 42, 14); ctx.fill();
      woodGrain(ctx, 18, 14, 132, 42, 0.18);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
      ctx.fillStyle = 'rgba(244, 206, 164, 0.45)';
      rr(ctx, 28, 22, 112, 20, 8); ctx.fill();
      // Bed frame
      ctx.fillStyle = '#a87246';
      rr(ctx, 16, 48, 136, 108, 12); ctx.fill(); ctx.stroke();
      // Crisp linen sheet
      const mg = ctx.createLinearGradient(24, 52, 144, 144);
      mg.addColorStop(0, '#fffcf7'); mg.addColorStop(1, '#ebe0d2');
      ctx.fillStyle = mg;
      rr(ctx, 24, 52, 120, 92, 10); ctx.fill();
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.6; ctx.stroke();
      // Fluffy shaded pillows
      for (const px of [31, 89]) {
        const pw = ctx.createRadialGradient(px + 18, 62, 4, px + 24, 70, 30);
        pw.addColorStop(0, '#ffffff'); pw.addColorStop(1, '#e8d8cc');
        ctx.fillStyle = pw;
        rr(ctx, px, 56, 48, 28, 11); ctx.fill();
        ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.6; ctx.stroke();
        heart(ctx, px + 24, 70, 4.6, '#e8a2b4');
      }
      // Puffy quilted rose duvet with gentle diagonal fold shading
      const qg = ctx.createLinearGradient(22, 82, 146, 148);
      qg.addColorStop(0, '#fbd8e0');
      qg.addColorStop(0.55, '#eaa8b8');
      qg.addColorStop(1, '#cf889c');
      ctx.fillStyle = qg;
      rr(ctx, 22, 82, 124, 66, 12); ctx.fill();
      fabricNoise(ctx, 28, 92, 112, 48, 50, 21);
      // Subtle quilted stitch lines
      ctx.strokeStyle = 'rgba(255, 246, 248, 0.42)'; ctx.lineWidth = 1.4;
      for (let qx = 46; qx <= 122; qx += 25) {
        ctx.beginPath(); ctx.moveTo(qx, 92); ctx.lineTo(qx, 144); ctx.stroke();
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9;
      rr(ctx, 22, 82, 124, 66, 12); ctx.stroke();
      // Folded cream duvet cuff
      const cuff = ctx.createLinearGradient(22, 76, 22, 95);
      cuff.addColorStop(0, '#fffaf4'); cuff.addColorStop(1, '#f2dfe3');
      ctx.fillStyle = cuff;
      rr(ctx, 22, 78, 124, 16, 8); ctx.fill();
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.6; ctx.stroke();
      // Footboard
      const fb = ctx.createLinearGradient(18, 140, 150, 158);
      fb.addColorStop(0, '#c89466'); fb.addColorStop(1, '#986942');
      ctx.fillStyle = fb;
      rr(ctx, 18, 142, 132, 16, 7); ctx.fill();
      woodGrain(ctx, 18, 142, 132, 16, 0.16);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
    });

    // 8. Oak Coffee Table with storybook & flower vase (120x86)
    make('furn_table', 120, 86, (ctx) => {
      for (const lx of [20, 90]) {
        ctx.fillStyle = '#8b5c34';
        ctx.fillRect(lx, 52, 10, 24);
        ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.strokeRect(lx, 52, 10, 24);
      }
      const skirt = ctx.createLinearGradient(10, 32, 110, 62);
      skirt.addColorStop(0, '#b98254'); skirt.addColorStop(1, '#8c5c34');
      ctx.fillStyle = skirt;
      rr(ctx, 10, 32, 100, 30, 12); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      const top = ctx.createLinearGradient(10, 22, 110, 50);
      top.addColorStop(0, '#f2d3ac'); top.addColorStop(0.55, '#dfa975'); top.addColorStop(1, '#c48d5a');
      ctx.fillStyle = top;
      rr(ctx, 10, 24, 100, 26, 12); ctx.fill();
      woodGrain(ctx, 10, 24, 100, 26, 0.16);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      // Linen coaster & storybook
      ctx.fillStyle = '#a4c8db';
      rr(ctx, 25, 30, 30, 14, 3); ctx.fill();
      ctx.fillStyle = '#f8f0e2'; ctx.fillRect(28, 39, 25, 3);
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.4;
      rr(ctx, 25, 30, 30, 14, 3); ctx.stroke();
      // Glazed vase + pastel bouquet
      const vg = ctx.createRadialGradient(73, 33, 1, 76, 36, 11);
      vg.addColorStop(0, '#fff7f8'); vg.addColorStop(1, '#e6cfd6');
      ctx.fillStyle = vg;
      ctx.beginPath(); ctx.ellipse(76, 36, 9, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#6da85e';
      ctx.beginPath(); ctx.arc(76, 26, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f08ba8';
      ctx.beginPath(); ctx.arc(71, 22, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f6cc68';
      ctx.beginPath(); ctx.arc(81, 23, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(76, 19, 3.6, 0, Math.PI * 2); ctx.fill();
    });

    // 9. Hand-painted Cottage Wardrobe (118x148)
    make('furn_wardrobe', 118, 148, (ctx) => {
      const body = ctx.createLinearGradient(14, 16, 104, 136);
      body.addColorStop(0, '#d8b086'); body.addColorStop(1, '#a97a52');
      ctx.fillStyle = body;
      rr(ctx, 14, 16, 90, 120, 10); ctx.fill();
      woodGrain(ctx, 14, 16, 90, 120, 0.16);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
      // Cream inset Shaker doors
      for (const dx of [22, 61]) {
        const dg = ctx.createLinearGradient(dx, 24, dx + 35, 124);
        dg.addColorStop(0, '#fff7ec'); dg.addColorStop(1, '#e8d4bc');
        ctx.fillStyle = dg;
        rr(ctx, dx, 24, 35, 102, 5); ctx.fill();
        ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.4; ctx.stroke();
        rr(ctx, dx + 6, 32, 23, 86, 3); ctx.stroke();
      }
      // Crown molding
      const cr = ctx.createLinearGradient(8, 8, 110, 24);
      cr.addColorStop(0, '#d49f6c'); cr.addColorStop(1, '#9c6a42');
      ctx.fillStyle = cr;
      rr(ctx, 8, 8, 102, 16, 6); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
      // Brass knobs
      for (const kx of [52, 66]) {
        ctx.fillStyle = '#e5b858';
        ctx.beginPath(); ctx.arc(kx, 76, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(116, 78, 32, 0.65)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    });

    // 10. Warm Linen Standing Lamp (76x136)
    make('furn_lamp', 76, 136, (ctx) => {
      const glow = ctx.createRadialGradient(38, 36, 4, 38, 38, 36);
      glow.addColorStop(0, 'rgba(255, 240, 178, 0.72)');
      glow.addColorStop(0.55, 'rgba(255, 234, 168, 0.24)');
      glow.addColorStop(1, 'rgba(255, 234, 168, 0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(38, 38, 36, 0, Math.PI * 2); ctx.fill();
      const base = ctx.createRadialGradient(34, 119, 2, 38, 122, 20);
      base.addColorStop(0, '#e3b27e'); base.addColorStop(1, '#a06e44');
      ctx.fillStyle = base;
      ctx.beginPath(); ctx.ellipse(38, 122, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#b47d4e';
      ctx.fillRect(34.5, 48, 7, 72); ctx.strokeRect(34.5, 48, 7, 72);
      const sg = ctx.createLinearGradient(16, 14, 60, 50);
      sg.addColorStop(0, '#fff9e6'); sg.addColorStop(0.6, '#f6d8aa'); sg.addColorStop(1, '#e3b37c');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(22, 14); ctx.lineTo(54, 14); ctx.lineTo(62, 50); ctx.lineTo(14, 50); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Subtle pleated shade lines
      ctx.strokeStyle = 'rgba(182, 132, 82, 0.25)'; ctx.lineWidth = 1.2;
      for (const lx of [28, 38, 48]) {
        ctx.beginPath(); ctx.moveTo(lx, 15); ctx.lineTo(lx + (lx - 38) * 0.4, 49); ctx.stroke();
      }
    });

    // 11. Cottage Sage Kitchen Counter (168x120)
    make('furn_kitchen', 168, 120, (ctx) => {
      const body = ctx.createLinearGradient(10, 38, 158, 110);
      body.addColorStop(0, '#cf9c6c'); body.addColorStop(1, '#9c6c42');
      ctx.fillStyle = body;
      rr(ctx, 10, 38, 148, 72, 10); ctx.fill();
      woodGrain(ctx, 10, 38, 148, 72, 0.14);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
      // Butcher-block cream marble countertop
      const ct = ctx.createLinearGradient(6, 26, 162, 46);
      ct.addColorStop(0, '#fffcf6'); ct.addColorStop(1, '#eae0d2');
      ctx.fillStyle = ct;
      rr(ctx, 6, 26, 156, 20, 8); ctx.fill(); ctx.stroke();
      // Sage Shaker cabinet doors
      for (let i = 0; i < 3; i++) {
        const dx = 18 + i * 46;
        const dg = ctx.createLinearGradient(dx, 52, dx + 40, 100);
        dg.addColorStop(0, '#d8eee2'); dg.addColorStop(1, '#b1d2c0');
        ctx.fillStyle = dg;
        rr(ctx, dx, 52, 40, 48, 6); ctx.fill();
        ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 1.5; ctx.stroke();
        rr(ctx, dx + 5, 58, 30, 36, 3); ctx.stroke();
        ctx.fillStyle = '#e0b156';
        ctx.beginPath(); ctx.arc(dx + 20, 68, 3, 0, Math.PI * 2); ctx.fill();
      }
      // Cast-iron hob & rose enamel kettle
      ctx.fillStyle = '#6c6466';
      rr(ctx, 22, 28, 52, 13, 4); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
      const ket = ctx.createRadialGradient(44, 18, 2, 48, 22, 12);
      ket.addColorStop(0, '#ffd4e0'); ket.addColorStop(1, '#dc7f9b');
      ctx.fillStyle = ket;
      ctx.beginPath(); ctx.arc(48, 22, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe6ee';
      ctx.beginPath(); ctx.arc(48, 11, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Oak cutting board + crusty warm sourdough loaf
      ctx.fillStyle = '#e2b982';
      rr(ctx, 98, 28, 42, 12, 3); ctx.fill(); ctx.stroke();
      const bread = ctx.createRadialGradient(115, 22, 2, 119, 26, 14);
      bread.addColorStop(0, '#f4c77e'); bread.addColorStop(1, '#c47c38');
      ctx.fillStyle = bread;
      ctx.beginPath(); ctx.ellipse(119, 26, 13, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 240, 204, 0.72)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(113, 21); ctx.lineTo(118, 27); ctx.moveTo(121, 20); ctx.lineTo(125, 26); ctx.stroke();
    });

    // 12. Woven Coir Welcome Mat (110x56)
    make('prop_door_mat', 110, 56, (ctx) => {
      const mg = ctx.createLinearGradient(8, 8, 102, 48);
      mg.addColorStop(0, '#ebd0a8'); mg.addColorStop(1, '#c89a66');
      ctx.fillStyle = mg;
      rr(ctx, 8, 8, 94, 40, 12); ctx.fill();
      fabricNoise(ctx, 14, 14, 82, 28, 60, 17);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.strokeStyle = 'rgba(138, 92, 54, 0.45)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      rr(ctx, 15, 14, 80, 28, 8); ctx.stroke();
      ctx.setLineDash([]);
      heart(ctx, 55, 29, 7.5, '#e88da6');
    });

    return results;
  });

  for (const a of assets) {
    const b64 = a.dataUrl.replace(/^data:image\/png;base64,/, '');
    const outPath = path.join(OUT_DIR, `${a.name}.png`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`✓ upgraded ${a.name}.png (${a.w}x${a.h}, ${kb} KB)`);
  }

  await browser.close();
  console.log(`\nDone! Upgraded ${assets.length} pure 2D storybook sprites.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
