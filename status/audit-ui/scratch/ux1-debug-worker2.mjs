import { chromium } from 'playwright';
import fs from 'node:fs';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route('**/node_modules/.vite/deps/xlsx.js*', async (route) => {
  const response = await route.fetch({ url: `${base}/node_modules/xlsx/xlsx.mjs` });
  await route.fulfill({ response });
});
const ajv = fs.readFileSync('node_modules/ajv/dist/ajv.bundle.js', 'utf8');
await context.route('**/node_modules/.vite/deps/ajv.js*', async (route) => {
  await route.fulfill({ contentType: 'text/javascript', body: `const module = { exports: {} }; const exports = module.exports;\n${ajv}\nexport default module.exports;\n` });
});
const page = await context.newPage();
page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 200)));
const failed = [];
page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
page.on('requestfailed', (r) => failed.push(`FAILED ${r.url()} ${r.failure()?.errorText}`));
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
const outcome = await page.evaluate(() => new Promise((resolve) => {
  const w = new Worker('/src/ui/session/pipeline.worker.ts', { type: 'module' });
  const timer = setTimeout(() => { w.terminate(); resolve({ status: 'timeout' }); }, 20000);
  w.onmessage = (event) => { clearTimeout(timer); w.terminate(); resolve({ status: 'reply', reply: event.data?.status, seq: event.data?.seq, reasons: event.data?.error?.reasons, hasResult: !!event.data?.result }); };
  w.onerror = (event) => { clearTimeout(timer); w.terminate(); resolve({ status: 'error', message: event.message }); };
  w.postMessage({ seq: 1, inputs: {} });
}));
console.log('worker outcome', JSON.stringify(outcome));
console.log('failed requests', failed);
await browser.close();
