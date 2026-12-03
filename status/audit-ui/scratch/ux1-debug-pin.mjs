import { chromium } from 'playwright';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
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
await page.locator('#section-pinCode').fill('abc');
await page.locator('#section-pinCode').blur();
console.log('msg', await page.locator('#section-pinCode ~ .section__format').innerText());
const info = await page.locator('#section-pinCode').evaluate((el) => {
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { y: Math.round(r.y), h: Math.round(r.height), inView: r.y >= 0 && r.bottom <= innerHeight, top: top?.className ?? null, disabled: el.disabled, readOnly: el.readOnly };
});
console.log('pin', info);
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-pin-error.png', fullPage: false });
try {
  await page.locator('#section-pinCode').fill('411038', { timeout: 8000 });
  console.log('refill ok');
} catch (e) {
  console.log('refill failed', e.message.split('\n')[0]);
  const after = await page.locator('#section-pinCode').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { y: Math.round(r.y), h: Math.round(r.height), top: top?.className ?? null, scrollY: Math.round(scrollY) };
  });
  console.log('after', after);
  await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-pin-refill-fail.png', fullPage: false });
}
await browser.close();
