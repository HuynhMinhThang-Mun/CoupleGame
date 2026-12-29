/**
 * Together Garden Phase 2 — Standardized Visual QA & Performance Benchmark Capture
 * Usage:
 *   node scripts/phase2-visual-qa.mjs before
 *   node scripts/phase2-visual-qa.mjs after
 *
 * Captures deterministic camera views at 1280x720 desktop & 390x844 mobile with `?worldTime=day`,
 * measures real FPS / frame-time / sprite & texture metrics, and verifies 0 console/asset errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const TAG = process.argv[2] || 'before';
const OUT_DIR = path.resolve(process.cwd(), 'reports', 'phase2-visual-qa', TAG);
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4181;
const BASE_URL = `http://127.0.0.1:${PORT}/?worldTime=day`;
const QA_URL = `${BASE_URL}&qa=1`;

function startServer() {
  const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { stdio: 'pipe' }
  );
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    const onData = (chunk) => {
      if (String(chunk).includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', (c) => {
      if (String(c).includes('EADDRINUSE')) {
        clearTimeout(timer);
        reject(new Error(`Port ${PORT} already in use`));
      }
    });
    proc.on('error', reject);
  });
}

async function measureFrameStats(page, sampleMs = 1500) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        const start = last;
        function step(now) {
          deltas.push(now - last);
          last = now;
          if (now - start >= ms) {
            deltas.shift(); // discard first warm-up interval
            const avg = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
            const sorted = [...deltas].sort((a, b) => a - b);
            const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? avg;
            const fps = avg > 0 ? Math.round(1000 / avg) : 0;
            const dbg = window.__tgDebug?.getStats?.() ?? null;
            const mem = performance.memory
              ? { usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }
              : null;
            resolve({ frames: deltas.length, avgFrameMs: +avg.toFixed(2), p95FrameMs: +p95.toFixed(2), fps, dbg, mem });
          } else {
            requestAnimationFrame(step);
          }
        }
        requestAnimationFrame(step);
      }),
    sampleMs
  );
}

async function dragCam(page, dx, dy) {
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640 + dx, 360 + dy, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(350);
}

async function setCameraIfAvailable(page, x, y, zoom) {
  const ok = await page.evaluate(
    ({ x, y, zoom }) => {
      if (window.__tgDebug?.setCamera) {
        window.__tgDebug.setCamera(x, y, zoom);
        return true;
      }
      return false;
    },
    { x, y, zoom }
  );
  if (ok) await page.waitForTimeout(380);
  return ok;
}

async function enterDemo(page) {
  const btn = page.getByRole('button', { name: /Dạo thử|Chơi thử|Demo|2D/i }).first();
  await btn.waitFor({ timeout: 15000 });
  await btn.click();
  await page.locator('canvas').waitFor({ timeout: 15000 });
  await page.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
  await page.waitForTimeout(1600);
}

async function run() {
  const server = await startServer();
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const errors = [];
  const report = { tag: TAG, capturedAt: new Date().toISOString(), shots: {}, perf: {} };

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => { console.error('[pageerror]', err.message); errors.push(`[pageerror] ${err.message}`); });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (!txt.includes('favicon') && !txt.includes('ERR_NAME_NOT_RESOLVED')) {
          console.error('[console.error]', txt);
          errors.push(`[console.error] ${txt}`);
        }
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/game-assets/')) {
        errors.push(`[asset ${res.status()}] ${res.url()}`);
      }
    });

    await page.goto(QA_URL, { waitUntil: 'networkidle' });
    await enterDemo(page);

    // Performance measurement on default view
    report.perf.desktopDefault = await measureFrameStats(page, 1800);

    // 1. Default view (exact initial camera framing)
    await page.screenshot({ path: path.join(OUT_DIR, '01_default_yard.png') });
    report.shots['01_default_yard'] = 'default';

    // 2. Full farm overview (zoom out via HUD button 4x or exact setCamera)
    const hasDebug = await setCameraIfAvailable(page, 1280, 880, 0.5);
    if (!hasDebug) {
      const zoomOut = page.locator('button[aria-label="Thu nhỏ"]');
      for (let i = 0; i < 4; i++) {
        await zoomOut.click();
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(300);
    }
    report.perf.desktopOverview = await measureFrameStats(page, 1600);
    await page.screenshot({ path: path.join(OUT_DIR, '02_overview_yard.png') });
    report.shots['02_overview_yard'] = hasDebug ? 'cam(1280,880,0.5)' : 'zoomout-4x';

    if (hasDebug) {
      // 3. Cottage, front yard & pets close-up
      await setCameraIfAvailable(page, 690, 460, 1.15);
      await page.screenshot({ path: path.join(OUT_DIR, '03_cottage_pets.png') });

      // 4. Trees cluster (NW oak, pine, fruit tree, cottage garden)
      await setCameraIfAvailable(page, 310, 340, 1.1);
      await page.screenshot({ path: path.join(OUT_DIR, '04_trees_cluster.png') });

      // 5. Lotus pond & fishing dock close-up
      await setCameraIfAvailable(page, 360, 960, 1.12);
      await page.screenshot({ path: path.join(OUT_DIR, '05_pond_dock.png') });

      // 6. Farm plots & Barn storage close-up
      await setCameraIfAvailable(page, 1740, 1210, 1.05);
      await page.screenshot({ path: path.join(OUT_DIR, '06_farm_barn.png') });

      // 7. Artisan factories & courtyard
      await setCameraIfAvailable(page, 1800, 850, 1.0);
      await page.screenshot({ path: path.join(OUT_DIR, '07_factories_plaza.png') });

      // 8. Animal pens (layered fences & animals)
      await setCameraIfAvailable(page, 1690, 430, 1.0);
      await page.screenshot({ path: path.join(OUT_DIR, '08_animal_pens.png') });

      // 9. Occlusion check: avatar behind tree_oak_nw (245, 255) & beside cottage
      await page.evaluate(() => window.__tgDebug?.placeAvatar?.(245, 215));
      await setCameraIfAvailable(page, 260, 220, 1.35);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(OUT_DIR, '09_occlusion_tree.png') });

      // 10. Avatar behind cottage roof line & front of tree check
      await page.evaluate(() => window.__tgDebug?.placeAvatar?.(690, 375));
      await setCameraIfAvailable(page, 690, 360, 1.2);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(OUT_DIR, '10_occlusion_house.png') });

      // Restore avatar cleanly
      await page.evaluate(() => window.__tgDebug?.placeAvatar?.(690, 520));
    } else {
      // Fallback pan-based captures for unmodified BEFORE build
      await dragCam(page, 420, 260);
      await page.screenshot({ path: path.join(OUT_DIR, '03_cottage_pets.png') });
      await dragCam(page, -400, -180);
      await page.screenshot({ path: path.join(OUT_DIR, '05_pond_dock.png') });
    }

    // 11. House interior
    await page.locator('button', { hasText: /Vào nhà/i }).click();
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(OUT_DIR, '11_house_interior.png') });
    await ctx.close();

    // 12. Mobile Portrait (390x844)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (err) => errors.push(`[mobile pageerror] ${err.message}`));
    await mPage.goto(QA_URL, { waitUntil: 'networkidle' });
    await enterDemo(mPage);
    report.perf.mobilePortrait = await measureFrameStats(mPage, 1600);
    await mPage.screenshot({ path: path.join(OUT_DIR, '12_mobile_390.png') });
    await mCtx.close();

    report.errors = errors;
    fs.writeFileSync(path.join(OUT_DIR, 'metrics.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report.perf, null, 2));
    console.log(`✓ Saved QA shots to ${OUT_DIR}`);
  } finally {
    await browser.close();
    try { server.kill('SIGKILL'); } catch {}
    try { process.kill(server.pid); } catch {}
  }
  if (errors.length > 0) {
    console.error('QA Errors:', errors);
    process.exit(1);
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
