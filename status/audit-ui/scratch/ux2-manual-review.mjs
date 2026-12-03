import {
  launch,
  BASE,
  view,
  shot,
  overflow,
  touchTargets,
  a11y,
  contrast,
  saveJson,
  killToolbar,
  fillDetails,
  fillSalary,
} from './ux2-lib.mjs';

const results = [];
const { browser, page, consoleErrors } = await launch();

async function capture(name, { fullPage = true } = {}) {
  await killToolbar(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  const state = {
    name,
    view: await view(page),
    overflow: await overflow(page),
    targets: await touchTargets(page),
    a11y: await a11y(page),
    contrast: await contrast(page),
  };
  await shot(page, `${name}-top`, { fullPage: false });
  if (fullPage) await shot(page, `${name}-full`, { fullPage: true });
  results.push(state);
  saveJson('ux2-manual-review-results.json', results);
  console.log(
    `[${name}] view=${state.view} overflow=${state.overflow.overflow} targets=${state.targets.badCount} contrast=${state.contrast.badCount} unnamed=${state.a11y.unnamed.length}`,
  );
  console.log('  targets:', JSON.stringify(state.targets.bad.map((t) => `${t.w}x${t.h} ${t.tag} "${t.name}"`)));
  if (state.contrast.bad.length) console.log('  contrast:', JSON.stringify(state.contrast.bad));
}

await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(600);
await page.getByRole('button', { name: /open questions/i }).click();
await page.waitForTimeout(400);
const stopsSummary = page.locator('.facts__stops-summary');
if ((await stopsSummary.count()) > 0) await stopsSummary.click();
await page.waitForTimeout(400);
await page.getByText('I have income from crypto or virtual assets', { exact: true }).click();
await page.waitForTimeout(300);
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await capture('questions-stop-checked');
await page.locator('.section__next').click();
await page.waitForTimeout(400);
await fillDetails(page);
await page.locator('.section__next').click();
await page.locator('.about-overview__next').click();
await page.locator('.section-menu__next').click();
await page.waitForTimeout(500);
await fillSalary(page);
await page.locator('.section__next').click();
await page.waitForTimeout(500);
await page.locator('.section__next').click();
await page.waitForTimeout(600);
await page.locator('.section-menu__next').click();
await page.waitForTimeout(500);
await page.locator('.section__next').click();
await page.waitForTimeout(500);
await page.locator('.section__next').click();
await page.waitForTimeout(1500);
await capture('manual-review');
console.log('body', (await page.locator('body').innerText()).slice(0, 700));

const download = page.getByRole('link', { name: /download my answers/i });
console.log('download answers count', await download.count());
results.push({ name: 'manual-review-links', links: await page.locator('a').evaluateAll((as) => as.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href')?.slice(0, 80) }))) });
saveJson('ux2-manual-review-results.json', results);
console.log('console errors', consoleErrors);
await browser.close();
