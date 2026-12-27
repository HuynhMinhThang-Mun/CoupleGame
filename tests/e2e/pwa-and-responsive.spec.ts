import { test, expect } from '@playwright/test';

test.describe('Together Garden PWA Smoke & Responsive Checks', () => {
  test('renders cleanly with zero console errors and no horizontal overflow', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Together Garden/i })).toBeVisible();

    // Ensure no horizontal scroll overflow on Android/iOS/Desktop viewports
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    // Works honestly whether Supabase env vars are configured (AuthScreen) or not (SetupGuideScreen)
    const isAuthScreen = await page.locator('input[type="email"]').isVisible().catch(() => false);
    if (isAuthScreen) {
      await expect(page.locator('input[type="password"]')).toBeVisible();
      await expect(page.locator('button[type="submit"]').first()).toBeVisible();
    } else {
      await expect(page.getByText(/VITE_SUPABASE_URL/)).toBeVisible();
      await expect(page.getByText(/VITE_SUPABASE_ANON_KEY/)).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('interactive 2D farm world boots with orders, delivery truck, shop & factory queue', async ({ page }, testInfo) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedAssets: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/game-assets/')) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');
    const demoBtn = page.getByRole('button', { name: /Dạo thử|Chơi thử|Demo|2D/i }).first();
    await expect(demoBtn).toBeVisible();
    await demoBtn.click();

    await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 });
    // Wait for loading overlay to clear
    await page.waitForTimeout(1600);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    if (testInfo.project.name === 'desktop-chrome') {
      await page.screenshot({ path: 'test-results/v4-desktop-world.png' });
    } else if (testInfo.project.name === 'mobile-android') {
      await page.screenshot({ path: 'test-results/v4-mobile-world.png' });
    }

    // Open Order Board & fulfill ready order
    await page.getByRole('button', { name: /Đơn hàng|^[0-9]+$/i }).first().click().catch(async () => {
      // Fallback: locate Truck button directly on compact mobile viewports
      await page.locator('button:has(svg.lucide-truck)').first().click();
    });
    await expect(page.getByText(/Bảng Đơn Hàng Xe Tải/i)).toBeVisible();
    if (testInfo.project.name === 'desktop-chrome') {
      await page.screenshot({ path: 'test-results/v4-orders-modal.png' });
    }
    const deliverBtn = page.getByRole('button', { name: /Giao hàng bằng xe tải/i }).first();
    await expect(deliverBtn).toBeEnabled();
    await deliverBtn.click();
    await expect(page.getByText(/Bảng Đơn Hàng Xe Tải/i)).toBeHidden();

    // Open Unified Farm Shop & check Factory multi-slot queue
    await page.locator('button:has(svg.lucide-shopping-bag)').first().click();
    await expect(page.getByText(/Cửa Hàng & Mở Rộng/i)).toBeVisible();
    await page.getByRole('button', { name: /Nhà máy/i }).click();
    await expect(page.getByText(/Máy Xay Cám/i)).toBeVisible();
    await page.getByRole('button', { name: 'Mở' }).first().click();
    await expect(page.getByText(/Hàng đợi sản xuất/i)).toBeVisible();
    if (testInfo.project.name === 'desktop-chrome') {
      await page.screenshot({ path: 'test-results/v4-factory-queue.png' });
    }

    const makeBtn = page.getByRole('button', { name: 'Làm' }).first();
    await expect(makeBtn).toBeEnabled();
    await makeBtn.click();
    await expect(page.getByText(/1\/2 ô/)).toBeVisible();

    expect(failedAssets).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('serves valid PWA manifest and PNG icons', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
    const manifest = await manifestRes.json();
    expect(manifest.name).toContain('Together Garden');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons) {
      const url = '/' + String(icon.src).replace(/^\.?\//, '');
      const iconRes = await request.get(url);
      expect(iconRes.ok(), `Icon failed: ${url}`).toBe(true);
      expect(iconRes.headers()['content-type']).toContain('image/png');
    }

    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBe(true);
  });
});
