// UIUX-3 orchestrator manual pass. Drives the running dev server with Playwright, writes
// screenshots and one JSON result. No source, test or data file is edited.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BASE, view, overflow, touchTargets, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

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

const darkInit = () => Promise.resolve();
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
  await page.screenshot({ path: `${OUT}/uiux3-orch-${name}.png`, fullPage });
}

// Computed colour + contrast against the painted background chain, for one element.
async function look(page, selector, extra = {}) {
  return page.evaluate(
    ({ selector, extra }) => {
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
      const style = getComputedStyle(el);
      const fg = parse(style.color) ?? { r: 0, g: 0, b: 0, a: 1 };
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
        text: (el.innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 90),
        color: style.color,
        size: Number.parseFloat(style.fontSize),
        weight: style.fontWeight,
        ratio: Math.round(r * 100) / 100,
        box: { w: Math.round(rect.width), h: Math.round(rect.height) },
        ...extra,
      };
    },
    { selector, extra },
  );
}

// Does a point inside the control's 44px band still hit the control (pseudo-element hit area)?
async function hit(page, selector, dy) {
  return page.evaluate(
    ({ selector, dy }) => {
      const el = document.querySelector(selector);
      if (el === null) return { missing: selector };
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = dy < 0 ? r.top + dy : r.bottom + dy;
      const hitEl = document.elementFromPoint(x, y);
      return { at: Math.round(y), hit: hitEl === null ? null : Boolean(hitEl.closest(selector)), tag: hitEl?.tagName ?? null };
    },
    { selector, dy },
  );
}

async function openQuestions(page) {
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
    await page.waitForTimeout(500);
  }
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

// 1. Start, phone, light.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await killToolbar(page);
  note('start-390-light', {
    view: await view(page),
    overflow: (await overflow(page)).overflow,
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    brand: await look(page, '.app-header__brand'),
    switch: await look(page, '.theme-toggle'),
    brandHit: await hit(page, '.app-header__brand', -6),
    switchHit: await hit(page, '.theme-toggle', -8),
    chooseFiles: await look(page, ".start__answer[data-door='papers'] .start__answer-action"),
    needSummary: await look(page, '.start__need-drawer > summary'),
    targets: (await touchTargets(page)).bad.map((t) => `${t.w}x${t.h} ${t.tag} ${t.name}`).slice(0, 14),
  });
  await shot(page, 'start-390-light');
  await browser.close();
}

// 2. Start, phone, dark.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'dark');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await killToolbar(page);
  note('start-390-dark', {
    theme: await page.evaluate(() => document.documentElement.getAttribute('data-theme')),
    overflow: (await overflow(page)).overflow,
    chooseFiles: await look(page, ".start__answer[data-door='papers'] .start__answer-action"),
    needSummary: await look(page, '.start__need-drawer > summary'),
  });
  await shot(page, 'start-390-dark');
  await browser.close();
}

// 3. Start, desktop, dark.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await killToolbar(page);
  note('start-1440-dark', {
    brand: await look(page, '.app-header__brand'),
    switch: await look(page, '.theme-toggle'),
    chooseFiles: await look(page, ".start__answer[data-door='papers'] .start__answer-action"),
    needSummary: await look(page, '.start__need-drawer > summary'),
  });
  await shot(page, 'start-1440-dark');
  await browser.close();
}

// 4. Questions: copy, step counter, keyboard focus, choice size.
{
  const { browser, page, consoleErrors } = await newPage({ width: 390, height: 844 }, 'light');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(700);
  await openQuestions(page);
  await page.waitForTimeout(800);
  const body = await page.locator('body').innerText();
  const estimate = (await page.locator('.facts__estimate').innerText()).trim();
  const hint = await page.locator('.facts__hint').count();
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Business', exact: true }).click();
  await page.waitForTimeout(400);
  const businessSentence = await page.locator('[data-fact="income"]').innerText();
  await page.locator('[data-fact="income"] .facts__change').click();
  await page.waitForTimeout(400);
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.waitForTimeout(400);
  const professionalSentence = await page.locator('[data-fact="income"]').innerText();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  const no = page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true });
  await no.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  const focus = await page.evaluate(() => {
    const el = document.activeElement;
    return {
      tag: el?.tagName ?? 'NONE',
      cls: String(el?.className ?? ''),
      insideShares: el?.closest('[data-fact="shares"]') !== null,
      text: (el?.textContent ?? '').trim().slice(0, 40),
    };
  });
  note('questions-390', {
    view: await view(page),
    answerAllCount: (body.match(/Answer all four questions/gi) ?? []).length,
    estimate,
    hintShown: hint,
    stepsSummary: (await page.locator('.spine__steps summary').innerText()).trim(),
    choiceHeight: (await look(page, '[data-fact="shares"] .facts__choice')).box,
    businessSentence,
    professionalSentence,
    focusAfterAnswer: focus,
    overflow: (await overflow(page)).overflow,
    consoleErrors,
  });
  await shot(page, 'questions-390');
  await browser.close();
}

// 5. Details: badge contrast, date picker, console key warning.
{
  const { browser, page, consoleErrors } = await newPage({ width: 390, height: 844 }, 'light');
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(700);
  await openQuestions(page);
  await page.waitForTimeout(600);
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.section__next').click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /open details/i }).click();
  await page.waitForTimeout(500);
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.waitForTimeout(400);
  note('details-390', {
    view: await view(page),
    badge: await look(page, '.section__badge[data-tone="refund"]'),
    datePick: await look(page, '.date-field__pick'),
    keyWarning: consoleErrors.filter((e) => /unique "key"|unique key/i.test(e)),
    consoleErrors: consoleErrors.slice(0, 5),
    overflow: (await overflow(page)).overflow,
  });
  await shot(page, 'details-390');
  await browser.close();
}

// 6. Savings: a Yes gate with no amount is named and blocks Continue.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  await openScreen(page, 'section', {
    sectionId: 'savings',
    sectionPoint: null,
    answers: { ...session.answers, savingsHasInvestments: 'yes' },
  });
  await page.locator('.section__next').click();
  await page.waitForTimeout(500);
  const alert = (await page.locator('[role="alert"]').allInnerTexts()).join(' ');
  note('savings-yes-no-amount', {
    view: await view(page),
    alert: alert.slice(0, 200),
    named80C: /80\s?C|section 80C/i.test(alert),
    advanced: (await view(page)) !== 'section',
    stepPill: await look(page, 'button.section-steps__label'),
    back: await look(page, '.section__back'),
    next: await look(page, '.section__next'),
  });
  await shot(page, 'savings-390');
  await browser.close();
}

// 7. Review, phone, dark: Continue ink, tap sizes, top bar.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'dark');
  await openScreen(page, 'review');
  await shot(page, 'review-390-dark');
  note('review-390-dark', {
    view: await view(page),
    continue: await look(page, '.spine__continue'),
    crumbs: (await page.locator('.app-header__crumbs').innerText()).replace(/\s+/g, ' '),
    change: await look(page, '.review__answer-change'),
    confirmHead: await look(page, '.review__head-confirm'),
    why: await look(page, '.verdict__why'),
    whyHit: await hit(page, '.verdict__why', -6),
    overflow: (await overflow(page)).overflow,
  });
  await browser.close();
}

// 8. Review, desktop, dark: rail labels and the chapter counter.
{
  const { browser, page } = await newPage({ width: 1440, height: 900 }, 'dark');
  await openScreen(page, 'review');
  await shot(page, 'review-1440-dark');
  note('review-1440-dark', {
    chapterLine: (await page.locator('.ledger-panel__step').innerText()).trim(),
    current: await look(page, ".ledger-panel__point[aria-current='step'] .ledger-panel__label"),
    done: await look(page, '.ledger-panel__point[data-state="done"] .ledger-panel__label'),
    openGroup: await look(page, ".ledger-panel__section[data-state='open']"),
    phoneStepsHidden: await page.locator('.spine__steps summary').isHidden(),
  });
  await browser.close();
}

// 9. Fix these, phone: no overlap, button 44px.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  await openScreen(page, 'fixThese', { acknowledgedWarnings: [] });
  const overlap = await page.evaluate(() => {
    const row = document.querySelector('.fix-list__item');
    if (row === null) return { missing: true };
    const text = row.querySelector('.fix-list__check span')?.getBoundingClientRect();
    const btn = row.querySelector('.fix-list__fix')?.getBoundingClientRect();
    const area =
      text && btn
        ? Math.max(0, Math.min(text.right, btn.right) - Math.max(text.left, btn.left)) *
          Math.max(0, Math.min(text.bottom, btn.bottom) - Math.max(text.top, btn.top))
        : null;
    return {
      text: text ? { x: Math.round(text.x), w: Math.round(text.width), h: Math.round(text.height) } : null,
      btn: btn ? { x: Math.round(btn.x), y: Math.round(btn.y), w: Math.round(btn.width), h: Math.round(btn.height) } : null,
      overlapArea: area,
      fullText: row.querySelector('.fix-list__check')?.innerText.trim().slice(0, 90),
    };
  });
  note('fix-390', {
    view: await view(page),
    items: await page.locator('.fix-list__item').count(),
    overlap,
    fixButton: await look(page, '.fix-list__fix'),
    overflow: (await overflow(page)).overflow,
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'fix-390');
  await browser.close();
}

// 10. Your file, phone: import cards stack.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  const side = result.forms.new;
  const pleaseCheck = [
    ...new Set([
      ...(side.warnings ?? []),
      ...(result.warnings ?? []),
      ...(result.alerts ?? []).map((alert) => alert.path),
    ]),
  ];
  const mustFix = [...new Set([side.runs.L1, side.runs.L2, side.runs.L3].flatMap((run) => (run.pass ? [] : run.errors)))];
  await openScreen(page, 'downloadGuide', { acknowledgedWarnings: pleaseCheck });
  const guide = await page.evaluate(() => {
    const grid = document.querySelector('.guide__import');
    if (grid === null) return { missing: true };
    const cols = getComputedStyle(grid).gridTemplateColumns;
    const cards = [...grid.children].map((c) => {
      const r = c.getBoundingClientRect();
      return { x: Math.round(r.x), right: Math.round(r.right), w: Math.round(r.width) };
    });
    return { cols, cards, text: grid.innerText.trim().slice(0, 120) };
  });
  note('file-390', {
    view: await view(page),
    mustFix: mustFix.length,
    pleaseCheck: pleaseCheck.length,
    guide,
    deleteHit: await hit(page, '.guide__delete', -8),
    deleteBox: await look(page, '.guide__delete'),
    overflow: (await overflow(page)).overflow,
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
  });
  await shot(page, 'file-390');
  await browser.close();
}

// 11. Resume, phone, dark: saved row ink.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'dark');
  await openScreen(page, 'resume');
  note('resume-390-dark', {
    view: await view(page),
    doneRow: await look(page, ".resume__row[data-state='done']"),
    overflow: (await overflow(page)).overflow,
  });
  await shot(page, 'resume-390-dark');
  await browser.close();
}

// 12. Manual review after a real module load failure: plain sentence + Reload, no raw text.
{
  const { browser, page, consoleErrors } = await newPage({ width: 390, height: 844 }, 'light');
  await page.route('**/src/ui/session/runFiling.ts*', (route) => route.abort('failed'));
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(700);
  await openQuestions(page);
  await page.waitForTimeout(600);
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.section__next').click();
  await page.waitForTimeout(400);
  // Details, minimum to pass: bank row and identity fields.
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
  await page.waitForTimeout(900);
  await page.locator('.section__next').click();
  await page.waitForTimeout(700);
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
  note('manual-review-load-failure', {
    view: await view(page),
    title: await page.locator('.stuck__title').innerText().catch(() => null),
    reasons: await page.locator('.stuck__reasons').innerText().catch(() => null),
    reload: await page.getByRole('button', { name: /^reload$/i }).count(),
    back: await page.getByRole('button', { name: /back to my answers/i }).count(),
    restart: await page.getByRole('button', { name: /start again/i }).count(),
    rawShown: /localhost|dynamically imported|\.ts\b/.test(body),
    crumbs: (await page.locator('.app-header__crumbs').innerText().catch(() => '')).replace(/\s+/g, ' '),
    rawInConsole: consoleErrors.some((e) => /runFiling/.test(e)),
    consoleErrors: consoleErrors.slice(0, 5),
  });
  await shot(page, 'manual-review-390');
  await browser.close();
}

// 13. Row removal: a filled row asks, a blank one does not.
{
  const { browser, page } = await newPage({ width: 390, height: 844 }, 'light');
  await openScreen(page, 'section', {
    sectionId: 'other',
    sectionPoint: null,
    answers: { ...session.answers, otherRows: [{ kind: 'savings', amount: 500000 }] },
  });
  const dialogText = [];
  page.on('dialog', async (dialog) => {
    dialogText.push(dialog.message());
    await dialog.dismiss();
  });
  const remove = page.locator('[data-field="otherRows"] .collapsible-card__remove').first();
  if ((await page.locator('[data-field="otherRows"] .collapsible-card__toggle').first().getAttribute('aria-expanded')) === 'false') {
    await page.locator('[data-field="otherRows"] .collapsible-card__toggle').first().click();
    await page.waitForTimeout(300);
  }
  await remove.click();
  await page.waitForTimeout(500);
  const afterCancel = await page.locator('[data-field="otherRows"] .collapsible-card').count();
  note('row-confirm-390', {
    dialog: dialogText,
    rowsAfterCancel: afterCancel,
    overflow: (await overflow(page)).overflow,
  });
  await shot(page, 'row-confirm-390');
  await browser.close();
}

writeFileSync(`${SCRATCH}/uiux3-orchestrator-check.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/uiux3-orchestrator-check.json`);
