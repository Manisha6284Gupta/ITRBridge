// UIUX-1 manual click-through on the real app (dev server on 4322).
// Writes only status/audit-ui/shots/uiux-*.png and status/audit-ui/scratch/uiux-check.json.
import { launch, writeSession, readSession, overflow, readJson } from './ux2-lib.mjs';
import { writeFileSync } from 'node:fs';

const BASE = 'http://localhost:4321';
const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
const base = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const results = {};

async function shot(page, name, fullPage = true) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

async function openApp(page, viewport, session) {
  await page.setViewportSize(viewport);
  await page.goto(`${BASE}/app`);
  await page.waitForTimeout(900);
  await writeSession(page, session);
  await page.reload();
  await page.waitForTimeout(900);
  const resume = page.locator('.resume__continue');
  if ((await resume.count()) > 0) {
    await resume.click();
    await page.waitForTimeout(1000);
  }
}

function savingsSession(hasDonations) {
  const answers = { ...base.answers };
  delete answers.savingsHasDonations;
  delete answers.donations;
  if (hasDonations) answers.savingsHasDonations = 'yes';
  return {
    ...base,
    screen: 'section',
    sectionId: 'savings',
    sectionPoint: 'deductions',
    sectionIndex: 3,
    result: null,
    chosenRegime: null,
    warnings: [],
    confirmed: {
      ...base.confirmed,
      savedSections: ['details', 'salary'],
      skipped: base.confirmed.skipped.filter((entry) => entry !== 'savings'),
    },
    answers,
  };
}

const reviewSession = {
  ...base,
  result,
  screen: 'review',
  chosenRegime: null,
  warnings: result.warnings,
  confirmed: { ...base.confirmed, reviewed: false, downloaded: false },
};

const guideSession = {
  ...base,
  result,
  screen: 'downloadGuide',
  chosenRegime: 'new',
  warnings: result.warnings,
  acknowledgedWarnings: result.warnings.map((entry) => entry.id ?? entry),
  confirmed: {
    ...base.confirmed,
    factsAnswered: true,
    savedSections: ['details', 'salary', 'other', 'savings', 'paid'],
    skipped: [],
    reviewed: true,
    downloaded: false,
  },
};

async function reachGuide(page) {
  for (let step = 0; step < 8; step += 1) {
    if ((await page.locator('.guide').count()) > 0) return true;
    const regime = page.locator('.regime__confirm');
    if ((await regime.count()) > 0) {
      const enabled = page.locator('input[name="regime"]:not([disabled])').first();
      if ((await enabled.count()) > 0) await enabled.check().catch(() => {});
      await regime.click();
      await page.waitForTimeout(900);
      continue;
    }
    const fixNext = page.locator('.fix__next');
    if ((await fixNext.count()) > 0) {
      const checks = page.locator('.fix-list input[type="checkbox"]');
      for (let i = 0; i < (await checks.count()); i += 1) {
        await checks.nth(i).check().catch(() => {});
      }
      await fixNext.click();
      await page.waitForTimeout(900);
      continue;
    }
    const cont = page.locator('.spine__continue');
    if ((await cont.count()) > 0) {
      await cont.click();
      await page.waitForTimeout(900);
      continue;
    }
    await page.waitForTimeout(500);
  }
  return (await page.locator('.guide').count()) > 0;
}

async function ux12() {
  const { browser, page } = await launch({ width: 1440, height: 900 });
  try {
    await openApp(page, { width: 1440, height: 900 }, savingsSession(false));
    await page.locator('[data-section="savings"]').waitFor({ timeout: 8000 });
    results.ux12InitialRow = await page.locator('[data-field="donations"]').count();
    await shot(page, 'uiux-after-ux1-2-no-answer-1440');
    const gate = page.locator('[data-field="savingsHasDonations"]');
    await gate.getByRole('radio', { name: 'Yes', exact: true }).click();
    await page.waitForTimeout(600);
    results.ux12YesRow = await page.locator('[data-field="donations"]').count();
    await shot(page, 'uiux-after-ux1-2-yes-1440');
    await gate.getByRole('radio', { name: 'No', exact: true }).click();
    await page.waitForTimeout(600);
    results.ux12NoRow = await page.locator('[data-field="donations"]').count();
    await shot(page, 'uiux-after-ux1-2-no-1440');
  } catch (error) {
    results.ux12Error = String(error);
  } finally {
    await browser.close();
  }
}

async function m3(viewport, name) {
  const { browser, page } = await launch(viewport);
  try {
    await openApp(page, viewport, savingsSession(true));
    await page.locator('[data-section="savings"]').waitFor({ timeout: 8000 });
    const donations = page.locator('[data-field="donations"]');
    if ((await donations.locator('.pill-select').count()) === 0) {
      const add = donations.locator('.section__add');
      if ((await add.count()) > 0) await add.click();
    }
    await page.waitForTimeout(700);
    const pill = donations.locator('.pill-select').first();
    await pill.waitFor({ timeout: 5000 });
    await pill.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const data = await pill.evaluate((group) => {
      const options = [...group.querySelectorAll('button.pill-select__option')];
      return {
        count: options.length,
        groupWidth: Math.round(group.getBoundingClientRect().width),
        innerWidth: window.innerWidth,
        options: options.map((button) => {
          const rect = button.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return {
            text: button.textContent.trim(),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            top: Math.round(rect.top),
            width: Math.round(rect.width),
            inside: rect.left >= -1 && rect.right <= window.innerWidth + 1,
            hit: hit === button || button.contains(hit),
          };
        }),
      };
    });
    results[`m3_${name}`] = data;
    await shot(page, `uiux-after-m3-${name}`, false);
    await pill.locator('button.pill-select__option').nth(3).click();
    results[`m3_${name}_selected`] = await pill
      .locator('button.pill-select__option')
      .nth(3)
      .getAttribute('aria-checked');
  } catch (error) {
    results[`m3_${name}_error`] = String(error);
  } finally {
    await browser.close();
  }
}

async function m1(viewport, name) {
  const { browser, page } = await launch(viewport);
  try {
    await openApp(page, viewport, reviewSession);
    await page.locator('.review__kpis').waitFor({ timeout: 10000 });
    await page.waitForTimeout(500);
    const data = await page.evaluate(() => {
      const inner = window.innerWidth;
      const tiles = [...document.querySelectorAll('.review__kpis > *')].map((tile) => {
        const rect = tile.getBoundingClientRect();
        return {
          text: (tile.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          inside: rect.left >= -1 && rect.right <= inner + 1,
        };
      });
      return {
        innerWidth: inner,
        scrollWidth: document.documentElement.scrollWidth,
        sideways: document.documentElement.scrollWidth > inner + 1,
        tiles,
      };
    });
    data.overflow = await overflow(page);
    results[`m1_${name}`] = data;
    await shot(page, `uiux-after-m1-${name}`, false);
  } catch (error) {
    results[`m1_${name}_error`] = String(error);
  } finally {
    await browser.close();
  }
}

async function ux11(viewport, name) {
  const { browser, page } = await launch(viewport);
  try {
    await openApp(page, viewport, guideSession);
    const reached = await reachGuide(page);
    results[`ux11_${name}_reached`] = reached;
    if (!reached) throw new Error('could not reach the guide');
    await shot(page, `uiux-after-ux1-1-guide-${name}`, false);
    await page.getByRole('button', { name: /delete my data/i }).click();
    const dialog = page.locator('[role="dialog"]');
    await dialog.waitFor({ timeout: 5000 });
    results[`ux11_${name}_dialog`] = true;
    await shot(page, `uiux-after-ux1-1-dialog-${name}`, false);
    const buttons = dialog.locator('button');
    const labels = await buttons.allTextContents();
    results[`ux11_${name}_dialogButtons`] = labels;
    const cancel = buttons.filter({ hasText: /cancel|keep|not now/i }).first();
    if ((await cancel.count()) > 0) await cancel.click();
    else await buttons.first().click();
    await page.waitForTimeout(500);
    results[`ux11_${name}_dialogAfterCancel`] = await page.locator('[role="dialog"]').count();
    results[`ux11_${name}_sessionAfterCancel`] = (await readSession(page)) !== null;
    results[`ux11_${name}_guideAfterCancel`] = await page.locator('.guide').count();
    await page.getByRole('button', { name: /delete my data/i }).click();
    await dialog.waitFor();
    const confirm = buttons.filter({ hasText: /delete|yes|confirm/i }).last();
    if ((await confirm.count()) > 0) await confirm.click();
    else await buttons.last().click();
    await page.waitForTimeout(1200);
    results[`ux11_${name}_viewAfterConfirm`] = await page
      .locator('[data-view]')
      .getAttribute('data-view')
      .catch(() => null);
    results[`ux11_${name}_sessionAfterConfirm`] = (await readSession(page)) !== null;
    await shot(page, `uiux-after-ux1-1-confirmed-${name}`, false);
    await page.reload();
    await page.waitForTimeout(1200);
    results[`ux11_${name}_viewAfterReload`] = await page
      .locator('[data-view]')
      .getAttribute('data-view')
      .catch(() => null);
    results[`ux11_${name}_sessionAfterReload`] = (await readSession(page)) !== null;
    await shot(page, `uiux-after-ux1-1-reload-${name}`, false);
  } catch (error) {
    results[`ux11_${name}_error`] = String(error);
  } finally {
    await browser.close();
  }
}

await ux12();
await m3({ width: 390, height: 844 }, '390');
await m3({ width: 320, height: 640 }, '320');
await m1({ width: 390, height: 844 }, '390');
await m1({ width: 320, height: 640 }, '320');
await ux11({ width: 1440, height: 900 }, '1440');
await ux11({ width: 390, height: 844 }, '390');
writeFileSync(`${SCRATCH}/uiux-check.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
