import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    setupFiles: ['reflect-metadata'],
    // The first run downloads a MongoDB binary.
    hookTimeout: 300_000,
  },
});
