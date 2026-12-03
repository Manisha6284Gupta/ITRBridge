import { readFileSync } from 'node:fs';
const doc = JSON.parse(readFileSync('data/cbdt/ITR-2_2026_Main_V1.2.json', 'utf8'));
const def = doc.definitions.Schedule112A115ADType;
console.log('Schedule112A115ADType keys:', Object.keys(def));
console.log('has if/then/else/dependentSchemas/dependencies:',
  ['if', 'then', 'else', 'dependentSchemas', 'dependencies'].some((k) => k in def));
console.log('date-like properties:', Object.keys(def.properties).filter((k) => /date/i.test(k)).join(',') || 'none');
console.log('ShareOnOrBefore:', JSON.stringify(def.properties.ShareOnOrBefore));
