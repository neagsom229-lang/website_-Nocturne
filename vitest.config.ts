import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.tsx', 'tests/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
    clearMocks: true,
    // Spawning one jsdom worker per core over-subscribes Windows machines and
    // trips vitest's worker heartbeat ("Timeout waiting for worker to respond").
    maxWorkers: 2,
  },
});
