import { chromium } from 'playwright';
import fs from 'node:fs';

const base = 'http://localhost:4321';
const browser = await chromium.launch();
const out = { browser: browser.version(), runs: {} };

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const events = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') events.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => events.push(`pageerror: ${e.message}`));
  return { context, page, events };
}
const text = async (page, sel) => (await page.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const sessionState = (page) => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const value = await new Promise((res, rej) => { const tx = db.transaction('session', 'readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return value;
});
async function toDocuments(page) {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await page.locator('[data-view="documents"]').waitFor();
}

// 1. Batch drop of two broker files, then read the stored record.
{
  const { context, page, events } = await newPage();
  const run = {};
  await toDocuments(page);
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-documents-empty.png', fullPage: false });
  await page.locator('.batch__input').setInputFiles([
    'test/fixtures/broker/zerodha_pnl.xlsx',
    'test/fixtures/broker/groww_pnl.xlsx',
  ]);
  await page.locator('.batch__card').nth(1).waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(7000);
  run.cards = await page.locator('.batch__card').evaluateAll((cards) => cards.map((c) => ({
    status: c.getAttribute('data-status'),
    text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 220),
  })));
  run.continueButton = await text(page, '.batch__forward');
  const stored = await sessionState(page);
  run.storedBrokerCount = stored?.documents?.broker?.length ?? 0;
  run.storedBrokerNames = (stored?.documents?.broker ?? []).map((b) => b?.fileName ?? b?.name ?? Object.keys(b).slice(0, 3));
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-batch-two-brokers.png', fullPage: false });
  await page.locator('.batch__forward').click().catch(() => {});
  await page.waitForTimeout(700);
  run.viewAfterContinue = await page.locator('[data-view]').getAttribute('data-view');
  const after = await sessionState(page);
  run.afterContinueBrokerCount = after?.documents?.broker?.length ?? 0;
  run.events = events;
  out.runs.batchTwoBrokers = run;
  await context.close();
}

// 2. Real PDF in the batch classifier.
{
  const { context, page, events } = await newPage();
  const run = {};
  await toDocuments(page);
  await page.locator('.batch__input').setInputFiles('test/fixtures/form16/cleartax_sample.pdf');
  await page.locator('.batch__card').first().waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3000);
  run.cardStatus = await page.locator('.batch__card').first().getAttribute('data-status').catch(() => null);
  run.cardText = await text(page, '.batch__card');
  run.continueButtons = await page.locator('.batch__forward').count();
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-batch-real-pdf.png', fullPage: false });
  run.events = events;
  out.runs.batchRealPdf = run;
  await context.close();
}

// 3. Single form 16 with the real (old-year) PDF.
{
  const { context, page, events } = await newPage();
  const run = {};
  await toDocuments(page);
  run.document = await page.locator('.document').getAttribute('data-document');
  run.title = await text(page, '.document__title');
  await page.locator('.document__input').setInputFiles('test/fixtures/form16/cleartax_sample.pdf');
  await page.locator('[data-receipt]').waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  run.receipt = await page.locator('[data-receipt]').getAttribute('data-receipt');
  run.receiptText = await text(page, '.document__receipt, .document__refusal');
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-form16-old-pdf.png', fullPage: false });
  run.events = events;
  out.runs.singleForm16OldPdf = run;
  await context.close();
}

// 4. Single prefill: read the sample, see warnings and figure count.
{
  const { context, page, events } = await newPage();
  const run = {};
  await toDocuments(page);
  await page.getByRole('button', { name: /i don't have this/i }).click();
  await page.locator('.document[data-document="prefill"]').waitFor();
  await page.locator('.document__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');
  await page.locator('[data-receipt="yes"]').waitFor({ timeout: 30000 }).catch(() => {});
  run.receiptText = await text(page, '[data-receipt="yes"]');
  run.warningCount = await page.locator('.document__warnings li').count();
  run.warnings = await page.locator('.document__warnings li').allInnerTexts();
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-prefill-receipt.png', fullPage: false });
  await page.locator('.document__forward').click();
  await page.waitForTimeout(500);
  run.afterContinueView = await page.locator('[data-view]').getAttribute('data-view');
  run.nextDocument = await page.locator('.document').getAttribute('data-document').catch(() => null);
  run.events = events;
  out.runs.singlePrefill = run;
  await context.close();
}

// 5. Unsupported file on the single prefill path.
{
  const { context, page, events } = await newPage();
  const run = {};
  await toDocuments(page);
  await page.getByRole('button', { name: /i don't have this/i }).click();
  await page.locator('.document[data-document="prefill"]').waitFor();
  await page.locator('.document__input').setInputFiles('package.json');
  await page.locator('[data-receipt="no"]').waitFor({ timeout: 30000 }).catch(() => {});
  run.receipt = await page.locator('[data-receipt]').getAttribute('data-receipt').catch(() => null);
  run.receiptText = await text(page, '.document__refusal');
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-prefill-unsupported.png', fullPage: false });
  run.events = events;
  out.runs.prefillUnsupported = run;
  await context.close();
}

// 6. Start drawer: a paper with no reader.
{
  const { context, page, events } = await newPage();
  const run = {};
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await page.getByRole('button', { name: /^portal download$/i }).click();
  await page.locator('.start__need-drawer').waitFor();
  await page.locator('.start__need-file').setInputFiles('test/fixtures/prefill/sample_itr1.json');
  await page.waitForTimeout(2500);
  run.view = await page.locator('[data-view]').getAttribute('data-view');
  run.storedPrefill = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const value = await new Promise((res, rej) => { const tx = db.transaction('session', 'readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    db.close();
    return value?.documents?.prefill !== undefined;
  });
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-start-after-prefill.png', fullPage: false });
  run.events = events;
  out.runs.startPrefill = run;
  await context.close();
}

fs.writeFileSync('status/audit-ui/scratch/ux1-documents.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
