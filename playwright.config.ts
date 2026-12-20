import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  use: {
    baseURL: 'http://localhost:4100',
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHROME_CHANNEL || undefined,
  },
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4100/api/health',
    timeout: 20000,
    env: { PORT: '4100', SERVE_WEB: 'true', WEB_ORIGIN: 'http://localhost:4100', HOST: 'localhost' },
  },
});
