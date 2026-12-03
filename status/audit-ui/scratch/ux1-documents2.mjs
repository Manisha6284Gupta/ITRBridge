import { chromium } from 'playwright';
import fs from 'node:fs';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const out = { browser: browser.version() };
const text = async (page, sel) => (await page.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const sessionState = (page) => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('itrbridge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const value = await new Promise((res, rej) => { const tx = db.transaction('session', 'readonly'); const r = tx.objectStore('session').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return value;
});
async function withPage(name, fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const events = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') events.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => events.push(`pageerror: ${e.message}`));
  try {
    out[name] = await fn(page);
  } catch (error) {
    out[name] = { error: error.message.split('\n')[0] };
    await page.screenshot({ path: `status/audit-ui/shots/ux1-doc-fail-${name}.png`, fullPage: false }).catch(() => {});
  }
  out[name].events = events;
  await context.close();
}
async function toDocuments(page) {
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await page.locator('[data-view="documents"]').waitFor();
}

await withPage('batchTwoBrokers', async (page) => {
  const run = {};
  await toDocuments(page);
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-documents-empty.png', fullPage: false });
  await page.locator('.batch__input').setInputFiles(['test/fixtures/broker/zerodha_pnl.xlsx', 'test/fixtures/broker/groww_pnl.xlsx']);
  await page.waitForTimeout(8000);
  run.cards = await page.locator('.batch__card').evaluateAll((cards) => cards.map((c) => ({ status: c.getAttribute('data-status'), text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 200) })));
  run.forward = await text(page, '.batch__forward');
  const stored = await sessionState(page);
  run.storedBrokerCount = stored?.documents?.broker?.length ?? 0;
  run.storedBrokerNames = (stored?.documents?.broker ?? []).map((b) => b?.fileName ?? b?.name ?? 'unnamed');
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-batch-two-brokers.png', fullPage: false });
  await page.locator('.batch__forward').click().catch(() => {});
  await page.waitForTimeout(700);
  run.viewAfterContinue = await page.locator('[data-view]').getAttribute('data-view');
  const after = await sessionState(page);
  run.afterContinueBrokerCount = after?.documents?.broker?.length ?? 0;
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-batch-after-continue.png', fullPage: false });
  return run;
});

await withPage('batchRealPdf', async (page) => {
  const run = {};
  await toDocuments(page);
  await page.locator('.batch__input').setInputFiles('test/fixtures/form16/cleartax_sample.pdf');
  await page.waitForTimeout(5000);
  run.cardStatus = await page.locator('.batch__card').first().getAttribute('data-status').catch(() => null);
  run.cardText = await text(page, '.batch__card');
  run.forwardCount = await page.locator('.batch__forward').count();
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-batch-real-pdf.png', fullPage: false });
  return run;
});

await withPage('singleOldForm16', async (page) => {
  const run = {};
  await toDocuments(page);
  run.document = await page.locator('.document').getAttribute('data-document');
  run.title = await text(page, '.document__title');
  await page.locator('.document__input').setInputFiles('test/fixtures/form16/cleartax_sample.pdf');
  await page.waitForTimeout(5000);
  run.receipt = await page.locator('[data-receipt]').getAttribute('data-receipt').catch(() => null);
  run.receiptText = await text(page, '.document__receipt, .document__refusal');
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-form16-old-pdf.png', fullPage: false });
  return run;
});

await withPage('singlePrefill', async (page) => {
  const run = {};
  await toDocuments(page);
  await page.getByRole('button', { name: /i don't have this/i }).click();
  await page.locator('.document[data-document="prefill"]').waitFor();
  await page.locator('.document__input').setInputFiles('test/fixtures/prefill/sample_itr1.json');
  await page.waitForTimeout(5000);
  run.receipt = await page.locator('[data-receipt]').getAttribute('data-receipt').catch(() => null);
  run.receiptText = await text(page, '.document__receipt, .document__refusal');
  run.warningCount = await page.locator('.document__warnings li').count();
  run.warnings = await page.locator('.document__warnings li').allInnerTexts();
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-prefill-receipt.png', fullPage: false });
  return run;
});

await withPage('unsupported', async (page) => {
  const run = {};
  await toDocuments(page);
  await page.getByRole('button', { name: /i don't have this/i }).click();
  await page.locator('.document[data-document="prefill"]').waitFor();
  await page.locator('.document__input').setInputFiles('package.json');
  await page.waitForTimeout(5000);
  run.receipt = await page.locator('[data-receipt]').getAttribute('data-receipt').catch(() => null);
  run.receiptText = await text(page, '.document__refusal');
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-prefill-unsupported.png', fullPage: false });
  return run;
});

await withPage('startPrefill', async (page) => {
  const run = {};
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload your tax papers/i }).click();
  await page.getByRole('button', { name: /^portal download$/i }).click();
  await page.locator('.start__need-drawer').waitFor();
  await page.locator('.start__need-file').setInputFiles('test/fixtures/prefill/sample_itr1.json');
  await page.waitForTimeout(4000);
  run.view = await page.locator('[data-view]').getAttribute('data-view');
  run.visibleReceipt = await page.locator('.start__need-read').count();
  const stored = await sessionState(page);
  run.storedPrefill = stored?.documents?.prefill !== undefined;
  run.warnings = stored?.warnings ?? [];
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-start-after-prefill.png', fullPage: false });
  return run;
});

fs.writeFileSync('status/audit-ui/scratch/ux1-documents.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
