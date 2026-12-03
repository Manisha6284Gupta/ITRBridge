const ROOT = require('path').resolve(__dirname, '../../..');
const d1 = require(ROOT + '/data/cbdt/ITR-1_2026_Main_V1.1.json').definitions;
const rows = require(ROOT + '/data/ui/states.en.json');
const codes = rows.map((r) => r.code).sort();
const schema = [...d1.StateCode.enum].sort();
const missing = schema.filter((c) => !codes.includes(c));
const extra = codes.filter((c) => !schema.includes(c));
console.log('UI states:', rows.length, 'schema enum:', schema.length);
console.log('schema codes missing from the UI:', JSON.stringify(missing));
console.log('UI codes not in the schema:', JSON.stringify(extra));
console.log('duplicate UI codes:', JSON.stringify(codes.filter((c, i) => codes.indexOf(c) !== i)));
const foreign = rows.find((r) => r.code === '99');
console.log('code 99 in the UI is named:', JSON.stringify(foreign));

const facts = require(ROOT + '/data/ui/facts.en.json');
console.log('\nhouseChoices:', JSON.stringify(facts.houseChoices));
console.log('stops:', JSON.stringify(facts.stops.map((s) => s.id)));
console.log('stopChoices:', JSON.stringify(facts.stopChoices));
