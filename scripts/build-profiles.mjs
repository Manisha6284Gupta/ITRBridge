#!/usr/bin/env node
// Compiles data/profiles/*.yaml into src/modules/parsers/profiles.gen.json.
// The YAML files are the single source; re-run this script after any YAML edit
// and commit both (the generated file is what the loader validates at runtime).
// Vouchers are dropped: ITRBridge books no ledgers.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'js-yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data/profiles');
const files = readdirSync(dir).filter((file) => file.endsWith('.yaml')).sort();
const profiles = files.map((file) => {
  const profile = load(readFileSync(join(dir, file), 'utf8'));
  delete profile.vouchers;
  return profile;
});
const out = join(root, 'src/modules/parsers/profiles.gen.json');
writeFileSync(out, `${JSON.stringify(profiles, null, 2)}\n`);
console.log(`profiles:build wrote ${profiles.length} profiles -> ${out}`);
