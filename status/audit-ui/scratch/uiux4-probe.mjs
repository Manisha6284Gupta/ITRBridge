// Probe: where the donation pill group is and what it looks like on a phone.
import { chromium } from '@playwright/test';
import { BASE, view, overflow, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(BASE + '/app');
await page.waitForTimeout(900);
await writeSession(page, {
  ...session,
  result,
  chosenRegime: 'new',
  screen: 'section',
  sectionId: 'savings',
  sectionPoint: null,
  answers: { ...session.answers, savingsHasDonations: 'yes' },
});
await page.reload();
await page.waitForTimeout(1400);
if ((await view(page)) === 'resume') {
  await page.locator('.resume__continue').click();
  await page.waitForTimeout(1200);
}
await killToolbar(page);
console.log('view', await view(page));
console.log('donations field count', await page.locator('[data-field="donations"]').count());
console.log(
  (await page.locator('[data-field="donations"]').innerHTML().catch(() => '')).slice(0, 1200),
);
console.log('pill count', await page.locator('.pill-select').count());
console.log('overflow', JSON.stringify(await overflow(page)));
await page.screenshot({ path: 'status/audit-ui/scratch/uiux4-probe.png', fullPage: true });
await browser.close();
