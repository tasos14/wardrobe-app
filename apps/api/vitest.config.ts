import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './src/database/global-setup.ts',
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
