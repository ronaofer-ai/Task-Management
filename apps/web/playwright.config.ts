import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the real API and web app. Locally it uses the installed Microsoft Edge
 * (no browser download); in CI it uses Playwright's Chromium (PW_CHANNEL unset there).
 * Needs Postgres from infra/docker-compose.yml, migrated and seeded.
 */
const channel = process.env.CI ? undefined : (process.env.PW_CHANNEL ?? 'msedge');
const envFile = '--env-file-if-exists=../../.env';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:5173', channel, trace: 'off', locale: 'he-IL' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      command: `node ${envFile} ../api/dist/main.js`,
      url: 'http://localhost:3000/api/v1/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'pnpm exec vite --port 5173',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
