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
  walkToPaid,
} from './ux2-lib.mjs';

const out = {};
const { browser, page } = await launch({ width: 390, height: 844 }, { reducedMotion: 'reduce' });
await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
out.motionAttr = await page.evaluate(() => document.documentElement.dataset.motion);
out.mediaReduce = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
out.startAnimations = await page.evaluate(() =>
  [...document.querySelectorAll('*')]
    .map((el) => getComputedStyle(el).animationName)
    .filter((name) => name !== 'none')
    .slice(0, 20),
);
await shot(page, 'reduced-start', { fullPage: false });

await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(600);
await page.getByRole('button', { name: /open questions/i }).click();
await page.waitForTimeout(500);
out.stageAttr = await page.locator('.spine__stage').getAttribute('data-stage');
out.factAnimations = await page.evaluate(() =>
  [...document.querySelectorAll('[data-fact] *')]
    .map((el) => getComputedStyle(el).animationName)
    .filter((name) => name !== 'none')
    .slice(0, 20),
);
await shot(page, 'reduced-questions', { fullPage: false });

await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.waitForTimeout(300);
out.answerVisible = (await page.locator('[data-fact="income"]').innerText()).includes('Professional');
await shot(page, 'reduced-questions-answered', { fullPage: false });

saveJson('ux2-reduced-results.json', out);
console.log(JSON.stringify(out, null, 1));
await browser.close();
