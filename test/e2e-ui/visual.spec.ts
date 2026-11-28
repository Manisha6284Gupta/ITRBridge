import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

/** The facts screen sits between the door and the first section. */
async function pastFacts(page: Page): Promise<void> {
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
  }
  const facts = page.locator('.facts');
  await expect(facts).toBeVisible();
  await page
    .locator('[data-fact="income"]')
    .getByRole('radio', { name: 'No source of income', exact: true })
    .click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await facts.getByRole('button', { name: /^continue$/i }).click();
  await expect(page.locator('.section')).toBeVisible();
}

test('the app shell and start screen are styled', async ({ page }) => {
  await page.goto('/app');
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('.spine')).toBeVisible();
  const maxWidth = await page.locator('.spine').evaluate((el) => getComputedStyle(el).maxWidth);
  expect(maxWidth).not.toBe('none');
  await expect(page.locator('.start__question')).toBeVisible();
  await expect(page).toHaveScreenshot('app-drop.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});

test('the answers form is a form grid', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await pastFacts(page);
  await expect(page.locator('.section')).toBeVisible();

  await expect(page.locator('.section')).toHaveCSS('display', 'grid');
  await expect(page).toHaveScreenshot('app-questions.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});

test('dark mode and a phone keep the answers usable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await pastFacts(page);
  await expect(page.locator('.section')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 16, 12)');
  const columns = await page
    .locator('.section')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
  await expect(page).toHaveScreenshot('app-questions-mobile-dark.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});

test('the reduced landing is the static page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  // With motion reduced the stage is never pinned, so the page never depends on script for height.
  await expect(page.locator('.land-stage')).toHaveAttribute('data-pinned', 'no');
  await expect(page.locator('.land-stage__step')).toHaveCount(4);
  await expect(page).toHaveScreenshot('landing-hero.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});

test('the landing follows the theme toggle into its dark paper', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const paper = await page.locator('.land').evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate(() => document.fonts.ready);

  const dark = await page.locator('.land').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dark).not.toBe(paper);
  await expect(page).toHaveScreenshot('landing-dark.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});

test('the current landing is unchanged', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/classic');
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('[data-hold]')).toHaveCount(6);
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'static');
  await expect(page).toHaveScreenshot('landing-classic.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});
