import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const BLOCK_COUNT = (
  JSON.parse(readFileSync('data/ui/landing.en.json', 'utf8')) as { blocks: string[] }
).blocks.length;

/**
 * The journey smoke runs the *manual* path on purpose: the papers path needs a Form 16 whose FY
 * is 2025-26, and the only certificates in the repo are FY 2021-22 and FY 2018-19, which the
 * pipeline refuses by design. Fabricating one is not an option (AGENTS: founder-gated inputs).
 */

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

/** Keep the IFSC check off the real bank directory; the tests must not call it. */
async function mockIfsc(page: Page): Promise<void> {
  await page.route('https://ifsc.razorpay.com/**', (route) =>
    route.fulfill({
      json: { BANK: 'HDFC Bank', BRANCH: 'Koramangala', CITY: 'Bangalore', STATE: 'Karnataka' },
    }),
  );
}

/** Answer the four facts on the combined About you page. */
async function answerFacts(page: Page): Promise<void> {
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
  }
  const facts = page.locator('.facts');
  await expect(facts).toBeVisible();
  await page
    .locator('[data-fact="income"]')
    .getByRole('radio', { name: 'Professional', exact: true })
    .click();
  // UI-18: Professional asks about salary or pension next; answer No here.
  await page.locator('[data-fact="income"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.locator('.section__next')).toBeEnabled();
  await page.locator('.section__next').click();
  await expect(page.getByRole('button', { name: /open details/i })).toBeVisible();
}

async function continueSection(page: Page, title: RegExp): Promise<void> {
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.locator('.section__next').click();
}

async function openAllDetailCards(page: Page): Promise<void> {
  await page.getByRole('button', { name: /open details/i }).click();
  for (const toggle of await page.locator('.details-card__toggle').all()) await toggle.click();
}

async function addBankAccount(page: Page): Promise<void> {
  await mockIfsc(page);
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-ifsc').press('Tab');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
}

test('the empty-handed journey reaches a downloaded file', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);

  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'section');
  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
  await openAllDetailCards(page);
  await addBankAccount(page);

  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await continueSection(page, /personal details/i);
  await page.locator('.about-overview__next').click();

  // The About you overview Continue opens the Income menu; the menu opens Salary.
  await expect(page.getByRole('heading', { name: /what you earned/i })).toBeVisible();
  await page.locator('.section-menu__next').click();
  await expect(page.getByRole('heading', { name: /your salary/i })).toBeVisible();
  const salaryHeader = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await salaryHeader.getAttribute('aria-expanded')) === 'false') await salaryHeader.click();
  await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await page.locator('#section-salaryRows-0-tds').fill('0');
  await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
  await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
  await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
  await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
  await continueSection(page, /your salary/i);

  await continueSection(page, /your other income/i);

  // The last open income card hands over to the Deductions menu.
  await expect(page.getByRole('heading', { name: /what you can save/i })).toBeVisible();
  await page.locator('.section-menu__next').click();
  await continueSection(page, /your savings/i);
  await continueSection(page, /tax already paid/i);

  // The last section compiles, then the ledger reads its figures back from the written form.
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'review', {
    timeout: 20_000,
  });

  // A wide island must not squeeze the chrome: at laptop width the toggle stays one line.
  await page.setViewportSize({ width: 1024, height: 800 });
  const toggle = page.locator('.theme-toggle');
  await expect(toggle).toBeVisible();
  expect((await toggle.boundingBox())!.height).toBeLessThan(40);

  const seal = page.locator('.seal-button').first();
  await seal.click();
  await expect(seal).toHaveAttribute('data-sealed', 'yes');

  await page.locator('.spine__continue').click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'regimeCompare');

  await page.locator('input[name="regime"]').first().check();
  await page.locator('.regime__confirm').click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'fixThese');

  const checks = page.locator('.fix-list input[type="checkbox"]');
  const count = await checks.count();
  for (let index = 0; index < count; index += 1) await checks.nth(index).check();
  await page.locator('.fix__next').click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'downloadGuide');

  // All three layers are verdicts; L3 compares against the AY-2026 utility map.
  await expect(page.locator('[data-layer="L1"] [data-verdict]')).toHaveAttribute(
    'data-verdict',
    'pass',
  );
  await expect(page.locator('[data-layer="L2"] [data-verdict]')).toHaveAttribute(
    'data-verdict',
    'pass',
  );
  await expect(page.locator('[data-layer="L3"] [data-verdict]')).toHaveAttribute(
    'data-verdict',
    'pass',
  );
  await expect(page.getByText(/passed our own checks/i)).toBeVisible();

  const download = page.waitForEvent('download');
  await page.locator('a.guide__download').click();
  expect((await download).suggestedFilename()).toMatch(/^ITR-1-.*\.json$/);
});

test('answering one question leaves every untouched choice unselected', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.getByRole('button', { name: /open questions/i }).click();
  await page
    .locator('[data-fact="income"]')
    .getByRole('radio', { name: 'No source of income', exact: true })
    .click();
  await expect(page.locator('[data-fact="income"]')).toHaveAttribute('data-state', 'answered');

  for (const field of ['house', 'shares', 'carriedLoss']) {
    await expect(
      page.locator(`[data-fact="${field}"] .facts__choice[aria-pressed="true"]`),
    ).toHaveCount(0);
  }
});

test('the question being filled has a motion cue that respects reduced motion', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.getByRole('button', { name: /open questions/i }).click();
  const icon = page.locator('[data-fact="income"] .facts__card-icon');
  await expect(page.locator('[data-fact="income"]')).toHaveAttribute('data-active', 'yes');
  expect(await icon.evaluate((node) => getComputedStyle(node).animationName)).toContain(
    'about-work-pulse',
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await icon.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

test('About you collapses from the whole header and explains optional names', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);
  await page.getByRole('button', { name: /open questions/i }).click();

  await page.locator('.facts__stops-summary').click();
  await expect(page.locator('.facts__stops-body')).toBeHidden();
  await page.locator('.facts__stops-summary').hover();
  await expect(page.locator('.facts__stops-preview')).toBeVisible();
  await page.locator('.facts__stops-heading').click();
  await expect(page.locator('.facts__stops-body')).toBeVisible();

  await page.getByRole('button', { name: /back to about you/i }).click();
  await page.getByRole('button', { name: /open details/i }).click();
  await page.locator('[data-card="permanent"] .details-card__head').click();
  await expect(page.locator('#section-middleName')).toBeVisible();
  await expect(page.locator('#section-middleName')).toHaveAttribute('maxlength', '25');
  await expect(page.locator('#section-middleName')).toHaveAttribute(
    'placeholder',
    'Middle name (optional)',
  );
  await expect(page.getByText(/must match your pan/i)).toBeVisible();
});

test('a manual return can add one parsed paper without losing its answers', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);
  await page.locator('[data-point="start"] button').click();
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await expect(page.locator('.start__need-drawer')).toBeVisible();
  await page.getByRole('button', { name: /^portal download$/i }).click();
  await page.locator('.start__need-file').setInputFiles('test/fixtures/prefill/sample_itr1.json');

  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
  await page.getByRole('button', { name: /open details/i }).click();
  await page.locator('[data-card="pan"] .details-card__head').click();
  await expect(page.locator('#section-pan')).toHaveValue('ABCDE1234F');
});

test('a prefilled IFSC is checked on Continue', async ({ page }) => {
  await mockIfsc(page);
  let ifscRequests = 0;
  page.on('request', (request) => {
    if (request.url().startsWith('https://ifsc.razorpay.com/')) ifscRequests += 1;
  });
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);
  await page.locator('[data-point="start"] button').click();
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await expect(page.locator('.start__need-drawer')).toBeVisible();
  await page.getByRole('button', { name: /^portal download$/i }).click();
  await page.locator('.start__need-file').setInputFiles('test/fixtures/prefill/sample_itr1.json');

  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
  await page.getByRole('button', { name: /open details/i }).click();
  for (const card of ['pan', 'permanent', 'bank', 'declaration']) {
    await page.locator(`[data-card="${card}"] .details-card__head`).click();
  }
  await expect(page.locator('.app-header__save')).toHaveAttribute('data-save', 'saved');
  await expect(page.locator('#section-bankRows-0-ifsc')).toHaveValue('HDFC0001234');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-fatherName').fill('Suresh Sharma');
  await expect(page.locator('#section-fatherName')).toHaveValue('Suresh Sharma');
  await page.locator('#section-capacity').selectOption('S');
  await page.locator('#section-place').fill('Pune');
  await expect(page.locator('#section-capacity')).toHaveValue('S');
  await expect(page.locator('#section-place')).toHaveValue('Pune');
  await expect(page.locator('#section-fatherName')).toHaveValue('Suresh Sharma');
  await expect(page.locator('.app-header__save')).toHaveAttribute('data-save', 'saved');
  expect(ifscRequests).toBe(0);

  await page.locator('.section__next').click();

  await expect.poll(() => ifscRequests).toBe(1);
  await expect(page.getByText('HDFC Bank · Koramangala, Bangalore')).toBeVisible();
  await expect(page.getByRole('heading', { name: /personal details/i })).toBeVisible();
  await page.locator('.section__next').click();
  await expect(page.locator('.about-overview__next')).toBeVisible();
});

test('bank accounts validate, collapse into a row and remove with confirmation', async ({ page }) => {
  await mockIfsc(page);
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);
  await page.getByRole('button', { name: /open details/i }).click();
  await page.locator('[data-card="bank"] .details-card__head').click();
  await page.getByRole('button', { name: /add bank account/i }).click();

  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-ifsc').press('Tab');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await expect(page.locator('.section__bank-card .section__need')).toHaveCount(4);
  await expect(page.getByText('HDFC Bank · Koramangala, Bangalore')).toBeVisible();
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
  await expect(page.locator('.section__bank-card')).toHaveAttribute('data-open', 'no');
  await expect(page.locator('.section__bank-summary')).toContainText('••••7890');

  await page.locator('.section__bank-head').click();
  const remove = page.locator('.section__bank-remove');
  await expect(remove.locator('.icon')).toBeVisible();
  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click();
  await expect(page.locator('.section__bank-card')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(page.locator('.section__bank-card')).toHaveCount(0);
});

test('the house page asks only relevant fields and validates before moving on', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.getByRole('button', { name: /open questions/i }).click();
  await page
    .locator('[data-fact="income"]')
    .getByRole('radio', { name: 'No source of income', exact: true })
    .click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'One', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.about-group__actions .section__next').click();
  await page.locator('[data-point="income"] button').first().click();
  await page.locator('[data-point="income"] .ledger-panel__fold').click();
  await page.locator('[data-ledger-section="house"] button').click();

  await expect(page.locator('.section__group').filter({ hasText: 'Properties' })).toHaveCount(0);
  await expect(page.locator('[data-field="houseCoOwners"] .section__row')).toHaveCount(0);
  await expect(page.locator('[data-field="houseLoans"] .section__row')).toHaveCount(0);
  const propertyHeader = page.locator('[data-field="house"] .collapsible-card__toggle').first();
  if ((await propertyHeader.getAttribute('aria-expanded')) === 'false') await propertyHeader.click();
  await page.locator('[data-field="type"]').getByRole('radio', { name: /let out/i }).click();
  await page.locator('#section-house-0-rent').fill('24000');
  await page.locator('#section-house-0-addrDetail').fill('Flat 1');
  await page.locator('#section-house-0-city').fill('Pune');
  await page.locator('#section-house-0-state').selectOption('Maharashtra');
  await page.locator('#section-house-0-share').fill('33.33');

  await page
    .locator('[data-field="houseCoOwners"]')
    .getByRole('radio', { name: 'Yes', exact: true })
    .click();
  await page.locator('#section-houseCoOwners-0-name').fill('Spouse');
  await page.locator('#section-houseCoOwners-0-share').fill('66.67');

  await page
    .locator('[data-field="houseLoans"]')
    .getByRole('radio', { name: 'Yes', exact: true })
    .click();
  await page.locator('[data-field="lenderType"]').getByRole('radio', { name: /^bank$/i }).click();
  await page.locator('#section-houseLoans-0-lenderName').fill('HDFC Bank');
  await page.locator('#section-houseLoans-0-accountNo').fill('HL-1');
  await page.locator('#section-houseLoans-0-date').fill('2020-01-01');
  await page.locator('#section-houseLoans-0-totalLoan').fill('500000');
  await page.locator('#section-houseLoans-0-outstanding').fill('400000');
  await page.locator('#section-houseLoans-0-interest').fill('100000');
  await expect(page.locator('[data-field="qualifiesFor2L"]')).toHaveCount(0);
  await expect(page.locator('.section__house-interest-total')).toContainText('1,00,000');

  await page.getByRole('button', { name: /^continue$/i }).click();
  await expect(page.getByRole('heading', { name: /your other income/i })).toBeVisible();
});

test('the form uses the laptop width, with one column on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await answerFacts(page);
  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
  await page.getByRole('button', { name: /open details/i }).click();

  const width = await page.locator('.section').evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(700);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  await page.setViewportSize({ width: 1024, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  const columns = await page
    .locator('.section')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
});

test('the papers journey asks for each document, then the facts, then the details', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /upload your tax papers/i }).click();

  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'documents');
  await expect(page.locator('.document')).toBeVisible();

  // Form 16: the only real certificate in the repo is for an older year, so skip it by name.
  await page.getByRole('button', { name: /i don't have this/i }).click();

  // The portal prefill is readable; the screen must show what it read before moving on.
  await expect(page.locator('.document')).toHaveAttribute('data-document', 'prefill');
  await page.locator('.document__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');
  await expect(page.locator('[data-receipt="yes"]')).toBeVisible();
  await page.locator('.document__forward').click();

  // Broker: there is no broker file in this journey.
  await expect(page.locator('.document')).toHaveAttribute('data-document', 'broker');
  await page.getByRole('button', { name: /i don't have this/i }).click();

  // The facts follow the last paper, then the details.
  await answerFacts(page);
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'section');
  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
});

test('several papers can be given in one drop, and each is read under its own kind', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'documents');

  // One drop holding the portal file. The batch zone, not the per-paper one: they are separate
  // controls with separate wording, which is why this selector names the batch input.
  await page.locator('.batch__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');

  // A card for the file, marked ready, and it says what kind it was taken to be.
  const card = page.locator('.batch__card').first();
  await expect(card).toHaveAttribute('data-status', 'ready');
  await expect(card).toContainText(/portal download/i);

  // Continue shows the count, and taking it moves the journey on.
  await expect(page.getByRole('button', { name: /continue with 1 file/i })).toBeVisible();
  await page.getByRole('button', { name: /continue with 1 file/i }).click();

  await expect(page.getByRole('heading', { name: /a few facts/i })).toBeVisible();
});

test('a file the app cannot place is named, not dropped', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'documents');

  await page.locator('.batch__input').setInputFiles('package.json');

  const card = page.locator('.batch__card').first();
  await expect(card).toHaveAttribute('data-status', 'unknown');
  await expect(card).toContainText('package.json');
  // Nothing was read, so nothing may be continued with.
  await expect(page.getByRole('button', { name: /continue with/i })).toHaveCount(0);
});

test('a stop walks the working steps and refuses at the end', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.getByRole('button', { name: /open questions/i }).click();
  await page.getByLabel(/crypto or virtual assets/i).check();

  await answerFacts(page);

  // The special situation no longer blocks the working steps.
  await expect(page.getByRole('heading', { name: /about you/i })).toBeVisible();
  await openAllDetailCards(page);
  await addBankAccount(page);

  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await continueSection(page, /personal details/i);
  await page.locator('.about-overview__next').click();

  await expect(page.getByRole('heading', { name: /what you earned/i })).toBeVisible();
  await page.locator('.section-menu__next').click();
  await continueSection(page, /your salary/i);
  await continueSection(page, /your other income/i);

  await expect(page.getByRole('heading', { name: /what you can save/i })).toBeVisible();
  await page.locator('.section-menu__next').click();
  await continueSection(page, /your savings/i);
  await continueSection(page, /tax already paid/i);

  await expect(page.getByRole('heading', { name: /needs your attention/i })).toBeVisible();
  await expect(page.getByText(/needs its own schedule/i)).toBeVisible();
});

test('every landing start goes to the two-option page', async ({ page }) => {
  await page.goto('/');

  const starts = page.locator('a[href="/app"]');
  await expect(starts.first()).toBeVisible();
  await starts.first().click();

  await expect(page).toHaveURL(/\/app/);
  await expect(page.getByRole('button', { name: /upload your tax papers/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /fill step by step/i })).toBeVisible();
});

test('reduced motion reaches the DOM signal and unpins the stage', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced');
  await expect(page.locator('.land-stage')).toHaveAttribute('data-pinned', 'no');
  await expect(page.locator('.land-stage__step')).toHaveCount(4);
  // Every step is readable at once: no dimming, no scroll needed.
  for (const step of await page.locator('.land-stage__step').all()) {
    expect(await step.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('full');
  await expect(page.locator('.land-stage')).toHaveAttribute('data-pinned', 'yes');
});

for (const path of ['/', '/classic', '/app']) {
  test(`no request leaves the origin on ${path}`, async ({ page }) => {
    const foreign: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (url.startsWith('data:') || url.startsWith('blob:')) return;
      if (!url.startsWith('http://127.0.0.1:4328')) foreign.push(url);
    });

    await page.goto(path);
    await page.waitForLoadState('networkidle');

    expect(foreign).toEqual([]);
  });
}

test('the header stays on top of the page while it scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const header = page.locator('.land-header');
  // Past the notice bar first, which is above the header and is not sticky.
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(120);
  const pinned = (await header.boundingBox())!;
  expect(pinned.y).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, 2400));
  await page.waitForTimeout(120);

  const after = (await header.boundingBox())!;
  // Pinned means it did not move, and it is still what a click would land on.
  expect(Math.abs(after.y - pinned.y)).toBeLessThanOrEqual(1);
  await expect(header).toBeInViewport();
  expect(await header.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');

  // The page underneath must have moved, or the check above proves nothing.
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(2000);
});

test('the header stays see-through, but blurs what passes behind it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, 2400));
  await page.waitForTimeout(150);

  const bar = await page.locator('.land-header').evaluate((el) => {
    const style = getComputedStyle(el);
    const alpha = /\/\s*([\d.]+)\)/.exec(style.backgroundColor)?.[1];
    return {
      seeThrough: alpha === undefined ? style.backgroundColor : Number(alpha) < 1,
      blur: style.backdropFilter || '',
    };
  });

  // The founder asked for a see-through bar; the fix for text showing through it is the blur.
  expect(bar.seeThrough).toBe(true);
  expect(bar.blur).toContain('blur');
});

test('the hero sits in its own box, with a faint grid and all three facts', async ({ page }) => {
  await page.goto('/');

  const box = await page.locator('.land-box').evaluate((el) => {
    const style = getComputedStyle(el);
    const grid = getComputedStyle(el, '::before');
    const rect = el.getBoundingClientRect();
    return {
      bg: style.backgroundColor,
      radius: style.borderRadius,
      left: Math.round(rect.left),
      gridImage: grid.backgroundImage,
      gridOpacity: Number(grid.opacity),
    };
  });

  // A panel, inset from the screen edge, with real corners, filled by the theme.
  expect(box.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(Number.parseFloat(box.radius)).toBeGreaterThan(8);
  expect(box.left).toBeGreaterThan(0);
  expect(box.left).toBeLessThan(40);
  // The founder asked for a wash with a faint grid, so the grid must be drawn and stay faint.
  expect(box.gridImage).toContain('radial-gradient');
  expect(box.gridOpacity).toBeGreaterThan(0);
  expect(box.gridOpacity).toBeLessThanOrEqual(0.6);

  // The three promises are the reason the hero was allowed to keep its extra row.
  for (const claim of [
    'Nothing leaves this device',
    'No login, no account',
    'Saved as you type',
  ]) {
    await expect(page.locator('.land-hero__meta')).toContainText(claim);
  }

  // The founder asked for a symbol per fact instead of a plain dot. Each must really be drawn,
  // not merely present in the markup: a hidden SVG passes a count and tells the reader nothing.
  await expect(page.locator('.land-fact')).toHaveCount(3);
  const drawn = await page.locator('.land-fact svg').evaluateAll((icons) =>
    icons.map((icon) => {
      const style = getComputedStyle(icon);
      return {
        display: style.display,
        width: Math.round(icon.getBoundingClientRect().width),
        paths: icon.querySelectorAll('rect, path, circle').length,
      };
    }),
  );
  expect(drawn).toHaveLength(3);
  for (const icon of drawn) {
    expect(icon.display).not.toBe('none');
    expect(icon.width).toBeGreaterThan(4);
    expect(icon.paths).toBeGreaterThan(0);
  }
});

test('the hero panel stays compact while its inside scrolls through it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const read = () =>
    page.evaluate(() => {
      const box = document.querySelector('.land-box') as HTMLElement;
      const foot = document.querySelector('.land-demo__foot') as HTMLElement;
      const rect = box.getBoundingClientRect();
      const footRect = foot.getBoundingClientRect();
      return {
        height: Math.round(rect.height),
        shift: Number.parseFloat(getComputedStyle(box.parentElement as HTMLElement).getPropertyValue('--land-shift')) || 0,
        footInPanel: footRect.top >= rect.top && footRect.bottom <= rect.bottom,
      };
    });

  const start = await read();
  expect(start.footInPanel).toBe(false);

  // Scrolling moves the panel's inside, not the panel.
  await page.evaluate(() => window.scrollTo(0, 298));
  await page.waitForTimeout(600);
  const end = await read();

  expect(end.height).toBe(start.height);
  expect(end.shift).toBeGreaterThan(200);
  // The whole example, including its own foot note, is now inside the same panel.
  expect(end.footInPanel).toBe(true);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  const back = await read();
  expect(back.shift).toBe(0);
  expect(back.height).toBe(start.height);
});

test('the hero headline and its sentence each hold one line on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  const lines = await page.evaluate(() => {
    const count = (el: HTMLElement) =>
      Math.round(el.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(el).lineHeight));
    const h1 = document.querySelector('.land-h1') as HTMLElement;
    const sub = document.querySelector('.land-hero__sub') as HTMLElement;
    const copy = document.querySelector('.land-hero__copy') as HTMLElement;
    const style = getComputedStyle(copy);
    const room = copy.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    return { h1Lines: count(h1), subLines: count(sub), h1Overflow: h1.scrollWidth - room };
  });

  // The founder asked for both on one line, like the reference site.
  expect(lines.h1Lines).toBe(1);
  expect(lines.subLines).toBe(1);
  // One line must not be bought by pushing the words out of the box.
  expect(lines.h1Overflow).toBeLessThanOrEqual(0);
});

test('the hero box ends on the same screen, so all four corners are seen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const box = await page.locator('.land-box').evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
  });

  // The founder asked for the reference site's panel: seen whole, not cut by the fold.
  expect(box.top).toBeGreaterThan(0);
  expect(box.bottom).toBeLessThanOrEqual(900);
  expect(box.bottom).toBeGreaterThan(700);
});

test('the hero box takes the dark paper shade', async ({ page }) => {
  await page.goto('/');
  const light = await page
    .locator('.land-box')
    .evaluate((el) => getComputedStyle(el).backgroundColor);

  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const dark = await page
    .locator('.land-box')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dark).not.toBe(light);
});

test('the statement fills in letter by letter as the page scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const band = page.locator('.land-statement');
  const top = await band.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const shown = () =>
    page.evaluate(
      () => document.querySelectorAll('.land-statement__char[data-shown="yes"]').length,
    );

  // It holds still while the reader scrolls through it, and letters fill as they go.
  await page.evaluate((y) => window.scrollTo(0, y), top - 150);
  await page.waitForTimeout(200);
  const atStart = await shown();
  await page.evaluate((y) => window.scrollTo(0, y), top + 400);
  await page.waitForTimeout(250);
  const midWay = await shown();
  await page.evaluate((y) => window.scrollTo(0, y), top + 1600);
  await page.waitForTimeout(250);
  const atEnd = await shown();

  expect(atStart).toBeLessThan(midWay);
  expect(midWay).toBeLessThan(atEnd);
  expect(await page.locator('.land-statement__char').count()).toBe(atEnd);

  // Marking a letter is not enough: a reached letter must actually be solid on screen, or the
  // sentence would stay faded while the attribute says it was filled.
  const solid = await page.evaluate(() => {
    const chars = [...document.querySelectorAll('.land-statement__char[data-shown="yes"]')];
    return getComputedStyle(chars[0]).opacity;
  });
  expect(Number(solid)).toBeGreaterThan(0.9);
});

test('no price or form claim names something the app does not do', async ({ page }) => {
  await page.goto('/');

  // Every one of these was on the live page and untrue: the app never asks for a bank account,
  // has no checkout to refund, and offers no email help.
  for (const falseClaim of [
    'Bank details',
    '100% comes back by email',
    'A human answers by email',
    'refund block',
  ]) {
    await expect(page.locator('body')).not.toContainText(falseClaim);
  }
});

test('the theme control is a switch that changes the page', async ({ page }) => {
  await page.goto('/');

  const control = page.locator('.theme-toggle');
  await expect(control).toHaveAttribute('role', 'switch');
  await expect(control).toHaveAttribute('aria-checked', 'false');

  const paper = await page.locator('.land').evaluate((el) => getComputedStyle(el).backgroundColor);
  await control.click();

  await expect(control).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const dark = await page.locator('.land').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dark).not.toBe(paper);
});

test('the stage pins and advances through its four steps', async ({ page }) => {
  // A desktop viewport, which is where the pinned track is meant to run.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const stage = page.locator('.land-stage');
  await expect(stage).toHaveAttribute('data-pinned', 'yes');

  const height = await stage.evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThan(page.viewportSize()!.height * 2);

  const stageTop = await stage.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, y), stageTop + 120);
  const topWhilePinned = await page
    .locator('.land-stage__panel')
    .evaluate((el) => Math.round(el.getBoundingClientRect().top));

  await page.evaluate(() => window.scrollBy(0, 900));
  const stillPinned = await page
    .locator('.land-stage__panel')
    .evaluate((el) => Math.round(el.getBoundingClientRect().top));
  expect(Math.abs(stillPinned - topWhilePinned)).toBeLessThan(8);
  await expect(page.locator('.land-stage__step[data-active="yes"]')).not.toHaveAttribute(
    'data-step',
    'papers',
  );
});

test('a step opens the detail panel, and Escape closes it', async ({ page }) => {
  await page.goto('/');
  await page.locator('.land-stage__more').first().click();

  const dialog = page.locator('.land-pop__panel');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.land-pop__group')).toHaveCount(4);
  await expect(dialog).toContainText(/what you give/i);

  await page.keyboard.press('Escape');
  await expect(page.locator('.land-pop')).toHaveCount(0);
});

test('the estimator shows the engine figure, not a hand-written one', async ({ page }) => {
  await page.goto('/');
  const values = page.locator('.land-side__value');
  await expect(values).toHaveCount(2);
  // 12,00,000 with 1,50,000 of 80C: nil under the new rules, 1,17,000 under the old.
  await expect(values.nth(0)).toHaveText('₹0');
  await expect(values.nth(1)).toHaveText('₹1,17,000');

  await page.locator('#land-income').fill('2500000');
  await expect(values.nth(0)).not.toHaveText('₹0');
});

test('a phone keeps the page readable and unclipped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(
    true,
  );

  await expect(page.locator('.land-h1')).toBeVisible();
  await expect(page.locator('.land-demo')).toBeVisible();
  // A stuck panel plus a 340svh track is unusable on a phone, so the stage is a plain stack there.
  await expect(page.locator('.land-stage__hold')).toHaveCSS('position', 'static');
  await expect(page.locator('.land-stage__step')).toHaveCount(4);
});

test('the page is complete without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto('/');

  // Every band is in the markup and visible: the reveal effect is armed by script, and a
  // visitor without it must not get an empty page below the first screen.
  await expect(page.locator('[data-block]')).toHaveCount(BLOCK_COUNT);
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll('[data-block]')]
      .filter((el) => getComputedStyle(el).opacity !== '1')
      .map((el) => el.getAttribute('data-block')),
  );
  expect(hidden).toEqual([]);

  await expect(page.locator('a.land-btn--primary').first()).toHaveAttribute('href', '/app');
  await expect(page.locator('.land-faq__item').first()).toBeVisible();
  await context.close();
});

test('a short screen keeps the ways into the app and the form picker visible', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');

  await expect(page.locator('a.land-btn--primary').first()).toBeInViewport();
  await expect(page.locator('a.land-btn--ghost').first()).toBeInViewport();
});

test('the current page is still reachable beside the new one', async ({ page }) => {
  await page.goto('/classic');
  await expect(page.locator('.landing')).toBeVisible();
  await expect(page.locator('.landing__trailer')).toBeVisible();

  await page.goto('/compare');
  await expect(page.locator('iframe[title="The new landing page"]')).toBeVisible();
  await expect(page.locator('iframe[title="The current landing page"]')).toBeVisible();
});

test('the PDF-drop leg is founder-gated, not silently skipped', () => {
  const fixtures = readdirSync('test/fixtures/form16');
  test.skip(
    !fixtures.some((name) => /2025-26|2025_26/.test(name)),
    'needs a real AY 2025-26 Form 16 (or a founder-approved Form16Summary JSON fixture); ' +
      `the repo only has ${fixtures.join(', ')}, whose FY the pipeline refuses`,
  );
});
