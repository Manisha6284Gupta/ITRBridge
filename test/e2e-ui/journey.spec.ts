import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * The journey smoke runs the *manual* path on purpose: the papers path needs a Form 16 whose FY
 * is 2025-26, and the only certificates in the repo are FY 2021-22 and FY 2018-19, which the
 * pipeline refuses by design. Fabricating one is not an option (AGENTS: founder-gated inputs).
 */

const MANUAL = {
  'q-pan': 'ABCPE1234F',
  'q-firstName': 'Ravi',
  'q-lastName': 'Sharma',
  'q-dob': '1990-01-15',
  'q-email': 'ravi.sharma@example.com',
  'q-residenceNo': '12A',
  'q-localityOrArea': 'Kothrud',
  'q-cityOrTownOrDistrict': 'Pune',
  'q-stateCode': '27',
  'q-employerName': 'Acme Systems Pvt Ltd',
  'q-grossSalary': '1200000',
  'q-fatherName': 'Suresh Sharma',
  'q-place': 'Pune',
};

async function fillQuestions(page: Page): Promise<void> {
  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('#q-capacity').selectOption('S');
}

async function view(page: Page): Promise<string | null> {
  return page.locator('[data-view]').getAttribute('data-view');
}

test('the empty-handed journey reaches a downloaded file', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /i don't have them/i }).click();
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'questions');

  await fillQuestions(page);

  // The runner compiles once the required facts are in, then shows the ledger.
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
  await expect(page.locator('[data-view]')).toHaveAttribute('data-view', 'downloadGuide');

  // L1 and L2 are verdicts; L3 is not, while D46 leaves the AY-2026 templates unavailable.
  await expect(page.locator('[data-layer="L1"] [data-verdict]')).toHaveAttribute(
    'data-verdict',
    'pass',
  );
  await expect(page.locator('[data-layer="L2"] [data-verdict]')).toHaveAttribute(
    'data-verdict',
    'pass',
  );
  await expect(page.locator('[data-layer="L3"] [data-verdict]')).toHaveCount(0);
  await expect(page.locator('.guide__pending')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.locator('a.guide__download').click();
  expect((await download).suggestedFilename()).toMatch(/^ITR-1-.*\.json$/);
});

test('reduced motion reaches the DOM signal and leaves no ambient node', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced');
  await expect(page.locator('[data-ambient]')).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('full');
  expect(await page.locator('[data-ambient]').count()).toBeGreaterThan(0);
});

for (const path of ['/', '/app']) {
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

test('the trailer pins and the reduced landing does not', async ({ page }) => {
  await page.goto('/');
  const pinned = page.locator('[data-hold="drop"]');
  expect(await pinned.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(
    page.viewportSize()!.height * 1.5,
  );
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'sticky');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'static');
  expect(await pinned.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(
    page.viewportSize()!.height * 1.5,
  );
});

test('a phone keeps the trailer readable and unclipped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  const scene = page.locator('[data-trailer-scene="drop"]');
  await scene.scrollIntoViewIfNeeded();
  const box = (await scene.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(scene.locator('.landing__line')).toBeInViewport();
});

test('the app carries no ambient motion when the device asks for less', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/app');

  await expect(page.locator('.spine__stage')).toHaveAttribute('data-stage', 'static');
  const breath = await page
    .locator('.spine__stage')
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(breath).toBe('none');
});

test('the reduced landing is the static page, with no script at all', async ({ browser }) => {
  // The unpin must not depend on JavaScript: a blocked or crashed script used to leave a reduced
  // visitor with six pinned 200svh scenes (11084 px instead of 5708 px).
  const context = await browser.newContext({
    javaScriptEnabled: false,
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.goto('/');

  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'static');
  const height = await page
    .locator('[data-hold="drop"]')
    .evaluate((el) => (el as HTMLElement).offsetHeight);
  expect(height).toBeLessThan(800 * 1.5);

  // The headline must be readable without JavaScript: an entrance animation that only
  // JavaScript can finish leaves it at opacity 0, and the page opens blank.
  const lead = page.locator('.landing__headline-lead');
  await expect(lead).toBeVisible();
  const opacity = await lead.evaluate((el) => getComputedStyle(el).opacity);
  expect(Number(opacity)).toBeGreaterThan(0.9);

  await context.close();
});

test('a short screen keeps the way into the app visible', async ({ page }) => {
  // A phone held sideways: the hero's centring pushed both links past the bottom edge.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');

  await expect(page.locator('a.landing__door').first()).toBeInViewport();
  await expect(page.locator('a.landing__price-jump').first()).toBeInViewport();
});

test('the landing stays inside its byte budget', () => {
  // The gate itself: brotli bytes for `/` (HTML + CSS + JS + fonts), measured from the build.
  expect(() => execFileSync('node', ['scripts/check-budget.mjs'], { stdio: 'pipe' })).not.toThrow();
});

test('the PDF-drop leg is founder-gated, not silently skipped', () => {
  const fixtures = readdirSync('test/fixtures/form16');
  test.skip(
    !fixtures.some((name) => /2025-26|2025_26/.test(name)),
    'needs a real AY 2025-26 Form 16 (or a founder-approved Form16Summary JSON fixture); ' +
      `the repo only has ${fixtures.join(', ')}, whose FY the pipeline refuses`,
  );
});
