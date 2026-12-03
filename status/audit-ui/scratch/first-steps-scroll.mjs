// Viewport check of the sticky action row on the Questions screen.
import { chromium } from '@playwright/test';
const BASE = 'http://localhost:4321';
const OUT = 'status/audit-ui/shots';

for (const [name, viewport] of [
  ['1440', { width: 1440, height: 900 }],
  ['390', { width: 390, height: 844 }],
]) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  await page.goto(BASE + '/app');
  await page.locator('[data-door="empty"]').click();
  await page.locator('.about-card').first().click();
  await page.getByRole('heading', { name: 'Questions', exact: true }).waitFor();
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('astro-dev-toolbar')) el.style.setProperty('display', 'none', 'important');
  });

  const measure = () =>
    page.evaluate(() => {
      const bar = document.querySelector('.about-group__actions').getBoundingClientRect();
      const last = document.querySelector('.about-group__actions').previousElementSibling?.getBoundingClientRect();
      const hint = [...document.querySelectorAll('.facts__hint, .facts__missing, .questions__missing')].pop()?.getBoundingClientRect();
      return {
        scrollY: Math.round(window.scrollY),
        maxScroll: Math.round(document.documentElement.scrollHeight - window.innerHeight),
        bar: { top: Math.round(bar.top), bottom: Math.round(bar.bottom) },
        last: last && { top: Math.round(last.top), bottom: Math.round(last.bottom) },
        hint: hint && { top: Math.round(hint.top), bottom: Math.round(hint.bottom) },
      };
    });

  const steps = [];
  steps.push(await measure());
  await page.evaluate(() => window.scrollTo(0, Math.round((document.documentElement.scrollHeight - innerHeight) * 0.5)));
  await page.waitForTimeout(250);
  steps.push(await measure());
  await page.screenshot({ path: `${OUT}/first-questions-${name}_scroll-mid.png` });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(250);
  steps.push(await measure());
  await page.screenshot({ path: `${OUT}/first-questions-${name}_scroll-end.png` });
  console.log(name, JSON.stringify(steps, null, 1));
  await browser.close();
}
