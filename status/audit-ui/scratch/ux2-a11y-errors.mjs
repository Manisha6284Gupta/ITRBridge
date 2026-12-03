import {
  launch,
  BASE,
  answerFacts,
  fillDetails,
  walkToPaid,
  saveJson,
  shot,
  killToolbar,
} from './ux2-lib.mjs';

const out = {};
const { browser, page } = await launch();

// Required-field error on the details screen.
await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(600);
await answerFacts(page);
await page.getByRole('button', { name: /open details/i }).click();
await page.waitForTimeout(500);
await page.locator('.section__next').click();
await page.waitForTimeout(500);
await killToolbar(page);
out.detailsError = await page.evaluate(() => {
  const alert = [...document.querySelectorAll('[role="alert"]')].filter((el) => el.getBoundingClientRect().height > 0);
  const active = document.activeElement;
  return {
    alerts: alert.map((el) => el.textContent.trim()).slice(0, 5),
    active: {
      tag: active?.tagName,
      id: active?.id,
      ariaInvalid: active?.getAttribute('aria-invalid'),
      ariaDescribedBy: active?.getAttribute('aria-describedby'),
      ariaRequired: active?.getAttribute('aria-required'),
    },
    invalidCount: document.querySelectorAll('[aria-invalid="true"]').length,
    describedCount: document.querySelectorAll('[aria-describedby]').length,
  };
});
await shot(page, 'error-details-required', { fullPage: false });

// Money field error: an unreadable amount is announced and tied to the input.
const salaryContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
const salaryPage = await salaryContext.newPage();
await salaryPage.goto(BASE + '/app');
await salaryPage.waitForTimeout(1200);
await salaryPage.getByRole('button', { name: /fill step by step/i }).click();
await salaryPage.waitForTimeout(600);
await answerFacts(salaryPage);
await fillDetails(salaryPage);
await salaryPage.locator('.section__next').click();
await salaryPage.locator('.about-overview__next').click();
await salaryPage.locator('.section-menu__next').click();
await salaryPage.waitForTimeout(700);
const gross = salaryPage.locator('#section-salaryRows-0-grossSalary');
await gross.fill('abc');
await gross.blur();
await salaryPage.waitForTimeout(400);
out.moneyError = await salaryPage.evaluate(() => {
  const input = document.querySelector('#section-salaryRows-0-grossSalary');
  const alert = input?.closest('.money-field')?.querySelector('[role="alert"]');
  return {
    inputInvalid: input?.getAttribute('aria-invalid'),
    describedBy: input?.getAttribute('aria-describedby'),
    alertId: alert?.id,
    alertText: alert?.textContent?.trim(),
    describedMatches: input?.getAttribute('aria-describedby') === alert?.id,
  };
});
await killToolbar(salaryPage);
await shot(salaryPage, 'error-salary-amount', { fullPage: false });

// Required marker versus aria-required on every visible field.
out.required = await salaryPage.evaluate(() =>
  [...document.querySelectorAll('input, select, textarea')]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden';
    })
    .map((el) => ({
      id: el.id,
      marker: el.closest('[data-field]')?.querySelector('.section__need[data-required="yes"]') !== null,
      ariaRequired: el.getAttribute('aria-required'),
      native: el.hasAttribute('required'),
    }))
    .filter((f) => f.marker && f.ariaRequired !== 'true' && !f.native),
);

saveJson('ux2-a11y-errors.json', out);
console.log(JSON.stringify(out, null, 1));
await browser.close();
