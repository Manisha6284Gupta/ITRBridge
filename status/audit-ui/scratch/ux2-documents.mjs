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
  saveJson('ux2-documents-results.json', results);
  console.log(
    `[${name}] view=${state.view} overflow=${state.overflow.overflow} docW=${state.overflow.scrollWidth} ` +
      `targets=${state.targets.badCount} contrast=${state.contrast.badCount} unnamed=${state.a11y.unnamed.length}`,
  );
  console.log('  targets:', JSON.stringify(state.targets.bad.map((t) => `${t.w}x${t.h} ${t.tag} "${t.name}"`)));
  if (state.contrast.bad.length) console.log('  contrast:', JSON.stringify(state.contrast.bad));
  if (state.a11y.unnamed.length) console.log('  unnamed:', JSON.stringify(state.a11y.unnamed));
}

await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await page.getByRole('button', { name: /upload your tax papers/i }).click();
await page.waitForTimeout(1000);
await capture('documents-single');

console.log('document kind', await page.locator('.document').getAttribute('data-document'));
console.log('batch zone count', await page.locator('.batch__zone').count());
await page.locator('.batch__zone').scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
await capture('documents-batch-empty');

// One readable paper in the per-paper path: skip Form 16, then the portal prefill.
await page.getByRole('button', { name: /i don't have this/i }).click();
await page.waitForTimeout(900);
console.log('next document kind', await page.locator('.document').getAttribute('data-document'));
await capture('documents-prefill');
await page.locator('.document__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');
await page.waitForTimeout(1800);
await capture('documents-single-receipt');
console.log('receipt', await page.locator('[data-receipt="yes"]').count());
console.log('receipt text', (await page.locator('.document__receipt').innerText().catch(() => '')).slice(0, 500));
const warnings = await page.locator('.document__warnings li').allInnerTexts();
console.log('receipt warnings', warnings);

// Batch path in a fresh context, so the record is empty.
const second = await launch();
await second.page.goto(BASE + '/app');
await second.page.waitForTimeout(1200);
await second.page.getByRole('button', { name: /upload your tax papers/i }).click();
await second.page.waitForTimeout(900);
await second.page.locator('.batch__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');
await second.page.waitForTimeout(1600);
const card = second.page.locator('.batch__card').first();
console.log('batch card status', await card.getAttribute('data-status'));
console.log('batch card text', (await card.innerText()).replace(/\n+/g, ' | '));
console.log('batch continue', await second.page.getByRole('button', { name: /continue with/i }).innerText());
results.push({
  name: 'documents-batch-card',
  view: await view(second.page),
  batchCard: {
    status: await card.getAttribute('data-status'),
    text: (await card.innerText()).replace(/\n+/g, ' | '),
  },
  overflow: await overflow(second.page),
  targets: await touchTargets(second.page),
});
await killToolbar(second.page);
await second.page.screenshot({ path: 'status/audit-ui/shots/ux2-documents-batch-card-top.png' });
await second.browser.close();

// Unknown file is named, not dropped.
const third = await launch();
await third.page.goto(BASE + '/app');
await third.page.waitForTimeout(1200);
await third.page.getByRole('button', { name: /upload your tax papers/i }).click();
await third.page.waitForTimeout(900);
await third.page.locator('.batch__input').setInputFiles('package.json');
await third.page.waitForTimeout(1400);
const unknown = third.page.locator('.batch__card').first();
console.log('unknown card status', await unknown.getAttribute('data-status'), await unknown.innerText());
await killToolbar(third.page);
await third.page.screenshot({ path: 'status/audit-ui/shots/ux2-documents-batch-unknown-top.png' });
results.push({
  name: 'documents-batch-unknown',
  view: await view(third.page),
  unknownCard: { status: await unknown.getAttribute('data-status'), text: await unknown.innerText() },
});
await third.browser.close();

saveJson('ux2-documents-results.json', results);
console.log('console errors:', consoleErrors);
await browser.close();
