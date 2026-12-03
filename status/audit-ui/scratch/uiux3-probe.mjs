// Small DOM probe for the orchestrator pass: which visible controls are under 44px high.
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto('http://localhost:4321/app');
await page.waitForTimeout(1400);
const info = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, summary, a[href]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.height >= 44 && r.width >= 44) continue;
    out.push({
      tag: el.tagName,
      cls: String(el.className).slice(0, 70),
      text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 44),
      w: Math.round(r.width),
      h: Math.round(r.height),
      parent: String(el.parentElement?.className ?? '').slice(0, 60),
    });
  }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
