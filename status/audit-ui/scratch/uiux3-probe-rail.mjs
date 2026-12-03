// Probe: the desktop rail at review and on questions, dark, plus the delete hit area.
import { chromium } from '@playwright/test';
import { BASE, readJson, writeSession, killToolbar } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');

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
console.log('review view', await page.locator('[data-view]').getAttribute('data-view').catch(() => null));
console.log(
  'rail',
  JSON.stringify(
    await page.evaluate(() => {
      const panel = document.querySelector('.ledger-panel');
      if (panel === null) return { missing: true };
      const box = panel.getBoundingClientRect();
      const points = [...panel.querySelectorAll('.ledger-panel__point')].map((el) => {
        const label = el.querySelector('.ledger-panel__label');
        const r = label?.getBoundingClientRect();
        return {
          state: el.getAttribute('data-state'),
          current: el.getAttribute('aria-current'),
          text: label?.textContent?.trim(),
          color: label ? getComputedStyle(label).color : null,
          box: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null,
        };
      });
      const groups = [...panel.querySelectorAll('.ledger-panel__section')].map((el) => ({
        state: el.getAttribute('data-state'),
        text: el.textContent?.trim(),
        color: getComputedStyle(el).color,
      }));
      return { box: { w: Math.round(box.width), h: Math.round(box.height) }, display: getComputedStyle(panel).display, points, groups };
    }),
  ),
);

await page.screenshot({ path: 'status/audit-ui/shots/uiux3-orch-review-1440-dark.png', fullPage: true });

await open('facts');
console.log('facts view', await page.locator('[data-view]').getAttribute('data-view').catch(() => null));
console.log(
  'rail-facts',
  JSON.stringify(
    await page.evaluate(() => {
      const panel = document.querySelector('.ledger-panel');
      if (panel === null) return { missing: true };
      const points = [...panel.querySelectorAll('.ledger-panel__point')].map((el) => {
        const label = el.querySelector('.ledger-panel__label');
        return {
          state: el.getAttribute('data-state'),
          current: el.getAttribute('aria-current'),
          text: label?.textContent?.trim(),
          color: label ? getComputedStyle(label).color : null,
          box: (() => {
            const r = label?.getBoundingClientRect();
            return r ? { w: Math.round(r.width), h: Math.round(r.height) } : null;
          })(),
        };
      });
      return { points };
    }),
  ),
);
await page.screenshot({ path: 'status/audit-ui/shots/uiux3-orch-facts-1440-dark.png', fullPage: true });

// Delete my data hit area: scroll it into view, then hit 8px above its top.
await page.setViewportSize({ width: 390, height: 844 });
await open('downloadGuide', { acknowledgedWarnings: session.acknowledgedWarnings });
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
        afterInset: after.inset,
        hit: hitEl?.closest('.guide__delete') !== null,
        y: Math.round(y),
      };
    }),
  ),
);
await page.screenshot({ path: 'status/audit-ui/shots/uiux3-orch-file-delete-390-dark.png', fullPage: false });
await browser.close();
