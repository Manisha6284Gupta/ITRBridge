// Probe: the manual walk at 1440 light, printing the view and the visible next buttons after each step.
import { chromium } from '@playwright/test';
import { BASE, view, killToolbar } from './ux2-lib.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const step = async (name) => {
  await page.waitForTimeout(700);
  const buttons = await page.locator('button:visible').evaluateAll((els) => els.map((e) => (e.innerText || e.className).trim().replace(/\s+/g, ' ').slice(0, 40)).slice(0, 20));
  console.log(name, 'view', await view(page), 'buttons', JSON.stringify(buttons));
};
await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await page.getByRole('button', { name: /fill step by step/i }).click();
await step('door');
if ((await page.locator('[data-fact="income"]').count()) === 0) {
  await page.getByRole('button', { name: /open questions/i }).click();
  await step('questions');
}
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.section__next').click();
await step('after facts');
await page.getByRole('button', { name: /open details/i }).click();
await step('details');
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
  'section-pan': 'ABCPE1234F', 'section-firstName': 'Ravi', 'section-lastName': 'Sharma',
  'section-dob': '15/01/1990', 'section-email': 'ravi.sharma@example.com', 'section-mobile': '9876543210',
  'section-residenceNo': '12A', 'section-localityOrArea': 'Kothrud', 'section-cityOrTownOrDistrict': 'Pune',
  'section-pinCode': '411038', 'section-fatherName': 'Suresh Sharma', 'section-place': 'Pune',
};
for (const [id, value] of Object.entries(manual)) await page.locator(`#${id}`).fill(value);
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await step('details filled');
await page.locator('.section__next').click();
await step('after details');
console.log('about overview next', await page.locator('.about-overview__next').count());
console.log('alerts', await page.locator('[role="alert"]').allInnerTexts());
await page.screenshot({ path: 'status/audit-ui/scratch/uiux4-walk-1440.png', fullPage: true });
await browser.close();
