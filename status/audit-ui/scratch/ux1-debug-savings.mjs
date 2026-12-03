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
const fields = {
  'section-pan': 'ABCPE1234F', 'section-firstName': 'Ravi', 'section-lastName': 'Sharma', 'section-dob': '15/01/1990',
  'section-email': 'ravi.sharma@example.com', 'section-mobile': '9876543210', 'section-residenceNo': '12A',
  'section-localityOrArea': 'Kothrud', 'section-cityOrTownOrDistrict': 'Pune', 'section-pinCode': '411038',
  'section-fatherName': 'Suresh Sharma', 'section-place': 'Pune',
};
for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
for (const [id, value] of Object.entries(fields)) await page.locator(`#${id}`).fill(value);
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
await page.locator('.section__next').click();
await page.getByRole('button', { name: /open details/i }).waitFor();
await page.locator('.about-overview__next').click();
await page.getByRole('heading', { name: /what you earned/i }).waitFor();
await page.locator('.section-menu__next').click();
await page.getByRole('heading', { name: /your salary/i }).waitFor();
await page.locator('.section__next').click();
await page.getByRole('heading', { name: /your other income/i }).waitFor();
await page.locator('.section__next').click();
await page.getByRole('heading', { name: /what you can save/i }).waitFor();
await page.locator('.section-menu__next').click();
await page.getByRole('heading', { name: /your savings/i }).waitFor();
console.log('savingsHasDonations field present?', await page.locator('[data-field="savingsHasDonations"]').count());
console.log('donations field present?', await page.locator('[data-field="donations"]').count());
console.log('section fields', await page.locator('.section [data-field]').evaluateAll((els) => els.map((e) => e.getAttribute('data-field'))));
console.log('session answers', await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise((res, rej) => { const tx = db.transaction('session','readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return Object.fromEntries(Object.entries(v.answers).filter(([k]) => k.startsWith('savings')));
}));
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-savings.png', fullPage: false });
await browser.close();
