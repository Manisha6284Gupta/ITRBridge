import { defineConfig, devices } from '@playwright/test';

const PORT = 4328;

/**
 * The smoke runs against the *built* site, not the dev server: the budget, the lazy island
 * chunks and the worker bundle only exist after `astro build`.
 */
export default defineConfig({
  testDir: 'test/e2e-ui',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npx astro preview --port ${PORT} --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
