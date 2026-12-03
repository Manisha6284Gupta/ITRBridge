// Probe: the three icon rules that moved to --ledger-seal-text, light and dark.
import { chromium } from '@playwright/test';
import { BASE, view, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const out = {};

async function open(page, screen, extra = {}) {
  await page.goto(BASE + '/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen, ...extra });
  await page.reload();
  await page.waitForTimeout(1300);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1200);
  }
  if ((await page.getByRole('button', { name: /open questions/i }).count()) > 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(600);
  }
  await killToolbar(page);
}

const ink = (page, selector) =>
  page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (el === null) return { missing: selector };
    const ctx = document.createElement('canvas').getContext('2d');
    const parse = (v) => {
      ctx.fillStyle = '#000';
      try {
        ctx.fillStyle = v;
      } catch {
        return null;
      }
      const o = String(ctx.fillStyle);
      if (/^#[0-9a-f]{6}$/i.test(o)) return { r: parseInt(o.slice(1, 3), 16), g: parseInt(o.slice(3, 5), 16), b: parseInt(o.slice(5, 7), 16), a: 1 };
      const s = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/i.exec(o);
      if (s) return { r: Number(s[1]) * 255, g: Number(s[2]) * 255, b: Number(s[3]) * 255, a: s[4] === undefined ? 1 : Number(s[4]) };
      return null;
    };
    const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
    const lum = (c) => {
      const f = (v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const style = getComputedStyle(el);
    const fg = parse(style.color);
    const bg = parse(style.backgroundColor) ?? { r: 0, g: 0, b: 0, a: 0 };
    const painted = bg.a > 0 ? fg : over(fg, bg);
    const back = bg.a > 0 ? bg : { r: 26, g: 23, b: 18, a: 1 };
    const r = (Math.max(lum(painted), lum(back)) + 0.05) / (Math.min(lum(painted), lum(back)) + 0.05);
    return { color: style.color, background: style.backgroundColor, ratio: Math.round(r * 100) / 100 };
  }, selector);

for (const theme of ['light', 'dark']) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (theme === 'dark') await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  const page = await context.newPage();
  await open(page, 'facts');
  out[`${theme}-yes-card-icon`] = await ink(page, ".about-questions .facts__card[data-status='yes'] .facts__card-icon");
  await open(page, 'section', { sectionId: 'details', sectionPoint: null });
  await page.getByRole('button', { name: /open details/i }).click().catch(() => {});
  await page.waitForTimeout(500);
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await page.waitForTimeout(300);
  out[`${theme}-details-icon`] = await ink(page, '.details-card__icon');
  out[`${theme}-details-complete-icon`] = await ink(page, ".details-card[data-state='complete'] .details-card__icon");
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
