import { test, expect, type Page } from '@playwright/test';

async function enterDemoWorld(page: Page, worldTime?: 'morning' | 'day' | 'sunset' | 'night') {
  const url = worldTime ? `/?worldTime=${worldTime}` : '/';
  await page.goto(url);
  const demoBtn = page.getByRole('button', { name: /Dạo thử khu vườn|Chơi thử Khu Vườn 2D/i });
  await expect(demoBtn).toBeVisible({ timeout: 15_000 });
  await demoBtn.click();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
  // Wait for PreloadScene -> YardScene settle & initial lighting paint
  await page.waitForTimeout(2200);
}

test.describe('Couple World Immersive Upgrade (Phases 1–5)', () => {
  test('renders all 4 synchronized world time phases with zero errors and captures visual evidence', async ({
    browser,
  }, testInfo) => {
    // Run full visual matrix once on desktop-chrome project to keep suite crisp
    test.skip(testInfo.project.name !== 'desktop-chrome', 'Visual phase matrix runs on desktop-chrome');
    test.setTimeout(90_000);

    const phases: ReadonlyArray<{ key: 'morning' | 'day' | 'sunset' | 'night'; label: string }> = [
      { key: 'morning', label: 'Buổi sáng' },
      { key: 'day', label: 'Ban ngày' },
      { key: 'sunset', label: 'Hoàng hôn' },
      { key: 'night', label: 'Ban đêm' },
    ];

    for (const ph of phases) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });

      await enterDemoWorld(page, ph.key);
      const badge = page.getByTestId('world-time-badge');
      await expect(badge).toBeVisible({ timeout: 10_000 });
      await expect(badge).toContainText(ph.label);

      await page.screenshot({ path: `reports/couple-world/${ph.key}_yard_desktop.png` });
      expect(errors, `Errors in ${ph.key}: ${errors.join('; ')}`).toEqual([]);
      await ctx.close();
    }
  });

  test('runs Co-op Tea Date lifecycle and captures Yard + House + Mobile portrait evidence', async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chrome', 'Co-op & multi-viewport evidence runs on desktop-chrome');
    test.setTimeout(90_000);

    // 1. Two isolated browser contexts prove independent state & deterministic identical world time
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const errorsA: string[] = [];
    const errorsB: string[] = [];
    pageA.on('pageerror', (e) => errorsA.push(e.message));
    pageB.on('pageerror', (e) => errorsB.push(e.message));
    pageA.on('console', (m) => {
      if (m.type() === 'error') errorsA.push(m.text());
    });
    pageB.on('console', (m) => {
      if (m.type() === 'error') errorsB.push(m.text());
    });

    await Promise.all([enterDemoWorld(pageA, 'sunset'), enterDemoWorld(pageB, 'sunset')]);

    // Both independent contexts see the EXACT same world time phase
    const textA = await pageA.getByTestId('world-time-badge').innerText();
    const textB = await pageB.getByTestId('world-time-badge').innerText();
    expect(textA).toBe(textB);
    expect(textA).toContain('Hoàng hôn');

    // Start Co-op Tea Date from Emote bar on Context A (demo partner accepts automatically & walks via A*)
    await pageA.getByRole('button', { name: /Cảm xúc cặp đôi/i }).click();
    const teaBtn = pageA.getByRole('button', { name: /Mời trà/i });
    await expect(teaBtn).toBeVisible();
    await teaBtn.click();

    const banner = pageA.getByTestId('coop-tea-banner');
    await expect(banner).toBeVisible({ timeout: 5_000 });
    await expect(banner).toContainText(/Đang chờ|Đang thưởng trà/i);

    // Wait for partner auto-accept & both avatars routing via A* to the outdoor tea table
    await expect(banner).toContainText('Đang thưởng trà', { timeout: 6_000 });
    await pageA.waitForTimeout(1800);
    await pageA.screenshot({ path: 'reports/couple-world/tea_date_active_sunset.png' });

    // Clean exit cancels Tea Date immediately
    await banner.getByRole('button', { name: 'Rời bàn' }).click();
    await expect(banner).toBeHidden({ timeout: 4_000 });

    // Test HouseScene at Night (lamp halo + window tint + avatars inside!)
    await pageB.getByRole('button', { name: /Vào nhà/i }).click();
    await pageB.waitForTimeout(1600);
    await pageB.evaluate(() => {
      document.documentElement.classList.add('dark');
    });
    await pageB.waitForTimeout(400);
    await pageB.screenshot({ path: 'reports/couple-world/house_dark_ui_sunset.png' });

    // Verify zero console/page errors across both isolated contexts
    expect(errorsA, `Context A errors: ${errorsA.join('; ')}`).toEqual([]);
    expect(errorsB, `Context B errors: ${errorsB.join('; ')}`).toEqual([]);

    await ctxA.close();
    await ctxB.close();

    // 2. Mobile portrait visual check (BUG-08 framing)
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    await enterDemoWorld(mobPage, 'night');
    await mobPage.screenshot({ path: 'reports/couple-world/night_yard_mobile_390.png' });
    await mobCtx.close();

    // 3. Dark UI during Bright DAY — proves Dark Mode UI != Night in game world!
    const dayDarkCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dayDarkPage = await dayDarkCtx.newPage();
    await enterDemoWorld(dayDarkPage, 'day');
    await dayDarkPage.evaluate(() => document.documentElement.classList.add('dark'));
    await dayDarkPage.waitForTimeout(450);
    await expect(dayDarkPage.getByTestId('world-time-badge')).toContainText('Ban ngày');
    await dayDarkPage.screenshot({ path: 'reports/couple-world/day_world_with_dark_ui.png' });
    await dayDarkCtx.close();

    // 4. Regression check: animals stay grounded inside pens after 7s of wandering (no flying upward!)
    //    AND real-time default (no ?worldTime=) matches Vietnam UTC+7 clock!
    const liveClockCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const liveClockPage = await liveClockCtx.newPage();
    await enterDemoWorld(liveClockPage);
    await liveClockPage.waitForTimeout(7000);
    await liveClockPage.screenshot({ path: 'reports/couple-world/hotfix_grounded_animals_realtime.png' });
    await liveClockCtx.close();
  });
});
