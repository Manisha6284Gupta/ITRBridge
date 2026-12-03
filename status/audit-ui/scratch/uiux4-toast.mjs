// Probe: does the section toast paint at all before the screen moves?
import { chromium } from '@playwright/test';
import { BASE, view, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
const page = await context.newPage();
await page.goto(BASE + '/app');
await page.waitForTimeout(900);
await writeSession(page, { ...session, result, chosenRegime: 'new', screen: 'section', sectionId: 'house', sectionPoint: null });
await page.reload();
await page.waitForTimeout(1400);
if ((await view(page)) === 'resume') {
  await page.locator('.resume__continue').click();
  await page.waitForTimeout(1200);
}
await killToolbar(page);
console.log('view', await view(page), 'next', await page.locator('.section__next').count());
await page.evaluate(() => {
  window.__seen = [];
  const t0 = performance.now();
  const tick = () => {
    const el = document.querySelector('.spine__toast');
    if (el) window.__seen.push({ at: Math.round(performance.now() - t0), color: getComputedStyle(el).color, text: el.innerText.trim() });
    if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
await page.locator('.section__next').click();
await page.waitForTimeout(2600);
console.log('seen', JSON.stringify(await page.evaluate(() => window.__seen)));
console.log('after view', await view(page), 'toastNow', await page.locator('.spine__toast').count());
await browser.close();
