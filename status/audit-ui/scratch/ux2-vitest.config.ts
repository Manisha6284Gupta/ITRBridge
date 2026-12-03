import { defineConfig } from 'vitest/config';

// Scratch-only config: the audit must not add or change a test under test/.
export default defineConfig({
  test: {
    include: ['status/audit-ui/scratch/ux2-compile.test.ts'],
    exclude: [],
  },
});
