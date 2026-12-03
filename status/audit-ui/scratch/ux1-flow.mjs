import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const events = [];
let current = 'boot';
const record = (kind, text) => events.push({ step: current, kind, text });
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') record(`console.${m.type()}`, m.text());
});
page.on('pageerror', (e) => record('pageerror', e.message));
page.on('dialog', async (d) => { record('dialog', `${d.type()}: ${d.message()}`); await d.accept(); });

const fails = [];
async function step(name, fn) {
  current = name;
  try {
    await fn();
  } catch (error) {
    fails.push({ step: name, error: error.message.split('\n')[0] });
    record('step-failed', error.message.split('\n')[0]);
    await page.screenshot({ path: `status/audit-ui/shots/ux1-fail-${name}.png`, fullPage: true }).catch(() => {});
  }
}
async function shot(name) {
  await page.screenshot({ path: `status/audit-ui/shots/ux1-${name}.png`, fullPage: true });
}
async function overflow(name) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  if (o.sw > o.iw + 1) record('overflow', `${name}: scrollWidth ${o.sw} > ${o.iw}`);
}
const text = async (sel) => (await page.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const view = async () => page.locator('[data-view]').getAttribute('data-view');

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

async function answerFacts() {
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
  }
  await page.locator('.facts').waitFor();
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.about-group__actions .section__next').click();
}

async function continueSection(title) {
  await page.getByRole('heading', { name: title }).waitFor();
  await page.locator('.section__next').click();
}

await step('start', async () => {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await shot('start-flow');
  await overflow('start');
  await page.getByRole('button', { name: /fill step by step/i }).click();
});

await step('about-overview-empty', async () => {
  await page.getByRole('heading', { name: /about you/i }).waitFor();
  record('info', `overview next disabled=${await page.locator('.about-overview__next').isDisabled()}`);
  record('info', `overview hint=${await text('.about-overview__hint')}`);
  await shot('facts-overview-empty');
  await page.getByRole('button', { name: /open questions/i }).click();
});

await step('questions-empty', async () => {
  record('info', `questions save disabled=${await page.locator('.about-group__actions .section__next').isDisabled()}`);
  record('info', `questions status=${await text('.about-group__status')}`);
  await shot('questions-empty');
  // click the disabled save and see whether anything explains what is missing
  await page.locator('.about-group__actions .section__next').click({ force: true }).catch(() => {});
  record('info', `after force save view=${await view()}`);
  await answerFacts();
});

await step('details-empty', async () => {
  await page.getByRole('heading', { name: /personal details/i }).waitFor().catch(async () => {
    await page.getByRole('button', { name: /open details/i }).click();
  });
  record('info', `details heading=${await text('.about-group__title')}`);
  record('info', `details status=${await text('.about-details__status')}`);
  record('info', `details hint-before=${await text('.about-overview__hint')}`);
  await shot('details-empty');
  await page.locator('.section__next').click();
  record('info', `details after empty save: ${await text('.section__hint')}`);
  await shot('details-empty-blocked');
});

await step('details-validation', async () => {
  // bad formats on blur
  await page.locator('#section-pan').fill('ABCDE1234');
  await page.locator('#section-pan').blur();
  record('info', `bad pan message=${await text('#section-pan ~ .section__format')}`);
  await page.locator('#section-email').fill('not-an-email');
  await page.locator('#section-email').blur();
  record('info', `bad email message=${await text('#section-email ~ .section__format')}`);
  await page.locator('#section-mobile').fill('12345');
  await page.locator('#section-mobile').blur();
  record('info', `bad mobile message=${await text('#section-mobile ~ .section__format')}`);
  await page.locator('#section-pinCode').fill('abc');
  await page.locator('#section-pinCode').blur();
  record('info', `bad pin message=${await text('#section-pinCode ~ .section__format')}`);
  await shot('details-validation');
});

await step('details-fill', async () => {
  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  // bank card
  const bankToggle = page.locator('[data-card="bank"] .details-card__toggle');
  if ((await bankToggle.getAttribute('aria-expanded')) === 'false') await bankToggle.click();
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('12345678901');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC000123');
  await page.locator('#section-bankRows-0-ifsc').blur();
  record('info', `bad ifsc message=${await text('#section-bankRows-0-ifsc ~ .section__format')}`);
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('12345678900');
  record('info', `mismatch message=${await text('[data-field="confirmAccountNumber"] .section__format')}`);
  await shot('details-bank-mismatch');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
  await page.locator('#section-capacity').selectOption('S');
  await page.locator('.section__next').click();
  await page.getByRole('heading', { name: /about you/i }).waitFor();
  record('info', `after details save view=${await view()} about=${await page.locator('[data-view]').getAttribute('data-about')}`);
  await shot('details-saved-overview');
  await page.locator('.about-overview__next').click();
  await page.getByRole('heading', { name: /what you earned/i }).waitFor();
  await shot('income-menu');
});

await step('salary-empty-continue', async () => {
  await page.locator('.section-menu__next').click();
  await page.getByRole('heading', { name: /your salary/i }).waitFor();
  await shot('salary-empty');
  record('info', `salary required markers=${await page.locator('.section__need[data-required="yes"]').count()}`);
  record('info', `salary inputs=${await page.locator('.section__row input, .section input').count()}`);
  await page.locator('.section__next').click();
  record('info', `after empty salary continue view=${await view()} heading=${await text('.section__title')}`);
});

await step('salary-validation', async () => {
  // open employer card if closed
  const toggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await page.locator('#section-salaryRows-0-tds').fill('0');
  record('info', `salary employerAddress visible=${await page.locator('#section-salaryRows-0-employerAddress').count()}`);
  record('info', `salary employerState visible=${await page.locator('#section-salaryRows-0-employerState').count()}`);
  record('info', `salary nature visible=${await page.locator('#section-salaryRows-0-natureOfEmployment').count()}`);
  record('info', `salary required ids=${JSON.stringify(await page.locator('.section__row .section__need[data-required="yes"]').count())}`);
  await shot('salary-it1-filled');
  await continueSection(/your salary/i);
});

await step('other-income', async () => {
  await page.getByRole('heading', { name: /your other income/i }).waitFor();
  record('info', `other required=${await page.locator('.section__need[data-required="yes"]').count()}`);
  await shot('other-empty');
  // add a row and remove it, cancelling first
  await page.getByRole('button', { name: /add/i }).first().click().catch(() => {});
  await shot('other-row-added');
  await page.locator('.section__next').click();
  record('info', `after empty other continue view=${await view()} heading=${await text('.section__title')}`);
});

await step('savings-menu', async () => {
  await page.getByRole('heading', { name: /what you can save/i }).waitFor();
  await page.locator('.section-menu__next').click();
  await page.getByRole('heading', { name: /your savings/i }).waitFor();
  record('info', `savings required=${await page.locator('.section__need[data-required="yes"]').count()}`);
  await shot('savings-empty');
  await page.locator('.section__next').click();
});

await step('paid', async () => {
  await page.getByRole('heading', { name: /tax already paid/i }).waitFor();
  record('info', `paid required=${await page.locator('.section__need[data-required="yes"]').count()}`);
  await shot('paid-empty');
  await page.locator('.section__next').click();
});

await step('review', async () => {
  await page.locator('[data-view="review"]').waitFor({ timeout: 30000 });
  record('info', `review form=${await text('.review__form, [data-form]')}`);
  await shot('review');
  record('info', `review text=${(await text('.review')).slice(0, 600)}`);
  record('info', `seal buttons=${await page.locator('.seal-button').count()}, [data-sealed] nodes=${await page.locator('[data-sealed]').count()}`);
  record('info', `review issue list=${await page.locator('.review__issue, [data-issue]').count()}`);
});

await step('review-edit-stale', async () => {
  // edit salary from review, then return
  const edit = page.getByRole('button', { name: /edit/i }).first();
  record('info', `edit buttons=${await edit.count()}`);
  const summaryText = await text('.review');
  record('info', `review has confirmed=${/confirmed/i.test(summaryText)}`);
});

await step('review-continue-regime', async () => {
  await page.locator('.spine__continue').click();
  await page.getByRole('heading', { name: /old or new/i }).waitFor();
  await shot('regime-compare');
  record('info', `regime text=${(await text('.regime')).slice(0, 500)}`);
  await page.locator('input[name="regime"]').first().check();
  await page.locator('.regime__confirm').click();
});

await step('fixThese', async () => {
  await page.locator('[data-view="fixThese"]').waitFor();
  await shot('fix-these');
  record('info', `fix text=${(await text('.fix')).slice(0, 800)}`);
  record('info', `fix checkboxes=${await page.locator('.fix-list input[type="checkbox"]').count()}`);
});

await step('fixThese-continue', async () => {
  const checks = page.locator('.fix-list input[type="checkbox"]');
  const count = await checks.count();
  for (let index = 0; index < count; index += 1) await checks.nth(index).check();
  await page.locator('.fix__next').click();
  await page.locator('[data-view="downloadGuide"]').waitFor();
  await shot('download-guide');
  record('info', `download text=${(await text('.guide')).slice(0, 600)}`);
  record('info', `L1=${await page.locator('[data-layer="L1"] [data-verdict]').getAttribute('data-verdict')} L2=${await page.locator('[data-layer="L2"] [data-verdict]').getAttribute('data-verdict')} L3=${await page.locator('[data-layer="L3"] [data-verdict]').getAttribute('data-verdict')}`);
});

await step('download', async () => {
  const download = page.waitForEvent('download');
  await page.locator('a.guide__download').click();
  const file = await download;
  record('info', `download name=${file.suggestedFilename()}`);
  await file.saveAs(`status/audit-ui/scratch/${file.suggestedFilename()}`);
});

await step('reload-resume', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  record('info', `after reload view=${await view()}`);
  await shot('resume-after-download');
});

const summary = {
  browser: browser.version(),
  fails,
  events,
  finalView: await view().catch(() => null),
};
fs.writeFileSync('status/audit-ui/scratch/ux1-flow.json', JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ browser: summary.browser, fails, finalView: summary.finalView, eventCount: events.length }, null, 2));
for (const e of events) console.log(`${e.step} | ${e.kind} | ${e.text.slice(0, 300)}`);
await browser.close();
