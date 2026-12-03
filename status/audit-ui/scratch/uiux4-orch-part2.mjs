// UIUX-4 orchestrator pass, part 2: dark hover/focus states at 1440 and manual review at 1440 light.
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

async function shot(page, name, fullPage = true) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/uiux4-orch-${name}.png`, fullPage });
}

// Colour and ratio for an element (or its pseudo) against the painted background chain.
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
      const rect = el.getBoundingClientRect();
      return {
        selector,
        pseudo,
        text: (el.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 60),
        value: style[prop],
        ratio: Math.round(r * 100) / 100,
        box: { w: Math.round(rect.width), h: Math.round(rect.height) },
        focusVisible: el.matches(':focus-visible'),
      };
    },
    { selector, pseudo, prop },
  );
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
const page = await context.newPage();

async function openScreen(screen, extra = {}) {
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

// 1. Review: keyboard focus reaches a Change button, then hover another one.
await openScreen('review');
let focused = null;
for (let i = 0; i < 60; i += 1) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    return {
      cls: String(el?.className ?? ''),
      text: (el?.textContent ?? '').trim().slice(0, 20),
      focusVisible: el?.matches(':focus-visible') ?? false,
    };
  });
  if (info.cls.includes('review__answer-change')) {
    focused = { ...info, paint: await paint(page, '.review__answer-change:focus-visible') };
    break;
  }
}
note('dark-change-focus', {
  reached: focused !== null,
  focused,
  anyChange: await paint(page, '.review__answer-change:focus-visible'),
});
await page.locator('.review__answer-change').first().hover();
await page.waitForTimeout(200);
note('dark-change-hover', await paint(page, '.review__answer-change:hover'));
await shot(page, 'dark-change-1440', false);

// 2. Section link hover on a section screen.
await openScreen('section', { sectionId: 'salary', sectionPoint: 'income' });
const link = page.locator('.section__link').first();
const linkCount = await page.locator('.section__link').count();
let linkResult = { count: linkCount };
if (linkCount > 0) {
  await link.hover();
  await page.waitForTimeout(200);
  linkResult = { ...linkResult, hovered: await paint(page, '.section__link:hover') };
}
note('dark-section-link', linkResult);
await shot(page, 'dark-section-link-1440', false);

// 3. Resume: hover the "new here" control.
await openScreen('resume');
const newHere = page.locator('.resume__new-here').first();
let resumeResult = { count: await page.locator('.resume__new-here').count() };
if ((await newHere.count()) > 0) {
  await newHere.hover();
  await page.waitForTimeout(200);
  resumeResult = {
    ...resumeResult,
    hovered: await paint(page, '.resume__new-here:hover'),
    quietClass: await newHere.evaluate((el) => el.className),
  };
}
note('dark-resume-new-here', resumeResult);
await shot(page, 'dark-resume-1440', false);

// 4. Toast: measure the real rule with the real class in the live footer.
await openScreen('review');
await page.evaluate(() => {
  const footer = document.querySelector('.spine__forward');
  if (footer !== null) {
    const p = document.createElement('p');
    p.className = 'spine__toast';
    p.setAttribute('role', 'status');
    p.textContent = 'Saved just now';
    footer.appendChild(p);
  }
});
await page.waitForTimeout(200);
note('dark-toast', await paint(page, '.spine__toast'));
await shot(page, 'dark-toast-1440', false);

// 5. Rail open dot on a section screen.
await openScreen('section', { sectionId: 'salary', sectionPoint: 'income' });
const dot = await page.evaluate(() => {
  const el = document.querySelector('.ledger-panel__section-open') ?? document.querySelector(".ledger-panel__section[data-state='open']");
  if (el === null) return { missing: true };
  const s = getComputedStyle(el, '::before');
  return { cls: String(el.className), background: s.backgroundColor, width: s.width, height: s.height };
});
note('dark-rail-dot', dot);
await shot(page, 'dark-rail-dot-1440', false);
await browser.close();

// 6. Manual review at 1440 light: abort the runFiling module and walk the real flow.
{
  const plain = await chromium.launch();
  const ctx = await plain.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const consoleErrors = [];
  p.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  await p.route('**/src/ui/session/runFiling.ts*', (route) => route.abort('failed'));
  await p.goto(BASE + '/app');
  await p.waitForTimeout(1300);
  await p.getByRole('button', { name: /fill step by step/i }).click();
  await p.waitForTimeout(700);
  if ((await p.locator('[data-fact="income"]').count()) === 0) {
    await p.getByRole('button', { name: /open questions/i }).click();
    await p.waitForTimeout(500);
  }
  await p.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await p.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await p.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await p.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await p.locator('.section__next').click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /open details/i }).click();
  await p.waitForTimeout(500);
  for (const toggle of await p.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await p.getByRole('button', { name: /add bank account/i }).click();
  await p.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await p.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await p.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await p.locator('#section-bankRows-0-accountType').selectOption('SB');
  await p.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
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
  for (const [id, value] of Object.entries(manual)) await p.locator(`#${id}`).fill(value);
  await p.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await p.locator('#section-state').selectOption('Maharashtra');
  await p.locator('#section-capacity').selectOption('S');
  await p.waitForTimeout(900);
  await p.locator('.section__next').click();
  await p.waitForTimeout(700);
  await p.locator('.about-overview__next').click();
  await p.waitForTimeout(700);
  await p.locator('.section-menu__next').click();
  await p.waitForTimeout(700);
  const salaryToggle = p.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await salaryToggle.getAttribute('aria-expanded')) === 'false') await salaryToggle.click();
  await p.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await p.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await p.locator('#section-salaryRows-0-tds').fill('0');
  await p.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
  await p.locator('#section-salaryRows-0-employerCity').fill('Pune');
  await p.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
  await p.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
  await p.locator('.section__next').click();
  await p.waitForTimeout(500);
  await p.locator('.section__next').click();
  await p.waitForTimeout(600);
  await p.locator('.section-menu__next').click();
  await p.waitForTimeout(500);
  await p.locator('.section__next').click();
  await p.waitForTimeout(500);
  await p.locator('.section__next').click();
  await p.waitForTimeout(2500);
  const body = await p.locator('body').innerText();
  note('manual-review-1440-light', {
    view: await view(p),
    title: await p.locator('.stuck__title').innerText().catch(() => null),
    reasons: await p.locator('.stuck__reasons').innerText().catch(() => null),
    reload: await p.getByRole('button', { name: /^reload$/i }).count(),
    back: await p.getByRole('button', { name: /back to my answers/i }).count(),
    restart: await p.getByRole('button', { name: /start again/i }).count(),
    rawShown: /localhost|dynamically imported/.test(body),
    scrollWidth: await p.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(p)).overflow,
    rawInConsole: consoleErrors.some((e) => /runFiling/.test(e)),
  });
  await p.evaluate(() => {
    for (const el of document.querySelectorAll('astro-dev-toolbar')) el.style.setProperty('display', 'none', 'important');
  });
  await p.screenshot({ path: `${OUT}/uiux4-orch-manual-review-1440-light.png`, fullPage: true });
  await plain.close();
}

writeFileSync(`${SCRATCH}/uiux4-orch-dark.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/uiux4-orch-dark.json`);
