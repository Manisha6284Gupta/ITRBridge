import { readFileSync, existsSync } from 'node:fs';
const text = readFileSync('status/audit-ui/FORMAT-2.md', 'utf8');
const paths = [...text.matchAll(/test\/[A-Za-z0-9_./-]+/g)].map((m) => m[0].replace(/[.,;:]+$/, ''));
const unique = [...new Set(paths)].sort();
for (const p of unique) {
  console.log(existsSync(p) ? 'OK ' : 'MISSING ', p);
}
