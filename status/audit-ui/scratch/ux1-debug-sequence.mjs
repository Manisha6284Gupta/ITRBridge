import { chromium } from 'playwright';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on('dialog', async (d) => { console.log('dialog', d.message()); await d.dismiss(); });
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.getByRole('button', { name: /open questions/i }).click();
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.about-group__actions .section__next').click();
await page.getByRole('button', { name: /open details/i }).click();
await page.locator('.section__next').click();
for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
const MANUAL = {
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
for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567891');
await page.locator('.section__bank-remove').click();
await page.waitForTimeout(700);
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
for (const [id, bad] of [['section-pan','ABCDE1234'],['section-email','not-an-email'],['section-mobile','12345'],['section-pinCode','abc']]) {
  await page.locator(`#${id}`).fill(bad);
  await page.locator(`#${id}`).blur();
  console.log(id, await page.locator(`#${id} ~ .section__format`).innerText().catch(() => 'no message'));
}
for (const [id, value] of [['section-pan','ABCPE1234F'],['section-email','ravi.sharma@example.com'],['section-mobile','9876543210'],['section-pinCode','411038']]) {
  try {
    console.log('refilling', id);
    await page.locator(`#${id}`).fill(value, { timeout: 6000 });
    console.log('ok', id);
  } catch (e) {
    console.log('FAIL', id, e.message.split('\n')[0]);
    const box = await page.locator(`#${id}`).boundingBox().catch(() => null);
    const top = await page.locator(`#${id}`).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cover = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { y: Math.round(r.y), h: Math.round(r.height), cover: cover?.className ?? null, edit: el.readOnly };
    }).catch(() => null);
    console.log({ box, top });
    await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-refill-fail.png', fullPage: false });
    break;
  }
}
try {
  console.log('ifsc bad');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC000123', { timeout: 6000 });
  await page.locator('#section-bankRows-0-ifsc').blur();
  console.log('ifsc msg', await page.locator('#section-bankRows-0-ifsc ~ .section__format').innerText().catch(() => 'none'));
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234', { timeout: 6000 });
  console.log('ifsc fixed');
} catch (e) {
  console.log('IFSC FAIL', e.message.split('\n')[0]);
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-ifsc-fail.png', fullPage: false });
}
await browser.close();
