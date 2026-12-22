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

    // Ensure Vietnamese setup status is honestly shown (no fake backend)
    await expect(page.getByText(/VITE_SUPABASE_URL/)).toBeVisible();
    await expect(page.getByText(/VITE_SUPABASE_ANON_KEY/)).toBeVisible();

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
