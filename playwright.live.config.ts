import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.LIVE_E2E_URL || 'http://127.0.0.1:4173';
const useLocalPreview = !process.env.LIVE_E2E_URL;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /live-smoke\.spec\.ts/,
  fullyParallel: false,
  retries: 1,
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
