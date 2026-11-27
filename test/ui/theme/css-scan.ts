import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const THEME = join(ROOT, 'src/ui/theme');

/** Literal class tokens in a `className` attribute, including a template literal's static parts. */
export function classesIn(text: string): string[] {
  const out: string[] = [];
  const attr = /className=(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\})/g;
  let match: RegExpExecArray | null;
  while ((match = attr.exec(text)) !== null) {
    const raw = (match[1] ?? match[2] ?? match[3]).replace(/\$\{[^}]*\}/g, ' ');
    for (const name of raw.split(/\s+/)) out.push(name);
  }
  return [...new Set(out.filter(Boolean))];
}

/** `.class` names in selector positions; comments, strings and url() are stripped first. */
export function selectorsIn(css: string): Set<string> {
  const clean = css
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/"(?:[^"\\]|\\.)*"/g, ' ')
    .replace(/'(?:[^'\\]|\\.)*'/g, ' ')
    .replace(/url\([^)]*\)/g, ' ');
  const out = new Set<string>();
  for (const match of clean.matchAll(/\.([_a-zA-Z][\w-]*)/g)) out.add(match[1]);
  return out;
}

export function walk(dir: string, extension = '.tsx'): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, extension));
    else if (full.endsWith(extension)) out.push(full);
  }
  return out;
}

export function usedClasses(files: string[]): string[] {
  const out: string[] = [];
  for (const path of files) out.push(...classesIn(readFileSync(path, 'utf8')));
  return [...new Set(out)];
}

export function styledClasses(): Set<string> {
  const out = new Set<string>();
  for (const name of ['ledger.css', 'app.css', 'landing.css', 'landing-cinematic.css', 'classic.css']) {
    const path = join(THEME, name);
    if (!existsSync(path)) continue;
    for (const selector of selectorsIn(readFileSync(path, 'utf8'))) out.add(selector);
  }
  return out;
}

export function missingClasses(files: string[]): string[] {
  const styled = styledClasses();
  return usedClasses(files)
    .filter((name) => !styled.has(name))
    .sort();
}
