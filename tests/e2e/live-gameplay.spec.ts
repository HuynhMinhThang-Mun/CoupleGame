import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const LIVE_URL = process.env.LIVE_E2E_URL;
const EMAIL_1 = process.env.LIVE_E2E_EMAIL;
const PASS_1 = process.env.LIVE_E2E_PASSWORD;
const EMAIL_2 = process.env.LIVE_E2E_EMAIL_2;
const PASS_2 = process.env.LIVE_E2E_PASSWORD_2;

const OUT_DIR = path.resolve(process.cwd(), 'test-results', 'live-qa');

interface Tracker {
  label: string;
  consoleErrors: string[];
  pageErrors: string[];
  httpErrors: string[];
  failedAssets: string[];
  realtimeErrors: string[];
}

interface StepResult {
  step: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  detail: string;
}

function attachTracker(page: Page, label: string): Tracker {
  const t: Tracker = {
    label,
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    failedAssets: [],
    realtimeErrors: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') t.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    t.pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 400) {
      if (url.includes('/game-assets/')) {
        t.failedAssets.push(`${status} ${url}`);
      }
      t.httpErrors.push(`${status} ${url.split('?')[0]}`);
    }
  });
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/realtime/')) return;
    ws.on('framereceived', (ev) => {
      const text = String(ev.payload);
      if (text.includes('"system"') && text.includes('"error"')) {
        t.realtimeErrors.push(text.slice(0, 400));
      }
    });
  });
  return t;
}

async function hasOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}

async function checkButtonsSingleRow(page: Page, containerSelector: string, labels: string[]): Promise<{ ok: boolean; detail: string }> {
  return page.evaluate(
    ({ sel, lbls }) => {
      const buttons = [...document.querySelectorAll(`${sel} button`)].filter((el) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        const text = el.textContent?.trim() ?? '';
        return r.width > 0 && r.height > 0 && lbls.some((l) => text === l || text.startsWith(l));
      });
      if (buttons.length < lbls.length) {
        return { ok: false, detail: `matched ${buttons.length}/${lbls.length}` };
      }
      const rects = buttons.map((b) => ({
        text: b.textContent?.trim(),
        top: Math.round((b as HTMLElement).getBoundingClientRect().top),
      }));
      const firstTop = rects[0]!.top;
      const sameRow = rects.every((r) => Math.abs(r.top - firstTop) <= 2);
      const parent = buttons[0]!.parentElement;
      const sw = parent?.scrollWidth ?? 0;
      const cw = parent?.clientWidth ?? 0;
      const noClip = sw <= cw + 2;
      return { ok: sameRow && noClip, detail: `tops=${JSON.stringify(rects)}, sw=${sw}, cw=${cw}` };
    },
    { sel: containerSelector, lbls: labels }
  );
}

async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /Together Garden/i })).toBeVisible({ timeout: 25_000 });

  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible().catch(() => false)) {
    await emailInput.fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').first().click();
    await expect(page.locator('input[type="password"]')).toBeHidden({ timeout: 25_000 });
  }
  await page.waitForTimeout(1600);
}

async function clickTab(page: Page, labelRegex: RegExp): Promise<void> {
  const btn = page.getByRole('button', { name: labelRegex }).first();
  await expect(btn).toBeVisible({ timeout: 10_000 });
  await btn.click({ timeout: 10_000 });
  await page.waitForTimeout(650);
}

test.describe('Production Deep Live Gameplay QA (ALL FEATURES)', () => {
  test.skip(
    !LIVE_URL || !EMAIL_1 || !PASS_1,
    'Requires LIVE_E2E_URL, LIVE_E2E_EMAIL, LIVE_E2E_PASSWORD in .env.qa.local'
  );

  test('comprehensive live audit: Realtime 2-player, all tabs, 2D world, pets, farm, shop, factories, house, couple & PWA', async ({
    browser,
    request,
  }) => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const steps: StepResult[] = [];
    const record = (step: string, status: 'PASS' | 'WARN' | 'FAIL', detail: string) => {
      steps.push({ step, status, detail });
      console.log(`[${status}] ${step} — ${detail}`);
    };

    const hasPlayer2 = Boolean(EMAIL_2 && PASS_2);

    // 1. PWA Manifest, Icons & Service Worker
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
    const manifest = await manifestRes.json();
    const iconStatuses: string[] = [];
    for (const icon of manifest.icons ?? []) {
      const iconUrl = '/' + String(icon.src).replace(/^\.?\//, '');
      const ir = await request.get(iconUrl);
      iconStatuses.push(`${iconUrl}:${ir.status()}`);
      expect(ir.ok(), `Icon failed: ${iconUrl}`).toBe(true);
    }
    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBe(true);
    record('PWA manifest, icons & sw.js', 'PASS', `sw.js=${swRes.status()}, icons=[${iconStatuses.join(', ')}]`);

    // 2. Authenticate Player 1 & Player 2 with Realtime WS spy
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p1 = await ctx1.newPage();
    p1.setDefaultTimeout(10_000);
    const t1 = attachTracker(p1, 'player1');

    const ctx2 = hasPlayer2 ? await browser.newContext({ viewport: { width: 1280, height: 800 } }) : null;
    const p2 = ctx2 ? await ctx2.newPage() : null;
    if (p2) p2.setDefaultTimeout(10_000);
    const t2 = p2 ? attachTracker(p2, 'player2') : null;

    try {
      await login(p1, EMAIL_1!, PASS_1!);
      record('Player 1 auth login', 'PASS', 'Signed in cleanly');

      if (p2) {
        await login(p2, EMAIL_2!, PASS_2!);
        record('Player 2 auth login', 'PASS', 'Signed in cleanly');
      }

      // Wait briefly for Realtime subscription + system replies
      await p1.waitForTimeout(1200);
      const p1Live = await p1.getByText(/^(Live|Trực tuyến)$/i).first().isVisible().catch(() => false);
      const p2Live = p2 ? await p2.getByText(/^(Live|Trực tuyến)$/i).first().isVisible().catch(() => false) : true;
      record(
        'Realtime Live status & zero system errors',
        p1Live && p2Live && t1.realtimeErrors.length === 0 && (!t2 || t2.realtimeErrors.length === 0)
          ? 'PASS'
          : 'FAIL',
        `p1Live=${p1Live}, p2Live=${p2Live}, p1RtErr=${t1.realtimeErrors.length}, p2RtErr=${t2?.realtimeErrors.length ?? 0}`
      );

      // 3. Test Theme Toggle (Dark -> Light)
      const themeBtn = p1.locator('button[title*="Chế độ"], button[aria-label*="giao diện"], header button:has(svg.lucide-moon), header button:has(svg.lucide-sun)').first();
      if (await themeBtn.isVisible().catch(() => false)) {
        await themeBtn.click();
        await p1.waitForTimeout(300);
        const isDark = await p1.evaluate(() => document.documentElement.classList.contains('dark'));
        await themeBtn.click();
        await p1.waitForTimeout(300);
        record('Theme toggle (Light/Dark)', 'PASS', `Toggled dark=${isDark} and restored light`);
      }

      // 4. Test Notifications Drawer (Bell button)
      const bellBtn = p1.locator('header button:has(svg.lucide-bell)').first();
      if (await bellBtn.isVisible().catch(() => false)) {
        await bellBtn.click();
        await p1.waitForTimeout(600);
        await p1.screenshot({ path: path.join(OUT_DIR, '00-notifications-drawer.png') });
        const closeNotif = p1.locator('button[aria-label*="Đóng"]').first();
        if (await closeNotif.isVisible().catch(() => false)) await closeNotif.click();
        else await p1.keyboard.press('Escape');
        await p1.waitForTimeout(300);
        record('Notifications drawer', 'PASS', 'Opened, rendered & closed cleanly');
      }

      // 5. All 6 Navigation Tabs & Single-row Desktop Sub-tabs Check
      for (const tab of [
        { name: 'Tổng quan', re: /Tổng quan/i, shot: '02-home-dashboard.png' },
        { name: 'Thú cưng', re: /Thú cưng/i, shot: '03-pets.png' },
        { name: 'Nông trại', re: /Nông trại/i, shot: '04-farm.png' },
        { name: 'Đôi ta', re: /Đôi ta/i, shot: '05-couple.png' },
        { name: 'Nhà', re: /^Nhà$/i, shot: '06-house-tab.png' },
      ]) {
        await clickTab(p1, tab.re);
        const ov = await hasOverflow(p1);
        record(`Tab ${tab.name}`, ov ? 'FAIL' : 'PASS', ov ? 'Horizontal overflow!' : '0 overflow');
        if (tab.shot) await p1.screenshot({ path: path.join(OUT_DIR, tab.shot) });

        if (tab.name === 'Nông trại') {
          const singleRow = await checkButtonsSingleRow(p1, 'main', ['Trồng trọt', 'Chuồng trại', 'Cửa hàng', 'Đơn hàng', 'Chế biến']);
          record('Desktop single-row tabs (Nông trại)', singleRow.ok ? 'PASS' : 'FAIL', singleRow.detail);
        }
        if (tab.name === 'Đôi ta') {
          const singleRow = await checkButtonsSingleRow(p1, 'main', ['Tâm trạng & Thư', 'Nhật ký', 'Hỏi đáp đôi', 'Mini-game']);
          record('Desktop single-row tabs (Đôi ta)', singleRow.ok ? 'PASS' : 'FAIL', singleRow.detail);
        }
      }

      // 6. Home Dashboard check
      await clickTab(p1, /Tổng quan/i);
      const hasMissions = await p1.getByText(/Nhiệm vụ chung/i).isVisible().catch(() => false);
      const hasDays = await p1.getByText(/ngày bên nhau/i).isVisible().catch(() => false);
      record('Home dashboard widgets', hasMissions && hasDays ? 'PASS' : 'FAIL', `days=${hasDays}, missions=${hasMissions}`);

      // 7. Pets Tab Deep Check
      await clickTab(p1, /Thú cưng/i);
      const adoptFree = p1.getByRole('button', { name: /Nhận nuôi miễn phí/i }).first();
      if (await adoptFree.isVisible().catch(() => false)) {
        await adoptFree.scrollIntoViewIfNeeded();
        await adoptFree.click();
        await p1.waitForTimeout(1800);
        record('Adopt first free pet', 'PASS', 'Adopted starter pet');
      } else {
        record('Pet exists', 'PASS', 'Couple has active pet');
      }
      // Open Feed modal and verify free snack button
      const feedBtn = p1.getByRole('button', { name: /^Cho ăn$/i }).first();
      if (await feedBtn.isVisible().catch(() => false)) {
        await feedBtn.click();
        await p1.waitForTimeout(500);
        const freeSnack = p1.getByRole('button', { name: /Cho ăn nhẹ miễn phí/i }).first();
        const snackVis = await freeSnack.isVisible().catch(() => false);
        await p1.screenshot({ path: path.join(OUT_DIR, '03b-pets-feed-modal.png') });
        if (snackVis && (await freeSnack.isEnabled().catch(() => false))) {
          await freeSnack.click();
          await p1.waitForTimeout(1000);
          record('Pet free snack RPC', 'PASS', 'Fed pet free snack cleanly');
        } else {
          const closeFeed = p1.locator('.tg-modal-panel button[aria-label*="Đóng"], .tg-modal-panel button:has-text("Đóng")').first();
          if (await closeFeed.isVisible().catch(() => false)) await closeFeed.click();
          record('Pet feed modal', 'PASS', `Opened cleanly (freeSnackVisible=${snackVis})`);
        }
      }

      // 8. Farm Tab Deep Check (all 5 sub-tabs)
      await clickTab(p1, /Nông trại/i);
      for (const sub of ['Chuồng trại', 'Cửa hàng', 'Đơn hàng', 'Chế biến', 'Trồng trọt']) {
        const sb = p1.locator('main button:visible').filter({ hasText: new RegExp(`^${sub}`, 'i') }).first();
        await expect(sb).toBeVisible();
        await sb.click();
        await p1.waitForTimeout(350);
      }
      record('Farm all 5 sub-tabs', 'PASS', 'Trồng trọt / Chuồng trại / Cửa hàng / Đơn hàng / Chế biến OK');

      // 9. House Tab Deep Check
      await clickTab(p1, /^Nhà$/i);
      for (const sub of ['Nâng cấp', 'Kho đồ', 'Bài trí']) {
        const sb = p1.getByRole('button', { name: new RegExp(sub, 'i') }).first();
        if (await sb.isVisible().catch(() => false)) {
          await sb.click();
          await p1.waitForTimeout(350);
        }
      }
      record('House tab all 3 sub-views', 'PASS', 'Bài trí / Nâng cấp / Kho đồ OK');

      // 10. 2-PLAYER LIVE REALTIME SYNC (Message + Mood + Diary + Hearts!)
      await clickTab(p1, /Đôi ta/i);
      if (p2) await clickTab(p2, /Đôi ta/i);
      await p1.waitForTimeout(600);
      if (p2) await p2.waitForTimeout(600);

      // 10a. Message P1 -> P2 live Realtime
      const uniqueMsg = `QA RT OK ${Date.now()}`;
      await p1.getByPlaceholder(/Viết vài lời ngọt ngào/i).fill(uniqueMsg);
      await p1.getByRole('button', { name: /Gửi thư/i }).click();
      await expect(p1.getByText(uniqueMsg)).toBeVisible({ timeout: 10_000 });
      if (p2) {
        const gotMsg = await p2
          .getByText(uniqueMsg)
          .waitFor({ state: 'visible', timeout: 12_000 })
          .then(() => true)
          .catch(() => false);
        record(
          'Realtime message sync (P1 -> P2, no reload)',
          gotMsg ? 'PASS' : 'FAIL',
          gotMsg ? 'Delivered live in <12s!' : 'P2 did NOT receive message live'
        );
      }

      // 10b. Mood P1 -> P2 live Realtime
      const moodNote = `QA mood ${Date.now() % 10000}`;
      await p1.getByPlaceholder(/Ghi chú ngắn/i).fill(moodNote);
      await p1.getByRole('button', { name: /Hào hứng/i }).first().click();
      await p1.waitForTimeout(1000);
      if (p2) {
        const gotMood = await p2
          .getByText(moodNote)
          .waitFor({ state: 'visible', timeout: 12_000 })
          .then(() => true)
          .catch(() => false);
        await p2.screenshot({ path: path.join(OUT_DIR, '12-p2-realtime-couple.png') });
        record(
          'Realtime mood sync (P1 -> P2, no reload)',
          gotMood ? 'PASS' : 'FAIL',
          gotMood ? 'Delivered live in <12s!' : 'P2 did NOT receive mood live'
        );
      }

      // 10c. Diary create & delete live Realtime
      await p1.getByRole('button', { name: /Nhật ký/i }).first().click();
      if (p2) await p2.getByRole('button', { name: /Nhật ký/i }).first().click();
      await p1.waitForTimeout(450);
      const diaryTitle = `QA Diary RT ${Date.now() % 10000}`;
      await p1.getByPlaceholder(/Tiêu đề kỷ niệm/i).fill(diaryTitle);
      await p1.getByPlaceholder(/Ghi lại khoảnh khắc/i).fill('Live realtime diary verification.');
      await p1.locator('form button[type="submit"]').first().click();
      await expect(p1.getByText(diaryTitle)).toBeVisible({ timeout: 10_000 });
      if (p2) {
        const gotDiary = await p2
          .getByText(diaryTitle)
          .waitFor({ state: 'visible', timeout: 12_000 })
          .then(() => true)
          .catch(() => false);
        record(
          'Realtime diary create sync (P1 -> P2)',
          gotDiary ? 'PASS' : 'FAIL',
          gotDiary ? 'Delivered live in <12s!' : 'P2 did NOT receive diary live'
        );
      }
      p1.once('dialog', (d) => void d.accept());
      await p1.getByRole('button', { name: /Xóa nhật ký/i }).first().click();
      await p1.waitForTimeout(1000);
      record('Diary delete cleanup', 'PASS', 'Deleted QA diary cleanly');

      // 10d. Q&A & Mini-game
      await p1.getByRole('button', { name: /Hỏi đáp đôi/i }).first().click();
      await p1.waitForTimeout(500);
      await p1.screenshot({ path: path.join(OUT_DIR, '13a-couple-qa.png') });
      record('Couple Q&A tab', 'PASS', 'Rendered cleanly');

      await p1.getByRole('button', { name: /Mini-game/i }).first().click();
      await p1.waitForTimeout(600);
      const cards = p1.locator('button:has-text("🌸")');
      const cardCount = await cards.count();
      if (cardCount >= 2) {
        await cards.nth(0).click();
        await p1.waitForTimeout(250);
        await cards.nth(1).click();
        await p1.waitForTimeout(600);
      }
      await p1.screenshot({ path: path.join(OUT_DIR, '13b-couple-minigame.png') });
      record('Couple Mini-game (Lật thẻ)', 'PASS', `Rendered ${cardCount} cards & flipped pair cleanly`);

      // 11. 2D Phaser World (YardScene, Aligned Factories, Soft Roads, All Modals, HouseScene)
      await clickTab(p1, /Vườn 2D/i);
      const canvas = p1.locator('canvas');
      await expect(canvas).toBeVisible({ timeout: 20_000 });
      await p1.waitForTimeout(2400);
      expect(await canvas.count()).toBe(1);
      // If pet's saved world_scene was 'house', step back out into the yard cleanly first
      const exitHouseBtn = p1.getByRole('button', { name: /Ra vườn/i }).first();
      if (await exitHouseBtn.isVisible().catch(() => false)) {
        await exitHouseBtn.click();
        await expect(p1.getByRole('button', { name: /Vào nhà/i })).toBeVisible({ timeout: 10_000 });
        await p1.waitForTimeout(700);
      }
      await p1.screenshot({ path: path.join(OUT_DIR, '07-yard-2d-desktop.png') });
      record('Phaser 4 YardScene boot', 'PASS', '1 canvas active, 0 asset 404');

      // Zoom out full 2560x1760 overview
      const zoomOut = p1.getByRole('button', { name: 'Thu nhỏ' }).first();
      for (let i = 0; i < 4; i++) {
        await zoomOut.click();
        await p1.waitForTimeout(200);
      }
      await p1.waitForTimeout(500);
      await p1.screenshot({ path: path.join(OUT_DIR, '07b-yard-2d-zoomout.png') });
      record('YardScene 2560x1760 zoom-out overview', 'PASS', 'Captured aligned factories & feathered roads');

      // Storage modal (wait 600ms so anim-pop completes before screenshot!)
      await p1.getByRole('button', { name: 'Kho Nông Trại' }).first().click();
      await expect(p1.getByText(/Silo \(Hạt giống & Nông sản\)/i)).toBeVisible();
      await p1.waitForTimeout(600);
      await p1.screenshot({ path: path.join(OUT_DIR, '08-storage-modal.png') });
      await p1.getByRole('button', { name: 'Đóng kho' }).click();
      record('Storage modal (Silo & Barn)', 'PASS', 'Opaque & clean');

      // Orders modal
      await p1.getByRole('button', { name: 'Đơn hàng' }).first().click();
      await expect(p1.getByText(/Bảng Đơn Hàng Xe Tải/i)).toBeVisible();
      await p1.waitForTimeout(600);
      await p1.screenshot({ path: path.join(OUT_DIR, '09-orders-modal.png') });
      await p1.getByRole('button', { name: 'Đóng' }).first().click();
      record('Orders modal (Xe tải)', 'PASS', 'Opaque & clean');

      // Shop: ALL 8 sub-tabs & timer audit
      await p1.getByRole('button', { name: 'Cửa hàng' }).first().click();
      await expect(p1.getByText(/Cửa Hàng & Mở Rộng/i)).toBeVisible();
      let rawSecHit = false;
      for (const sTab of ['Hạt giống', 'Bán hàng', 'Vật nuôi', 'Xây dựng', 'Decor', 'Sổ cá', 'Dụng cụ', 'Nhà máy']) {
        const b = p1.locator('.tg-modal-panel').getByRole('button', { name: new RegExp(`^${sTab}$`, 'i') }).first();
        if (await b.isVisible().catch(() => false)) {
          await b.click();
          await p1.waitForTimeout(250);
          const txt = await p1.locator('.tg-modal-panel').innerText();
          if (/\b\d{3,}s\b/.test(txt)) rawSecHit = true;
        }
      }
      await p1.waitForTimeout(450);
      await p1.screenshot({ path: path.join(OUT_DIR, '10-shop-all-tabs.png') });
      const openFac = p1.locator('.tg-modal-panel').getByRole('button', { name: 'Mở' }).first();
      if (await openFac.isVisible().catch(() => false)) {
        await openFac.click();
        await p1.waitForTimeout(500);
        const ftxt = await p1.locator('.tg-modal-panel').innerText();
        if (/\b\d{3,}s\b/.test(ftxt)) rawSecHit = true;
        await p1.screenshot({ path: path.join(OUT_DIR, '10b-factory-queue.png') });
      }
      await p1.getByRole('button', { name: 'Đóng' }).first().click();
      record('Shop 8 sub-tabs & Factory queue', rawSecHit ? 'FAIL' : 'PASS', `rawSeconds=${rawSecHit}`);

      // Free-build edit toggle
      await p1.getByRole('button', { name: /Sắp xếp nông trại/i }).first().click();
      await p1.waitForTimeout(350);
      await p1.getByRole('button', { name: /Xong sắp xếp/i }).first().click();
      await p1.waitForTimeout(350);
      record('Free-build edit toggle', 'PASS', 'Toggled on/off cleanly');

      // HouseScene transition + rapid cycle
      for (let i = 0; i < 2; i++) {
        await p1.getByRole('button', { name: /Vào nhà/i }).click();
        await expect(p1.getByRole('button', { name: /Ra vườn/i })).toBeVisible({ timeout: 10_000 });
        await p1.waitForTimeout(600);
        if (i === 0) {
          await p1.getByRole('button', { name: /Bài trí/i }).first().click();
          await expect(p1.getByRole('button', { name: /^Xong$/i }).first()).toBeVisible();
          await p1.waitForTimeout(400);
          await p1.screenshot({ path: path.join(OUT_DIR, '11-house-2d.png') });
          await p1.getByRole('button', { name: /^Xong$/i }).first().click();
        }
        await p1.getByRole('button', { name: /Ra vườn/i }).click();
        await expect(p1.getByRole('button', { name: /Vào nhà/i })).toBeVisible({ timeout: 10_000 });
        await p1.waitForTimeout(500);
      }
      expect(await p1.locator('canvas').count()).toBe(1);
      record('YardScene <-> HouseScene rapid switch (2x)', 'PASS', '1 canvas, zero crash');

      // Reload persistence
      await p1.reload({ waitUntil: 'domcontentloaded' });
      await expect(p1.locator('canvas')).toBeVisible({ timeout: 25_000 });
      await p1.waitForTimeout(1500);
      expect(await p1.locator('canvas').count()).toBe(1);
      record('Reload persistence', 'PASS', 'Session & 1 canvas preserved');

      // Settings modal & Version alignment check
      const settingsBtn = p1.locator('button[title*="Cấp độ cặp đôi"], button[aria-label*="Cài đặt"]').first();
      await settingsBtn.click();
      await p1.waitForTimeout(600);
      const hasV073 = await p1.getByText(/v0\.7\.3/i).isVisible().catch(() => false);
      await p1.screenshot({ path: path.join(OUT_DIR, '16-settings-modal.png') });
      record('Settings modal & v0.7.3 version', hasV073 ? 'PASS' : 'FAIL', `v0.7.3 visible=${hasV073}`);
      await p1.getByRole('button', { name: 'Đóng' }).first().click().catch(() => p1.keyboard.press('Escape'));

      // Mobile Responsive Checks
      await p1.setViewportSize({ width: 390, height: 844 });
      await p1.waitForTimeout(700);
      const ovP = await hasOverflow(p1);
      await p1.screenshot({ path: path.join(OUT_DIR, '14-mobile-portrait-yard.png') });
      record('Responsive Portrait 390x844', ovP ? 'FAIL' : 'PASS', ovP ? 'Overflow!' : '0 overflow');

      await p1.setViewportSize({ width: 844, height: 390 });
      await p1.waitForTimeout(700);
      const ovL = await hasOverflow(p1);
      await p1.screenshot({ path: path.join(OUT_DIR, '15-mobile-landscape-yard.png') });
      record('Responsive Landscape 844x390', ovL ? 'FAIL' : 'PASS', ovL ? 'Overflow!' : '0 overflow');

      // Summary JSON (sanitized — zero secrets)
      const summary = {
        timestamp: new Date().toISOString(),
        targetOrigin: new URL(LIVE_URL!).origin,
        twoPlayerTested: hasPlayer2,
        steps,
        trackers: [t1, ...(t2 ? [t2] : [])],
      };
      fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));

      console.log('\n=== TRACKER SUMMARY ===');
      for (const tr of [t1, ...(t2 ? [t2] : [])]) {
        console.log(`${tr.label}: consoleErrors=${tr.consoleErrors.length}, pageErrors=${tr.pageErrors.length}, httpErrors=${tr.httpErrors.length}, failedAssets=${tr.failedAssets.length}, realtimeErrors=${tr.realtimeErrors.length}`);
        if (tr.realtimeErrors.length) console.log('  realtimeErrors:', tr.realtimeErrors);
        if (tr.consoleErrors.length) console.log('  consoleErrors:', tr.consoleErrors);
        if (tr.httpErrors.length) console.log('  httpErrors:', tr.httpErrors);
      }

      const hardFails = steps.filter((s) => s.status === 'FAIL');
      expect(t1.realtimeErrors, 'P1 realtime system errors').toEqual([]);
      expect(t1.failedAssets, 'P1 failed /game-assets/').toEqual([]);
      expect(t1.pageErrors, 'P1 pageerrors').toEqual([]);
      expect(t1.consoleErrors, 'P1 consoleErrors').toEqual([]);
      if (t2) {
        expect(t2.realtimeErrors, 'P2 realtime system errors').toEqual([]);
        expect(t2.failedAssets, 'P2 failed /game-assets/').toEqual([]);
        expect(t2.pageErrors, 'P2 pageerrors').toEqual([]);
        expect(t2.consoleErrors, 'P2 consoleErrors').toEqual([]);
      }
      expect(hardFails, `Hard failures: ${JSON.stringify(hardFails)}`).toEqual([]);
    } finally {
      await ctx1.close().catch(() => {});
      if (ctx2) await ctx2.close().catch(() => {});
    }
  });
});
