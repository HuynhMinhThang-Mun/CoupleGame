/**
 * Together Garden v0.3.0 Asset Generator
 * Creates hand-shaded, warm-brown-ink (#624030) transparent RGBA PNGs matching
 * the cozy hand-painted art direction of house_exterior, cat_sheet, and dog_sheet:
 *   - 3 new animated 4x2 pet sprite sheets (bunny_sheet, panda_sheet, fox_sheet)
 *   - Hay Day-style production buildings (feed mill + rotating sails, bakery, dairy, jam workshop)
 *   - Animal barns (cow barn, chicken coop, hay bale, trough, market stall)
 *   - Fishing dock, bobber, bath sponge, rubber duck, fish leap sprites
 *   - Garden decor props (bench, lantern, flower arch, heart fountain, swing, tent, flower bed, citrus tree)
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const SPRITE_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'sprites');
const PET_DIR = path.resolve(process.cwd(), 'public', 'game-assets', 'pets');
fs.mkdirSync(SPRITE_DIR, { recursive: true });
fs.mkdirSync(PET_DIR, { recursive: true });

async function run() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><body></body></html>`);

  const assets = await page.evaluate(() => {
    const INK = '#624030';
    const results = [];

    function make(folder, name, w, h, drawFn) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawFn(ctx, w, h);
      results.push({ folder, name, w, h, dataUrl: c.toDataURL('image/png') });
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
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.2; ctx.stroke(); }
    }

    function star(ctx, cx, cy, r, fill, stroke) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rr2 = i % 2 === 0 ? r : r * 0.45;
        const x = cx + Math.cos(a) * rr2;
        const y = cy + Math.sin(a) * rr2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
    }

    // ---------------------------------------------------------
    // 1. ANIMATED 4x2 PET SPRITE SHEETS (640x320, 160x160 cells)
    // Pose indices:
    //   0: Idle  1: Walk A  2: Walk B  3: Sit
    //   4: Sleep 5: Eat     6: Jump    7: Happy/Petting
    // ---------------------------------------------------------
    function drawPetSheet(name, cfg) {
      make('pets', name, 640, 320, (ctx) => {
        for (let pose = 0; pose < 8; pose++) {
          const col = pose % 4;
          const row = Math.floor(pose / 4);
          ctx.save();
      // Bottom-center origin inside each 160x160 frame (with generous top margin for tall ears)
      ctx.translate(col * 160 + 80, row * 160 + 150);
      if (cfg.species === 'bunny') ctx.scale(0.86, 0.86);
      drawSinglePetPose(ctx, pose, cfg);
          ctx.restore();
        }
      });
    }

    function drawSinglePetPose(ctx, pose, cfg) {
      const isSleep = pose === 4;
      const isSit = pose === 3;
      const isEat = pose === 5;
      const isJump = pose === 6;
      const isHappy = pose === 7;
      const isWalkA = pose === 1;
      const isWalkB = pose === 2;

      const bodyY = isSleep ? -26 : isSit ? -42 : isHappy ? -26 : isJump ? -58 : isEat ? -40 : -46;
      const headX = isSleep ? 20 : isSit ? 10 : isHappy ? 18 : isEat ? 28 : isJump ? 20 : 18;
      const headY = isSleep ? -30 : isSit ? -80 : isHappy ? -48 : isEat ? -32 : isJump ? -92 : -76;
      const headTilt = isEat ? 0.34 : isJump ? -0.1 : isHappy ? 0.08 : isSleep ? 0.14 : 0;

      const strokeW = 3.2;

      // Tail (behind body)
      ctx.save();
      if (cfg.tailStyle === 'cotton') {
        const tx = isSit ? -28 : isSleep ? -38 : -38;
        const ty = isSit ? -22 : isSleep ? -26 : bodyY - 2;
        ctx.fillStyle = '#fffdf9';
        ctx.strokeStyle = cfg.outline;
        ctx.lineWidth = strokeW;
        ctx.beginPath(); ctx.arc(tx, ty, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.arc(tx - 3, ty - 4, 6, 0, Math.PI * 2); ctx.fill();
      } else if (cfg.tailStyle === 'fluffy_fox') {
        const wag = isJump ? -0.35 : isWalkA ? 0.15 : isWalkB ? -0.2 : isHappy ? -0.1 : 0;
        ctx.translate(-30, bodyY - 4);
        ctx.rotate(wag - 0.35);
        ctx.fillStyle = cfg.bodyMain;
        ctx.strokeStyle = cfg.outline;
        ctx.lineWidth = strokeW;
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.quadraticCurveTo(-26, -12, -38, -32);
        ctx.quadraticCurveTo(-18, -44, -2, -20);
        ctx.quadraticCurveTo(6, -6, 0, 4);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // White fluffy tail tip
        ctx.fillStyle = '#fff8ef';
        ctx.beginPath();
        ctx.moveTo(-25, -20);
        ctx.quadraticCurveTo(-34, -28, -38, -32);
        ctx.quadraticCurveTo(-24, -42, -14, -28);
        ctx.closePath();
        ctx.fill();
      } else if (cfg.tailStyle === 'nub') {
        ctx.fillStyle = cfg.earColor;
        ctx.strokeStyle = cfg.outline;
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(-32, isSit ? -20 : bodyY + 4, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();

      // Back Legs / Paws
      const drawLeg = (x, y, w, h, rot, color) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        ctx.strokeStyle = cfg.outline;
        ctx.lineWidth = strokeW;
        rr(ctx, -w / 2, -h * 0.25, w, h, w / 2);
        ctx.fill(); ctx.stroke();
        // Tiny white paw pad/tip
        if (cfg.pawTip) {
          ctx.fillStyle = cfg.pawTip;
          ctx.beginPath();
          ctx.ellipse(0, h * 0.62, w * 0.36, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      const legColor = cfg.legColor || cfg.bodyMain;
      if (!isSleep && !isHappy) {
        if (isSit) {
          drawLeg(-14, -18, 22, 22, 0.3, legColor);
          drawLeg(14, -22, 16, 24, -0.05, legColor);
        } else if (isJump) {
          drawLeg(-26, -34, 17, 26, 0.55, legColor);
          drawLeg(22, -38, 17, 26, -0.75, legColor);
        } else {
          const swingA = isWalkA ? 0.36 : isWalkB ? -0.34 : 0;
          const swingB = isWalkA ? -0.34 : isWalkB ? 0.36 : 0;
          drawLeg(-22, -26, 17, 28, swingA, legColor);
          drawLeg(18, -26, 17, 28, swingB, legColor);
        }
      }

      // Main Body
      ctx.save();
      const bGrad = ctx.createRadialGradient(-4, bodyY - 8, 6, 0, bodyY, 44);
      bGrad.addColorStop(0, cfg.bodyLight);
      bGrad.addColorStop(0.65, cfg.bodyMain);
      bGrad.addColorStop(1, cfg.bodyShade);
      ctx.fillStyle = bGrad;
      ctx.strokeStyle = cfg.outline;
      ctx.lineWidth = strokeW;
      if (isSleep) {
        ctx.beginPath(); ctx.ellipse(-2, -24, 46, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (isHappy) {
        ctx.beginPath(); ctx.ellipse(-2, -22, 42, 21, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (isSit) {
        ctx.beginPath(); ctx.ellipse(-2, -36, 30, 34, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (isEat) {
        ctx.beginPath(); ctx.ellipse(-4, -38, 36, 26, 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.ellipse(-2, bodyY, 37, 26, isJump ? -0.18 : 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      // Belly cream fluff
      if (!isSleep) {
        ctx.fillStyle = cfg.bellyColor;
        ctx.beginPath();
        ctx.ellipse(isSit ? 4 : 4, bodyY + (isSit ? 4 : 8), isSit ? 18 : 24, isSit ? 22 : 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Panda shoulder band
      if (cfg.species === 'panda' && !isSleep) {
        ctx.fillStyle = '#332f37';
        ctx.beginPath();
        ctx.ellipse(12, bodyY - 8, 16, 20, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Front Legs / Paws (in front of body)
      if (isSleep) {
        drawLeg(14, -12, 20, 12, 0.05, legColor);
        drawLeg(32, -12, 18, 12, -0.05, legColor);
      } else if (isHappy) {
        drawLeg(16, -12, 20, 14, 0.08, legColor);
        drawLeg(36, -14, 18, 13, -0.12, legColor);
      } else if (isSit) {
        drawLeg(2, -22, 15, 24, 0.05, legColor);
        drawLeg(20, -22, 15, 24, -0.05, legColor);
      } else if (isJump) {
        drawLeg(28, -50, 15, 24, -1.05, legColor);
        drawLeg(-14, -30, 16, 24, 0.55, legColor);
      } else {
        const swingA = isWalkA ? -0.34 : isWalkB ? 0.36 : 0;
        const swingB = isWalkA ? 0.36 : isWalkB ? -0.34 : 0;
        drawLeg(-12, -24, 16, 27, swingA, legColor);
        drawLeg(25, -24, 16, 27, swingB, legColor);
      }

      // Head Group
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(headTilt);

      // Ears behind head
      if (cfg.earStyle === 'bunny') {
        const earBounce = isJump ? -0.2 : isWalkA ? 0.08 : isWalkB ? -0.08 : isSleep ? 0.48 : 0;
        for (const [ex, ey, baseRot] of [[-14, -22, -0.22 + earBounce], [12, -24, 0.24 - earBounce * 0.5]]) {
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(isSleep ? baseRot + 0.6 : baseRot);
          ctx.fillStyle = cfg.bodyMain;
          ctx.strokeStyle = cfg.outline;
          ctx.lineWidth = strokeW;
          ctx.beginPath(); ctx.ellipse(0, -22, 11, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f8becd';
          ctx.beginPath(); ctx.ellipse(0, -20, 5.5, 19, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      } else if (cfg.earStyle === 'panda') {
        for (const [ex, ey] of [[-24, -24], [22, -26]]) {
          ctx.fillStyle = '#332f37';
          ctx.strokeStyle = cfg.outline;
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(ex, ey, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5a535e';
          ctx.beginPath(); ctx.arc(ex - 2, ey - 3, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (cfg.earStyle === 'fox') {
        for (const [ex, baseX, tipX] of [[-18, -32, -32], [14, 28, 28]]) {
          ctx.fillStyle = cfg.bodyMain;
          ctx.strokeStyle = cfg.outline;
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(ex, -14);
          ctx.lineTo(tipX, -48);
          ctx.lineTo(baseX + (ex < 0 ? 32 : -26), -18);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          // Dark ear tip
          ctx.fillStyle = '#5a3a2e';
          ctx.beginPath();
          ctx.moveTo((ex + tipX) / 2, -32);
          ctx.lineTo(tipX, -48);
          ctx.lineTo((tipX + (baseX + (ex < 0 ? 32 : -26))) / 2, -33);
          ctx.closePath();
          ctx.fill();
          // Cream inner ear
          ctx.fillStyle = '#fff5ea';
          ctx.beginPath();
          ctx.moveTo(ex + (ex < 0 ? 2 : -2), -18);
          ctx.lineTo(tipX + (ex < 0 ? 3 : -3), -36);
          ctx.lineTo(baseX + (ex < 0 ? 28 : -24), -20);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Head silhouette
      const hGrad = ctx.createRadialGradient(-4, -8, 6, 0, 0, 36);
      hGrad.addColorStop(0, cfg.bodyLight);
      hGrad.addColorStop(0.7, cfg.bodyMain);
      hGrad.addColorStop(1, cfg.bodyShade);
      ctx.fillStyle = hGrad;
      ctx.strokeStyle = cfg.outline;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fox cream cheek fluff / muzzle
      if (cfg.species === 'fox') {
        ctx.fillStyle = '#fff7ec';
        ctx.beginPath();
        ctx.moveTo(-30, 2);
        ctx.quadraticCurveTo(-8, 22, 12, 24);
        ctx.quadraticCurveTo(28, 20, 33, 2);
        ctx.quadraticCurveTo(18, -2, 6, 6);
        ctx.quadraticCurveTo(-12, -2, -30, 2);
        ctx.closePath();
        ctx.fill();
      }

      // Panda eye patches
      if (cfg.species === 'panda') {
        ctx.fillStyle = '#332f37';
        ctx.beginPath(); ctx.ellipse(-6, -1, 10, 8.5, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(18, -2, 9.5, 8.5, 0.25, 0, Math.PI * 2); ctx.fill();
      }

      // Eyes
      if (isSleep || isHappy || isEat) {
        ctx.strokeStyle = cfg.species === 'panda' ? '#fff7f2' : '#4a2e22';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-5, 0, 5.5, 0.15, Math.PI - 0.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(17, -1, 5.5, 0.15, Math.PI - 0.15);
        ctx.stroke();
      } else {
        for (const [ex, ey] of [[-5, -2], [17, -2]]) {
          ctx.fillStyle = cfg.species === 'panda' ? '#241e26' : '#3a221c';
          ctx.beginPath(); ctx.ellipse(ex, ey, 5.2, 5.8, 0, 0, Math.PI * 2); ctx.fill();
          if (cfg.species === 'panda') {
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex + 1.8, ey - 2, 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(ex - 1.5, ey + 2, 1.0, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Rosy cheeks
      ctx.fillStyle = 'rgba(247, 148, 170, 0.55)';
      ctx.beginPath(); ctx.ellipse(-15, 7, 7, 4.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(25, 6, 6.5, 4, 0, 0, Math.PI * 2); ctx.fill();

      // Cute nose
      ctx.fillStyle = cfg.noseColor || '#e27b94';
      ctx.beginPath(); ctx.ellipse(8, 5, 4.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();

      // Mouth
      ctx.strokeStyle = '#4a2e22';
      ctx.lineWidth = 2.2;
      if (isJump || isEat) {
        ctx.fillStyle = '#f2879d';
        ctx.beginPath();
        ctx.arc(8, 12, 5.2, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(2, 10); ctx.quadraticCurveTo(5, 14, 8, 10);
        ctx.moveTo(8, 10); ctx.quadraticCurveTo(11, 14, 14, 10);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawPetSheet('bunny_sheet', {
      species: 'bunny',
      tailStyle: 'cotton',
      earStyle: 'bunny',
      outline: INK,
      bodyLight: '#fffdf9',
      bodyMain: '#fff4ea',
      bodyShade: '#ebd6c3',
      bellyColor: '#ffffff',
      noseColor: '#f28fa8',
      pawTip: '#fde6ec',
    });

    drawPetSheet('panda_sheet', {
      species: 'panda',
      tailStyle: 'nub',
      earStyle: 'panda',
      outline: '#43383b',
      bodyLight: '#ffffff',
      bodyMain: '#f8f6f3',
      bodyShade: '#e3ded9',
      bellyColor: '#ffffff',
      earColor: '#332f37',
      legColor: '#3b353e',
      noseColor: '#332f37',
    });

    drawPetSheet('fox_sheet', {
      species: 'fox',
      tailStyle: 'fluffy_fox',
      earStyle: 'fox',
      outline: INK,
      bodyLight: '#ffbe82',
      bodyMain: '#f18c4a',
      bodyShade: '#cc6830',
      bellyColor: '#fff5ea',
      legColor: '#e87e3c',
      pawTip: '#4d3228',
      noseColor: '#452b23',
    });

    // ---------------------------------------------------------
    // 2. HAY DAY PRODUCTION BUILDINGS & BARNS
    // ---------------------------------------------------------
    // Cow Barn (classic red & cream with tiny silo)
    make('sprites', 'prop_cow_barn', 230, 200, (ctx) => {
      // Silo on right
      const sg = ctx.createLinearGradient(154, 52, 206, 174);
      sg.addColorStop(0, '#f7eee2'); sg.addColorStop(0.5, '#e8d7c3'); sg.addColorStop(1, '#c9b199');
      ctx.fillStyle = sg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 156, 62, 50, 118, 6); ctx.fill(); ctx.stroke();
      // Silo bands
      ctx.strokeStyle = '#997c66'; ctx.lineWidth = 2.5;
      for (const y of [96, 128, 156]) { ctx.beginPath(); ctx.moveTo(156, y); ctx.lineTo(206, y); ctx.stroke(); }
      // Silo dome
      ctx.fillStyle = '#9ab3c2'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(181, 64, 26, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cfe1ec';
      ctx.beginPath(); ctx.arc(174, 52, 8, 0, Math.PI * 2); ctx.fill();

      // Main barn body
      const bg = ctx.createLinearGradient(22, 86, 166, 180);
      bg.addColorStop(0, '#e36f63'); bg.addColorStop(1, '#bc473f');
      ctx.fillStyle = bg; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
      rr(ctx, 26, 86, 142, 98, 6); ctx.fill(); ctx.stroke();
      // Plank lines
      ctx.strokeStyle = 'rgba(110, 34, 28, 0.25)'; ctx.lineWidth = 2;
      for (let x = 44; x < 164; x += 18) { ctx.beginPath(); ctx.moveTo(x, 88); ctx.lineTo(x, 182); ctx.stroke(); }

      // Barn gambrel roof
      ctx.fillStyle = '#8b5742'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(14, 94);
      ctx.lineTo(48, 38);
      ctx.lineTo(97, 16);
      ctx.lineTo(146, 38);
      ctx.lineTo(180, 94);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Cream roof trim
      ctx.strokeStyle = '#fff3e2'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(20, 92); ctx.lineTo(50, 42); ctx.lineTo(97, 22); ctx.lineTo(144, 42); ctx.lineTo(174, 92);
      ctx.stroke();

      // Big X barn doors
      ctx.fillStyle = '#753c2f'; ctx.strokeStyle = '#fff3e2'; ctx.lineWidth = 4;
      rr(ctx, 56, 118, 82, 66, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(58, 120); ctx.lineTo(136, 182);
      ctx.moveTo(136, 120); ctx.lineTo(58, 182);
      ctx.moveTo(97, 118); ctx.lineTo(97, 184);
      ctx.stroke();

      // Hay loft window & cute cow emblem
      ctx.fillStyle = '#fff5dc'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      rr(ctx, 80, 56, 34, 28, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2c86b';
      ctx.fillRect(84, 68, 26, 12);
      // Tiny milk sign badge
      ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(97, 102, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4c3228'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🐮', 97, 106);
    });

    // Chicken Coop (cozy yellow & wood)
    make('sprites', 'prop_coop', 176, 152, (ctx) => {
      // Base stilts
      ctx.fillStyle = '#8b5e3c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.fillRect(30, 112, 10, 26); ctx.strokeRect(30, 112, 10, 26);
      ctx.fillRect(136, 112, 10, 26); ctx.strokeRect(136, 112, 10, 26);
      // Coop walls
      const wg = ctx.createLinearGradient(22, 62, 154, 124);
      wg.addColorStop(0, '#fff2c2'); wg.addColorStop(1, '#f0ce78');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 24, 62, 128, 60, 8); ctx.fill(); ctx.stroke();
      // Nest box on side
      ctx.fillStyle = '#e6b868';
      rr(ctx, 138, 86, 26, 30, 6); ctx.fill(); ctx.stroke();
      // Coop pitched roof
      ctx.fillStyle = '#d96e59'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(12, 70); ctx.lineTo(88, 18); ctx.lineTo(164, 70); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eb8d78';
      ctx.beginPath(); ctx.moveTo(22, 66); ctx.lineTo(88, 24); ctx.lineTo(88, 66); ctx.closePath(); ctx.fill();
      // Coop door & ramp
      ctx.fillStyle = '#5a3a29'; rr(ctx, 68, 82, 38, 40, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cfa070';
      ctx.beginPath(); ctx.moveTo(72, 122); ctx.lineTo(102, 122); ctx.lineTo(116, 144); ctx.lineTo(60, 144); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Cute egg badge
      ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(87, 50, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2c86b'; ctx.beginPath(); ctx.ellipse(87, 50, 5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    });

    // Feed Mill Windmill (Tower body; sails rotate separately!)
    make('sprites', 'factory_feed_mill', 170, 210, (ctx) => {
      // Stone foundation
      ctx.fillStyle = '#d8c5b2'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 36, 162, 98, 34, 8); ctx.fill(); ctx.stroke();
      // Tapered cozy windmill tower
      const tg = ctx.createLinearGradient(34, 52, 136, 166);
      tg.addColorStop(0, '#fff4e0'); tg.addColorStop(0.6, '#efd7b6'); tg.addColorStop(1, '#d8b790');
      ctx.fillStyle = tg; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(42, 166); ctx.lineTo(58, 60); ctx.lineTo(112, 60); ctx.lineTo(128, 166); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Cute blue-teal dome roof
      ctx.fillStyle = '#6da6b8'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(50, 66); ctx.quadraticCurveTo(85, 16, 120, 66); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9ad0df';
      ctx.beginPath(); ctx.moveTo(60, 62); ctx.quadraticCurveTo(80, 30, 88, 62); ctx.closePath(); ctx.fill();
      // Timber door
      ctx.fillStyle = '#9c6644'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 68, 132, 34, 48, 16); ctx.fill(); ctx.stroke();
      // Window
      ctx.fillStyle = '#fff0b3'; rr(ctx, 74, 88, 22, 24, 10); ctx.fill(); ctx.stroke();
      // Wheat bag by door
      ctx.fillStyle = '#e7c27c';
      ctx.beginPath(); ctx.ellipse(46, 178, 16, 14, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5a3a29'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🌾', 85, 104);
    });

    // Windmill Rotating Sails (centered at 80, 80)
    make('sprites', 'factory_windmill_sails', 160, 160, (ctx) => {
      ctx.translate(80, 80);
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        // Wooden arm
        ctx.fillStyle = '#9c6842'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        rr(ctx, -4, -74, 8, 74, 3); ctx.fill(); ctx.stroke();
        // Cream cloth sail
        ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        rr(ctx, 4, -70, 22, 52, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#c8a57d'; ctx.lineWidth = 1.6;
        for (let y = -58; y <= -24; y += 11) {
          ctx.beginPath(); ctx.moveTo(4, y); ctx.lineTo(26, y); ctx.stroke();
        }
        ctx.restore();
      }
      // Hub
      ctx.fillStyle = '#c97e57'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff1cf';
      ctx.beginPath(); ctx.arc(-2, -2, 3.5, 0, Math.PI * 2); ctx.fill();
    });

    // Cozy Bakery (brick oven + striped awning + chimney)
    make('sprites', 'factory_bakery', 184, 168, (ctx) => {
      // Chimney
      ctx.fillStyle = '#c77c64'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rr(ctx, 130, 18, 24, 52, 4); ctx.fill(); ctx.stroke();
      // Main cottage walls
      const wg = ctx.createLinearGradient(20, 62, 162, 152);
      wg.addColorStop(0, '#fff3e2'); wg.addColorStop(1, '#f0d2b1');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 22, 68, 140, 84, 10); ctx.fill(); ctx.stroke();
      // Roof
      ctx.fillStyle = '#d47c5e'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(10, 76); ctx.lineTo(42, 32); ctx.lineTo(142, 32); ctx.lineTo(174, 76); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Striped pink-cream awning
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f48fa4' : '#fff8f0';
        ctx.strokeStyle = INK; ctx.lineWidth = 2;
        rr(ctx, 28 + i * 21, 90, 21, 18, 4); ctx.fill(); ctx.stroke();
      }
      // Warm arched brick oven window
      ctx.fillStyle = '#ffcb74'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      rr(ctx, 40, 114, 54, 34, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e58e3c';
      ctx.beginPath(); ctx.ellipse(67, 138, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
      // Door
      ctx.fillStyle = '#8b573b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 108, 112, 34, 40, 8); ctx.fill(); ctx.stroke();
      // Croissant sign
      ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(92, 56, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🥐', 92, 62);
    });

    // Dairy Creamery (pastel cream-blue)
    make('sprites', 'factory_dairy', 184, 166, (ctx) => {
      // Base
      const wg = ctx.createLinearGradient(22, 64, 162, 150);
      wg.addColorStop(0, '#f4fbff'); wg.addColorStop(1, '#d3e9f5');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 22, 66, 140, 84, 12); ctx.fill(); ctx.stroke();
      // Roof
      ctx.fillStyle = '#6da6cf'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(12, 74); ctx.quadraticCurveTo(92, 16, 172, 74); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9ac8e8';
      ctx.beginPath(); ctx.moveTo(28, 70); ctx.quadraticCurveTo(92, 28, 156, 70); ctx.closePath(); ctx.fill();
      // Milk churn vat on left
      ctx.fillStyle = '#e5eef2'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      rr(ctx, 36, 108, 36, 42, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9ac8e8'; ctx.fillRect(36, 120, 36, 8);
      // Shop window
      ctx.fillStyle = '#fff9df'; rr(ctx, 88, 100, 56, 36, 8); ctx.fill(); ctx.stroke();
      // Milk sign
      ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(92, 54, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🥛', 92, 60);
    });

    // Jam & Juice Workshop (berry pastel pink & mint)
    make('sprites', 'factory_jam', 180, 166, (ctx) => {
      // Chimney vent
      ctx.fillStyle = '#e0a96b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 42, 24, 20, 42, 4); ctx.fill(); ctx.stroke();
      // Body
      const wg = ctx.createLinearGradient(20, 66, 160, 150);
      wg.addColorStop(0, '#fff4f7'); wg.addColorStop(1, '#f7d6e1');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 22, 68, 136, 82, 12); ctx.fill(); ctx.stroke();
      // Roof
      ctx.fillStyle = '#73b389'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(10, 76); ctx.lineTo(44, 34); ctx.lineTo(136, 34); ctx.lineTo(170, 76); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Striped mint awning
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#79c296' : '#ffffff';
        ctx.strokeStyle = INK; ctx.lineWidth = 2;
        rr(ctx, 28 + i * 20, 92, 20, 16, 4); ctx.fill(); ctx.stroke();
      }
      // Display jars
      ctx.fillStyle = '#fff9f5'; rr(ctx, 42, 114, 96, 30, 6); ctx.fill(); ctx.stroke();
      for (const [jx, c] of [[58, '#ee6582'], [90, '#f5984b'], [122, '#f2ca4b']]) {
        ctx.fillStyle = c; rr(ctx, jx - 7, 122, 14, 16, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff5dc'; ctx.fillRect(jx - 6, 118, 12, 4);
      }
      // Sign
      ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(90, 56, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🍓', 90, 62);
    });

    // Farmers Market Roadside Stall
    make('sprites', 'prop_market_stall', 176, 148, (ctx) => {
      // Posts
      ctx.fillStyle = '#9c6844'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.fillRect(24, 52, 12, 84); ctx.strokeRect(24, 52, 12, 84);
      ctx.fillRect(140, 52, 12, 84); ctx.strokeRect(140, 52, 12, 84);
      // Wooden counter
      const cg = ctx.createLinearGradient(16, 94, 160, 138);
      cg.addColorStop(0, '#e3ba8a'); cg.addColorStop(1, '#bd8958');
      ctx.fillStyle = cg; rr(ctx, 16, 94, 144, 42, 8); ctx.fill(); ctx.stroke();
      // Produce baskets on counter
      for (const [bx, col] of [[44, '#ee6582'], [88, '#f5984b'], [132, '#f2c84b']]) {
        ctx.fillStyle = '#c9945d'; rr(ctx, bx - 16, 80, 32, 16, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col;
        for (const ox of [-8, 0, 8]) { ctx.beginPath(); ctx.arc(bx + ox, 78, 5.5, 0, Math.PI * 2); ctx.fill(); }
      }
      // Cute striped canopy
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ee7492' : '#fff8f0';
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        rr(ctx, 14 + i * 24.5, 28, 25, 34, 6); ctx.fill(); ctx.stroke();
      }
    });

    // Hay Bale
    make('sprites', 'prop_hay_bale', 82, 62, (ctx) => {
      const hg = ctx.createLinearGradient(8, 12, 74, 56);
      hg.addColorStop(0, '#fae08a'); hg.addColorStop(1, '#d6a844');
      ctx.fillStyle = hg; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 8, 16, 66, 38, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2cc66';
      ctx.beginPath(); ctx.ellipse(22, 35, 13, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#9e7428'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(22, 35, 8, 0, Math.PI * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(22, 35, 4, 0.5, Math.PI * 2); ctx.stroke();
    });

    // Water/Feed Trough
    make('sprites', 'prop_trough', 108, 60, (ctx) => {
      ctx.fillStyle = '#b58052'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 10, 18, 88, 32, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6ec2e0';
      rr(ctx, 18, 22, 72, 14, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.ellipse(40, 27, 10, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    });

    // ---------------------------------------------------------
    // 3. FISHING DOCK, BOBBER, BATH PROPS, FISH LEAP SPRITES
    // ---------------------------------------------------------
    make('sprites', 'prop_fishing_dock', 172, 102, (ctx) => {
      // Deck shadow in water
      ctx.fillStyle = 'rgba(28, 72, 92, 0.25)';
      rr(ctx, 8, 42, 152, 52, 8); ctx.fill();
      // Timber planks extending left into pond
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#d8aa78' : '#caa06e';
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        rr(ctx, 10 + i * 19, 34, 19, 44, 4); ctx.fill(); ctx.stroke();
      }
      // Corner pilings
      for (const [px, py] of [[14, 24], [14, 68], [86, 24], [86, 68], [150, 24], [150, 68]]) {
        ctx.fillStyle = '#8b5c3b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        rr(ctx, px - 6, py - 10, 12, 32, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b98962'; ctx.beginPath(); ctx.ellipse(px, py - 8, 6, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Wooden fish bucket on dock corner
      ctx.fillStyle = '#9ac0d8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      rr(ctx, 114, 40, 22, 20, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d4eefc'; ctx.beginPath(); ctx.ellipse(125, 42, 11, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Tiny glowing dock lantern
      ctx.fillStyle = '#ffe58c'; ctx.beginPath(); ctx.arc(14, 10, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });

    make('sprites', 'prop_sponge', 62, 48, (ctx) => {
      const g = ctx.createLinearGradient(6, 6, 56, 42);
      g.addColorStop(0, '#fff08a'); g.addColorStop(1, '#f4c43a');
      ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      rr(ctx, 8, 10, 46, 28, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d99e26';
      for (const [x, y, r] of [[20, 20, 3], [36, 18, 2.5], [29, 28, 3.2], [44, 27, 2.2]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      // White soap foam edge
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [x, y, r] of [[16, 12, 6], [28, 9, 7], [41, 12, 6]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    });

    make('sprites', 'prop_rubber_duck', 46, 44, (ctx) => {
      ctx.fillStyle = '#ffe052'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(22, 29, 15, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(28, 16, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f28d3b';
      ctx.beginPath(); ctx.ellipse(38, 17, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3d251e';
      ctx.beginPath(); ctx.arc(31, 14, 1.8, 0, Math.PI * 2); ctx.fill();
    });

    make('sprites', 'prop_bobber', 28, 32, (ctx) => {
      ctx.fillStyle = '#fffaf4'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(14, 18, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f05f6e';
      ctx.beginPath(); ctx.arc(14, 18, 9, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ee';
      ctx.fillRect(12.5, 4, 3, 6);
    });

    function drawFish(name, bodyA, bodyB, fin) {
      make('sprites', name, 64, 44, (ctx) => {
        ctx.fillStyle = fin; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(18, 22); ctx.lineTo(4, 10); ctx.lineTo(4, 34); ctx.closePath(); ctx.fill(); ctx.stroke();
        const g = ctx.createLinearGradient(14, 8, 56, 36);
        g.addColorStop(0, bodyA); g.addColorStop(1, bodyB);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(36, 22, 22, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(46, 19, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2d1e1c'; ctx.beginPath(); ctx.arc(47, 19, 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.ellipse(32, 16, 10, 3.5, -0.15, 0, Math.PI * 2); ctx.fill();
      });
    }
    drawFish('fish_common', '#ffb5c6', '#f27c9c', '#ffd6e2');
    drawFish('fish_koi', '#fffaf2', '#f26f4b', '#f79f79');
    drawFish('fish_rare', '#9ae4ff', '#62a4e8', '#d4f3ff');
    drawFish('fish_legend', '#fff0a3', '#f4a93b', '#ff8fb1');

    // ---------------------------------------------------------
    // 4. EXPANDED GARDEN DECORATIONS & FURNITURE
    // ---------------------------------------------------------
    make('sprites', 'deco_bench_wood', 132, 82, (ctx) => {
      ctx.fillStyle = '#8b5c3b'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.fillRect(20, 48, 8, 24); ctx.strokeRect(20, 48, 8, 24);
      ctx.fillRect(104, 48, 8, 24); ctx.strokeRect(104, 48, 8, 24);
      ctx.fillStyle = '#e3b582';
      rr(ctx, 12, 14, 108, 12, 5); ctx.fill(); ctx.stroke();
      rr(ctx, 12, 28, 108, 12, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cfa06e';
      rr(ctx, 10, 42, 112, 14, 6); ctx.fill(); ctx.stroke();
      heart(ctx, 66, 26, 6, '#f295ae');
    });

    make('sprites', 'deco_lantern_garden', 60, 120, (ctx) => {
      ctx.fillStyle = '#6c6870'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 20, 102, 20, 12, 4); ctx.fill(); ctx.stroke();
      ctx.fillRect(26, 36, 8, 68); ctx.strokeRect(26, 36, 8, 68);
      // Warm glow halo
      const hg = ctx.createRadialGradient(30, 26, 2, 30, 26, 28);
      hg.addColorStop(0, 'rgba(255, 232, 142, 0.72)');
      hg.addColorStop(1, 'rgba(255, 232, 142, 0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(30, 26, 28, 0, Math.PI * 2); ctx.fill();
      // Glass lantern
      ctx.fillStyle = '#fff0a8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 18, 16, 24, 24, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6c6870';
      ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(30, 4); ctx.lineTo(48, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    });

    make('sprites', 'deco_arch_flower', 196, 178, (ctx) => {
      ctx.strokeStyle = '#9c6844'; ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(24, 166); ctx.lineTo(24, 86);
      ctx.arc(98, 86, 74, Math.PI, 0, false);
      ctx.lineTo(172, 166);
      ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(18, 166); ctx.lineTo(18, 86); ctx.arc(98, 86, 80, Math.PI, 0, false); ctx.lineTo(178, 166); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(30, 166); ctx.lineTo(30, 86); ctx.arc(98, 86, 68, Math.PI, 0, false); ctx.lineTo(166, 166); ctx.stroke();
      // Lush sakura blossoms across arch
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        const bx = 98 + Math.cos(a) * 74;
        const by = 86 + Math.sin(a) * 74;
        ctx.fillStyle = i % 2 === 0 ? '#74b57c' : '#5e9d68';
        ctx.beginPath(); ctx.arc(bx, by + 4, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = i % 3 === 0 ? '#ffc4d6' : '#ff9ebb';
        ctx.beginPath(); ctx.arc(bx - 5, by - 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx + 6, by + 2, 7.5, 0, Math.PI * 2); ctx.fill();
      }
    });

    make('sprites', 'deco_fountain', 136, 126, (ctx) => {
      // Base pool
      ctx.fillStyle = '#e8dfd6'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(68, 92, 58, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6ec2e0';
      ctx.beginPath(); ctx.ellipse(68, 90, 48, 21, 0, 0, Math.PI * 2); ctx.fill();
      // Tiered column
      ctx.fillStyle = '#dfd4c9'; rr(ctx, 56, 46, 24, 44, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ebe2d9'; ctx.beginPath(); ctx.ellipse(68, 48, 28, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7cd1ed'; ctx.beginPath(); ctx.ellipse(68, 47, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
      // Sparkling water arcs
      ctx.strokeStyle = '#d4f5ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(68, 22); ctx.quadraticCurveTo(46, 30, 40, 82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(68, 22); ctx.quadraticCurveTo(90, 30, 96, 82); ctx.stroke();
      heart(ctx, 68, 22, 9, '#f29ab5', INK);
    });

    make('sprites', 'deco_swing', 148, 138, (ctx) => {
      ctx.strokeStyle = '#8b5c3b'; ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(18, 126); ctx.lineTo(32, 24);
      ctx.moveTo(130, 126); ctx.lineTo(116, 24);
      ctx.moveTo(22, 26); ctx.lineTo(126, 26);
      ctx.stroke();
      // Ropes
      ctx.strokeStyle = '#c89b6e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(52, 28); ctx.lineTo(52, 96); ctx.moveTo(96, 28); ctx.lineTo(96, 96); ctx.stroke();
      // Seat
      ctx.fillStyle = '#f3b7c8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      rr(ctx, 42, 92, 64, 14, 6); ctx.fill(); ctx.stroke();
      // Flowers on beam
      for (const [fx, col] of [[38, '#ffb6cc'], [56, '#fff3a8'], [92, '#ffb6cc'], [110, '#fff3a8']]) {
        ctx.fillStyle = '#6db073'; ctx.beginPath(); ctx.arc(fx, 26, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(fx, 22, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    });

    make('sprites', 'deco_tent', 176, 138, (ctx) => {
      // Cozy cream-pink A-frame glamping tent
      ctx.fillStyle = '#fff5e4'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(88, 18); ctx.lineTo(156, 122); ctx.lineTo(20, 122); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Pink flap stripes
      ctx.fillStyle = '#f49cb2';
      ctx.beginPath(); ctx.moveTo(88, 18); ctx.lineTo(118, 122); ctx.lineTo(58, 122); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Warm glowing interior
      ctx.fillStyle = '#ffd98e';
      ctx.beginPath(); ctx.moveTo(88, 62); ctx.lineTo(106, 122); ctx.lineTo(70, 122); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Bunting fairy lights
      for (const [lx, ly] of [[60, 44], [74, 34], [102, 34], [116, 44]]) {
        ctx.fillStyle = '#fff29c'; ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
      }
    });

    make('sprites', 'deco_flower_bed', 120, 74, (ctx) => {
      ctx.fillStyle = '#b98558'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      rr(ctx, 10, 26, 100, 38, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#75503a'; rr(ctx, 16, 30, 88, 22, 6); ctx.fill();
      const colors = ['#ffb3c6', '#ffe88a', '#cdb4ff', '#ff9ebb', '#ffffff'];
      for (let i = 0; i < 9; i++) {
        const fx = 24 + (i % 5) * 18 + (i >= 5 ? 9 : 0);
        const fy = i < 5 ? 28 : 40;
        ctx.fillStyle = '#5fa365'; ctx.beginPath(); ctx.arc(fx, fy + 4, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = colors[i % colors.length]; ctx.beginPath(); ctx.arc(fx, fy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f5be4e'; ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    });

    make('sprites', 'deco_fruit_tree', 156, 178, (ctx) => {
      // Trunk
      ctx.fillStyle = '#9c6842'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
      rr(ctx, 64, 102, 28, 66, 8); ctx.fill(); ctx.stroke();
      // Leafy canopy
      for (const [cx, cy, r, col] of [
        [52, 74, 34, '#5fa35b'], [104, 74, 34, '#5fa35b'], [78, 48, 40, '#72ba66'],
        [48, 56, 26, '#84cb72'], [108, 56, 26, '#6bb361'], [78, 72, 34, '#7ac46c'],
      ]) {
        ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Remove interior strokes softly by filling center canopy
      ctx.fillStyle = '#7ac46c';
      ctx.beginPath(); ctx.ellipse(78, 66, 48, 34, 0, 0, Math.PI * 2); ctx.fill();
      // Cute ripe oranges
      for (const [ox, oy] of [[52, 62], [74, 44], [98, 58], [66, 82], [90, 82], [112, 74], [46, 84]]) {
        ctx.fillStyle = '#ff9a3d'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, oy, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd08a'; ctx.beginPath(); ctx.arc(ox - 2, oy - 2, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    });

    // Extra cute star/heart sparkles not changing existing ones
    make('sprites', 'fx_fish_alert', 42, 46, (ctx) => {
      star(ctx, 21, 23, 19, '#ffe26a', '#c97e1c');
      ctx.fillStyle = '#d94558';
      rr(ctx, 18, 11, 6, 15, 3); ctx.fill();
      ctx.beginPath(); ctx.arc(21, 31, 3.2, 0, Math.PI * 2); ctx.fill();
    });

    return results;
  });

  const stats = [];
  for (const a of assets) {
    const outDir = a.folder === 'pets' ? PET_DIR : SPRITE_DIR;
    const outPath = path.join(outDir, `${a.name}.png`);
    const base64 = a.dataUrl.replace(/^data:image\/png;base64,/, '');
    const buf = Buffer.from(base64, 'base64');
    fs.writeFileSync(outPath, buf);
    stats.push({ name: a.name, size: `${a.w}x${a.h}`, kb: `${(buf.length / 1024).toFixed(1)} KB`, out: `game-assets/${a.folder}/${a.name}.png` });
  }

  // Merge into asset-stats.json
  const statsPath = path.resolve(process.cwd(), 'public', 'game-assets', 'asset-stats.json');
  let existing = [];
  try { existing = JSON.parse(fs.readFileSync(statsPath, 'utf8')); } catch {}
  const byName = new Map(existing.map((e) => [e.name, e]));
  for (const s of stats) byName.set(s.name, s);
  fs.writeFileSync(statsPath, JSON.stringify([...byName.values()], null, 2));

  console.log(`✓ Generated ${stats.length} v0.3.0 assets (pets, factories, barns, fishing, decor).`);
  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
