// Probe 2: current-point label colour in the dark rail, and the delete hit area in view.
import { chromium } from '@playwright/test';
import { BASE, readJson, writeSession, killToolbar } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const side = result.forms.new;
const pleaseCheck = [
  ...new Set([
    ...(side.warnings ?? []),
    ...(result.warnings ?? []),
    ...(result.alerts ?? []).map((a) => a.path),
  ]),
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
const page = await context.newPage();

async function open(screen, extra = {}) {
  await page.goto(BASE + '/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen, ...extra });
  await page.reload();
  await page.waitForTimeout(1400);
  if ((await page.locator('[data-view]').getAttribute('data-view').catch(() => null)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1400);
  }
  await killToolbar(page);
}

await open('review');
console.log(
  'current-point',
  JSON.stringify(
    await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll(".ledger-panel__point[aria-current='step'] *")) {
        const r = el.getBoundingClientRect();
        out.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 50),
          text: el.textContent?.trim().slice(0, 50),
          color: getComputedStyle(el).color,
          box: { w: Math.round(r.width), h: Math.round(r.height) },
        });
      }
      return out;
    }),
  ),
);

// Delete my data: phone, Your file reachable with every please-check acknowledged.
await page.setViewportSize({ width: 390, height: 844 });
await open('downloadGuide', { acknowledgedWarnings: pleaseCheck });
console.log('guide view', await page.locator('[data-view]').getAttribute('data-view').catch(() => null));
const del = page.locator('.guide__delete');
await del.scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
console.log(
  'delete',
  JSON.stringify(
    await page.evaluate(() => {
      const el = document.querySelector('.guide__delete');
      if (el === null) return { missing: true };
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const after = getComputedStyle(el, '::after');
      const x = r.left + r.width / 2;
      const y = r.top - 8;
      const hitEl = document.elementFromPoint(x, y);
      return {
        box: { w: Math.round(r.width), h: Math.round(r.height) },
        position: style.position,
        afterInsetBlock: after.insetBlock,
        hit: hitEl?.closest('.guide__delete') !== null,
        at: { x: Math.round(x), y: Math.round(y) },
        tag: hitEl?.tagName ?? null,
      };
    }),
  ),
);
await page.screenshot({ path: 'status/audit-ui/shots/uiux3-orch-file-390.png', fullPage: true });
await browser.close();
