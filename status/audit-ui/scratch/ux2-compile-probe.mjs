import { launch, walkToPaid, readSession, saveJson, compileSession, readJson, view } from './ux2-lib.mjs';

const { browser, page, consoleErrors } = await launch();
await walkToPaid(page);
console.log('view at paid:', await view(page));
const session = await readSession(page);
saveJson('ux2-session.json', session);
console.log('answers keys:', Object.keys(session.answers));
console.log('screen:', session.screen, 'section:', session.sectionId);
compileSession();
const { result } = readJson('ux2-result.json');
console.log('compiled form:', result.forms?.new?.form, 'recommended:', result.recommended?.regime);
console.log('L1', result.forms?.new?.checks?.l1?.pass, 'L2', result.forms?.new?.checks?.l2?.pass, 'L3', result.forms?.new?.checks?.l3?.pass);
console.log('console errors:', consoleErrors);
await browser.close();
