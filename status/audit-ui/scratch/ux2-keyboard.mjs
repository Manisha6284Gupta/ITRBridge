import {
  launch,
  BASE,
  view,
  shot,
  tabWalk,
  saveJson,
  killToolbar,
} from './ux2-lib.mjs';

const out = {};
const { browser, page, consoleErrors } = await launch({ width: 1440, height: 900 });

async function summarizeTrail(label, trail) {
  const unnamed = trail.filter((t) => !t.name && t.tag !== 'BODY');
  const noRing = trail.filter(
    (t) => t.tag !== 'BODY' && t.focusVisible && t.outline.includes('none') && t.boxShadow === 'none',
  );
  console.log(`[${label}] steps=${trail.length} unnamed=${unnamed.length} noRing=${noRing.length}`);
  console.log('  order:', trail.map((t) => `${t.tag}:${t.name}`.slice(0, 60)).join(' > '));
  if (noRing.length) console.log('  no ring:', JSON.stringify(noRing));
  out[label] = trail;
}

await page.goto(BASE + '/app');
await page.waitForTimeout(1200);
await killToolbar(page);
const startTrail = await tabWalk(page, 18);
await summarizeTrail('start', startTrail);
await shot(page, 'keyboard-start', { fullPage: false });

// Return to the first focusable control and screenshot the ring on the door.
await page.locator('body').click({ position: { x: 5, y: 5 } });
await page.keyboard.press('Tab');
await page.keyboard.press('Tab');
await page.waitForTimeout(200);
await shot(page, 'keyboard-start-focus', { fullPage: false });

await page.getByRole('button', { name: /fill step by step/i }).click();
await page.waitForTimeout(700);
await page.getByRole('button', { name: /open questions/i }).click();
await page.waitForTimeout(500);
await killToolbar(page);
const factsTrail = await tabWalk(page, 24);
await summarizeTrail('facts', factsTrail);
await shot(page, 'keyboard-facts', { fullPage: false });

// Space activates a choice button; the pressed state must change.
const sharesNo = page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true });
await sharesNo.focus();
await page.keyboard.press('Space');
await page.waitForTimeout(400);
out.spaceActivated = (await page.locator('[data-fact="shares"]').getAttribute('data-state').catch(() => null)) !== 'open';
out.sharesAfterSpace = (await page.locator('[data-fact="shares"]').innerText().catch(() => '')).slice(0, 120);

await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.waitForTimeout(300);
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.waitForTimeout(300);

// Native radio: arrow key moves the selection.
const professional = page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true });
await professional.focus();
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(250);
out.arrowMoved = await page.evaluate(() => {
  const el = document.activeElement;
  return { tag: el?.tagName, type: el?.getAttribute('type'), name: el?.closest('label')?.innerText?.trim() };
});
const changeIncome = page.locator('[data-fact="income"]').getByRole('button', { name: /change/i });
if ((await changeIncome.count()) > 0) {
  await changeIncome.first().click();
  await page.waitForTimeout(300);
}
await page.locator('[data-fact="income"] input[type="radio"]').nth(1).evaluate((el) => el.click());
await page.waitForTimeout(400);
await page.locator('.section__next').click();
await page.waitForTimeout(400);

// Details: the collapsible header must toggle with Enter and keep aria-expanded honest.
await page.getByRole('button', { name: /open details/i }).click();
await page.waitForTimeout(400);
const firstToggle = page.locator('.details-card__toggle').first();
await firstToggle.focus();
await page.waitForTimeout(150);
await shot(page, 'keyboard-details-toggle-focus', { fullPage: false });
const before = await firstToggle.getAttribute('aria-expanded');
await page.keyboard.press('Enter');
await page.waitForTimeout(350);
const after = await firstToggle.getAttribute('aria-expanded');
out.collapsible = { before, after, toggled: before !== after };
await page.keyboard.press('Enter');
await page.waitForTimeout(250);

// The header step buttons must be reachable and named.
const detailsTrail = await tabWalk(page, 20);
await summarizeTrail('details', detailsTrail);
await shot(page, 'keyboard-details', { fullPage: false });

// Resume dialog: focus enters, Tab is trapped, Escape closes and returns focus.
await page.goto(BASE + '/app');
await page.waitForTimeout(1000);
out.resumeView = await view(page);
await page.getByRole('button', { name: /start over/i }).click();
await page.waitForTimeout(500);
const dialog = page.getByRole('dialog');
out.dialog = {
  count: await dialog.count(),
  visible: await dialog.isVisible().catch(() => false),
  text: (await dialog.innerText().catch(() => '')).slice(0, 200),
  active: await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    text: document.activeElement?.textContent?.trim().slice(0, 40),
  })),
};
const dialogTrail = [];
for (let i = 0; i < 5; i += 1) {
  await page.keyboard.press('Tab');
  dialogTrail.push(
    await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      text: document.activeElement?.textContent?.trim().slice(0, 40),
      inside: Boolean(document.activeElement?.closest('[role="dialog"]')),
    })),
  );
}
out.dialogTrail = dialogTrail;
await shot(page, 'keyboard-resume-dialog', { fullPage: false });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
out.dialogClosed = (await page.getByRole('dialog').count()) === 0;
out.focusAfterEscape = await page.evaluate(() => ({
  tag: document.activeElement?.tagName,
  text: document.activeElement?.textContent?.trim().slice(0, 40),
}));
await shot(page, 'keyboard-resume-after-escape', { fullPage: false });

saveJson('ux2-keyboard-results.json', out);
console.log('RESULT', JSON.stringify(out, null, 1));
console.log('console errors', consoleErrors.length);
await browser.close();
