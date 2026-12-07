import { defineConfig } from '@playwright/test';

const WEB = 5180, API = 4180;
const env = { PORT: String(API), API_PORT: String(API) };

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 0,
  use: { baseURL: `http://localhost:${WEB}`, trace: 'on-first-retry' },
  webServer: [
    { command: 'npm run dev:api', port: API, env, reuseExistingServer: false, timeout: 120000 },
    { command: `npm run dev:web -- --port ${WEB} --strictPort`, url: `http://localhost:${WEB}`, env, reuseExistingServer: false, timeout: 120000 },
  ],
});
