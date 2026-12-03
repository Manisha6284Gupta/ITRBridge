// UIUX-2 manual click-through on the real app (dev server on 4321).
// Writes only status/audit-ui/shots/uiux2-*.png and status/audit-ui/scratch/uiux2-check.json.
import { launch, writeSession, readSession } from './ux2-lib.mjs';
import { writeFileSync } from 'node:fs';

const BASE = 'http://localhost:4321';
const OUT = 'status/audit-ui/shots';
const SCRATCH = 'status/audit-ui/scratch';
const BROKERS = ['test/fixtures/broker/angel_pnl.xlsx', 'test/fixtures/broker/groww_pnl.xlsx'];
const UNKNOWN = 'package.json';
const PROOF = 'status/audit-ui/scratch/uiux2-80c.pdf';
const results = {};

async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

async function openBatch(page, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(`${BASE}/app`);
  await page.waitForTimeout(900);
  const papers = page.getByRole('button', { name: /upload your tax papers/i });
  await papers.waitFor({ timeout: 8000 });
  await papers.click();
  await page.locator('[data-view="documents"]').waitFor({ timeout: 8000 });
  await page.locator('.batch__input').waitFor();
}

async function f6(viewport, name) {
  const { browser, page } = await launch(viewport);
  try {
    await openBatch(page, viewport);
    await page.locator('.batch__input').setInputFiles(BROKERS);
    await page.locator('.batch__card[data-status="ready"]').nth(1).waitFor({ timeout: 45000 });
    await page.waitForTimeout(1400);
    const state = await readSession(page);
    results[`f6_${name}`] = {
      cards: await page.locator('.batch__card').count(),
      ready: await page.locator('.batch__card[data-status="ready"]').count(),
      brokerSlots: state?.documents?.broker?.length ?? 0,
      brokerNames: state?.documents?.broker?.map((slot) => slot.name) ?? [],
      shareSales: state?.answers?.shareSales?.length ?? 0,
      shareNames: state?.answers?.shareSales?.map((row) => row.name) ?? [],
      removeOnReady: await page.locator('.batch__card[data-status="ready"] .batch__remove').count(),
      selectOnReady: await page.locator('.batch__card[data-status="ready"] .batch__kind-select').count(),
    };
    await shot(page, `uiux2-after-f6-two-brokers-${name}`, true);
  } catch (error) {
    results[`f6_${name}_error`] = String(error);
  } finally {
    await browser.close();
  }
}

async function unknownFlow(viewport, name) {
  const { browser, page } = await launch(viewport);
  try {
    await openBatch(page, viewport);
    const before = await readSession(page);

    // Unknown card: both actions are offered, nothing is read.
    await page.locator('.batch__input').setInputFiles(UNKNOWN);
    const unknown = page.locator('.batch__card[data-status="unknown"]');
    await unknown.waitFor({ timeout: 15000 });
    await page.waitForTimeout(1400);
    results[`unknown_${name}`] = {
      select: await unknown.locator('.batch__kind-select').count(),
      remove: await unknown.locator('.batch__remove').count(),
      options: await unknown.locator('.batch__kind-select option').count(),
      summary: (await unknown.locator('.batch__card-summary').textContent()) ?? '',
    };
    await shot(page, `uiux2-after-ux1-3-unknown-${name}`, true);

    // Wrong kind: the card shows the reasons and nothing is stored.
    await unknown.locator('.batch__kind-select').selectOption('form16');
    const refused = page.locator('.batch__card[data-status="refused"]');
    await refused.waitFor({ timeout: 15000 });
    const afterRefusal = await readSession(page);
    results[`refused_${name}`] = {
      status: await refused.getAttribute('data-status'),
      text: (await refused.textContent()) ?? '',
      documents: JSON.stringify(afterRefusal?.documents ?? {}),
      unchanged:
        JSON.stringify(afterRefusal?.documents ?? {}) === JSON.stringify(before?.documents ?? {}) &&
        JSON.stringify(afterRefusal?.answers ?? {}) === JSON.stringify(before?.answers ?? {}),
    };
    await shot(page, `uiux2-after-ux1-3-refusal-${name}`, true);

    // Remove the refused card; the session must not change.
    await refused.locator('.batch__remove').click();
    await page.waitForTimeout(300);
    const afterRemove = await readSession(page);
    results[`removed_${name}`] = {
      cards: await page.locator('.batch__card').count(),
      unchanged:
        JSON.stringify(afterRemove?.documents ?? {}) === JSON.stringify(before?.documents ?? {}) &&
        JSON.stringify(afterRemove?.answers ?? {}) === JSON.stringify(before?.answers ?? {}),
    };
    await shot(page, `uiux2-after-ux1-3-removed-${name}`, true);

    // Correct kind: the 80C proof is not placeable by the classifier but the reader reads it.
    await page.locator('.batch__input').setInputFiles(PROOF);
    const proof = page.locator('.batch__card[data-status="unknown"]');
    await proof.waitFor({ timeout: 15000 });
    await proof.locator('.batch__kind-select').selectOption('deductions');
    const ready = page.locator('.batch__card[data-status="ready"]');
    await ready.waitFor({ timeout: 15000 });
    await page.waitForTimeout(1400);
    const afterReady = await readSession(page);
    results[`ready_${name}`] = {
      status: await ready.getAttribute('data-status'),
      text: (await ready.textContent()) ?? '',
      deductionSlots: afterReady?.documents?.deductions?.length ?? 0,
      proofs: afterReady?.documents?.deductions?.[0]?.proofs?.map((proofEntry) => ({
        section: proofEntry.section,
        amount: proofEntry.amount,
      })) ?? [],
      removeOnReady: await ready.locator('.batch__remove').count(),
      selectOnReady: await ready.locator('.batch__kind-select').count(),
      continue: await page.getByRole('button', { name: /continue with/i }).count(),
    };
    await shot(page, `uiux2-after-ux1-3-ready-${name}`, true);
  } catch (error) {
    results[`unknown_${name}_error`] = String(error);
  } finally {
    await browser.close();
  }
}

await f6({ width: 1440, height: 900 }, '1440');
await f6({ width: 390, height: 844 }, '390');
await unknownFlow({ width: 1440, height: 900 }, '1440');
await unknownFlow({ width: 390, height: 844 }, '390');
writeFileSync(`${SCRATCH}/uiux2-check.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
