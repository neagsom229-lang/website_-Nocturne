import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5180',
    trace: 'on-first-retry',
  },
  webServer: [
    { command: 'npm run dev:api', url: 'http://127.0.0.1:4180/api/auth/me', env: { PORT: '4180', API_PORT: '4180', SKIP_SEED_CHECK: '1' }, reuseExistingServer: false, timeout: 120000 },
    { command: 'npm run dev:web -- --port 5180 --strictPort', url: 'http://localhost:5180', env: { PORT: '4180', API_PORT: '4180' }, reuseExistingServer: false, timeout: 120000 },
  ],
});
