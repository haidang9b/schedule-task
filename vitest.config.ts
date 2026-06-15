import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 70 },
    },
    testTimeout: 30000,
    hookTimeout: 30000,
    poolOptions: {
      threads: { singleThread: true },
    },
  },
});
