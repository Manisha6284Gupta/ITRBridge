import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
// The running dev server holds a stale optimizer URL for xlsx (504 Outdated Optimize Dep).
// Serve the package's own ESM build for that URL so the rest of the flow can be audited.
await context.route('**/node_modules/.vite/deps/xlsx.js*', async (route) => {
  const response = await route.fetch({ url: `${base}/node_modules/xlsx/xlsx.mjs` });
  await route.fulfill({ response });
});
const AJV_BUNDLE = fs.readFileSync('node_modules/ajv/dist/ajv.bundle.js', 'utf8');
await context.route('**/node_modules/.vite/deps/ajv.js*', async (route) => {
  await route.fulfill({
    contentType: 'text/javascript',
    body: `const module = { exports: {} }; const exports = module.exports;\n${AJV_BUNDLE}\nexport default module.exports;\n`,
  });
});
const page = await context.newPage();
const events = [];
let current = 'boot';
const record = (kind, text) => events.push({ step: current, kind, text });
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') record(`console.${m.type()}`, m.text());
});
page.on('pageerror', (e) => record('pageerror', e.message));
const dialogs = [];
page.on('dialog', async (d) => { dialogs.push(`${d.type()}: ${d.message()}`); await d.dismiss(); });

const fails = [];
async function step(name, fn) {
  current = name;
  try { await fn(); } catch (error) {
    fails.push({ step: name, error: error.message.split('\n')[0] });
    record('step-failed', error.message.split('\n')[0]);
    await page.screenshot({ path: `status/audit-ui/shots/ux1-fail2-${name}.png`, fullPage: true }).catch(() => {});
  }
}
const shot = (name) => page.screenshot({ path: `status/audit-ui/shots/ux1-${name}.png`, fullPage: true });
async function overflow(name) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  if (o.sw > o.iw + 1) record('overflow', `${name}: scrollWidth ${o.sw} > ${o.iw}`);
}
const text = async (sel) => (await page.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const view = () => page.locator('[data-view]').getAttribute('data-view');
const state = () => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const value = await new Promise((res, rej) => { const tx = db.transaction('session', 'readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return value;
});

async function reachReview() {
  for (let i = 0; i < 10; i += 1) {
    if ((await view()) === 'review') return;
    if (await page.locator('.section-menu__next').count()) await page.locator('.section-menu__next').click();
    else if (await page.locator('.section__next').count()) await page.locator('.section__next').click();
    else if (await page.locator('.about-overview__next').count()) await page.locator('.about-overview__next').click();
    else await page.getByRole('button', { name: /your tax/i }).click().catch(() => {});
    await page.waitForTimeout(900);
  }
}
async function safeFill(id, value) {
  record('info', `filling ${id}`);
  await page.locator(`#${id}`).fill(value, { timeout: 6000 }).catch((error) => {
    record('info', `fill failed ${id}: ${error.message.split('\n')[0]}`);
    throw error;
  });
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

async function openAllDetailCards() {
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
}
async function addBank() {
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
}
async function fillDetails() {
  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await addBank();
}
async function answerFacts() {
  await page.locator('.facts').waitFor();
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.about-group__actions .section__next').click();
}

await step('start', async () => {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await shot('f2-start');
  await overflow('start');
  await page.getByRole('button', { name: /fill step by step/i }).click();
});

await step('about-questions', async () => {
  await page.getByRole('button', { name: /open questions/i }).click();
  await page.locator('.facts').waitFor();
  record('info', `save disabled=${await page.locator('.about-group__actions .section__next').isDisabled()} status=${await text('.about-group__status')}`);
  await shot('f2-questions-empty');
  await answerFacts();
});

await step('details', async () => {
  await page.getByRole('button', { name: /open details/i }).click();
  await page.getByRole('heading', { name: /personal details/i }).waitFor();
  await shot('f2-details-empty');
  await page.locator('.section__next').click();
  record('info', `empty save error=${await text('.section__hint')}`);
  await openAllDetailCards();
  // Fill the valid answers first, so the page can be saved; the invalid formats come after.
  for (const [id, value] of Object.entries(MANUAL)) {
    try {
      await page.locator(`#${id}`).fill(value, { timeout: 8000 });
    } catch (error) {
      record('info', `valid fill failed at ${id}: ${error.message.split('\n')[0]}`);
    }
  }
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC000123');
  await page.locator('#section-bankRows-0-ifsc').blur();
  record('info', `bad ifsc=${await text('#section-bankRows-0-ifsc ~ .section__format')}`);
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567891');
  record('info', `bank mismatch=${await text('[data-field="confirmAccountNumber"] .section__format')}`);
  await shot('f2-bank-mismatch');
  // cancel the destructive remove: data must stay (the global dialog handler dismisses)
  await page.locator('.section__bank-remove').click();
  await page.waitForTimeout(700);
  record('info', `bank remove after cancel count=${await page.locator('.section__bank-card').count()} lastDialog=${dialogs.at(-1) ?? 'none'}`);
  record('info', `bank values after cancel: name=${await page.locator('#section-bankRows-0-bankName').inputValue().catch(() => 'GONE')} confirm=${await page.locator('#section-bankRows-0-confirmAccountNumber').inputValue().catch(() => 'GONE')}`);
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
  // invalid formats on blur
  await page.locator('#section-pan').fill('ABCDE1234');
  await page.locator('#section-pan').blur();
  record('info', `bad pan=${await text('#section-pan ~ .section__format')}`);
  await page.locator('#section-pan').fill('ABCPE1234F');
  await page.locator('#section-email').fill('not-an-email');
  await page.locator('#section-email').blur();
  record('info', `bad email=${await text('#section-email ~ .section__format')}`);
  await page.locator('#section-email').fill('ravi.sharma@example.com');
  await page.locator('#section-mobile').fill('12345');
  await page.locator('#section-mobile').blur();
  record('info', `bad mobile=${await text('#section-mobile ~ .section__format')}`);
  await page.locator('#section-mobile').fill('9876543210');
  await page.locator('#section-pinCode').fill('abc');
  await page.locator('#section-pinCode').blur();
  record('info', `bad pin=${await text('#section-pinCode ~ .section__format')}`);
  await page.locator('#section-pinCode').fill('411038');
  await shot('f2-details-filled');
  await page.locator('.section__next').click();
  await page.getByRole('button', { name: /open details/i }).waitFor();
  record('info', `after save view=${await view()} hint=${await text('.about-overview__hint')}`);
  await page.locator('.about-overview__next').click();
  await page.getByRole('heading', { name: /what you earned/i }).waitFor();
  await shot('f2-income-menu');
});

await step('salary', async () => {
  await page.locator('.section-menu__next').click();
  await page.getByRole('heading', { name: /your salary/i }).waitFor();
  await shot('f2-salary');
  record('info', `salary required markers=${await page.locator('.section__need[data-required="yes"]').count()}`);
  record('info', `salary address visible=${await page.locator('#section-salaryRows-0-employerAddress').count()} nature visible=${await page.locator('#section-salaryRows-0-natureOfEmployment').count()}`);
  const toggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await page.locator('#section-salaryRows-0-tds').fill('0');
  await page.locator('.section__next').click();
  record('info', `partial salary continue=${await text('.section__hint')}`);
  await shot('f2-salary-blocked');
  await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
  await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
  await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
  await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
  await page.locator('.section__next').click();
  await page.getByRole('heading', { name: /your other income/i }).waitFor();
});

await step('other-rows', async () => {
  await page.getByRole('heading', { name: /your other income/i }).waitFor();
  await shot('f2-other');
  await page.locator('#section-otherRows-0-kind').selectOption('savings');
  await page.locator('#section-otherRows-0-amount').fill('5000');
  // remove a filled row: is there a confirm?
  const before = dialogs.length;
  await page.locator('[data-field="otherRows"] .collapsible-card__remove').first().click();
  await page.waitForTimeout(300);
  record('info', `other remove dialogs=${dialogs.length - before} rowsNow=${await page.locator('[data-field="otherRows"] .section__row').count()} err=${await text('.section__hint')}`);
  await shot('f2-other-row-removed');
  await page.locator('.section__next').click();
  await page.getByRole('heading', { name: /what you can save/i }).waitFor();
});

await step('savings', async () => {
  await page.locator('.section-menu__next').click();
  await page.getByRole('heading', { name: /your savings/i }).waitFor();
  await shot('f2-savings');
  record('info', `savings required markers=${await page.locator('.section__need[data-required="yes"]').count()}`);
  await page.locator('[data-field="savingsHasInvestments"]').getByRole('radio', { name: /^yes$/i }).click();
  await page.waitForTimeout(200);
  record('info', `80C visible empty=${await page.locator('#section-savings80C').count()} required=${await page.locator('[data-field="savings80C"] .section__need').count()}`);
  await page.locator('.section__next').click();
  record('info', `savings yes-no-amount continue view=${await view()} heading=${await text('.section__title')}`);
  await shot('f2-savings-yes-empty');
});

await step('paid', async () => {
  await page.getByRole('heading', { name: /tax already paid/i }).waitFor();
  await shot('f2-paid');
  record('info', `paid required markers=${await page.locator('.section__need[data-required="yes"]').count()}`);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1500);
  // A dev-server module 504 can send the flow to the manual-review screen; record it and retry once.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if ((await view()) !== 'manualReview') break;
    record('info', `manualReview reasons=${JSON.stringify(await page.locator('.stuck__reasons li').allInnerTexts())}`);
    await shot('f2-manual-review-internal-error');
    await page.locator('.stuck__back').click();
    await page.waitForTimeout(500);
    record('info', `back from manualReview view=${await view()} heading=${await text('.section__title')}`);
    if (await page.locator('.section__next').count()) await page.locator('.section__next').click();
    else if (await page.locator('.section-menu__next').count()) await page.locator('.section-menu__next').click();
    await page.waitForTimeout(2500);
  }
  record('info', `after paid continue view=${await view()}`);
});

await step('review', async () => {
  await page.locator('[data-view="review"]').waitFor({ timeout: 30000 });
  await overflow('review');
  await shot('f2-review');
  record('info', `form=${await page.locator('.review').getAttribute('data-form')} kpis=${JSON.stringify(await page.locator('.review__kpi').allInnerTexts())}`);
  record('info', `review confirm buttons=${await page.locator('.review__head-confirm').count()} seal-button=${await page.locator('.seal-button').count()}`);
  record('info', `review issue-ish nodes=${await page.locator('[data-issue], .review__issue, .review__warning, .review__failed').count()}`);
  record('info', `review has 'manual review'=${/manual review|needs attention|warning/i.test(await text('.review'))}`);
});

await step('review-seal-then-edit', async () => {
  const salaryHead = page.locator('[data-head="salary"] .review__head-confirm');
  record('info', `salary confirm text before=${await salaryHead.innerText()}`);
  await salaryHead.click();
  record('info', `salary confirm text after=${await salaryHead.innerText()}`);
  record('info', `sealed rows=${await page.locator('.ledger-row[data-state="sealed"]').count()}`);
  await shot('f2-review-sealed');
  // change salary through the answers list
  record('info', `answer rows=${JSON.stringify(await page.locator('.review__answer-row .review__answer-text').allInnerTexts())}`);
  const salaryChange = page.locator('.review__answer-row').filter({ hasText: /salary/i }).locator('.review__answer-change').first();
  await salaryChange.click();
  await page.waitForTimeout(400);
  record('info', `after change click view=${await view()} heading=${await text('.section__title')}`);
  const employerToggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await employerToggle.getAttribute('aria-expanded')) === 'false') {
    await employerToggle.click({ timeout: 5000 }).catch(async () => employerToggle.click({ force: true }));
  }
  // edit gross by ₹1 with a real select-all and type, so the formatter keeps a clean value
  await page.locator('#section-salaryRows-0-grossSalary').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('1200001');
  await page.locator('#section-salaryRows-0-grossSalary').blur();
  // walk forward until the review is back
  await reachReview();
  record('info', `after recompile view=${await view()}`);
  await page.locator('[data-view="review"]').waitFor({ timeout: 30000 });
  record('info', `salary confirm text after edit=${await page.locator('[data-head="salary"] .review__head-confirm').innerText().catch(() => 'none')}`);
  record('info', `sealed rows after edit=${await page.locator('.ledger-row[data-state="sealed"]').count()}`);
  record('info', `gross kpi after edit=${await page.locator('[data-kpi="gross"]').innerText()}`);
  await shot('f2-review-stale-seal');
});

await step('back-and-refresh', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  record('info', `after reload view=${await view()}`);
  await shot('f2-resume');
  if ((await view()) === 'resume') {
    record('info', `resume text=${(await text('.resume')).slice(0, 400)}`);
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(500);
    record('info', `after resume continue view=${await view()}`);
    await shot('f2-resume-continued');
  }
});

await step('regime-fix-download', async () => {
  if ((await view()) !== 'review') await reachReview();
  await page.locator('[data-view="review"]').waitFor({ timeout: 30000 });
  await page.locator('.spine__continue').click();
  await page.locator('[data-view="regimeCompare"]').waitFor();
  await shot('f2-regime');
  record('info', `regime text=${(await text('.regime')).slice(0, 500)}`);
  await page.locator('#regime-new').check();
  await shot('f2-regime-picked');
  await page.locator('.regime__confirm').click();
  await page.locator('[data-view="fixThese"]').waitFor();
  await shot('f2-fix');
  record('info', `fix heading=${await text('.fix__title')} items=${await page.locator('.fix-list__item').count()} must=${await page.locator('[data-kind="must"] .fix-list__item').count()} please=${await page.locator('[data-kind="please"] .fix-list__item').count()}`);
  record('info', `fix messages=${JSON.stringify(await page.locator('.fix-list__message, .fix-list__check span').allInnerTexts())}`);
  const checks = page.locator('.fix-list input[type="checkbox"]');
  const count = await checks.count();
  for (let index = 0; index < count; index += 1) await checks.nth(index).check();
  await page.locator('.fix__next').click();
  await page.locator('[data-view="downloadGuide"]').waitFor();
  await shot('f2-download');
  record('info', `download text=${(await text('.guide')).slice(0, 700)}`);
  record('info', `layers L1=${await page.locator('[data-layer="L1"] [data-verdict]').getAttribute('data-verdict')} L2=${await page.locator('[data-layer="L2"] [data-verdict]').getAttribute('data-verdict')} L3=${await page.locator('[data-layer="L3"] [data-verdict]').getAttribute('data-verdict')}`);
  const download = page.waitForEvent('download');
  await page.locator('a.guide__download').click();
  const file = await download;
  record('info', `download name=${file.suggestedFilename()}`);
  await file.saveAs(`status/audit-ui/scratch/${file.suggestedFilename()}`);
});

await step('delete-no-confirm', async () => {
  const before = dialogs.length;
  await page.locator('.guide__delete').click();
  await page.waitForTimeout(500);
  record('info', `delete dialogs=${dialogs.length - before} text=${await text('.guide--deleted, .guide')}`);
  await shot('f2-deleted');
  const stored = await state();
  record('info', `record after delete=${stored === null || stored === undefined ? 'null' : Object.keys(stored).length + ' keys'}`);
  await page.reload({ waitUntil: 'networkidle' });
  record('info', `after delete+reload view=${await view()}`);
  await shot('f2-after-delete-reload');
});

const summary = { browser: browser.version(), fails, dialogs, events, finalView: await view().catch(() => null) };
fs.writeFileSync('status/audit-ui/scratch/ux1-flow2.json', JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ browser: summary.browser, fails, finalView: summary.finalView, dialogs }, null, 2));
for (const e of events) console.log(`${e.step} | ${e.kind} | ${e.text.slice(0, 400)}`);
await browser.close();
