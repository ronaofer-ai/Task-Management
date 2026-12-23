import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the real API and web app. Locally it uses the installed Microsoft Edge
 * (no browser download); in CI it uses Playwright's Chromium (PW_CHANNEL unset there).
 * Needs Postgres (migrated and seeded) and Mailpit from infra/docker-compose.yml.
 * E2E_WEB_PORT and E2E_API_PORT run it next to dev servers that are already up.
 */
const channel = process.env.CI ? undefined : (process.env.PW_CHANNEL ?? 'msedge');
const webPort = process.env.E2E_WEB_PORT ?? '5173';
const apiPort = process.env.E2E_API_PORT ?? '3000';
const webUrl = `http://localhost:${webPort}`;
const envFile = '--env-file-if-exists=../../.env';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 60_000,
  use: { baseURL: webUrl, channel, trace: 'off', locale: 'he-IL' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      command: `node ${envFile} ../api/dist/main.js`,
      url: `http://localhost:${apiPort}/api/v1/health`,
      env: { API_PORT: apiPort, WEB_ORIGIN: webUrl, BETTER_AUTH_URL: webUrl, PWNED_CHECK: 'false', SIGN_IN_LIMIT_PER_MINUTE: '1000' },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `pnpm exec vite build && pnpm exec vite preview --strictPort --port ${webPort}`,
      url: webUrl,
      env: { API_PORT: apiPort },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
