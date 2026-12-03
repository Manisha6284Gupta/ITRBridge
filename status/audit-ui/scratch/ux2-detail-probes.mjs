import {
  launch,
  readJson,
  writeSession,
  view,
  shot,
  overflow,
  touchTargets,
  saveJson,
  killToolbar,
} from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const pleaseCheck = [
  ...new Set([
    ...result.forms.new.warnings,
    ...result.warnings,
    ...result.alerts.map((a) => a.path),
  ]),
];
const out = {};

const { browser, page } = await launch();

async function loadScreen(screen, extra = {}) {
  await page.goto('http://localhost:4321/app');
  await page.waitForTimeout(900);
  await writeSession(page, {
    ...session,
    result,
    chosenRegime: 'new',
    screen,
    acknowledgedWarnings: pleaseCheck,
    ...extra,
  });
  await page.reload();
  await page.waitForTimeout(1000);
  const at = await view(page);
  if (at === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1200);
  }
  return view(page);
}

console.log('fixThese view:', await loadScreen('fixThese', { acknowledgedWarnings: [] }));
const fixMetrics = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.fix-list__item')].map((row) => {
    const msg = row.querySelector('.fix-list__message');
    const fix = row.querySelector('.fix-list__fix');
    const m = msg?.getBoundingClientRect();
    const f = fix?.getBoundingClientRect();
    const overlap =
      m && f
        ? Math.max(0, Math.min(m.right, f.right) - Math.max(m.left, f.left)) *
          Math.max(0, Math.min(m.bottom, f.bottom) - Math.max(m.top, f.top))
        : 0;
    return {
      text: msg?.textContent?.trim().slice(0, 60),
      msg: m ? { x: Math.round(m.x), w: Math.round(m.width), h: Math.round(m.height) } : null,
      fix: f ? { x: Math.round(f.x), w: Math.round(f.width), h: Math.round(f.height) } : null,
      overlapArea: Math.round(overlap),
      rowWidth: Math.round(row.getBoundingClientRect().width),
    };
  });
  return rows;
});
out.fixThese = fixMetrics;
console.log('fix rows:', JSON.stringify(fixMetrics, null, 1));
await page.evaluate(() => document.querySelector('.fix-list__item')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(250);
await shot(page, 'fix-these-overlap', { fullPage: false });

console.log('download view:', await loadScreen('downloadGuide'));
const dlMetrics = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.guide h3, .guide p, .guide a, .guide__download, .guide__col')]
    .filter((el) => el.getBoundingClientRect().width > 0)
    .map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        tag: el.tagName,
        cls: String(el.className).slice(0, 40),
        text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60),
        x: Math.round(r.x),
        right: Math.round(r.right),
        w: Math.round(r.width),
        overflow: s.overflowX,
      };
    });
  const container = document.querySelector('.guide');
  return {
    innerWidth: window.innerWidth,
    docWidth: document.documentElement.scrollWidth,
    container: container
      ? {
          cls: String(container.className),
          x: Math.round(container.getBoundingClientRect().x),
          w: Math.round(container.getBoundingClientRect().width),
        }
      : null,
    els: els.filter((e) => e.right > window.innerWidth + 1 || e.x < -1).slice(0, 12),
  };
});
out.download = dlMetrics;
console.log('download overflow:', JSON.stringify(dlMetrics, null, 1));
await page.evaluate(() => {
  const el = [...document.querySelectorAll('.guide h3')].find((n) => n.textContent.includes('Verify'));
  el?.scrollIntoView({ block: 'center' });
});
await page.waitForTimeout(250);
await shot(page, 'download-guide-overflow', { fullPage: false });

// The savings donation kind pill: can the fourth option be reached by touch?
console.log('savings view:', await loadScreen('section', { sectionId: 'savings', sectionPoint: null }));
const pill = await page.evaluate(() => {
  const pills = [...document.querySelectorAll('.pill-select')].filter((p) =>
    p.textContent.includes('Kind of donation'),
  );
  const p = pills[0];
  if (!p) return { found: false };
  const parent = p.parentElement;
  const pRect = p.getBoundingClientRect();
  const options = [...p.querySelectorAll('.pill-select__option')].map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(
      Math.min(window.innerWidth - 2, Math.max(2, r.left + r.width / 2)),
      r.top + r.height / 2,
    );
    return {
      text: el.textContent.trim(),
      x: Math.round(r.x),
      right: Math.round(r.right),
      w: Math.round(r.width),
      selected: el.getAttribute('data-selected'),
      onScreen: r.left >= 0 && r.right <= window.innerWidth,
      hit: hit === el || el.contains(hit),
    };
  });
  return {
    found: true,
    pill: { x: Math.round(pRect.x), w: Math.round(pRect.width), right: Math.round(pRect.right) },
    parent: parent
      ? {
          tag: parent.tagName,
          cls: String(parent.className).slice(0, 50),
          overflowX: getComputedStyle(parent).overflowX,
          scrollWidth: parent.scrollWidth,
          clientWidth: parent.clientWidth,
        }
      : null,
    options,
  };
});
out.savingsPill = pill;
console.log('savings pill:', JSON.stringify(pill, null, 1));
await page.evaluate(() => document.querySelector('.pill-select')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(250);
await shot(page, 'savings-donation-kind', { fullPage: false });

// 200% browser zoom proxy: 1440x900 at 200% has a 720x450 CSS viewport.
await page.setViewportSize({ width: 720, height: 450 });
await loadScreen('review');
const zoomReview = await overflow(page);
out.zoomReview720 = zoomReview;
console.log('720x450 review overflow:', JSON.stringify(zoomReview, null, 1));
await shot(page, 'review-720x450', { fullPage: false });

await page.setViewportSize({ width: 320, height: 640 });
await loadScreen('review');
const narrowReview = await overflow(page);
out.narrowReview320 = narrowReview;
console.log('320x640 review overflow:', JSON.stringify(narrowReview, null, 1));
await page.evaluate(() => window.scrollTo(0, 0));
await shot(page, 'review-320x640', { fullPage: false });

await loadScreen('section', { sectionId: 'details', sectionPoint: null });
const narrowDetails = await overflow(page);
out.narrowDetails320 = narrowDetails;
console.log('320x640 details overflow:', JSON.stringify(narrowDetails, null, 1));
await shot(page, 'details-320x640', { fullPage: false });

saveJson('ux2-detail-probes.json', out);
await browser.close();
