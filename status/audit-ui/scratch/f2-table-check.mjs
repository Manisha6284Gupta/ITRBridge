import { readFileSync } from 'node:fs';
const lines = readFileSync('status/audit-ui/FORMAT-2.md', 'utf8').split(/\r?\n/);
let header = null;
for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i];
  if (!line.trim().startsWith('|')) {
    header = null;
    continue;
  }
  const count = (line.match(/\|/g) ?? []).length;
  if (header === null) {
    header = count;
    console.log(`table start line ${i + 1}: ${count} pipes`);
    continue;
  }
  if (count !== header) {
    console.log(`MISMATCH line ${i + 1}: ${count} pipes (header ${header}): ${line.slice(0, 100)}`);
  }
}
