import { test, expect } from '@playwright/test';

const LIVE_URL = process.env.LIVE_E2E_URL;
const LIVE_EMAIL = process.env.LIVE_E2E_EMAIL;
const LIVE_PASSWORD = process.env.LIVE_E2E_PASSWORD;

test.describe('Live Staging / Production Read-Only Smoke Checks', () => {
  test.skip(!LIVE_URL, 'Set LIVE_E2E_URL to run live E2E smoke checks against Staging or Production.');

  test('loads live deployment with zero errors, valid PWA manifest, and no overflow', async ({ page, request }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Together Garden/i })).toBeVisible({ timeout: 20000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    // PWA manifest check
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
    const manifest = await manifestRes.json();
    expect(manifest.name).toContain('Together Garden');

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('optional staging login smoke check (only when LIVE_E2E_EMAIL/PASSWORD are set)', async ({ page }) => {
    test.skip(!LIVE_EMAIL || !LIVE_PASSWORD, 'Set LIVE_E2E_EMAIL and LIVE_E2E_PASSWORD for Staging login smoke test.');

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await page.locator('input[type="email"]').fill(LIVE_EMAIL!);
    await page.locator('input[type="password"]').fill(LIVE_PASSWORD!);
    await page.locator('button[type="submit"]').first().click();

    // Verify we leave the auth screen cleanly (couple link or game world visible)
    await expect(page.locator('input[type="password"]')).toBeHidden({ timeout: 20000 });
    expect(pageErrors).toEqual([]);
  });
});
