// Tests must not inherit a production NODE_ENV: React then loads its production
// build, which has no act() and breaks every component test.
process.env.NODE_ENV = 'test';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['test/e2e-ui/**', 'node_modules/**', 'dist/**'],
  },
});
