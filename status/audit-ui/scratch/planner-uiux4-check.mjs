// Planner validation pass for UIUX-4, read-only. Reuses the audit's seeded session.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BASE, view, overflow, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
mkdirSync(OUT, { recursive: true });

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const log = [];
const note = (name, value) => {
  log.push({ name, value });
  console.log(name, JSON.stringify(value));
};

async function pageAt(width, height, theme = 'light') {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height } });
  if (theme === 'dark') {
    await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  }
  const page = await context.newPage();
  return { browser, page };
}

async function openScreen(page, screen, extra = {}) {
  await page.goto(BASE + '/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen, ...extra });
  await page.reload();
  await page.waitForTimeout(1300);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1200);
  }
  await killToolbar(page);
}

async function shot(page, name) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/planner-${name}.png`, fullPage: true });
}

// 1. Review at 390 light: are all four tabs visible and not covered?
for (const [w, h, theme] of [
  [390, 844, 'light'],
  [1440, 900, 'light'],
]) {
  const { browser, page } = await pageAt(w, h, theme);
  await openScreen(page, 'review');
  const tabs = await page.evaluate(() => {
    const strip = document.querySelector('.review__tabs');
    const footer = document.querySelector('.review__actions, .spine__footer, .review__continue')
      ?.getBoundingClientRect() ?? null;
    const list = [...document.querySelectorAll('.review__tab')].map((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        text: (el.textContent ?? '').trim().slice(0, 30),
        y: Math.round(r.y),
        h: Math.round(r.height),
        w: Math.round(r.width),
        inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
        covered: !(hit && hit.closest('.review__tab') === el),
        hit: hit ? (hit.closest('.review__tab')?.textContent ?? hit.className?.toString?.() ?? '').trim().slice(0, 30) : null,
      };
    });
    return {
      count: list.length,
      list,
      stripRows: strip ? new Set(list.map((t) => t.y)).size : 0,
      footerTop: footer ? Math.round(footer.top) : null,
      scrollY: Math.round(window.scrollY),
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  note(`review-${w}-${theme}`, { view: await view(page), ...tabs, overflow: (await overflow(page)).overflow });
  await shot(page, `review-${w}-${theme}`);
  await browser.close();
}

// 2. M3 at 390 and 320 light: every donation choice visible and clickable.
const donationRow = {
  doneeName: 'Helping Trust',
  doneePan: 'AAAPT1234C',
  addrDetail: '12 MG Road',
  city: 'Pune',
  pinCode: '411001',
  amount: 500000,
  category: '100',
};
const savingsAnswers = {
  ...session.answers,
  savingsHasDonations: 'yes',
  donations: [donationRow],
};
for (const [w, h] of [
  [390, 844],
  [320, 640],
]) {
  const { browser, page } = await pageAt(w, h, 'light');
  await openScreen(page, 'section', { sectionId: 'savings', sectionPoint: null, answers: savingsAnswers });
  const toggle = page.locator('[data-field="donations"] .collapsible-card__toggle').first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
    await page.waitForTimeout(400);
  }
  const state = await page.evaluate(() => {
    const group = [...document.querySelectorAll('.pill-select')].find((el) =>
      /50% with approval/i.test(el.textContent ?? ''),
    );
    if (!group) return { missing: true };
    return {
      options: [...group.querySelectorAll('.pill-select__option')].map((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {
          text: (el.textContent ?? '').trim(),
          right: Math.round(r.right),
          h: Math.round(r.height),
          hitOk: hit !== null && hit.closest('.pill-select__option') === el,
        };
      }),
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  note(`m3-${w}`, state);
  await shot(page, `m3-${w}-light`);
  await browser.close();
}

// 3. Dark Questions: the Change button on the shares card, hover and focus.
{
  const { browser, page } = await pageAt(1440, 900, 'dark');
  await openScreen(page, 'facts');
  const change = page.locator('[data-fact="shares"] .facts__change');
  await change.hover();
  await page.waitForTimeout(200);
  const measure = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-fact="shares"] .facts__change');
      if (!el) return { missing: true };
      const ctx = document.createElement('canvas').getContext('2d');
      const parse = (v) => {
        ctx.fillStyle = '#000';
        ctx.fillStyle = v;
        const out = String(ctx.fillStyle);
        const m = /^#([0-9a-f]{6})$/i.exec(out);
        if (m) {
          return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
        }
        const rgb = /rgba?\(([^)]+)\)/i.exec(out);
        if (rgb) return rgb[1].split(/[,/ ]+/).filter(Boolean).slice(0, 3).map(Number);
        return null;
      };
      const lum = (c) => {
        const f = (v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
      };
      const s = getComputedStyle(el);
      let node = el;
      let bg = [26, 23, 18];
      for (; node !== null; node = node.parentElement) {
        const b = parse(getComputedStyle(node).backgroundColor);
        if (b && getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)') {
          bg = b;
          break;
        }
      }
      const fg = parse(s.color) ?? [0, 0, 0];
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return {
        color: s.color,
        border: s.borderColor,
        bg: `rgb(${bg.join(',')})`,
        ratio: Math.round(ratio * 100) / 100,
        focusVisible: el.matches(':focus-visible'),
      };
    });
  note('dark-change-hover', await measure());
  await shot(page, 'dark-change-hover');
  await change.focus();
  await page.waitForTimeout(200);
  note('dark-change-focus', await measure());
  await shot(page, 'dark-change-focus');
  await browser.close();
}

writeFileSync(`${SCRATCH}/planner-uiux4-check.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/planner-uiux4-check.json`);
