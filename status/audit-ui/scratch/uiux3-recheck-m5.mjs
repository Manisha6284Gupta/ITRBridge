// Re-check the two M5 spots after the worker's fix: 390 light and dark, 320 light.
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const results = [];

async function check(width, height, theme) {
  const context = await browser.newContext({ viewport: { width, height } });
  if (theme === 'dark') {
    await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  }
  const page = await context.newPage();
  await page.goto('http://localhost:4321/app');
  await page.waitForTimeout(1300);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('astro-dev-toolbar')) el.style.setProperty('display', 'none', 'important');
  });
  // The mobile journey list.
  const stepButtons = await page.evaluate(() =>
    [...document.querySelectorAll('.spine__steps-point button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  // The "What you need" drawer and its document buttons.
  await page.locator('.start__need-drawer > summary').click();
  await page.waitForTimeout(400);
  const needButtons = await page.evaluate(() =>
    [...document.querySelectorAll('.start__need-button')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  const overflow = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const name = `uiux3-orch-m5-${width}-${theme}`;
  await page.screenshot({ path: `status/audit-ui/shots/${name}.png`, fullPage: true });
  results.push({ name, stepButtons, needButtons, overflow });
  console.log(JSON.stringify(results.at(-1), null, 1));
  await context.close();
}

await check(390, 844, 'light');
await check(390, 844, 'dark');
await check(320, 640, 'light');
await browser.close();
