import { defineConfig, devices } from '@playwright/test';

const port = process.env.PLAYWRIGHT_PORT ?? '4100';
const origin = `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  use: {
    baseURL: origin,
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHROME_CHANNEL || undefined,
  },
  webServer: {
    command: 'npm start',
    url: `${origin}/api/health`,
    timeout: 20000,
    env: { PORT: port, SERVE_WEB: 'true', WEB_ORIGIN: origin, HOST: 'localhost' },
  },
});
