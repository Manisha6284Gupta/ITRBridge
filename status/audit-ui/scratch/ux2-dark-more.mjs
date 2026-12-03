import {
  launch,
  readJson,
  writeSession,
  view,
  shot,
  contrast,
  saveJson,
  killToolbar,
} from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const { browser, page } = await launch();

await page.goto('http://localhost:4321/app');
await page.waitForTimeout(900);
await writeSession(page, {
  ...session,
  result,
  chosenRegime: 'new',
  screen: 'review',
  acknowledgedWarnings: [],
});
await page.reload();
await page.waitForTimeout(1000);
await page.locator('.resume__continue').click();
await page.waitForTimeout(1200);
await page.locator('.theme-toggle').click();
await page.waitForTimeout(500);
console.log('theme', await page.locator('html').getAttribute('data-theme'), 'view', await view(page));
const reviewDark = await contrast(page);
saveJson('ux2-dark-review-contrast.json', reviewDark);
console.log('review dark contrast:', JSON.stringify(reviewDark.bad, null, 1), 'skipped', reviewDark.skippedCount);
await killToolbar(page);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: 'status/audit-ui/shots/ux2-review-dark-top.png' });

// Combined computation tab, dark.
await page.getByRole('tab', { name: 'Tax Computation' }).click();
await page.waitForTimeout(400);
const calcDark = await contrast(page);
saveJson('ux2-dark-calc-contrast.json', calcDark);
console.log('calc dark contrast:', JSON.stringify(calcDark.bad, null, 1), 'skipped', calcDark.skippedCount);
await page.screenshot({ path: 'status/audit-ui/shots/ux2-review-calc-dark-top.png' });
await browser.close();
