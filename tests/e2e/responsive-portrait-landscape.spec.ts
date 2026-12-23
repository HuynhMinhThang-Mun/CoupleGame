import { test, expect, type Page } from '@playwright/test';

const PORTRAIT_VIEWPORTS = [
  { width: 360, height: 640, name: '360x640' },
  { width: 375, height: 667, name: '375x667' },
  { width: 390, height: 844, name: '390x844' },
  { width: 393, height: 852, name: '393x852' },
  { width: 412, height: 915, name: '412x915' },
];

const LANDSCAPE_VIEWPORTS = [
  { width: 640, height: 360, name: '640x360' },
  { width: 667, height: 375, name: '667x375' },
  { width: 844, height: 390, name: '844x390' },
  { width: 915, height: 412, name: '915x412' },
];

const DESKTOP_VIEWPORTS = [{ width: 1280, height: 800, name: '1280x800' }];

async function enterDemoWorld(page: Page) {
  await page.goto('/');
  const demoBtn = page.getByRole('button', { name: /Chơi thử|Demo|2D/i }).first();
  await expect(demoBtn).toBeVisible();
  await demoBtn.click();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
}

async function assertHudInViewport(page: Page, vp: { width: number; height: number; name: string }) {
  const report = await page.evaluate(({ w, h }) => {
    const htmlOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const canvases = document.querySelectorAll('canvas').length;
    const root = document.querySelector('[data-layout-mode]');
    const layoutMode = root?.getAttribute('data-layout-mode') ?? null;

    const issues: string[] = [];
    const buttons = Array.from(document.querySelectorAll('button')).filter((btn) => {
      const style = window.getComputedStyle(btn);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = btn.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });

    for (const btn of buttons) {
      // Allow buttons inside horizontally scrollable strips as long as the scroll container fits in viewport
      let insideScroller = false;
      let p = btn.parentElement;
      while (p) {
        const ps = window.getComputedStyle(p);
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
          const pr = p.getBoundingClientRect();
          if (pr.left < -1 || pr.right > w + 1 || pr.top < -1 || pr.bottom > h + 1) {
            issues.push(`scroller-out: ${p.className.slice(0, 60)} (${Math.round(pr.left)},${Math.round(pr.top)},${Math.round(pr.right)},${Math.round(pr.bottom)})`);
          }
          insideScroller = true;
          break;
        }
        p = p.parentElement;
      }

      const r = btn.getBoundingClientRect();
      const label = (btn.getAttribute('aria-label') || btn.textContent || '').trim().slice(0, 30);
      if (r.top < -1 || r.bottom > h + 1) {
        issues.push(`btn-y-clip: "${label}" top=${Math.round(r.top)} bottom=${Math.round(r.bottom)} h=${h}`);
      }
      if (!insideScroller && (r.left < -1 || r.right > w + 1)) {
        issues.push(`btn-x-clip: "${label}" left=${Math.round(r.left)} right=${Math.round(r.right)} w=${w}`);
      }
    }

    const canvas = document.querySelector('canvas');
    const cr = canvas?.getBoundingClientRect();
    const canvasOk = Boolean(cr && cr.width >= w - 2 && cr.height >= h - 2);

    return { htmlOverflow, canvases, layoutMode, issues, canvasOk, canvasRect: cr ? { w: Math.round(cr.width), h: Math.round(cr.height) } : null };
  }, { w: vp.width, h: vp.height });

  expect(report.htmlOverflow, `${vp.name}: horizontal overflow`).toBe(false);
  expect(report.canvases, `${vp.name}: single canvas invariant`).toBe(1);
  expect(report.canvasOk, `${vp.name}: canvas matches viewport (${JSON.stringify(report.canvasRect)})`).toBe(true);
  expect(report.issues, `${vp.name}: HUD bounds issues`).toEqual([]);

  return report.layoutMode;
}

test.describe('Responsive Mobile Portrait & Landscape Gameplay', () => {
  test('adapts seamlessly across all portrait, landscape & desktop viewports with zero clipping', async ({ page }, testInfo) => {
    // Run this matrix once under desktop-chrome project so we cover every explicit size deterministically
    test.skip(testInfo.project.name !== 'desktop-chrome', 'Runs explicit multi-viewport matrix once');
    test.setTimeout(90000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedAssets: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/game-assets/')) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await enterDemoWorld(page);

    // 1. Check all Portrait viewports
    for (const vp of PORTRAIT_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      const mode = await assertHudInViewport(page, vp);
      expect(mode, `${vp.name} should use portrait mode`).toBe('portrait');

      if (vp.name === '360x640' || vp.name === '390x844') {
        await page.screenshot({ path: `test-results/responsive/portrait-${vp.name}.png` });
      }
    }

    // 2. Check all Landscape viewports (physical rotation simulation, no reload!)
    for (const vp of LANDSCAPE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(300);
      const mode = await assertHudInViewport(page, vp);
      expect(mode, `${vp.name} should use landscape mode`).toBe('landscape');

      // Verify left rail (pet controls) and right rail (zoom controls) placement
      const railPositions = await page.evaluate(() => {
        const feedBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          (b.textContent || '').includes('Cho ăn')
        );
        const zoomBtn = document.querySelector('button[aria-label="Phóng to"]');
        return {
          feedRight: feedBtn?.getBoundingClientRect().right ?? 0,
          zoomLeft: zoomBtn?.getBoundingClientRect().left ?? 0,
          w: window.innerWidth,
        };
      });
      expect(railPositions.feedRight, `${vp.name}: care buttons on left rail`).toBeLessThan(railPositions.w * 0.4);
      expect(railPositions.zoomLeft, `${vp.name}: zoom buttons on right rail`).toBeGreaterThan(railPositions.w * 0.6);

      if (vp.name === '640x360' || vp.name === '844x390') {
        await page.screenshot({ path: `test-results/responsive/landscape-${vp.name}.png` });
      }
    }

    // 3. Open Station Tray, Shop, Orders, Storage modals in compact 640x360 Landscape
    await page.setViewportSize({ width: 640, height: 360 });
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /Trạm dụng cụ/i }).click();
    await expect(page.getByText(/Trạm Dụng Cụ Nông Trại/i)).toBeVisible();
    await page.screenshot({ path: 'test-results/responsive/landscape-640x360-station.png' });
    await page.getByRole('button', { name: 'Đóng trạm' }).click();

    await page.getByRole('button', { name: 'Cửa hàng' }).click();
    await expect(page.getByText(/Cửa Hàng & Mở Rộng/i)).toBeVisible();
    await page.waitForTimeout(320);
    const shopPanel = page.locator('.tg-modal-panel').first();
    const shopBox = await shopPanel.boundingBox();
    expect(shopBox).not.toBeNull();
    expect(shopBox!.y).toBeGreaterThanOrEqual(-1);
    expect(shopBox!.y + shopBox!.height).toBeLessThanOrEqual(361);
    await page.screenshot({ path: 'test-results/responsive/landscape-640x360-shop.png' });
    await page.getByRole('button', { name: 'Đóng' }).first().click();

    // 4. Switch YardScene -> HouseScene in Landscape, then rotate back to Portrait
    await page.getByRole('button', { name: /Vào nhà/i }).click();
    await expect(page.getByRole('button', { name: /Ra vườn/i })).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(600);
    await assertHudInViewport(page, { width: 640, height: 360, name: 'house-640x360' });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await assertHudInViewport(page, { width: 844, height: 390, name: 'house-844x390' });
    await page.screenshot({ path: 'test-results/responsive/landscape-844x390-house.png' });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await assertHudInViewport(page, { width: 390, height: 844, name: 'house-390x844' });
    await page.screenshot({ path: 'test-results/responsive/portrait-390x844-house.png' });

    // Switch back to YardScene and check Desktop viewport
    await page.getByRole('button', { name: /Ra vườn/i }).click();
    await expect(page.getByRole('button', { name: /Vào nhà/i })).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(600);

    for (const vp of DESKTOP_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(300);
      const mode = await assertHudInViewport(page, vp);
      expect(mode).toBe('portrait'); // wide desktop keeps bottom dock + mid-right zoom
      await page.screenshot({ path: `test-results/responsive/desktop-${vp.name}.png` });
    }

    // Check Station Tray in narrow 360x640 Portrait
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /Dụng cụ|Trạm dụng cụ/i }).click();
    await expect(page.getByText(/Trạm Dụng Cụ Nông Trại/i)).toBeVisible();
    await page.waitForTimeout(320);
    await assertHudInViewport(page, { width: 360, height: 640, name: 'portrait-360x640-station' });
    await page.screenshot({ path: 'test-results/responsive/portrait-360x640-station.png' });
    await page.getByRole('button', { name: 'Đóng trạm' }).click();

    // Verify Shop modal bounds on 360x640 Portrait
    await page.getByRole('button', { name: 'Cửa hàng' }).click();
    await expect(page.getByText(/Cửa Hàng & Mở Rộng/i)).toBeVisible();
    await page.waitForTimeout(320);
    const pShopBox = await page.locator('.tg-modal-panel').first().boundingBox();
    expect(pShopBox).not.toBeNull();
    expect(pShopBox!.y).toBeGreaterThanOrEqual(-1);
    expect(pShopBox!.y + pShopBox!.height).toBeLessThanOrEqual(641);
    await page.screenshot({ path: 'test-results/responsive/portrait-360x640-shop.png' });
    await page.getByRole('button', { name: 'Đóng' }).first().click();

    expect(failedAssets).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('root document never creates nested html/body scroll containers that block vertical swipe', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chrome', 'Runs once');
    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Together Garden/i })).toBeVisible();

    const scrollCheck = await page.evaluate(() => {
      const htmlStyle = window.getComputedStyle(document.documentElement);
      const bodyStyle = window.getComputedStyle(document.body);
      return {
        htmlOverflowX: htmlStyle.overflowX,
        htmlOverflowY: htmlStyle.overflowY,
        bodyOverflowX: bodyStyle.overflowX,
        bodyOverflowY: bodyStyle.overflowY,
        scrollingElementIsHtml: document.scrollingElement === document.documentElement,
      };
    });

    expect(scrollCheck.htmlOverflowY).toBe('visible');
    expect(scrollCheck.bodyOverflowY).toBe('visible');
    expect(scrollCheck.scrollingElementIsHtml).toBe(true);

    // Inject tall scrollable content inside an .tg-app-shell check to confirm native viewport scrolling works
    await page.evaluate(() => {
      const filler = document.createElement('div');
      filler.className = 'tg-app-shell';
      filler.style.height = '1800px';
      filler.id = '__scroll_test_filler';
      document.body.appendChild(filler);
    });
    await page.mouse.move(195, 320);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(150);
    const scrolledY = await page.evaluate(() => window.scrollY);
    expect(scrolledY).toBeGreaterThan(200);
    await page.evaluate(() => document.getElementById('__scroll_test_filler')?.remove());
  });
});
