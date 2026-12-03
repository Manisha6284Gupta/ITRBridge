import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const STUB = [
  'export function read(){ throw new Error("xlsx stubbed for audit"); }',
  'export const utils = { sheet_to_json(){ throw new Error("xlsx stubbed for audit"); } };',
  'export default { read, utils };',
].join('\n');
await context.route('**/node_modules/.vite/deps/xlsx.js*', (route) =>
  route.fulfill({ contentType: 'text/javascript', body: STUB }),
);
const page = await context.newPage();
await page.goto('http://localhost:4321/app');
await page.waitForTimeout(2000);
const mod = await page.evaluate(async () => {
  try {
    const m = await import('/src/ui/session/runFiling.ts');
    return 'ok ' + Object.keys(m).join(',');
  } catch (e) {
    return 'ERR ' + e.message;
  }
});
console.log('import:', mod);
await browser.close();
