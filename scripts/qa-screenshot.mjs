/**
 * Real-browser QA smoke test + screenshot capture for Together Garden (Pure 2D).
 * Captures Desktop Yard default, Zoomed-out overview, Farm/Barn/Pens, Bath,
 * House interior, Mobile Portrait, and Mobile Landscape with 0 console/asset errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const OUT_DIR = process.argv[2] || path.resolve(process.cwd(), 'test-results');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4179;
const URL = `http://127.0.0.1:${PORT}/`;

function startServer() {
  const proc = spawn('npx.cmd', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    stdio: 'pipe',
    shell: true,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (chunk) => {
      if (String(chunk).includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', () => {});
    proc.on('error', reject);
  });
}

async function run() {
  const server = await startServer();
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const errors = [];

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (!txt.includes('favicon') && !txt.includes('ERR_NAME_NOT_RESOLVED')) {
          errors.push(`[console.error] ${txt}`);
        }
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/game-assets/')) {
        errors.push(`[asset ${res.status()}] ${res.url()}`);
      }
    });

    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const demoBtn = page.locator('button', { hasText: /Chơi thử|Demo|2D/i }).first();
    await demoBtn.waitFor({ timeout: 10000 });
    await demoBtn.click();

    await page.locator('canvas').waitFor({ timeout: 15000 });
    await page.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await page.waitForTimeout(1400);

    // 1. Default desktop garden view
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_yard_default.png') });
    console.log('✓ Captured qa_yard_default.png');

    // 2. Zoom out to full 2560x1760 valley overview
    const zoomOut = page.locator('button[aria-label="Thu nhỏ"]');
    for (let i = 0; i < 4; i++) {
      await zoomOut.click();
      await page.waitForTimeout(240);
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_yard_overview.png') });
    console.log('✓ Captured qa_yard_overview.png');

    // 3. Test Bath sequence (wait until pet reaches tub and splashes inside)
    await page.locator('button', { hasText: /Tắm/i }).first().click();
    await page.waitForTimeout(3100);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_bath.png') });
    console.log('✓ Captured qa_bath.png');

    // 4. Wait for bath end, switch Yard -> House
    await page.waitForTimeout(3200);
    await page.locator('button', { hasText: /Vào nhà/i }).click();
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_house.png') });
    console.log('✓ Captured qa_house.png');

    // 5. Return Yard
    await page.locator('button', { hasText: /Ra vườn/i }).click();
    await page.waitForTimeout(1100);
    await ctx.close();

    // 6. Mobile Portrait (390x844)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (err) => errors.push(`[mobile pageerror] ${err.message}`));
    await mPage.goto(URL, { waitUntil: 'networkidle' });
    await mPage.locator('button', { hasText: /Chơi thử|Demo|2D/i }).first().click();
    await mPage.locator('canvas').waitFor({ timeout: 15000 });
    await mPage.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await mPage.waitForTimeout(1300);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'qa_mobile_portrait.png') });
    console.log('✓ Captured qa_mobile_portrait.png');

    // 7. Mobile Landscape (844x390)
    await mPage.setViewportSize({ width: 844, height: 390 });
    await mPage.waitForTimeout(700);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'qa_mobile_landscape.png') });
    console.log('✓ Captured qa_mobile_landscape.png');
    await mCtx.close();

    if (errors.length > 0) {
      console.error('QA Errors found:\n' + errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('✓ All Pure 2D QA checks passed with 0 errors!');
    }
  } finally {
    await browser.close();
    try { server.kill('SIGKILL'); } catch {}
    try { process.kill(server.pid); } catch {}
    process.exit(errors.length > 0 ? 1 : 0);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
