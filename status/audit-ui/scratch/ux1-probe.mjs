import { chromium } from 'playwright';

const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
console.log('browser', browser.version());
console.log('view', await page.locator('[data-view]').getAttribute('data-view'));
console.log('title', await page.title());
console.log('overflow', await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })));
console.log('h1', await page.locator('h1').allInnerTexts());
console.log('buttons', (await page.getByRole('button').allInnerTexts()).map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean));
await page.screenshot({ path: 'status/audit-ui/shots/ux1-start-initial.png', fullPage: true });
console.log('logs', logs);
await browser.close();
