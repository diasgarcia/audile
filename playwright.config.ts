import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env['CI']);
const baseURL = process.env['BASE_URL'] || 'http://127.0.0.1:4173';
const useLocalServer = !process.env['BASE_URL'];

export default defineConfig({
  testDir: './e2e/tests',
  timeout: 30_000,
  expect: {
    timeout: 7_000,
  },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: process.env['E2E_WORKERS']
    ? Number(process.env['E2E_WORKERS'])
    : isCI
      ? 4
      : '50%',
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    colorScheme: 'dark',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    trace: 'on-first-retry',
    screenshot: 'on',
    video: 'on',
    permissions: ['clipboard-read', 'clipboard-write'],
    launchOptions: {
      slowMo: 200,
    },
  },
  ...(useLocalServer
    ? {
        webServer: {
          command: 'node scripts/serve-dist.ts',
          url: baseURL,
          reuseExistingServer: !isCI,
          timeout: 30_000,
        },
      }
    : {}),
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 5'],
      },
    },
  ],
});
