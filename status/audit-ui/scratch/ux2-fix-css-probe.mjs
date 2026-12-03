import { launch, readJson, writeSession, view, killToolbar } from './ux2-lib.mjs';
const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const { browser, page } = await launch();
await page.goto('http://localhost:4321/app');
await page.waitForTimeout(900);
await writeSession(page, { ...session, result, chosenRegime: 'new', screen: 'fixThese', acknowledgedWarnings: [] });
await page.reload();
await page.waitForTimeout(1000);
await page.locator('.resume__continue').click();
await page.waitForTimeout(1100);
await killToolbar(page);
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const row = document.querySelector('.fix-list__item');
      const label = row.querySelector('.fix-list__check');
      const span = label.querySelector('span');
      const s = getComputedStyle(label);
      const ss = getComputedStyle(span);
      return {
        label: {
          width: label.getBoundingClientRect().width,
          overflow: s.overflow,
          whiteSpace: s.whiteSpace,
          wordBreak: s.wordBreak,
          overflowWrap: s.overflowWrap,
        },
        span: {
          width: span.getBoundingClientRect().width,
          scrollWidth: span.scrollWidth,
          overflow: ss.overflow,
          whiteSpace: ss.whiteSpace,
          wordBreak: ss.wordBreak,
          text: span.textContent.slice(0, 80),
          rects: [...span.getClientRects()].map((r) => ({ x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) })),
        },
      };
    }),
    null,
    1,
  ),
);
await browser.close();
