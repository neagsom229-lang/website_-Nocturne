import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './scripts',
  timeout: 120000,
  retries: 0,
  use: {
    viewport: { width: 1280, height: 970 },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120000,
  },
  testMatch: /shots-after\.ts$/,
});
