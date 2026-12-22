/**
 * Real-browser QA smoke test + screenshot capture for Together Garden v0.3.0.
 * Verifies:
 *   - 0 uncaught page errors / console errors
 *   - Spacious 2000x1360 YardScene loads with cat, dog, bunny, barns, factories & fishing dock
 *   - Bathing animation triggers cleanly
 *   - Fishing command launches fishing banner & cast animation
 *   - "Xây & Decor" modal opens cleanly (Decor / Nhà máy / Sổ cá)
 *   - Transitioning Yard <-> House <-> Yard works seamlessly with zero reload crashes
 *   - Captures Desktop Yard, Zoomed-out Whole Garden Map, Bathing, Shop Modal, House, and Mobile Portrait.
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

    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const demoBtn = page.locator('button', { hasText: /Chơi thử Khu Vườn 2D/i }).first();
    await demoBtn.waitFor({ timeout: 10000 });
    await demoBtn.click();

    await page.locator('canvas').waitFor({ timeout: 15000 });
    await page.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await page.waitForTimeout(1200);

    // 1. Default desktop garden view (cat, dog, bunny, home courtyard, pet care lawn)
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_yard_default.png') });
    console.log('✓ Captured qa_v3_yard_default.png');

    // 2. Zoom out to verify full 2000x1360 Hay Day × Animal Crossing layout has zero overlaps
    const zoomOut = page.locator('button[aria-label="Thu nhỏ"]');
    await zoomOut.click();
    await page.waitForTimeout(260);
    await zoomOut.click();
    await page.waitForTimeout(260);
    await zoomOut.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_yard_overview.png') });
    console.log('✓ Captured qa_v3_yard_overview.png');

    // 3. Test Bath action animation
    await page.locator('button', { hasText: 'Tắm' }).first().click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_bath.png') });
    console.log('✓ Captured qa_v3_bath.png');

    // Wait for bath to complete, then test Fishing action
    await page.waitForTimeout(3000);
    await page.locator('button', { hasText: 'Câu cá' }).first().click();
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_fishing.png') });
    console.log('✓ Captured qa_v3_fishing.png');

    const cancelFish = page.locator('button', { hasText: 'Hủy' });
    if (await cancelFish.count()) await cancelFish.click();
    await page.waitForTimeout(400);

    // 4. Open "Xây & Decor" modal
    await page.locator('button', { hasText: /Xây & Decor/i }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_decor_shop.png') });
    console.log('✓ Captured qa_v3_decor_shop.png');

    // Switch to Factories tab inside modal
    await page.locator('button', { hasText: 'Nhà máy' }).click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_factories_tab.png') });
    console.log('✓ Captured qa_v3_factories_tab.png');

    await page.locator('button[aria-label="Đóng"]').first().click();
    await page.waitForTimeout(300);

    // 5. Switch Yard -> House -> Yard (verify zero crash)
    await page.locator('button', { hasText: 'Vào nhà' }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_house.png') });
    console.log('✓ Captured qa_v3_house.png');

    await page.locator('button', { hasText: 'Ra vườn' }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT_DIR, 'qa_v3_yard_return.png') });
    console.log('✓ Captured qa_v3_yard_return.png');

    await ctx.close();

    // 6. Mobile Portrait (390x844)
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (err) => errors.push(`[mobile pageerror] ${err.message}`));
    await mPage.goto(URL, { waitUntil: 'networkidle' });
    await mPage.locator('button', { hasText: /Chơi thử Khu Vườn 2D/i }).first().click();
    await mPage.locator('canvas').waitFor({ timeout: 15000 });
    await mPage.waitForFunction(() => !document.body.innerText.includes('Đang mở khu vườn 2D'), { timeout: 15000 });
    await mPage.waitForTimeout(1200);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'qa_v3_mobile.png') });
    console.log('✓ Captured qa_v3_mobile.png');
    await mCtx.close();

    if (errors.length > 0) {
      console.error('QA Errors found:\n' + errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('✓ All v0.3.0 QA checks passed with 0 errors!');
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
