// Exploratory walk of the manual path at 390x844. Read-only; writes screenshots only.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = 'status/audit-ui/shots';
mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:4321';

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

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
// The already-running dev server cannot serve its optimized `xlsx` chunk (504 Outdated
// Optimize Dep), which blocks every dynamic import of runFiling. The manual path never reads a
// workbook, so the audit stubs that one library to reach the compile screens.
const XLSX_STUB = [
  'export function read(){ throw new Error("xlsx stubbed for audit"); }',
  'export const utils = { sheet_to_json(){ throw new Error("xlsx stubbed for audit"); } };',
  'export default { read, utils };',
].join('\n');
await context.route('**/node_modules/.vite/deps/xlsx.js*', (route) =>
  route.fulfill({ contentType: 'text/javascript', body: XLSX_STUB }),
);
const page = await context.newPage();

async function killToolbar() {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('astro-dev-toolbar')) {
      el.style.setProperty('display', 'none', 'important');
    }
  }).catch(() => {});
}

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

async function shot(name) {
  await killToolbar();
  await page.screenshot({ path: `${OUT}/ux2-${name}.png`, fullPage: true });
}
async function state(label) {
  await killToolbar();
  const view = await page.locator('[data-view]').getAttribute('data-view').catch(() => null);
  const h1 = await page.locator('h1').allInnerTexts();
  console.log(`[${label}] view=${view} h1=${JSON.stringify(h1)}`);
  await shot(label);
}

await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await state('start');

await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(800);
await state('facts');

if ((await page.locator('[data-fact="income"]').count()) === 0) {
  await page.getByRole('button', { name: /open questions/i }).click();
  await page.waitForTimeout(500);
}
await state('facts-open');
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.waitForTimeout(300);
await state('facts-answered');

await page.locator('.section__next').click();
await page.waitForTimeout(600);
await page.getByRole('button', { name: /open details/i }).click();
await page.waitForTimeout(400);
await state('details-overview');

for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
await page.waitForTimeout(500);
await state('details-open');

await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await page.waitForTimeout(400);
await state('details-filled');

await page.locator('.section__next').click();
await page.waitForTimeout(700);
await state('details-next');

await page.locator('.about-overview__next').click();
await page.waitForTimeout(700);
await state('income-menu');

await page.locator('.section-menu__next').click();
await page.waitForTimeout(700);
await state('salary-empty');

const salaryHeader = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
if ((await salaryHeader.getAttribute('aria-expanded')) === 'false') await salaryHeader.click();
await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
await page.locator('#section-salaryRows-0-tds').fill('0');
await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
await page.waitForTimeout(300);
await state('salary-filled');

await page.locator('.section__next').click();
await page.waitForTimeout(700);
await state('other');

await page.locator('.section__next').click();
await page.waitForTimeout(700);
await state('deductions-menu');

await page.locator('.section-menu__next').click();
await page.waitForTimeout(700);
await state('savings');

await page.locator('.section__next').click();
await page.waitForTimeout(700);
await state('paid');

await page.locator('.section__next').click();
await page.waitForTimeout(3000);
await state('after-paid');

let viewNow = await page.locator('[data-view]').getAttribute('data-view').catch(() => null);
if (viewNow === 'manualReview') {
  console.log('MANUAL REVIEW TEXT', (await page.locator('body').innerText()).slice(0, 800));
  // The dev server returned a stale optimized dependency on the first compile; a reload fixes it.
  await page.reload();
  await page.waitForTimeout(1500);
  const afterReload = await page.locator('[data-view]').getAttribute('data-view').catch(() => null);
  console.log('AFTER RELOAD view', afterReload);
  await state('resume');
  if (afterReload === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1500);
    console.log('AFTER CONTINUE view', await page.locator('[data-view]').getAttribute('data-view'));
    const text = await page.locator('body').innerText();
    if (text.includes('This return needs your attention') || text.includes('Back to my answers')) {
      await page.getByRole('button', { name: /back to my answers/i }).click();
      await page.waitForTimeout(1000);
      console.log('AFTER BACK view', await page.locator('[data-view]').getAttribute('data-view'));
      if ((await page.locator('.section__next').count()) > 0) {
        await page.locator('.section__next').click();
        await page.waitForTimeout(2500);
      }
    }
  }
}
await state('review');

const seal = page.locator('.seal-button');
console.log('seal count', await seal.count());
if ((await seal.count()) > 0) {
  await seal.first().click();
  await page.waitForTimeout(500);
  console.log('seal data-sealed', await seal.first().getAttribute('data-sealed'));
  await state('review-sealed');
}

console.log('ERRORS', errors);
await browser.close();
