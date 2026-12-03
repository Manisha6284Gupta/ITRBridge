import { chromium } from 'playwright';
const base = 'http://localhost:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on('dialog', async (d) => { console.log('dialog', d.message()); await d.dismiss(); });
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
await page.getByRole('button', { name: /add bank account/i }).click();
await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
await page.locator('#section-bankRows-0-accountType').selectOption('SB');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567891');
const read = async (label) => {
  const info = await page.evaluate(() => {
    const card = document.querySelector('.section__bank-card');
    const input = document.querySelector('#section-bankRows-0-ifsc');
    const r = input?.getBoundingClientRect();
    const cover = r ? document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 2)) : null;
    return {
      cardOpen: card?.getAttribute('data-open'),
      detailsOpen: card?.hasAttribute('open'),
      ifscVisible: input ? !!(input.offsetWidth || input.offsetHeight) : false,
      rect: r ? { y: Math.round(r.y), h: Math.round(r.height) } : null,
      cover: cover?.className ?? null,
      scrollY: Math.round(scrollY),
    };
  });
  console.log(label, info);
};
await read('before remove');
await page.locator('.section__bank-remove').click();
await page.waitForTimeout(800);
await read('after remove cancel');
await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
await read('after confirm');
try { await page.locator('#section-bankRows-0-ifsc').fill('HDFC000123', { timeout: 5000 }); console.log('ifsc ok'); }
catch (e) { console.log('ifsc fail', e.message.split('\n')[0]); await read('on fail'); }
await page.screenshot({ path: 'status/audit-ui/shots/ux1-debug-bank-open.png', fullPage: false });
await browser.close();
