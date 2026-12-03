import { chromium } from 'playwright';
import fs from 'node:fs';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route('**/node_modules/.vite/deps/xlsx.js*', async (route) => {
  const response = await route.fetch({ url: `${base}/node_modules/xlsx/xlsx.mjs` });
  await route.fulfill({ response });
});
const AJV = fs.readFileSync('node_modules/ajv/dist/ajv.bundle.js', 'utf8');
await context.route('**/node_modules/.vite/deps/ajv.js*', (route) => route.fulfill({ contentType: 'text/javascript', body: `const module = { exports: {} }; const exports = module.exports;\n${AJV}\nexport default module.exports;\n` }));
const page = await context.newPage();
page.on('dialog', async (d) => { await d.dismiss(); });
const state = () => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise((res, rej) => { const tx = db.transaction('session','readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return v;
});
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.getByRole('button', { name: /open questions/i }).click();
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.about-group__actions .section__next').click();
await page.getByRole('button', { name: /open details/i }).click();
const details = {
  'section-pan': 'ABCPE1234F', 'section-firstName': 'Ravi', 'section-lastName': 'Sharma', 'section-dob': '15/01/1990',
  'section-email': 'ravi.sharma@example.com', 'section-mobile': '9876543210', 'section-residenceNo': '12A',
  'section-localityOrArea': 'Kothrud', 'section-cityOrTownOrDistrict': 'Pune', 'section-pinCode': '411038',
  'section-fatherName': 'Suresh Sharma', 'section-place': 'Pune',
};
for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
for (const [id, value] of Object.entries(details)) await page.locator(`#${id}`).fill(value);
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
await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
await page.locator('#section-salaryRows-0-tds').fill('0');
await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
await page.locator('.section__next').click();
await page.getByRole('heading', { name: /your other income/i }).waitFor();
await page.locator('.section__next').click();
await page.getByRole('heading', { name: /what you can save/i }).waitFor();
await page.locator('.section-menu__next').click();
await page.getByRole('heading', { name: /your savings/i }).waitFor();
await page.locator('.section__next').click();
await page.getByRole('heading', { name: /tax already paid/i }).waitFor();
await page.locator('.section__next').click();
await page.locator('[data-view="review"]').waitFor({ timeout: 30000 });
const before = await state();
console.log('review kpi', await page.locator('.review__kpi').allInnerTexts());
console.log('salary answers before', JSON.stringify({ salaryRows: before.answers.salaryRows, grossSalary: before.answers.grossSalary, employerName: before.answers.employerName, salary17_1: before.answers.salary17_1 }));
// edit
await page.locator('.review__answer-row').filter({ hasText: /salary/i }).locator('.review__answer-change').first().click();
await page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first().click();
console.log('input value before', await page.locator('#section-salaryRows-0-grossSalary').inputValue());
await page.locator('#section-salaryRows-0-grossSalary').click();
await page.keyboard.press('Control+A');
await page.keyboard.type('1200001');
await page.locator('#section-salaryRows-0-grossSalary').blur();
await page.waitForTimeout(500);
const after = await state();
console.log('salary answers after ctrl-a typing', JSON.stringify({ salaryRows: after.answers.salaryRows }));
console.log('input value after', await page.locator('#section-salaryRows-0-grossSalary').inputValue());
await page.locator('#section-salaryRows-0-grossSalary').click();
await page.keyboard.press('Backspace');
await page.keyboard.type('1');
await page.locator('#section-salaryRows-0-grossSalary').blur();
await page.waitForTimeout(500);
const after2 = await state();
console.log('salary answers after backspace+1', JSON.stringify({ salaryRows: after2.answers.salaryRows }));
console.log('input value after2', await page.locator('#section-salaryRows-0-grossSalary').inputValue());
await page.locator('.section__next').click();
await page.waitForTimeout(4000);
console.log('view after continue', await page.locator('[data-view]').getAttribute('data-view'));
console.log('reasons', await page.locator('.stuck__reasons li').allInnerTexts());
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-salary-edit.png', fullPage: false });
await browser.close();
