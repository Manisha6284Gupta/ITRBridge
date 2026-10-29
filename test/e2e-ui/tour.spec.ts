import { expect, test, type Page } from '@playwright/test';

/**
 * A reading pass over the landing page: it scrolls like a person, opens the interactive parts,
 * and photographs each band. Not a gate — the screenshots are for a human to look at.
 */

test.use({ reducedMotion: 'no-preference' });

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `test-results/tour/${name}`, animations: 'disabled' });
}

test('tour: desktop top of page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);

  const report = await page.evaluate(() => {
    const out: Array<Record<string, unknown>> = [];
    for (const block of document.querySelectorAll('[data-block]')) {
      const r = block.getBoundingClientRect();
      out.push({
        id: block.getAttribute('data-block'),
        top: Math.round(r.top + window.scrollY),
        height: Math.round(r.height),
      });
    }
    return {
      blocks: out,
      docHeight: document.documentElement.scrollHeight,
      toggle: {
        role: document.querySelector('.theme-toggle')?.getAttribute('role'),
        width: Math.round(document.querySelector('.theme-toggle')?.getBoundingClientRect().width ?? 0),
        text: document.querySelector('.theme-toggle')?.textContent?.trim(),
      },
      headerPos: getComputedStyle(document.querySelector('.land-header')!).position,
    };
  });
  console.log('REPORT ' + JSON.stringify(report));

  await shot(page, 'tour-01-top.png');
});

test('tour: header after scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(300);
  await shot(page, 'tour-02-header.png');
});

test('tour: statement band mid-reveal and settled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const statement = page.locator('.land-statement');
  const top = await statement.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

  await page.evaluate((y) => window.scrollTo(0, y), top + 120);
  await page.waitForTimeout(350);
  await shot(page, 'tour-03-statement-mid.png');

  await page.evaluate(() => window.scrollBy(0, 500));
  await page.waitForTimeout(500);
  await shot(page, 'tour-04-statement-done.png');
});

test('tour: the pinned stage', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const stage = page.locator('.land-stage');
  const top = await stage.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

  await page.evaluate((y) => window.scrollTo(0, y), top + 200);
  await page.waitForTimeout(400);
  await shot(page, 'tour-05-stage-a.png');

  await page.evaluate(() => window.scrollBy(0, 1100));
  await page.waitForTimeout(400);
  const active = await page.locator('.land-stage__step[data-active="yes"]').getAttribute('data-step');
  console.log('ACTIVE STEP ' + active);
  await shot(page, 'tour-06-stage-b.png');
});

test('tour: the detail pop-up', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.locator('.land-stage__more').first().click();
  await page.waitForTimeout(400);
  await shot(page, 'tour-07-popup.png');
});

test('tour: form picker and calculator', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.locator('#land-form').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, 'tour-08-picker.png');

  await page.locator('#land-calc').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, 'tour-09-calculator.png');
});

test('tour: mistakes and price', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.locator('.land-mistakes').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, 'tour-10-mistakes.png');

  await page.locator('.land-prices').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, 'tour-11-price.png');
});

test('tour: phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);

  const overflow = await page.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll('.land *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 2) {
        bad.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} right=${Math.round(r.right)}`);
      }
    }
    return { scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, bad: bad.slice(0, 12) };
  });
  console.log('PHONE ' + JSON.stringify(overflow));

  await shot(page, 'tour-12-phone.png');
});

test('tour: no script', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/');

  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll('[data-block]')]
      .filter((el) => getComputedStyle(el).opacity !== '1')
      .map((el) => el.getAttribute('data-block')),
  );
  const statement = await page.locator('.land-statement__line').textContent();
  console.log('NOJS hidden=' + JSON.stringify(hidden) + ' statement=' + JSON.stringify(statement));

  await page.screenshot({ path: 'test-results/tour-13-nojs.png', fullPage: false });
  await context.close();
});
