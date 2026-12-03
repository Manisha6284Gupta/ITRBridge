import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const STUB = [
  'export function read(){ throw new Error("xlsx stubbed for audit"); }',
  'export const utils = { sheet_to_json(){ throw new Error("xlsx stubbed for audit"); } };',
  'export default { read, utils };',
].join('\n');
await context.route('**/node_modules/.vite/deps/xlsx.js*', (route) => {
  console.log('ROUTE xlsx', route.request().url());
  return route.fulfill({ contentType: 'text/javascript', body: STUB });
});
const page = await context.newPage();
context.on('request', (r) => {
  if (/xlsx|pipeline\.worker|runFiling|compile/.test(r.url())) console.log('REQ', r.resourceType(), r.url());
});
context.on('requestfailed', (r) => console.log('FAILED', r.resourceType(), r.url(), r.failure()?.errorText));
await page.goto('http://localhost:4321/app');
await page.waitForTimeout(1500);
const out = await page.evaluate(async () => {
  try {
    const m = await import('/src/ui/session/runFiling.ts');
    const bytes = new TextEncoder().encode('{}').buffer;
    const res = await m.runFiling([{ name: 'x.json', bytes }], {});
    return JSON.stringify(res).slice(0, 400);
  } catch (e) {
    return 'ERR ' + e.message;
  }
});
console.log('runFiling:', out);
await browser.close();
