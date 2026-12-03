import { chromium } from 'playwright';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.getByRole('button', { name: /open questions/i }).click();
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.about-group__actions .section__next').click();
await page.getByRole('button', { name: /open details/i }).click();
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
for (const [id, value] of Object.entries(MANUAL)) {
  try {
    await page.locator(`#${id}`).fill(value, { timeout: 6000 });
    console.log('filled', id);
  } catch (e) {
    console.log('FAILED', id, e.message.split('\n')[0]);
    const info = await page.locator(`#${id}`).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { y: Math.round(r.y), top: top?.className ?? null, hidden: el.hidden, disabled: el.disabled };
    }).catch(() => null);
    console.log('element', info);
    break;
  }
}
await browser.close();
