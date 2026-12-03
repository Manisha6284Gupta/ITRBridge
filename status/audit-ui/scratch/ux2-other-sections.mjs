import {
  launch,
  readJson,
  writeSession,
  view,
  shot,
  overflow,
  touchTargets,
  a11y,
  contrast,
  saveJson,
  killToolbar,
} from './ux2-lib.mjs';

const session = readJson('ux2-session.json');
const { result } = readJson('ux2-result.json');
const results = [];
const { browser, page } = await launch();

async function capture(name) {
  await killToolbar(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  const state = {
    name,
    view: await view(page),
    overflow: await overflow(page),
    targets: await touchTargets(page),
    a11y: await a11y(page),
    contrast: await contrast(page),
  };
  await shot(page, `${name}-top`, { fullPage: false });
  await shot(page, `${name}-full`, { fullPage: true });
  results.push(state);
  saveJson('ux2-other-sections-results.json', results);
  console.log(
    `[${name}] view=${state.view} overflow=${state.overflow.overflow} docW=${state.overflow.scrollWidth} targets=${state.targets.badCount} contrast=${state.contrast.badCount}`,
  );
  console.log('  targets:', JSON.stringify(state.targets.bad.map((t) => `${t.w}x${t.h} ${t.tag} "${t.name}"`)));
  if (state.contrast.bad.length) console.log('  contrast:', JSON.stringify(state.contrast.bad));
}

const facts = { business: true, professional: false, house: 1, shares: true, carriedLoss: true, stops: [] };

for (const [sectionId, answers] of [
  ['house', { houseProperties: 1 }],
  ['shares', {}],
  ['losses', {}],
  ['business', { businessKind: 'presumptive', businessTurnover: 1000000, businessProfit: 600000, tenIea: 'Y' }],
  ['paid', {}],
]) {
  await page.goto('http://localhost:4321/app');
  await page.waitForTimeout(900);
  await writeSession(page, {
    ...session,
    answers: { ...session.answers, ...answers },
    facts,
    result,
    chosenRegime: 'new',
    screen: 'section',
    sectionId,
    sectionPoint: null,
  });
  await page.reload();
  await page.waitForTimeout(1000);
  if ((await view(page)) === 'resume') {
    await page.locator('.resume__continue').click();
    await page.waitForTimeout(1100);
  }
  console.log('open', sectionId, '->', await view(page), await page.locator('h1').first().innerText().catch(() => ''));
  await capture(`section-${sectionId}`);
}

saveJson('ux2-other-sections-results.json', results);
await browser.close();
