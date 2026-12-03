// Read-only probe helper for the Format-2 audit. Prints schema definitions by name.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const names = process.argv.slice(3);
const doc = JSON.parse(readFileSync(file, 'utf8'));
const defs = doc.definitions;

function find(name) {
  return defs[name];
}

for (const name of names) {
  if (name.includes('*')) {
    const rx = new RegExp(`^${name.split('*').join('.*')}$`);
    for (const key of Object.keys(defs).filter((k) => rx.test(k))) {
      console.log(`## ${key}`);
      console.log(JSON.stringify(find(key), null, 1));
    }
    continue;
  }
  if (find(name) === undefined) {
    console.log(`## ${name} -- NOT FOUND`);
    continue;
  }
  console.log(`## ${name}`);
  console.log(JSON.stringify(find(name), null, 1));
}
