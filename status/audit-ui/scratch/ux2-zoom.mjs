import {
  launch,
  BASE,
  overflow,
  shot,
  saveJson,
  killToolbar,
  walkToPaid,
  view,
} from './ux2-lib.mjs';

const out = {};

// 200% browser zoom proxy: a 1440x900 screen at 200% has a 720x450 CSS viewport.
const zoom = await launch({ width: 720, height: 450 });
await zoom.page.goto(BASE + '/app');
await zoom.page.waitForTimeout(1200);
await zoom.page.getByRole('button', { name: /fill step by step/i }).click();
await zoom.page.waitForTimeout(700);
out.zoom720Facts = await overflow(zoom.page);
await killToolbar(zoom.page);
await zoom.page.screenshot({ path: 'status/audit-ui/shots/ux2-facts-720x450.png' });
await zoom.browser.close();

// 200% text resize (root font doubled) on the facts and salary screens.
const text = await launch({ width: 390, height: 844 });
await text.page.goto(BASE + '/app');
await text.page.waitForTimeout(1200);
await text.page.getByRole('button', { name: /fill step by step/i }).click();
await text.page.waitForTimeout(700);
await text.page.getByRole('button', { name: /open questions/i }).click();
await text.page.waitForTimeout(500);
await text.page.evaluate(() => {
  document.documentElement.style.fontSize = '32px';
});
await text.page.waitForTimeout(500);
out.largeTextFacts = await overflow(text.page);
out.largeTextFactsTargets = await text.page.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('button, a[href], input, select, label')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
      bad.push({
        tag: el.tagName,
        text: (el.textContent ?? '').trim().slice(0, 40),
        left: Math.round(r.left),
        right: Math.round(r.right),
      });
    }
  }
  return bad.slice(0, 12);
});
await killToolbar(text.page);
await text.page.screenshot({ path: 'status/audit-ui/shots/ux2-facts-largetext.png', fullPage: false });
await text.browser.close();

saveJson('ux2-zoom-results.json', out);
console.log(JSON.stringify(out, null, 1));
