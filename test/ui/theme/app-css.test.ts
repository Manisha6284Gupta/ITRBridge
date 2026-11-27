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
      'src/ui/components/AppHeader/index.tsx',
      'src/ui/components/ContextRail/index.tsx',
      'src/ui/components/JourneyLine/index.tsx',
      'src/ui/components/LedgerPanel/index.tsx',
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
    const dirs = ['documents', 'dropHero', 'docGuides', 'extraction', 'manualReview'].map((name) =>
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

describe('the Ledger surface tokens and app primitives', () => {
  const tokens = (block: string): Record<string, string> =>
    Object.fromEntries(
      [...block.matchAll(/(--ledger-[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
        match[1],
        match[2].trim(),
      ]),
    );

  const sheet = () => readFileSync(file('src/ui/theme/ledger.css'), 'utf8');
  const root = () => tokens(sheet().match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? '');
  const mediaDark = () =>
    tokens(
      sheet().match(
        /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)\s*\{([\s\S]*?)\}/,
      )?.[1] ?? '',
    );
  const attrDark = () =>
    tokens(sheet().match(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\}/)?.[1] ?? '');

  it('uses the editorial radius scale and keeps the paper surface', () => {
    expect(root()['--ledger-radius']).toBe('14px');
    expect(root()['--ledger-radius-xs']).toBe('6px');
    expect(root()['--ledger-radius-sm']).toBe('10px');
    expect(root()['--ledger-radius-lg']).toBe('20px');
    expect(root()['--ledger-card']).toBe('#fffefa');
    expect(root()['--ledger-ink']).toBe('#16140f');
    expect(mediaDark()['--ledger-card']).toBe('#1a1712');
    expect(attrDark()['--ledger-card']).toBe('#1a1712');
    expect(mediaDark()['--ledger-ink']).toBe('#f7f5f0');
    expect(attrDark()['--ledger-ink']).toBe('#f7f5f0');
  });

  it('declares the same semantic tokens in both dark selectors', () => {
    const semantic = [
      '--ledger-radius-xs',
      '--ledger-radius-sm',
      '--ledger-radius-lg',
      '--ledger-surface-muted',
      '--ledger-surface-hover',
      '--ledger-seal-tint',
      '--ledger-seal-text',
      '--ledger-brass-tint',
      '--ledger-shadow-paper',
      '--ledger-shadow-xs',
      '--ledger-shadow-sm',
      '--ledger-shadow-md',
      '--ledger-tone-ok',
      '--ledger-tone-ok-bg',
      '--ledger-tone-warn',
      '--ledger-tone-warn-bg',
      '--ledger-tone-error',
      '--ledger-tone-error-bg',
      '--ledger-glass-bg',
    ];
    const media = mediaDark();
    const attr = attrDark();
    for (const key of semantic) {
      expect(media[key], `${key} in the media dark selector`).toBeDefined();
      expect(attr[key], `${key} in the attribute dark selector`).toBeDefined();
    }
    expect(attr['--ledger-shadow-paper']).toBe(media['--ledger-shadow-paper']);
  });

  it('widens the shell on a desktop without shrinking the working section', () => {
    expect(sheet()).toMatch(
      /@media \(min-width: 80rem\)\s*\{\s*:root\s*\{[^}]*--ledger-max:\s*84rem;/,
    );
  });

  it('keeps the ledger summary fixed and scrolls only the step list on short screens', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const panel = css.match(/\.ledger-panel\s*\{([^}]*)\}/)?.[1] ?? '';
    const scroll = css.match(/\.ledger-panel__scroll\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(panel).toContain('max-height: calc(100svh - 8.5rem)');
    expect(panel).toContain('grid-template-rows: auto minmax(0, 1fr) auto');
    expect(panel).toContain('overflow: hidden');
    expect(scroll).toContain('overflow-y: auto');
  });

  it('makes the open subsection prominent and locked subsections quiet', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const open = css.match(/\.ledger-panel__section\[data-state='open'\]\s*\{([^}]*)\}/)?.[1] ?? '';
    const locked = css.match(/\.ledger-panel__section\[data-state='locked'\]\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(open).toContain('color: var(--ledger-seal)');
    expect(open).toContain('font-weight: 600');
    expect(css).toContain(".ledger-panel__section[data-state='open']::before");
    expect(locked).toContain('opacity: 0.65');
  });

  it('uses consistent sidebar text sizes and clearer chapter spacing', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const chapter = css.match(/\.ledger-panel__chapter\s*\{([^}]*)\}/)?.[1] ?? '';
    const step = css.match(/\.ledger-panel__step\s*\{([^}]*)\}/)?.[1] ?? '';
    const row = css.match(/\.ledger-panel__button,\s*\.ledger-panel__label\s*\{([^}]*)\}/)?.[1] ?? '';
    const section = css.match(/\.ledger-panel__section\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(chapter).toContain('font-size: 0.75rem');
    expect(chapter).toContain('font-weight: 600');
    expect(chapter).toContain('letter-spacing: 0.06em');
    expect(chapter).toContain('margin-top: 16px');
    expect(chapter).toContain('padding-top: 12px');
    expect(step).toContain('font-size: 0.75rem');
    expect(row).toContain('font-size: var(--ledger-text-sm)');
    expect(section).toContain('font-size: var(--ledger-text-sm)');
  });

  it('keeps subsection markers fixed and aligned with the first text line', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const section = css.match(/\.ledger-panel__section\s*\{([^}]*)\}/)?.[1] ?? '';
    const marker = css.match(
      /\.ledger-panel__section-tick,\s*\.ledger-panel__section-open,\s*\.ledger-panel__section-lock\s*\{([^}]*)\}/,
    )?.[1] ?? '';

    expect(section).toContain('align-items: flex-start');
    expect(marker).toContain('flex: none');
    expect(marker).toContain('width: 12px');
    expect(marker).toContain('height: 14px');
    expect(css).toContain(".ledger-panel__section-open::before");
  });

  it('ships state-driven app primitives with no dynamic class computation', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    for (const name of [
      'ib-header',
      'ib-shell',
      'ib-rail',
      'ib-context-rail',
      'ib-card',
      'ib-card-muted',
      'ib-pill',
      'ib-money-field',
      'ib-pill-select',
      'ib-collapsible',
      'ib-dropzone',
      'ib-tabs',
      'ib-kpi-grid',
    ]) {
      expect(css, `.${name}`).toContain(`.${name}`);
    }
    for (const selector of ['[data-state=', '[data-tone=', '[data-selected=']) {
      expect(css, selector).toContain(selector);
    }
  });
});
