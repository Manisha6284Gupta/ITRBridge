import {
  launch,
  walkToPaid,
  readSession,
  writeSession,
  saveJson,
  compileSession,
  readJson,
  view,
  shot,
} from './ux2-lib.mjs';

const { browser, page, consoleErrors } = await launch();
await walkToPaid(page);
const session = await readSession(page);
saveJson('ux2-session.json', session);
compileSession();
const { result } = readJson('ux2-result.json');
await writeSession(page, {
  ...session,
  result,
  screen: 'review',
  chosenRegime: null,
  warnings: result.warnings,
});
await page.reload();
await page.waitForTimeout(1500);
console.log('after reload view:', await view(page));
const cont = page.locator('.resume__continue');
console.log('resume buttons:', await cont.count());
if ((await cont.count()) > 0) await cont.click();
await page.waitForTimeout(1800);
console.log('after continue view:', await view(page));
console.log('h1:', await page.locator('h1').allInnerTexts());
await shot(page, 'probe-review');
console.log('body:', (await page.locator('body').innerText()).slice(0, 700));
console.log('console errors:', consoleErrors);
await browser.close();
