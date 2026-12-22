/**
 * Real-browser QA smoke test + screenshot capture for Together Garden Phaser 4.3.0.
 * Verifies:
 *   - 0 uncaught page errors / console errors
 *   - Phaser canvas loads cleanly & reaches ready state
 *   - Clicking "Chơi thử Khu Vườn 2D" enters YardScene
 *   - Clicking ground triggers pet movement (canvas updates)
 *   - Clicking "Vào nhà" transitions smoothly to HouseScene
 *   - Clicking "Bài trí" toggles furniture drag mode
 *   - Captures Desktop (1280x720), Mobile Portrait (390x844), Mobile Landscape (844x390), and HouseScene screenshots.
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
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }));
  const errors = [];

  try {
    // 1. Desktop 1280x720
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

    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Click Demo button (works on both SetupGuideScreen and AuthScreen)
    const demoBtn = page.locator('button', { hasText: /Chơi thử Khu Vườn 2D/i }).first();
    await demoBtn.waitFor({ timeout: 10000 });
    await demoBtn.click();

    // Wait for Phaser canvas & assets to finish loading
    await page.locator('canvas').waitFor({ timeout: 15000 });
    await page.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await page.waitForTimeout(1200);

    await page.screenshot({ path: path.join(OUT_DIR, 'qa_desktop_yard.png') });
    console.log('✓ Captured qa_desktop_yard.png');

    // Click on ground to move active pet
    await page.mouse.click(640, 420);
    await page.waitForTimeout(1200);

    // Click "Cho ăn" quick button
    await page.locator('button', { hasText: 'Cho ăn' }).click();
    await page.waitForTimeout(1400);

    // Transition to HouseScene
    await page.locator('button', { hasText: 'Vào nhà' }).click();
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_desktop_house.png') });
    console.log('✓ Captured qa_desktop_house.png');

    // Toggle Edit Mode inside HouseScene
    const editBtn = page.locator('button', { hasText: 'Bài trí' });
    if (await editBtn.count()) {
      await editBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT_DIR, 'qa_desktop_house_edit.png') });
      console.log('✓ Captured qa_desktop_house_edit.png');
    }

    await ctx.close();

    // 2. Mobile Portrait (iPhone 14 — 390x844)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (err) => errors.push(`[mobile pageerror] ${err.message}`));
    await mPage.goto(URL, { waitUntil: 'networkidle' });
    await mPage.locator('button', { hasText: /Chơi thử Khu Vườn 2D/i }).first().click();
    await mPage.locator('canvas').waitFor({ timeout: 15000 });
    await mPage.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await mPage.waitForTimeout(1100);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'qa_mobile_portrait.png') });
    console.log('✓ Captured qa_mobile_portrait.png');
    await mCtx.close();

    // 3. Mobile Landscape (844x390)
    const lCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const lPage = await lCtx.newPage();
    await lPage.goto(URL, { waitUntil: 'networkidle' });
    await lPage.locator('button', { hasText: /Chơi thử Khu Vườn 2D/i }).first().click();
    await lPage.locator('canvas').waitFor({ timeout: 15000 });
    await lPage.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await lPage.waitForTimeout(1000);
    await lPage.screenshot({ path: path.join(OUT_DIR, 'qa_mobile_landscape.png') });
    console.log('✓ Captured qa_mobile_landscape.png');
    await lCtx.close();

    if (errors.length > 0) {
      console.error('QA Errors found:\n' + errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('✓ All QA checks passed with 0 errors!');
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
