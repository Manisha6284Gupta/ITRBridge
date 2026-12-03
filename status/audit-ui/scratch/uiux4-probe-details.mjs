// Probe: why does the details Continue not reach the About you overview at 1440?
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(BASE + '/app');
await page.waitForTimeout(1300);
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(800);
if ((await page.locator('[data-fact="income"]').count()) === 0) {
  await page.getByRole('button', { name: /open questions/i }).click();
  await page.waitForTimeout(500);
}
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.section__next').click();
await page.waitForTimeout(600);
await page.getByRole('button', { name: /open details/i }).click();
await page.waitForTimeout(600);
for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
const manual = {
  'section-pan': 'ABCPE1234F',
  'section-firstName': 'Ravi',
  'section-lastName': 'Sharma',
  'section-dob': '15/01/1990',
  'section-email': 'ravi.sharma@example.com',
  'section-mobile': '9876543210',
  'section-residenceNo': '12A',
  'section-localityOrArea': 'Kothrud',
  'section-cityOrTownOrDistrict': 'Pune',
  'section-pinCode': '411038',
  'section-fatherName': 'Suresh Sharma',
  'section-place': 'Pune',
};
for (const [id, value] of Object.entries(manual)) await page.locator(`#${id}`).fill(value);
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await page.waitForTimeout(1000);
console.log('alerts before next', JSON.stringify(await page.locator('[role="alert"]').allInnerTexts()));
console.log('next count', await page.locator('.section__next').count());
await page.locator('.section__next').click();
await page.waitForTimeout(1500);
console.log('view', await page.locator('[data-view]').getAttribute('data-view').catch(() => null));
console.log('alerts after next', JSON.stringify(await page.locator('[role="alert"]').allInnerTexts()));
console.log('about next count', await page.locator('.about-overview__next').count());
console.log('body', (await page.locator('body').innerText()).slice(0, 700).replace(/\n+/g, ' | '));
await page.screenshot({ path: 'status/audit-ui/shots/uiux4-orch-details-1440-probe.png', fullPage: true });
await browser.close();
