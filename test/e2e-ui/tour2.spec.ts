import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'no-preference' });

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `test-results/tour/${name}`, animations: 'disabled' });
}

test('tour 2: schedules, tabs, faq, footer, dark', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  for (const [sel, name] of [
    ['.land-band', 'tour-14-schedules.png'],
    ['.land-tabs', 'tour-15-tabs.png'],
    ['.land-faq', 'tour-16-faq.png'],
    ['.land-footer', 'tour-17-footer.png'],
  ] as const) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await shot(page, name);
  }

  await page.locator('.theme-toggle').click();
  await page.locator('.land-band').scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  await shot(page, 'tour-18-dark-band.png');

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await shot(page, 'tour-19-dark-top.png');
});

test('tour 2: measurements of what looks wrong', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const m = await page.evaluate(() => {
    const header = document.querySelector('.land-header') as HTMLElement;
    const panel = document.querySelector('.land-stage__panel') as HTMLElement;
    const grid = document.querySelector('.land-mistakes') as HTMLElement;
    const prices = document.querySelector('.land-prices') as HTMLElement;

    const cols = (el: HTMLElement) => getComputedStyle(el).gridTemplateColumns.split(' ').length;

    return {
      headerBg: getComputedStyle(header).backgroundColor,
      headerHeight: Math.round(header.getBoundingClientRect().height),
      stagePanelHeight: Math.round(panel.getBoundingClientRect().height),
      viewport: window.innerHeight,
      panelTallerThanViewport: panel.getBoundingClientRect().height > window.innerHeight,
      mistakeColumns: cols(grid),
      priceColumns: cols(prices),
      priceNoteCount: document.querySelectorAll('.land-price__note').length,
      priceSubCount: [...document.querySelectorAll('.land-prices ~ p, .land-price__note')].length,
      bankClaim: document.body.textContent?.includes('Bank details') ?? false,
      refundClaim: document.body.textContent?.includes('100% comes back by email') ?? false,
      humanClaim: document.body.textContent?.includes('A human answers by email') ?? false,
      verifyClaim: document.body.textContent?.includes('e-Verify') ?? false,
      filedClaim: /\bfiled\b/.test(document.body.textContent ?? ''),
      filingClaim: /\bStart filing\b/.test(document.body.textContent ?? ''),
    };
  });

  console.log('MEASURED ' + JSON.stringify(m, null, 1));
  expect(true).toBe(true);
});
