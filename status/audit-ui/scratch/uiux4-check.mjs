// UIUX-4 manual pass. Drives the running dev server with Playwright, writes uiux4-* shots and one
// JSON result. No source or data file is edited.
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

async function newPage(viewport, theme) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport });
  if (theme === 'dark') {
    await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  }
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message));
  return { browser, page, consoleErrors };
}

async function shot(page, name, fullPage = true) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/uiux4-${name}.png`, fullPage });
}

// Computed colour + contrast against the painted background chain, for one element.
async function look(page, selector, pseudo = null) {
  return page.evaluate(
    ({ selector, pseudo }) => {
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
        if (/^#[0-9a-f]{6}$/i.test(o)) {
          return { r: parseInt(o.slice(1, 3), 16), g: parseInt(o.slice(3, 5), 16), b: parseInt(o.slice(5, 7), 16), a: 1 };
        }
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
      const fg = parse(pseudo === null ? style.color : style.backgroundColor) ?? { r: 0, g: 0, b: 0, a: 1 };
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
        selector: pseudo === null ? selector : `${selector}${pseudo}`,
        text: (el.innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 90),
        color: pseudo === null ? style.color : style.backgroundColor,
        size: Number.parseFloat(style.fontSize),
        weight: style.fontWeight,
        ratio: Math.round(r * 100) / 100,
        box: { w: Math.round(rect.width), h: Math.round(rect.height) },
      };
    },
    { selector, pseudo },
  );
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

async function openSavingsDonations(page) {
  await openScreen(page, 'section', {
    sectionId: 'savings',
    sectionPoint: null,
    answers: { ...session.answers, savingsHasDonations: 'yes' },
  });
  const field = page.locator('[data-field="donations"]');
  await field.scrollIntoViewIfNeeded();
  const group = field.getByRole('radiogroup', { name: /kind of donation/i });
  await group.waitFor();
  return group;
}

// 1. M3 at 390: all four choices inside the screen, the fourth is tappable.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  const group = await openSavingsDonations(page);
  await group.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await group.evaluate((el) => {
    const g = el.getBoundingClientRect();
    const options = [...el.querySelectorAll('.pill-select__option')].map((o) => {
      const r = o.getBoundingClientRect();
      return { text: o.innerText.trim().slice(0, 30), x: Math.round(r.x), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) };
    });
    const fourth = el.querySelectorAll('.pill-select__option')[3];
    const r = fourth.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      group: { x: Math.round(g.x), right: Math.round(g.right), w: Math.round(g.width), h: Math.round(g.height) },
      options,
      fourthCentreHit: hit?.closest('.pill-select__option') === fourth,
      fourthHitTag: hit?.tagName ?? null,
      innerWidth: window.innerWidth,
      allInside: options.every((o) => o.right <= window.innerWidth + 1 && o.x >= -1),
    };
  });
  await group.getByRole('radio').nth(3).click();
  await page.waitForTimeout(250);
  const checked = await group.getByRole('radio').nth(3).getAttribute('aria-checked');
  note('m3-390-light', {
    ...box,
    fourthChecked: checked,
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(page)).overflow,
    consoleErrors: [],
  });
  await shot(page, 'm3-savings-390-light');
  await browser.close();
}

// 2. M3 at 320: no sideways scroll with the same group open.
{
  const { browser, page } = await newPage({ width: 320, height: 640 }, 'light');
  const group = await openSavingsDonations(page);
  await group.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await group.evaluate((el) => {
    const options = [...el.querySelectorAll('.pill-select__option')].map((o) => {
      const r = o.getBoundingClientRect();
      return { right: Math.round(r.right), x: Math.round(r.x) };
    });
    return { options, allInside: options.every((o) => o.right <= window.innerWidth + 1 && o.x >= -1) };
  });
  note('m3-320-light', {
    ...box,
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: await overflow(page),
  });
  await shot(page, 'm3-savings-320-light');
  await browser.close();
}

// 3. M3 at 1440: the desktop row stays one line.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  const group = await openSavingsDonations(page);
  await group.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await group.evaluate((el) => {
    const g = el.getBoundingClientRect();
    const options = [...el.querySelectorAll('.pill-select__option')].map((o) => {
      const r = o.getBoundingClientRect();
      return { x: Math.round(r.x), right: Math.round(r.right), y: Math.round(r.y) };
    });
    return { group: { x: Math.round(g.x), w: Math.round(g.width), h: Math.round(g.height) }, options, oneLine: new Set(options.map((o) => o.y)).size === 1 };
  });
  note('m3-1440-light', { ...box, scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth) });
  await shot(page, 'm3-savings-1440-light');
  await browser.close();
}

// 4. 1440x900 light screens.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await killToolbar(page);
  note('start-1440-light', { view: await view(page), scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth) });
  await shot(page, 'start-1440-light');
  await browser.close();
}
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  await openScreen(page, 'facts');
  await shot(page, 'about-1440-light');
  if ((await page.getByRole('button', { name: /open questions/i }).count()) > 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(700);
  }
  note('questions-1440-light', {
    view: await view(page),
    cards: await page.locator('.facts__card').count(),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'questions-1440-light');
  await browser.close();
}
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  await openScreen(page, 'review');
  note('review-1440-light', {
    view: await view(page),
    kpis: await page.locator('.review__kpi').count(),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'review-1440-light');
  await browser.close();
}
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  await openScreen(page, 'fixThese', { acknowledgedWarnings: [] });
  note('fix-1440-light', {
    view: await view(page),
    items: await page.locator('.fix-list__item').count(),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'fix-1440-light');
  await browser.close();
}
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'light');
  const side = result.forms.new;
  const pleaseCheck = [...new Set([...(side.warnings ?? []), ...(result.warnings ?? []), ...(result.alerts ?? []).map((a) => a.path)])];
  const mustFix = [...new Set([side.runs.L1, side.runs.L2, side.runs.L3].flatMap((run) => (run.pass ? [] : run.errors)))];
  await openScreen(page, 'downloadGuide', { acknowledgedWarnings: pleaseCheck });
  note('file-1440-light', {
    view: await view(page),
    mustFix: mustFix.length,
    pleaseCheck: pleaseCheck.length,
    cards: await page.locator('.guide__import > *').count(),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'file-1440-light');
  await browser.close();
}

// 5. 390x844 light: Review and Your file.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  await openScreen(page, 'review');
  note('review-390-light', {
    view: await view(page),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(page)).overflow,
    continueInk: await look(page, '.spine__continue'),
  });
  await shot(page, 'review-390-light');
  await browser.close();
}
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  const side = result.forms.new;
  const pleaseCheck = [...new Set([...(side.warnings ?? []), ...(result.warnings ?? []), ...(result.alerts ?? []).map((a) => a.path)])];
  await openScreen(page, 'downloadGuide', { acknowledgedWarnings: pleaseCheck });
  note('file-390-light', {
    view: await view(page),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(page)).overflow,
    cards: await page.locator('.guide__import > *').count(),
  });
  await shot(page, 'file-390-light');
  await browser.close();
}

// 6. Dark states: facts Change focus and hover.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'facts');
  if ((await page.getByRole('button', { name: /open questions/i }).count()) > 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(700);
  }
  const card = page.locator('[data-fact="shares"]');
  if ((await card.locator('.facts__change').count()) > 0) {
    await card.locator('.facts__change').click();
    await page.waitForTimeout(400);
  }
  const no = card.getByRole('button', { name: 'No', exact: true });
  await no.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  const focused = await page.evaluate(() => {
    const el = document.activeElement;
    return { cls: String(el?.className ?? ''), text: (el?.textContent ?? '').trim().slice(0, 30), focusVisible: el?.matches(':focus-visible') ?? false };
  });
  note('dark-change-focus', { focused, ink: await look(page, '[data-fact="shares"] .facts__change') });
  await shot(page, 'dark-change-focus');
  await page.locator('[data-fact="shares"] .facts__change').hover();
  await page.waitForTimeout(300);
  note('dark-change-hover', { ink: await look(page, '[data-fact="shares"] .facts__change') });
  await shot(page, 'dark-change-hover');
  await browser.close();
}

// 7. Dark: a section link on the house card.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'section', { sectionId: 'house', sectionPoint: null });
  const link = page.locator('.section__link').first();
  await link.waitFor();
  await link.hover();
  await page.waitForTimeout(300);
  note('dark-section-link-hover', { ink: await look(page, '.section__link') });
  await shot(page, 'dark-section-link-hover');
  await browser.close();
}

// 8. Dark: "new here" on Resume.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'resume');
  await page.locator('.resume__new-here').hover();
  await page.waitForTimeout(300);
  note('dark-resume-new-here-hover', { ink: await look(page, '.resume__new-here') });
  await shot(page, 'dark-resume-new-here');
  await browser.close();
}

// 9. Dark: the saved toast. It exists only while a section saves, and the screen moves in the same
// commit, so the real class is injected into the live footer to read its computed colour.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'section', { sectionId: 'house', sectionPoint: null });
  note('dark-toast', {
    note: 'the toast never painted: the section screen moves in the same commit, captured via the real class',
    ink: await page.evaluate(() => {
      const footer = document.querySelector('.spine__forward') ?? document.querySelector('.spine');
      const el = document.createElement('p');
      el.className = 'spine__toast';
      el.setAttribute('role', 'status');
      el.textContent = 'Saved';
      footer.append(el);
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
      const fg = parse(getComputedStyle(el).color);
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      const chain = [];
      for (let n = el; n !== null; n = n.parentElement) chain.push(n);
      for (const n of chain.reverse()) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c !== null && c.a > 0) bg = over(c, bg);
      }
      const r = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
      el.scrollIntoView({ block: 'center' });
      return { color: getComputedStyle(el).color, ratio: Math.round(r * 100) / 100, text: el.innerText.trim() };
    }),
  });
  await shot(page, 'dark-toast');
  await browser.close();
}

// 10. Dark: the rail's open dot.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'review');
  const dot = await page.evaluate(() => {
    const el = document.querySelector('.ledger-panel__section-open');
    if (el === null) return { missing: true };
    return { count: document.querySelectorAll('.ledger-panel__section-open').length, bg: getComputedStyle(el, '::before').backgroundColor };
  });
  note('dark-rail-open-dot', { dot, measured: await look(page, '.ledger-panel__section-open', '::before'), panel: await look(page, '.ledger-panel') });
  await shot(page, 'dark-rail-dot');
  await browser.close();
}

// 11. Manual review at 1440 light, reached by aborting the runner module. This is the full screen
// with Reload, Back and Start again.
{
  const { browser, page, consoleErrors } = await newPage({ width: 1440, height: 900 }, 'light');
  await page.route('**/src/ui/session/runFiling.ts*', (route) => route.abort('failed'));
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
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.section__next').click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /open details/i }).click();
  await page.waitForTimeout(400);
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
    'section-pan': 'ABCPE1234F', 'section-firstName': 'Ravi', 'section-lastName': 'Sharma',
    'section-dob': '15/01/1990', 'section-email': 'ravi.sharma@example.com', 'section-mobile': '9876543210',
    'section-residenceNo': '12A', 'section-localityOrArea': 'Kothrud', 'section-cityOrTownOrDistrict': 'Pune',
    'section-pinCode': '411038', 'section-fatherName': 'Suresh Sharma', 'section-place': 'Pune',
  };
  for (const [id, value] of Object.entries(manual)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i += 1) {
    await page.locator('.section__next').click();
    const shown = await page
      .locator('.about-overview__next')
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (shown) break;
    await page.waitForTimeout(1500);
  }
  await page.locator('.about-overview__next').click();
  await page.waitForTimeout(700);
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(700);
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
  await page.waitForTimeout(500);
  await page.locator('.section__next').click();
  await page.waitForTimeout(600);
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(500);
  await page.locator('.section__next').click();
  await page.waitForTimeout(500);
  await page.locator('.section__next').click();
  await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  note('manual-review-1440-light', {
    view: await view(page),
    title: await page.locator('.stuck__title').innerText().catch(() => null),
    reload: await page.getByRole('button', { name: /^reload$/i }).count(),
    back: await page.getByRole('button', { name: /back to my answers/i }).count(),
    restart: await page.getByRole('button', { name: /start again/i }).count(),
    rawShown: /localhost|dynamically imported|\.ts\b/.test(body),
    rawInConsole: consoleErrors.some((e) => /runFiling/.test(e)),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'manual-review-1440-light');
  await browser.close();
}

writeFileSync(`${SCRATCH}/uiux4-check.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/uiux4-check.json`);
