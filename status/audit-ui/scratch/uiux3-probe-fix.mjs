// Probe: what does the fix list render, and which ids can be acknowledged?
import { chromium } from '@playwright/test';
import { BASE, readJson, writeSession } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(BASE + '/app');
await page.waitForTimeout(900);
await writeSession(page, { ...session, result, chosenRegime: 'new', screen: 'fixThese', acknowledgedWarnings: [] });
await page.reload();
await page.waitForTimeout(1400);
console.log('view', await page.locator('[data-view]').getAttribute('data-view').catch(() => null));
const items = await page.evaluate(() =>
  [...document.querySelectorAll('.fix-list__item')].map((el) => ({
    attrs: [...el.attributes].map((a) => `${a.name}=${a.value}`),
    text: el.innerText.replace(/\n+/g, ' | ').slice(0, 120),
  })),
);
console.log(JSON.stringify(items, null, 1));
console.log('session.acknowledgedWarnings', JSON.stringify(session.acknowledgedWarnings));
await browser.close();
