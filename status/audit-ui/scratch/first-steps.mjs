// Read-only check of the first three screens: You (start), About you (overview), Questions.
// Writes shots first-*.png and scratch first-steps.json only.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { overflow, touchTargets, a11y, contrast } from './ux2-lib.mjs';

const BASE = 'http://localhost:4321';
const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
const results = {};

async function hideToolbar(page) {
  await page
    .evaluate(() => {
      for (const el of document.querySelectorAll('astro-dev-toolbar')) el.style.setProperty('display', 'none', 'important');
    })
    .catch(() => {});
}

async function snap(page, name) {
  await hideToolbar(page);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}

const simple = async (page) => ({
  overflow: await overflow(page),
  touch: await touchTargets(page),
  a11y: await a11y(page),
  contrast: await contrast(page),
});

const elInfo = (page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    return {
      activeTag: active?.tagName ?? null,
      activeText: (active?.innerText ?? active?.getAttribute?.('aria-label') ?? '').trim().replace(/\s+/g, ' ').slice(0, 80),
      activeId: active?.id || null,
    };
  });

async function run(viewport, theme) {
  const label = `${viewport.width}_${theme}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, colorScheme: theme });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

  try {
    await page.goto(BASE + '/app');
    await page.getByText('What do you have for this year?').waitFor({ timeout: 15000 });
    await page.waitForTimeout(900);

    const startText = await page.locator('[data-view="start"]').innerText();
    results[`start_${label}`] = { text: startText.slice(0, 1400), ...(await simple(page)) };
    await snap(page, `first-start-${label}`);

    await page.locator('[data-door="empty"]').click();
    await page.getByRole('heading', { name: 'About you', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(700);
    results[`about_${label}`] = {
      text: (await page.locator('.about-overview').innerText()).slice(0, 1400),
      ...(await simple(page)),
      cards: await page.locator('.about-card').evaluateAll((els) =>
        els.map((el) => ({
          text: (el.innerText ?? '').replace(/\s+/g, ' ').slice(0, 160),
          complete: el.getAttribute('data-complete'),
          width: Math.round(el.getBoundingClientRect().width),
          height: Math.round(el.getBoundingClientRect().height),
        })),
      ),
      continueDisabled: await page.locator('.about-overview__next').isDisabled(),
      hint: await page.locator('.about-overview__hint').innerText(),
    };
    await snap(page, `first-about-${label}`);

    await page.locator('.about-card').first().click();
    await page.getByRole('heading', { name: 'Questions', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(700);
    results[`questions_${label}`] = {
      text: (await page.locator('.about-questions').innerText()).slice(0, 1800),
      ...(await simple(page)),
      saveDisabled: await page.locator('.about-group__actions .section__next').isDisabled(),
      cards: await page.locator('[data-fact]').evaluateAll((els) =>
        els.map((el) => ({
          fact: el.getAttribute('data-fact'),
          text: (el.innerText ?? '').replace(/\s+/g, ' ').slice(0, 140),
          height: Math.round(el.getBoundingClientRect().height),
        })),
      ),
    };
    await snap(page, `first-questions-${label}`);

    // Does answering with the keyboard keep focus on the screen? (Previous audit: M7.)
    const sharesNo = page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true });
    await sharesNo.focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
    results[`keyboard_${label}`] = {
      before: { tag: 'BUTTON', text: 'No' },
      after: await elInfo(page),
      sharesText: (await page.locator('[data-fact="shares"]').innerText()).replace(/\s+/g, ' ').slice(0, 200),
    };

    await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
    await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
    await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
    await page.waitForTimeout(500);
    results[`questions_answered_${label}`] = {
      text: (await page.locator('.about-questions').innerText()).slice(0, 1600),
      saveDisabled: await page.locator('.about-group__actions .section__next').isDisabled(),
      ...(await simple(page)),
    };
    await snap(page, `first-questions-answered-${label}`);

    await page.getByRole('button', { name: 'Back to About you' }).click();
    await page.getByRole('heading', { name: 'About you', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(500);
    results[`about_after_${label}`] = {
      cards: await page.locator('.about-card').evaluateAll((els) =>
        els.map((el) => ({
          text: (el.innerText ?? '').replace(/\s+/g, ' ').slice(0, 140),
          complete: el.getAttribute('data-complete'),
        })),
      ),
      continueDisabled: await page.locator('.about-overview__next').isDisabled(),
      hint: await page.locator('.about-overview__hint').innerText(),
      ...(await simple(page)),
    };
    await snap(page, `first-about-after-${label}`);

    results[`console_${label}`] = logs.slice(0, 30);
  } catch (error) {
    results[`error_${label}`] = String(error);
    results[`console_${label}`] = logs.slice(0, 30);
  } finally {
    await browser.close();
  }
}

await run({ width: 1440, height: 900 }, 'light');
await run({ width: 390, height: 844 }, 'light');
await run({ width: 1440, height: 900 }, 'dark');
await run({ width: 390, height: 844 }, 'dark');

writeFileSync(`${SCRATCH}/first-steps.json`, JSON.stringify(results, null, 1));
const summary = Object.fromEntries(
  Object.entries(results).map(([k, v]) => [
    k,
    {
      error: v.error,
      overflow: v.overflow && { over: v.overflow.overflow, scrollWidth: v.overflow.scrollWidth, offenders: v.overflow.offenders?.length },
      touchBad: v.touch?.badCount ?? v.touch,
      contrastBad: v.contrast?.badCount,
      unnamed: v.a11y?.unnamed?.length,
      continueDisabled: v.continueDisabled,
      saveDisabled: v.saveDisabled,
      hint: v.hint,
      keyboardAfter: v.after && `${v.after.activeTag}:${v.after.activeText}:${v.after.activeId}`,
      console: v.console ?? v.console_light,
    },
  ]),
);
console.log(JSON.stringify(summary, null, 1));
