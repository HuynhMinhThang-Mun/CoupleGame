import { test, expect } from '@playwright/test';

test.describe('Together Garden Gameplay Stabilization Scenarios', () => {
  test('daily scenario: formatted timers, storage/shop/orders/factory flow, rapid scene switches & clean console', async ({ page }) => {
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
    await page.getByRole('button', { name: /Dạo thử|Chơi thử|Demo|2D/i }).first().click();
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1200);

    // 1. Check Storage modal displays Silo + Barn capacities and upgrade buttons cleanly
    await page.getByRole('button', { name: 'Kho Nông Trại' }).click();
    await expect(page.getByText(/Silo \(Hạt giống & Nông sản\)/i)).toBeVisible();
    await expect(page.getByText(/Kho Nông Trại \(Barn\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Đóng kho' }).click();

    // 2. Check Animal shop tab shows production countdown formatted in Vietnamese (not raw seconds)
    await page.locator('button:has(svg.lucide-shopping-bag)').first().click();
    await page.getByRole('button', { name: /Vật nuôi/i }).click();
    await expect(page.getByText(/Gà/i).first()).toBeVisible();
    const animalShopText = await page.locator('.tg-modal-panel').innerText();
    expect(animalShopText).not.toMatch(/\b\d{3,}s\b/);

    // 3. Open Feed Mill via Shop -> verify recipes use Vietnamese countdowns (no raw 1200s/2400s)
    await page.getByRole('button', { name: /Nhà máy/i }).click();
    await page.getByRole('button', { name: 'Mở' }).first().click();
    const factoryText = await page.locator('.tg-modal-panel').innerText();
    expect(factoryText).toMatch(/phút|giờ/i);
    expect(factoryText).not.toMatch(/\b\d{3,}s\b/);

    // Queue a job and verify badge updates to 1/2 ô
    const makeBtn = page.getByRole('button', { name: 'Làm' }).first();
    await expect(makeBtn).toBeEnabled();
    await makeBtn.click();
    await expect(page.getByText(/1\/2 ô/)).toBeVisible();
    await page.getByRole('button', { name: 'Đóng' }).first().click();

    // 4. Rapid Yard <-> House scene transitions (no crash, no duplicate canvas)
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: /Vào nhà/i }).click();
      await expect(page.getByRole('button', { name: /Ra vườn/i })).toBeVisible({ timeout: 5000 });
      await page.waitForTimeout(450);
      await page.getByRole('button', { name: /Ra vườn/i }).click();
      await expect(page.getByRole('button', { name: /Vào nhà/i })).toBeVisible({ timeout: 5000 });
      await page.waitForTimeout(450);
    }

    const canvasCount = await page.locator('canvas').count();
    expect(canvasCount).toBe(1);

    // 5. No console/page/asset errors
    expect(failedAssets).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
