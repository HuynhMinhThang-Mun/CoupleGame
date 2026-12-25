import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Load local gitignored .env.qa.local silently (never logs values, never overrides existing env vars)
const qaEnvPath = path.resolve(process.cwd(), '.env.qa.local');
if (fs.existsSync(qaEnvPath)) {
  for (const raw of fs.readFileSync(qaEnvPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

const baseURL = process.env.LIVE_E2E_URL || 'http://127.0.0.1:4173';
const useLocalPreview = !process.env.LIVE_E2E_URL;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /live-(smoke|gameplay)\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  ...(useLocalPreview
    ? {
        webServer: {
          command: 'npm run preview -- --host 127.0.0.1 --port 4173',
          url: 'http://127.0.0.1:4173',
          reuseExistingServer: !process.env.CI,
          timeout: 60000,
        },
      }
    : {}),
  projects: [
    {
      name: 'live-desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
      },
    },
  ],
});
