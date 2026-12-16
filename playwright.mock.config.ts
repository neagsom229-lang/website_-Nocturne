import { defineConfig } from '@playwright/test';

const outDir = process.env.PW_OUT_DIR || 'dist';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5181',
    trace: 'on-first-retry',
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port 5181 --strictPort --outDir "${outDir}"`,
    url: 'http://localhost:5181',
    reuseExistingServer: false,
    timeout: 120000,
  },
});

