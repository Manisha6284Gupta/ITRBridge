import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classesIn, missingClasses, selectorsIn, walk } from './css-scan';

const ROOT = process.cwd();
const file = (path: string) => join(ROOT, path);

describe('class-coverage scanner', () => {
  it('reads every class in a className literal', () => {
    expect(classesIn('<div className="a b" /><p className="c" />')).toEqual(['a', 'b', 'c']);
  });

  it('reads the static part of a template literal and ignores expressions', () => {
    expect(classesIn('<div className={`a ${x} b`} />')).toEqual(['a', 'b']);
  });

  it('reads selectors, including state variants, but not font URLs', () => {
    const css =
      "@font-face { src: url('/fonts/x.woff2') } .a { color: red } .b[data-x='1'] { color: blue }";
    expect([...selectorsIn(css)]).toEqual(['a', 'b']);
  });
});

describe('the app stylesheet covers what the app renders', () => {
  it('is imported by the app page, not the shared layout', () => {
    const app = readFileSync(file('src/pages/app.astro'), 'utf8');
    const layout = readFileSync(file('src/pages/_layout.astro'), 'utf8');
    expect(app).toContain("import '../ui/theme/app.css';");
    expect(layout).not.toContain('app.css');
  });

  it('styles the shell and the chrome', () => {
    const files = [
      'src/ui/scenes/_runner.tsx',
      'src/ui/components/JourneyLine/index.tsx',
      'src/ui/components/LedgerPanel/index.tsx',
      'src/ui/components/DynamicIsland/index.tsx',
      'src/ui/components/ThemeToggle/index.tsx',
    ].map(file);
    expect(missingClasses(files)).toEqual([]);
  });

  it('does not let a dynamic class name bypass the gate', () => {
    const roots = ['src/ui/scenes', 'src/ui/components'].map(file);
    const offenders = roots
      .flatMap((dir) => walk(dir))
      .filter(
        (path) =>
          !path.replace(/\\/g, '/').endsWith('MoneyFig/index.tsx') &&
          /className=\{(?!`)/.test(readFileSync(path, 'utf8')),
      );

    expect(offenders).toEqual([]);
  });

  it('styles the drop, guide, receipt and refusal scenes', () => {
    const dirs = ['dropHero', 'docGuides', 'extraction', 'manualReview'].map((name) =>
      join(ROOT, 'src/ui/scenes', name),
    );
    expect(missingClasses(dirs.flatMap((dir) => walk(dir)))).toEqual([]);
  });

  it('styles the questions, regime, download and review screens', () => {
    const scenes = ['questions', 'regimeCompare', 'downloadGuide', 'review'].map((name) =>
      join(ROOT, 'src/ui/scenes', name),
    );
    const components = ['LedgerRow', 'SealButton'].map((name) =>
      join(ROOT, 'src/ui/components', name),
    );
    expect(missingClasses([...scenes, ...components].flatMap((dir) => walk(dir)))).toEqual([]);
  });

  it('styles the why receipt and drawer', () => {
    const dirs = ['WhyReceipt', 'WhyDrawer'].map((name) => join(ROOT, 'src/ui/components', name));
    expect(missingClasses(dirs.flatMap((dir) => walk(dir)))).toEqual([]);
  });

  it('leaves no rendered class unstyled anywhere in the app', () => {
    const files = ['src/ui/scenes', 'src/ui/components'].flatMap((dir) =>
      walk(join(ROOT, dir)),
    );
    expect(missingClasses(files)).toEqual([]);
  });

  it('app.css uses tokens, never a literal hex colour', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
