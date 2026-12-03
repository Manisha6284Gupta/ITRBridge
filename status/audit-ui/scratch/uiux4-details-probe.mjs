import { chromium } from '@playwright/test';
import { BASE, view, killToolbar, readJson, writeSession } from './ux2-lib.mjs';
const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const out = {};
async function measure(theme) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (theme === 'dark') await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  const page = await context.newPage();
  await page.goto(BASE + '/app'); await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen: 'section', sectionId: 'details', sectionPoint: null });
  await page.reload(); await page.waitForTimeout(1300);
  if ((await view(page)) === 'resume') { await page.locator('.resume__continue').click(); await page.waitForTimeout(1200); }
  await killToolbar(page);
  await page.getByRole('button', { name: /personal details/i }).first().click();
  await page.waitForTimeout(800);
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await page.waitForTimeout(400);
  out[theme] = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (el === null) return { missing: sel };
      const s = getComputedStyle(el);
      return { color: s.color, background: s.backgroundColor };
    };
    return { base: pick('.details-card__icon'), complete: pick(".details-card[data-state='complete'] .details-card__icon") };
  });
  await browser.close();
}
await measure('light');
await measure('dark');
console.log(JSON.stringify(out, null, 1));
