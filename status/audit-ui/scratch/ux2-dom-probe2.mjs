import { launch, readJson, writeSession, view, shot, killToolbar } from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const { browser, page } = await launch();

async function open(screen, extra = {}) {
  await page.goto('http://localhost:4321/app');
  await page.waitForTimeout(900);
  await writeSession(page, { ...session, result, chosenRegime: 'new', screen, ...extra });
  await page.reload();
  await page.waitForTimeout(1000);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1100);
  }
  await killToolbar(page);
  console.log('view', await view(page));
}

await open('fixThese', { acknowledgedWarnings: [] });
const fix = await page.evaluate(() =>
  [...document.querySelectorAll('.fix-list__item')].map((row) => {
    const check = row.querySelector('.fix-list__check');
    const fixBtn = row.querySelector('.fix-list__fix');
    const c = check?.getBoundingClientRect();
    const f = fixBtn?.getBoundingClientRect();
    const inter =
      c && f
        ? Math.max(0, Math.min(c.right, f.right) - Math.max(c.left, f.left)) *
          Math.max(0, Math.min(c.bottom, f.bottom) - Math.max(c.top, f.top))
        : 0;
    return {
      row: row.getBoundingClientRect().toJSON(),
      check: c ? { x: Math.round(c.x), right: Math.round(c.right), w: Math.round(c.width), h: Math.round(c.height) } : null,
      checkScroll: check ? { sw: check.scrollWidth, cw: check.clientWidth, sh: check.scrollHeight, ch: check.clientHeight } : null,
      fix: f ? { x: Math.round(f.x), right: Math.round(f.right), w: Math.round(f.width), h: Math.round(f.height) } : null,
      overlap: Math.round(inter),
    };
  }),
);
console.log('FIX', JSON.stringify(fix, null, 1));
await page.evaluate(() => document.querySelector('.fix-list__item')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(250);
await shot(page, 'fix-these-overlap', { fullPage: false });

await open('section', { sectionId: 'savings', sectionPoint: null });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(500);
const pill = await page.evaluate(() => {
  const p = [...document.querySelectorAll('.pill-select')].find((el) =>
    el.textContent.includes('100% allowed'),
  );
  if (!p) return { found: false };
  const pr = p.getBoundingClientRect();
  const card = p.closest('.collapsible-card__body') ?? p.parentElement;
  const cardStyle = getComputedStyle(card);
  return {
    found: true,
    pill: { x: Math.round(pr.x), right: Math.round(pr.right), w: Math.round(pr.width) },
    card: {
      cls: String(card.className).slice(0, 60),
      overflowX: cardStyle.overflowX,
      scrollWidth: card.scrollWidth,
      clientWidth: card.clientWidth,
    },
    options: [...p.querySelectorAll('.pill-select__option')].map((el) => {
      const r = el.getBoundingClientRect();
      const cx = Math.min(window.innerWidth - 2, Math.max(2, r.left + r.width / 2));
      const hit = document.elementFromPoint(cx, r.top + r.height / 2);
      return {
        text: el.textContent.trim(),
        x: Math.round(r.x),
        right: Math.round(r.right),
        w: Math.round(r.width),
        selected: el.getAttribute('data-selected'),
        onScreen: r.left >= 0 && r.right <= window.innerWidth,
        hit: hit === el || el.contains(hit),
      };
    }),
  };
});
console.log('PILL', JSON.stringify(pill, null, 1));
await page.evaluate(() => {
  const p = [...document.querySelectorAll('.pill-select')].find((el) =>
    el.textContent.includes('100% allowed'),
  );
  p?.scrollIntoView({ block: 'center' });
});
await page.waitForTimeout(250);
await shot(page, 'savings-donation-kind', { fullPage: false });
await browser.close();
