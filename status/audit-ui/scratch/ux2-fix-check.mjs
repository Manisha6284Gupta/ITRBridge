// Sanity check of the proposed one-line CSS fixes in a scratch browser. No source is edited.
import { launch, readJson, writeSession, view, killToolbar } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const { browser, page } = await launch();

async function open(screen, extra = {}) {
  await page.goto('http://localhost:4321/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen, ...extra });
  await page.reload();
  await page.waitForTimeout(1000);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1100);
  }
  await killToolbar(page);
}

await open('review');
await page.addStyleTag({ content: '.review__hero{grid-template-columns:1fr!important}' });
await page.waitForTimeout(300);
console.log('review fixed width', await page.evaluate(() => document.documentElement.scrollWidth));
console.log(
  'review kpi visible',
  await page.evaluate(() => {
    const kpi = document.querySelector('.review__kpi strong')?.getBoundingClientRect();
    const chart = document.querySelector('.income-mix')?.getBoundingClientRect();
    return { kpi: kpi && { x: kpi.x, right: kpi.right }, chart: chart && { x: chart.x, top: chart.top } };
  }),
);

await open('fixThese', { acknowledgedWarnings: [] });
await page.addStyleTag({
  content:
    '.fix-list__item{grid-template-columns:auto minmax(0,1fr)!important}.fix-list__fix{grid-column:2!important;justify-self:start!important}',
});
await page.waitForTimeout(300);
console.log(
  'fix overlap after fix',
  await page.evaluate(() => {
    const row = document.querySelector('.fix-list__item');
    const span = row.querySelector('.fix-list__check span').getBoundingClientRect();
    const btn = row.querySelector('.fix-list__fix').getBoundingClientRect();
    return {
      span: { x: span.x, right: span.right, w: span.width },
      btn: { x: btn.x, y: btn.y, top: btn.top },
      overlap: Math.max(0, Math.min(span.right, btn.right) - Math.max(span.x, btn.x)) *
        Math.max(0, Math.min(span.bottom, btn.bottom) - Math.max(span.top, btn.top)),
    };
  }),
);

await open('section', { sectionId: 'savings', sectionPoint: null });
await page.addStyleTag({ content: '.pill-select{flex-wrap:wrap!important;max-width:100%!important}' });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(300);
console.log(
  'donation option after fix',
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('.pill-select')].find((el) => el.textContent.includes('100% allowed'));
    const opts = [...p.querySelectorAll('.pill-select__option')].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), x: Math.round(r.x), right: Math.round(r.right), onScreen: r.left >= 0 && r.right <= innerWidth };
    });
    return { opts, doc: document.documentElement.scrollWidth };
  }),
);

await open('downloadGuide');
await page.addStyleTag({ content: '.guide__import{grid-template-columns:1fr!important}' });
await page.waitForTimeout(300);
console.log('download fixed width', await page.evaluate(() => document.documentElement.scrollWidth));

await browser.close();
