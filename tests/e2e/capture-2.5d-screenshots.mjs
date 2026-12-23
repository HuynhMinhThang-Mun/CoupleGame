/**
 * Captures real runtime screenshots of Together Garden 2.5D World Overhaul
 * across Desktop, Mobile Portrait, and Mobile Landscape viewports.
 *
 * Output saved under `docs/screenshots-2.5d/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE_URL = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const OUT_DIR = path.resolve(process.cwd(), 'docs', 'screenshots-2.5d');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function waitForWorldReady(page) {
  await page.waitForSelector('canvas', { timeout: 25000 });
  await page.waitForTimeout(2400);
}

async function enterDemoWorld(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  // Click local Demo button if on Auth/Setup screen
  const demoBtn = page.getByRole('button', { name: /Chơi thử|Demo cục bộ|Bắt đầu Demo/i }).first();
  if (await demoBtn.isVisible().catch(() => false)) {
    await demoBtn.click();
    await page.waitForTimeout(1200);
  }
  await waitForWorldReady(page);
}

async function main() {
  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true, channel: 'msedge' }))
    .catch(() => chromium.launch({ headless: true }));

  try {
    // 1. Desktop 1280x720
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await deskCtx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await enterDemoWorld(page);

    // Shot 1: Overview
    await page.screenshot({ path: path.join(OUT_DIR, '01-garden-overview-desktop.png') });
    console.log('✓ 01-garden-overview-desktop.png');

    // Shot 2: Pan slightly right/down to show 2.5D Farm Terrace + Order Board + Delivery Truck
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.65);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(700);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '02-farm-terrace-and-truck.png') });
    console.log('✓ 02-farm-terrace-and-truck.png');

    // Shot 3: Pan left/up to show Cottage, Pet Care Playground & Lotus Pond
    if (box) {
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.35);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.78, box.y + box.height * 0.72, { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(700);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '03-cottage-and-pet-playground.png') });
    console.log('✓ 03-cottage-and-pet-playground.png');

    // Shot 4: Switch to House interior
    const houseBtn = page.getByRole('button', { name: /Vào nhà|Nhà chung/i }).first();
    if (await houseBtn.isVisible().catch(() => false)) {
      await houseBtn.click();
      await page.waitForTimeout(1600);
      await page.screenshot({ path: path.join(OUT_DIR, '04-house-interior-2.5d.png') });
      console.log('✓ 04-house-interior-2.5d.png');
    }

    // Shot 5: Switch to Pets Studio tab
    const petsNav = page.getByRole('button', { name: /Thú cưng/i }).first();
    if (await petsNav.isVisible().catch(() => false)) {
      await petsNav.click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT_DIR, '05-pets-studio-2.5d.png') });
      console.log('✓ 05-pets-studio-2.5d.png');

      // Shot 6: Switch to Shiba pet to showcase distinct Shiba vs Dog!
      const shibaBtn = page.getByRole('button', { name: /Mía/i }).first();
      if (await shibaBtn.isVisible().catch(() => false)) {
        await shibaBtn.click();
        await page.waitForTimeout(600);
      }
      const styleBtn = page.getByRole('button', { name: /Tùy chỉnh/i }).first();
      if (await styleBtn.isVisible().catch(() => false)) {
        await styleBtn.click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(OUT_DIR, '06-pet-customize-modal.png') });
        console.log('✓ 06-pet-customize-modal.png');
      }
    }
    await deskCtx.close();

    // 2. Mobile Portrait 390x844
    const portCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pPage = await portCtx.newPage();
    await enterDemoWorld(pPage);
    await pPage.screenshot({ path: path.join(OUT_DIR, '07-mobile-portrait-garden.png') });
    console.log('✓ 07-mobile-portrait-garden.png');
    const pPets = pPage.getByRole('button', { name: /Thú cưng/i }).first();
    if (await pPets.isVisible().catch(() => false)) {
      await pPets.click();
      await pPage.waitForTimeout(800);
      await pPage.screenshot({ path: path.join(OUT_DIR, '08-mobile-portrait-pets.png') });
      console.log('✓ 08-mobile-portrait-pets.png');
    }
    await portCtx.close();

    // 3. Mobile Landscape 844x390
    const landCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const lPage = await landCtx.newPage();
    await enterDemoWorld(lPage);
    await lPage.screenshot({ path: path.join(OUT_DIR, '09-mobile-landscape-garden.png') });
    console.log('✓ 09-mobile-landscape-garden.png');
    await landCtx.close();

    if (errors.length > 0) {
      console.warn('Runtime page errors captured:', errors);
    } else {
      console.log('Zero runtime page errors!');
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
