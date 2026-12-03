// FORM-1 orchestrator manual pass: one rule per section on the real dev server.
// Read-only for source: writes screenshots and scratch JSON only.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BASE, view, overflow, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
mkdirSync(OUT, { recursive: true });
const base = readJson('ux2-session.json');
const log = [];
const note = (name, value) => {
  log.push({ name, value });
  console.log(name, JSON.stringify(value));
};

async function newPage(viewport = { width: 1440, height: 900 }) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport });
  await context.route('https://ifsc.razorpay.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ BANK: 'HDFC Bank', BRANCH: 'Kothrud', CITY: 'Pune' }),
    }),
  );
  const page = await context.newPage();
  return { browser, page };
}

async function seed(page, screen, extra) {
  await page.goto(BASE + '/app');
  await page.waitForTimeout(900);
  await writeSession(page, {
    ...base,
    result: null,
    chosenRegime: null,
    screen,
    ...extra,
  });
  await page.reload();
  await page.waitForTimeout(1400);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1200);
  }
  await killToolbar(page);
}

async function alertInfo(page) {
  const el = page.locator('[role="alert"]');
  const count = await el.count();
  const text = count === 0 ? '' : await el.first().innerText().catch(() => '');
  const lines = count === 0 ? [] : await el.first().locator('p').allInnerTexts().catch(() => []);
  const focus = await page.evaluate(() => ({
    id: document.activeElement?.id ?? null,
    tag: document.activeElement?.tagName ?? null,
    text: (document.activeElement?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50),
  }));
  return {
    alertCount: count,
    text,
    lines,
    focus,
    view: await view(page),
    section: await page.locator('.section[data-section]').getAttribute('data-section').catch(() => null),
    overflow: (await overflow(page)).overflow,
  };
}

async function shot(page, name, fullPage = true) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/form1-${name}.png`, fullPage });
}

const salaryRow = {
  employerName: 'Acme Systems Pvt Ltd',
  grossSalary: 120000000,
  tds: 0,
  exemptions: 0,
  retirementExemptions: 5000000,
  employerAddress: 'Acme House',
  employerCity: 'Pune',
  employerState: 'Maharashtra',
  natureOfEmployment: 'OTH',
};
const salaryAnswers = { ...base.answers, salaryRows: [salaryRow] };

// 1. Salary: retirement ₹50,000 over a ₹0 section-10 total.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', { sectionId: 'salary', sectionPoint: 'income', answers: salaryAnswers });
  const toggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
    await page.waitForTimeout(300);
  }
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('salary-bad', await alertInfo(page));
  await shot(page, 'salary-bad');
  await page.locator('#section-salaryRows-0-exemptions').fill('50000');
  await page.waitForTimeout(800);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('salary-good', await alertInfo(page));
  await shot(page, 'salary-good');
  await browser.close();
}

// 1b. Salary: two issues at once (retirement and employer NPS).
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'salary',
    sectionPoint: 'income',
    answers: { ...base.answers, salaryRows: [{ ...salaryRow, employerNps: 100000 }] },
  });
  const toggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
    await page.waitForTimeout(300);
  }
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('salary-multiple', await alertInfo(page));
  await shot(page, 'salary-multiple');
  await browser.close();
}

// 2. Details: a revised return with a 5-digit acknowledgement.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'details',
    sectionPoint: 'about',
    answers: { ...base.answers, revised: 'yes', originalAckNumber: '12345', originalFiledDate: '2026-07-01' },
  });
  await page.locator('.about-card').filter({ hasText: 'Personal details' }).click();
  await page.waitForTimeout(800);
  // The first save runs the bank IFSC lookup and returns; the second writes the bank name back
  // and returns; the third reaches the acknowledgement rule. Wait for the lookup between saves.
  await page.locator('.details-card__head').filter({ hasText: 'PAN and return type' }).click();
  await page.waitForTimeout(300);
  await page.locator('.section__next').click();
  await page.waitForTimeout(2600);
  let current = await alertInfo(page);
  for (let pass = 0; pass < 2 && current.alertCount === 0 && current.section === 'details'; pass += 1) {
    await page.locator('.section__next').click();
    await page.waitForTimeout(1200);
    current = await alertInfo(page);
  }
  note('details-bad', current);
  await shot(page, 'details-bad');
  await page.locator('#section-originalAckNumber').fill('123456789012345');
  await page.waitForTimeout(800);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('details-good', await alertInfo(page));
  await shot(page, 'details-good');
  await browser.close();
}

// 3. House: own share 30 + co-owner 60.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'house',
    sectionPoint: 'income',
    answers: {
      ...base.answers,
      houseProperties: 1,
      house: [{
        type: 'self_occupied',
        addrDetail: '12A',
        city: 'Pune',
        state: 'Maharashtra',
        share: 30,
        interestPaid: 0,
      }],
      houseCoOwners: [{ property: 1, name: 'Suresh Sharma', share: 60 }],
      houseLoans: [],
    },
  });
  const toggle = page.locator('[data-field="house"] .collapsible-card__toggle').first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
    await page.waitForTimeout(300);
  }
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('house-bad', await alertInfo(page));
  await shot(page, 'house-bad');
  await page.locator('#section-house-0-share').fill('40');
  await page.waitForTimeout(800);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('house-good', await alertInfo(page));
  await shot(page, 'house-good');
  await browser.close();
}

// 4. Business: cash receipts above turnover.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'business',
    sectionPoint: 'income',
    answers: {
      ...base.answers,
      businessKind: '44AD',
      businessName: 'Acme Traders',
      businessNature: '01001',
      businessTurnover: 10000000,
      businessCash: 20000000,
      businessProfit: 10000000,
      tenIea: 'N',
    },
  });
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('business-bad', await alertInfo(page));
  await shot(page, 'business-bad');
  await page.locator('#section-businessCash').fill('50000');
  await page.waitForTimeout(800);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('business-good', await alertInfo(page));
  await shot(page, 'business-good');
  await browser.close();
}

// 5. Losses: an amount of zero.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'losses',
    sectionPoint: 'deductions',
    answers: {
      ...base.answers,
      losses: [{ head: 'HP', fromAy: '2024-25', amount: 0, filedOn: '2025-07-01' }],
    },
  });
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('losses-bad', await alertInfo(page));
  await shot(page, 'losses-bad');
  await page.locator('#section-losses-0-amount').fill('1000');
  await page.waitForTimeout(800);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('losses-good', await alertInfo(page));
  await shot(page, 'losses-good');
  await browser.close();
}

// 6. TDS: a bare other-TDS amount with no row.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'paid',
    sectionPoint: 'deductions',
    answers: { ...base.answers, otherTds: 10000 },
  });
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  note('tds-bad', await alertInfo(page));
  await shot(page, 'tds-bad');
  await browser.close();
}

// 6b. TDS: a complete row passes.
{
  const { browser, page } = await newPage();
  await seed(page, 'section', {
    sectionId: 'paid',
    sectionPoint: 'deductions',
    answers: {
      ...base.answers,
      tdsRows: [{
        deductorName: 'HDFC Bank',
        deductorTan: 'MUMA12345B',
        section: '94A',
        grossAmount: 10000,
        tdsAmount: 1000,
        year: '2025-26',
      }],
    },
  });
  await page.locator('.section__next').click();
  await page.waitForTimeout(1400);
  note('tds-good', await alertInfo(page));
  await shot(page, 'tds-good');
  await browser.close();
}

writeFileSync(`${SCRATCH}/form1-orch.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/form1-orch.json`);
