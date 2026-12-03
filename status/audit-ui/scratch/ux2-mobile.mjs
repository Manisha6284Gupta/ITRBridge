// UX-2 mobile pass at 390x844. Read-only: screenshots + scratch JSON.
import {
  launch,
  walkToPaid,
  readSession,
  writeSession,
  saveJson,
  compileSession,
  readJson,
  view,
  shot,
  overflow,
  touchTargets,
  a11y,
  contrast,
  BASE,
  killToolbar,
} from './ux2-lib.mjs';

const results = [];
const { browser, page, context, consoleErrors } = await launch();

async function capture(name, { fullPage = true } = {}) {
  await killToolbar(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  const state = {
    name,
    view: await view(page),
    scrollWidth: await page.evaluate(() => ({
      inner: window.innerWidth,
      doc: document.documentElement.scrollWidth,
    })),
    overflow: await overflow(page),
    targets: await touchTargets(page),
    a11y: await a11y(page),
    contrast: await contrast(page),
  };
  await shot(page, `${name}-top`, { fullPage: false });
  if (fullPage) await shot(page, `${name}-full`, { fullPage: true });
  results.push(state);
  saveJson('ux2-mobile-results.json', results);
  const badTargets = state.targets.bad
    .map((t) => `${t.w}x${t.h} ${t.tag} "${t.name}"`)
    .slice(0, 8);
  console.log(
    `[${name}] view=${state.view} overflow=${state.overflow.overflow} docW=${state.scrollWidth.doc} ` +
      `targets<44=${state.targets.badCount} contrast<req=${state.contrast.badCount} unnamed=${state.a11y.unnamed.length} ` +
      `reqMismatch=${state.a11y.requiredMismatches.length}`,
  );
  if (badTargets.length) console.log('   targets:', badTargets.join(' | '));
  const worst = state.contrast.bad.slice(0, 3).map((b) => `${b.ratio} ${b.el}`);
  if (worst.length) console.log('   contrast:', worst.join(' | '));
  if (state.a11y.unnamed.length) console.log('   unnamed:', JSON.stringify(state.a11y.unnamed.slice(0, 4)));
}

await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await capture('start');

await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(700);
await capture('facts-overview');

await page.getByRole('button', { name: /open questions/i }).click();
await page.waitForTimeout(500);
await capture('questions');

await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.waitForTimeout(300);
await capture('questions-answered');

await page.locator('.section__next').click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: /open details/i }).click();
await page.waitForTimeout(400);
await capture('details-overview');

for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
await page.waitForTimeout(500);
await capture('details-open');

await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
for (const [id, value] of Object.entries({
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
})) {
  await page.locator(`#${id}`).fill(value);
}
await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
await page.locator('#section-state').selectOption('Maharashtra');
await page.locator('#section-capacity').selectOption('S');
await page.waitForTimeout(300);
await capture('details-filled');

await page.locator('.section__next').click();
await page.locator('.about-overview__next').click();
await page.waitForTimeout(600);
await capture('income-menu');

await page.locator('.section-menu__next').click();
await page.waitForTimeout(600);
await capture('salary-empty');

const header = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
if ((await header.getAttribute('aria-expanded')) === 'false') await header.click();
await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
await page.locator('#section-salaryRows-0-tds').fill('0');
await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
await page.waitForTimeout(300);
await capture('salary-filled');

await page.locator('.section__next').click();
await page.waitForTimeout(600);
await capture('other');

await page.locator('.section__next').click();
await page.waitForTimeout(600);
await capture('deductions-menu');

await page.locator('.section-menu__next').click();
await page.waitForTimeout(600);
await capture('savings');

await page.locator('.section__next').click();
await page.waitForTimeout(600);
await capture('paid');

// Compile with the app's own helpers (the dev server's optimized deps cannot load the worker).
const session = await readSession(page);
saveJson('ux2-session.json', session);
compileSession();
const { result } = readJson('ux2-result.json');
saveJson('ux2-compiled-summary.json', {
  form: result.forms.new.form,
  runs: result.forms.new.runs,
  warnings: result.warnings,
  alerts: result.alerts,
});
await writeSession(page, {
  ...session,
  result,
  screen: 'review',
  chosenRegime: null,
  warnings: result.warnings,
});
await page.reload();
await page.waitForTimeout(1400);
await capture('resume');
await page.locator('.resume__continue').click();
await page.waitForTimeout(1600);
await capture('review');

for (const [tab, name] of [
  ['Tax Computation', 'review-tax'],
  ['Tax Credits', 'review-credits'],
  ['Regime Analyser', 'review-regime-tab'],
]) {
  await page.getByRole('tab', { name: tab }).click();
  await page.waitForTimeout(400);
  await capture(name);
}
await page.getByRole('tab', { name: 'Overview' }).click();
await page.waitForTimeout(300);

await page.locator('.spine__continue').click();
await page.waitForTimeout(1000);
await capture('regime-compare');

const enabledRegime = page.locator('input[name="regime"]:not([disabled])').first();
console.log('enabled regime radios', await enabledRegime.count());
if ((await enabledRegime.count()) > 0) await enabledRegime.check();
await page.waitForTimeout(300);
await capture('regime-compare-selected');
await page.locator('.regime__confirm').click();
await page.waitForTimeout(1400);
await capture('fix-these');
await shot(page, 'fix-these-after-confirm-top', { fullPage: false });

const next = page.locator('.fix__next');
const checks = page.locator('.fix-list input[type="checkbox"]');
const checkCount = await checks.count();
console.log('please-check boxes', checkCount);
for (let i = 0; i < checkCount; i += 1) {
  await checks.nth(i).check();
  await page.waitForTimeout(120);
}
console.log('fix next count', await next.count(), 'disabled', await next.isDisabled().catch(() => 'n/a'));
if ((await next.count()) > 0 && !(await next.isDisabled())) {
  await next.click();
  await page.waitForTimeout(1200);
  await capture('download-guide');
  const dl = page.locator('a.guide__download');
  console.log('download link count', await dl.count());
}

// Dark theme on the reachable app screens.
await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await page.locator('.theme-toggle').click();
await page.waitForTimeout(400);
const theme = await page.locator('html').getAttribute('data-theme');
console.log('theme after toggle:', theme, 'view:', await view(page));
await capture('resume-dark');
if ((await view(page)) === 'resume') {
  await page.getByRole('button', { name: /start over/i }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /yes, delete everything/i }).click();
  await page.waitForTimeout(800);
}
await capture('start-dark');
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(700);
await capture('facts-overview-dark');

saveJson('ux2-mobile-results.json', results);
saveJson('ux2-mobile-console.json', consoleErrors);
console.log('console errors:', consoleErrors.length);
await browser.close();
