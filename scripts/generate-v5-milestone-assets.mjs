/**
 * Generates crisp hand-shaded RGBA PNG sprites for Milestone 3 Farm Expansion:
 *   - animal_duck.png
 *   - animal_pig.png
 *   - animal_goat.png
 * Matches warm brown ink outline (#624030) and cozy pastel palette.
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

    // 1. Duck (cozy white-cream duck with sunny orange bill & webbed feet)
    make('animal_duck', 74, 74, (ctx) => {
      // Feet
      ctx.fillStyle = '#f29f3d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(29, 64, 7, 3.5, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(45, 64, 7, 3.5, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Tail tuft
      ctx.fillStyle = '#fff9f0';
      ctx.beginPath();
      ctx.moveTo(14, 42);
      ctx.quadraticCurveTo(8, 32, 18, 30);
      ctx.lineTo(26, 40);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Body
      const bg = ctx.createRadialGradient(34, 40, 6, 36, 46, 26);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#f4ead8');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(34, 47, 21, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();

      // Wing
      ctx.fillStyle = '#efe0c6';
      ctx.beginPath(); ctx.ellipse(30, 48, 12, 8, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#9e7c61'; ctx.lineWidth = 2; ctx.stroke();

      // Head
      const hg = ctx.createRadialGradient(44, 24, 4, 45, 28, 16);
      hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#f6ecdc');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(45, 27, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();

      // Cute top feather curl
      ctx.fillStyle = '#fff8ec';
      ctx.beginPath(); ctx.moveTo(41, 14); ctx.quadraticCurveTo(44, 6, 49, 13); ctx.fill(); ctx.stroke();

      // Orange bill
      ctx.fillStyle = '#f5a13d';
      ctx.beginPath(); ctx.ellipse(58, 30, 8.5, 4.6, 0.08, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();

      // Eye + rosy cheek
      ctx.fillStyle = '#3c2520';
      ctx.beginPath(); ctx.arc(48, 25, 2.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(49, 24, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(244, 142, 164, 0.55)';
      ctx.beginPath(); ctx.ellipse(44, 30, 3.8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    });

    // 2. Pig (rosy pastel piglet with snout, floppy ears & curly tail)
    make('animal_pig', 92, 80, (ctx) => {
      // Curly tail
      ctx.strokeStyle = '#e588a4';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(18, 42);
      ctx.bezierCurveTo(6, 36, 12, 26, 20, 31);
      ctx.stroke();

      // Legs
      ctx.fillStyle = '#f5b2c5';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      for (const lx of [28, 40, 52, 62]) {
        ctx.beginPath(); ctx.roundRect(lx - 5, 56, 10, 14, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8b5c58';
        ctx.fillRect(lx - 4, 65, 8, 5);
        ctx.fillStyle = '#f5b2c5';
      }

      // Chubby body
      const bg = ctx.createRadialGradient(42, 38, 8, 46, 46, 32);
      bg.addColorStop(0, '#ffd4e1'); bg.addColorStop(1, '#f3a6bc');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(44, 46, 27, 19, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();

      // Ears
      ctx.fillStyle = '#f29cb5';
      ctx.beginPath(); ctx.ellipse(57, 22, 7.5, 5.5, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(72, 22, 7.5, 5.5, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Head
      const hg = ctx.createRadialGradient(62, 32, 4, 64, 37, 20);
      hg.addColorStop(0, '#ffdbe6'); hg.addColorStop(1, '#f3a8bd');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.ellipse(65, 36, 17, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();

      // Snout
      ctx.fillStyle = '#f08fae';
      ctx.beginPath(); ctx.ellipse(76, 40, 8.5, 6.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#783c4e';
      ctx.beginPath(); ctx.ellipse(73.5, 40, 1.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(78.5, 40, 1.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();

      // Eyes + cheeks
      ctx.fillStyle = '#3c2520';
      ctx.beginPath(); ctx.arc(60, 32, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(71, 32, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(61, 31, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(72, 31, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(232, 108, 146, 0.45)';
      ctx.beginPath(); ctx.ellipse(57, 38, 3.8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    });

    // 3. Goat (fluffy cream mini-goat with curved horns & tiny golden bell)
    make('animal_goat', 94, 88, (ctx) => {
      // Legs
      ctx.fillStyle = '#f4ead8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      for (const lx of [30, 41, 53, 63]) {
        ctx.beginPath(); ctx.roundRect(lx - 4, 58, 8, 19, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6c4d3c';
        ctx.fillRect(lx - 3.5, 72, 7, 5);
        ctx.fillStyle = '#f4ead8';
      }

      // Tail
      ctx.fillStyle = '#fffaf2';
      ctx.beginPath(); ctx.ellipse(20, 44, 6, 4.5, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Body
      const bg = ctx.createRadialGradient(42, 42, 8, 45, 48, 28);
      bg.addColorStop(0, '#fffdf8'); bg.addColorStop(1, '#e8dcc8');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(45, 48, 24, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();

      // Cute neck collar + golden bell
      ctx.fillStyle = '#e56f8c';
      ctx.beginPath(); ctx.roundRect(56, 36, 12, 6, 3); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#f6c84e';
      ctx.beginPath(); ctx.arc(65, 45, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Curved horns
      ctx.strokeStyle = '#c8aa86';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(60, 20); ctx.quadraticCurveTo(54, 9, 49, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(68, 20); ctx.quadraticCurveTo(70, 8, 63, 12); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(60, 20); ctx.quadraticCurveTo(54, 9, 49, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(68, 20); ctx.quadraticCurveTo(70, 8, 63, 12); ctx.stroke();

      // Head & tiny beard
      const hg = ctx.createRadialGradient(64, 28, 4, 65, 31, 16);
      hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#ede1ce');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.ellipse(66, 30, 14, 12, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.fillStyle = '#fff9f0';
      ctx.beginPath(); ctx.moveTo(73, 39); ctx.lineTo(78, 47); ctx.lineTo(68, 41); ctx.closePath(); ctx.fill(); ctx.stroke();

      // Ear
      ctx.fillStyle = '#e8d8c2';
      ctx.beginPath(); ctx.ellipse(54, 27, 7, 3.6, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Eye + nose
      ctx.fillStyle = '#3c2520';
      ctx.beginPath(); ctx.arc(68, 28, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(69, 27, 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8b5c58';
      ctx.beginPath(); ctx.arc(78, 32, 2.2, 0, Math.PI * 2); ctx.fill();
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
