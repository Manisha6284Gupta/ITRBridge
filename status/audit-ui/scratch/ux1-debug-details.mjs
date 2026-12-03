import { chromium } from 'playwright';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 300)); });
await page.goto(`${base}/app`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /fill step by step/i }).click();
await page.getByRole('button', { name: /open questions/i }).click();
await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
await page.locator('.about-group__actions .section__next').click();
await page.getByRole('button', { name: /open details/i }).click();
for (const toggle of await page.locator('.details-card__toggle').all()) {
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
const ids = ['section-pan','section-firstName','section-lastName','section-dob','section-email','section-mobile','section-residenceNo','section-localityOrArea','section-cityOrTownOrDistrict','section-pinCode','section-fatherName','section-place'];
for (const id of ids) {
  const box = await page.locator(`#${id}`).boundingBox().catch(() => null);
  const visible = await page.locator(`#${id}`).isVisible().catch(() => false);
  const covered = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return 'missing';
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 10));
    return top === el || el.contains(top) ? 'self' : (top?.className ?? 'null');
  }, `#${id}`);
  console.log(id, { visible, box: box && { y: Math.round(box.y), h: Math.round(box.height) }, covered, value: await page.locator(`#${id}`).inputValue().catch((e) => 'ERR') });
}
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-details-viewport.png', fullPage: false });
await page.locator('#section-pan').fill('ABCPE1234F', { timeout: 5000 }).then(() => console.log('pan filled'), (e) => console.log('pan fill failed', e.message.split('\n')[0]));
await page.waitForTimeout(300);
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-details-after-pan.png', fullPage: false });
await browser.close();
