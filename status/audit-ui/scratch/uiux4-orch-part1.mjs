// UIUX-4 orchestrator pass, part 1: M3 at 390/320/1440, 390 light Review and Your file,
// and the 1440 light screens named in the brief. Screenshots only; no source edit.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BASE, view, overflow, killToolbar, readJson, writeSession } from './ux2-lib.mjs';

const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
mkdirSync(OUT, { recursive: true });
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
const log = [];
const note = (name, value) => {
  log.push({ name, value });
  console.log(name, JSON.stringify(value));
};

async function pageAt(width, height, theme = 'light') {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height } });
  if (theme === 'dark') await context.addInitScript(() => localStorage.setItem('itrbridge.theme', 'dark'));
  const page = await context.newPage();
  return { browser, page };
}

async function shot(page, name, fullPage = true) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/uiux4-orch-${name}.png`, fullPage });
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

async function pillState(page) {
  return page.evaluate(() => {
    const groups = [...document.querySelectorAll('.pill-select')];
    const group = groups.find((el) => /50% with approval|100% allowed|Kind of donation/i.test(el.textContent ?? ''));
    if (!group) return { missing: true, groups: groups.length };
    const rect = group.getBoundingClientRect();
    const options = [...group.querySelectorAll('.pill-select__option')].map((el) => {
      const r = el.getBoundingClientRect();
      const centre = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      const hit = document.elementFromPoint(centre.x, centre.y);
      return {
        text: (el.textContent ?? '').trim().slice(0, 26),
        checked: el.getAttribute('aria-checked'),
        x: Math.round(r.x),
        y: Math.round(r.y),
        right: Math.round(r.right),
        w: Math.round(r.width),
        h: Math.round(r.height),
        centreHitsOption: hit !== null && hit.closest('.pill-select__option') === el,
      };
    });
    return {
      group: { w: Math.round(rect.width), x: Math.round(rect.x) },
      rows: new Set(options.map((o) => o.y ?? 0)).size,
      options,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
}

// M3 at 390 and 320 and 1440.
for (const [w, h] of [
  [390, 844],
  [320, 640],
  [1440, 900],
]) {
  const { browser, page } = await pageAt(w, h, 'light');
  await openScreen(page, 'section', { sectionId: 'savings', sectionPoint: null, answers: savingsAnswers });
  // Make sure the donation row is open so the category pills render.
  const toggle = page.locator('[data-field="donations"] .collapsible-card__toggle').first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
    await page.waitForTimeout(400);
  }
  const before = await pillState(page);
  let clicked = null;
  if (!before.missing) {
    const fourth = page.locator('.pill-select__option').filter({ hasText: /50% with approval/i }).first();
    if ((await fourth.count()) > 0) {
      await fourth.click();
      await page.waitForTimeout(300);
      clicked = await fourth.getAttribute('aria-checked');
    }
  }
  const after = await pillState(page);
  note(`m3-${w}`, { before, clickedFourth: clicked, after, view: await view(page), overflow: (await overflow(page)).overflow });
  await shot(page, `m3-savings-${w}-light`);
  await browser.close();
}

// 390 light: Review and Your file.
{
  const { browser, page } = await pageAt(390, 844);
  await openScreen(page, 'review');
  note('review-390-light', {
    view: await view(page),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    overflow: (await overflow(page)).overflow,
  });
  await shot(page, 'review-390-light');

  await openScreen(page, 'downloadGuide', { acknowledgedWarnings: pleaseCheck });
  note('file-390-light', {
    view: await view(page),
    scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    cards: await page.locator('.guide__import > *').count(),
    overflow: (await overflow(page)).overflow,
  });
  await shot(page, 'file-390-light');
  await browser.close();
}

// 1440 light: the screens named in the brief.
{
  const { browser, page } = await pageAt(1440, 900);
  for (const [name, screen, extra] of [
    ['start', null, null],
    ['about', 'about', null],
    ['questions', 'facts', null],
    ['review', 'review', null],
    ['fix', 'fixThese', { acknowledgedWarnings: [] }],
    ['file', 'downloadGuide', { acknowledgedWarnings: pleaseCheck }],
  ]) {
    if (screen === null) {
      await page.goto(BASE + '/app');
      await page.waitForTimeout(1200);
      await killToolbar(page);
    } else {
      await openScreen(page, screen, extra ?? {});
    }
    note(`screen-1440-${name}`, {
      view: await view(page),
      scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
      overflow: (await overflow(page)).overflow,
    });
    await shot(page, `${name}-1440-light`);
  }
  await browser.close();
}

writeFileSync(`${SCRATCH}/uiux4-orch-check.json`, JSON.stringify(log, null, 1));
console.log('written', `${SCRATCH}/uiux4-orch-check.json`);
