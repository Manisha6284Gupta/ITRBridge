import { launch, readJson, writeSession, view, killToolbar } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const pleaseCheck = [
  ...new Set([...result.forms.new.warnings, ...result.warnings, ...result.alerts.map((a) => a.path)]),
];
const { browser, page } = await launch();
await page.goto('http://localhost:4321/app');
await page.waitForTimeout(900);
await writeSession(page, {
  ...session,
  result,
  chosenRegime: 'new',
  screen: 'fixThese',
  acknowledgedWarnings: [],
});
await page.reload();
await page.waitForTimeout(1000);
await page.locator('.resume__continue').click();
await page.waitForTimeout(1200);
await killToolbar(page);
console.log('view', await view(page));
console.log(
  'first row HTML:',
  await page.locator('.fix-list__item').first().evaluate((el) => el.outerHTML.slice(0, 900)),
);
console.log('rows', await page.locator('.fix-list__item').count());
console.log('messages', await page.locator('.fix-list__message').count());
console.log('fix btns', await page.locator('.fix-list__fix').count());
console.log('checkbox labels', await page.locator('.fix-list__check').count());
console.log('rows text', (await page.locator('.fix-list__item').first().innerText()).slice(0, 300));

// Savings pill
await writeSession(page, {
  ...session,
  result,
  chosenRegime: 'new',
  screen: 'section',
  sectionId: 'savings',
  sectionPoint: null,
});
await page.reload();
await page.waitForTimeout(1000);
await page.locator('.resume__continue').click();
await page.waitForTimeout(1200);
console.log('savings view', await view(page));
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(400);
console.log('pill select count', await page.locator('.pill-select').count());
console.log(
  'pill texts',
  await page.locator('.pill-select').evaluateAll((els) => els.map((e) => e.textContent.trim().slice(0, 100))),
);
console.log(
  'donation field',
  await page.locator('[data-field="donations"]').count(),
  await page.locator('[data-field="donationKind"]').count(),
);
await browser.close();
