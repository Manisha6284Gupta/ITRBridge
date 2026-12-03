// UIUX-4 orchestrator pass, part 3: facts Change focus/hover, house section link hover, manual review 1440 light.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { BASE, view, overflow, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const log = [];
const note = (name, value) => {
  log.push({ name, value });
  console.log(name, JSON.stringify(value));
};

async function paint(page, selector, pseudo = null, prop = 'color') {
  return page.evaluate(
    ({ selector, pseudo, prop }) => {
      const el = document.querySelector(selector);
      if (el === null) return { missing: selector };
      const ctx = document.createElement('canvas').getContext('2d');
      const parse = (v) => {
        if (!v) return null;
        ctx.fillStyle = '#000';
        try {
          ctx.fillStyle = v;
        } catch {
          return null;
        }
        const o = String(ctx.fillStyle);
        if (/^#[0-9a-f]{6}$/i.test(o)) return { r: parseInt(o.slice(1, 3), 16), g: parseInt(o.slice(3, 5), 16), b: parseInt(o.slice(5, 7), 16), a: 1 };
        const m = /rgba?\(([^)]+)\)/i.exec(o);
        if (m) {
          const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number);
          if (p.length >= 3) return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
        }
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
      const style = getComputedStyle(el, pseudo);
      const fg = parse(style[prop]) ?? { r: 0, g: 0, b: 0, a: 1 };
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      const chain = [];
      for (let n = el; n !== null; n = n.parentElement) chain.push(n);
      for (const n of chain.reverse()) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c !== null && c.a > 0) bg = over(c, bg);
      }
      const fgOver = over(fg, bg);
      const r = (Math.max(lum(fgOver), lum(bg)) + 0.05) / (Math.min(lum(fgOver), lum(bg)) + 0.05);
      return {
        selector,
        text: (el.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 50),
        value: style[prop],
        ratio: Math.round(r * 100) / 100,
        focusVisible: el.matches(':focus-visible'),
      };
    },
    { selector, pseudo, prop },
  );
}

// 1. Dark facts: answer shares with the keyboard, then measure the Change button.
{
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  const page = await context.newPage();
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(700);
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(500);
  }
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  const no = page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true });
  await no.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  const focused = await page.evaluate(() => ({
    cls: String(document.activeElement?.className ?? ''),
    focusVisible: document.activeElement?.matches(':focus-visible') ?? false,
  }));
  note('dark-facts-change', {
    focused,
    focus: await paint(page, '.facts__change:focus-visible'),
    hover: await (async () => {
      await page.locator('.facts__change').first().hover();
      await page.waitForTimeout(200);
      return paint(page, '.facts__change:hover');
    })(),
  });
  await page.screenshot({ path: `${OUT}/uiux4-orch-dark-facts-change.png`, fullPage: false });
  await browser.close();
}

// 2. Dark house section: hover the section link.
{
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  const page = await context.newPage();
  await page.goto(BASE + '/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen: 'section', sectionId: 'house', sectionPoint: null });
  await page.reload();
  await page.waitForTimeout(1400);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1200);
  }
  await killToolbar(page);
  const count = await page.locator('.section__link').count();
  note('dark-section-link', { count });
  if (count > 0) {
    await page.locator('.section__link').first().hover();
    await page.waitForTimeout(200);
    note('dark-section-link-hover', await paint(page, '.section__link:hover'));
  }
  await page.screenshot({ path: `${OUT}/uiux4-orch-dark-section-link.png`, fullPage: false });
  await browser.close();
}

// 3. Manual review at 1440 light, with the waits that work at this width.
{
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  await page.route('**/src/ui/session/runFiling.ts*', (route) => route.abort('failed'));
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(800);
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(500);
  }
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.section__next').click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /open details/i }).click();
  await page.waitForTimeout(600);
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
  const manual = {
    'section-pan': 'ABCPE1234F',
    'section-firstName': 'Ravi',
    'section-lastName': 'Sharma',
    'section-dob': '15/01/1990',
    'section-email': 'ravi.sharma@example.com',
    'section-mobile': '9876543210',
    'section-residenceNo': '12A',
    'section-localityOrArea': 'Kothrud',
    'section-cityOrTownOrDistrict': 'Pune',
    'section-pinCode': '411038',
    'section-fatherName': 'Suresh Sharma',
    'section-place': 'Pune',
  };
  for (const [id, value] of Object.entries(manual)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await page.waitForTimeout(1000);
  await page.locator('.section__next').click();
  await page.waitForTimeout(1000);
  await page.locator('.about-overview__next').click();
  await page.waitForTimeout(1000);
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(1000);
  const salaryToggle = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await salaryToggle.getAttribute('aria-expanded')) === 'false') await salaryToggle.click();
  await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await page.locator('#section-salaryRows-0-tds').fill('0');
  await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
  await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
  await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
  await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
  await page.locator('.section__next').click();
  await page.waitForTimeout(600);
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(600);
  await page.locator('.section__next').click();
  await page.waitForTimeout(600);
  await page.locator('.section__next').click();
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  note('manual-review-1440-light', {
    view: await view(page),
    title: await page.locator('.stuck__title').innerText().catch(() => null),
    reasons: await page.locator('.stuck__reasons').innerText().catch(() => null),
    reload: await page.getByRole('button', { name: /^reload$/i }).count(),
    back: await page.getByRole('button', { name: /back to my answers/i }).count(),
    restart: await page.getByRole('button', { name: /start again/i }).count(),
    rawShown: /localhost|dynamically imported/.test(body),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(page)).overflow,
    rawInConsole: consoleErrors.some((e) => /runFiling/.test(e)),
  });
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('astro-dev-toolbar')) el.style.setProperty('display', 'none', 'important');
  });
  await page.screenshot({ path: `${OUT}/uiux4-orch-manual-review-1440-light.png`, fullPage: true });
  await browser.close();
}

writeFileSync(`${SCRATCH}/uiux4-orch-part3.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/uiux4-orch-part3.json`);
