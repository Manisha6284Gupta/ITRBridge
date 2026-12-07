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

    expect(open).toContain('color: var(--ledger-seal-text)');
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

  it('keeps the About you overview compact and Questions in a reading column', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const grid = css.match(/\.about-overview__grid\s*\{([^}]*)\}/)?.[1] ?? '';
    const questions = css.match(/\.about-questions\s*\{([^}]*)\}/)?.[1] ?? '';
    const facts = css.match(/\.about-questions \.facts\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(grid).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(questions).toContain('width: min(100%, 44rem)');
    expect(facts).toContain('width: 100%');
    expect(facts).toContain('padding-inline: 0');
  });

  it('places the answered count beside a smaller Questions heading', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const head = css.match(/\.about-questions \.about-group__head\s*\{([^}]*)\}/)?.[1] ?? '';
    const title = css.match(/\.about-questions \.about-group__title\s*\{([^}]*)\}/)?.[1] ?? '';
    const status = css.match(/\.about-questions \.about-group__status\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(head).toContain('grid-template-columns: minmax(0, 1fr) auto');
    expect(title).toContain('font-size: clamp(1.6rem, 2.4vw, 2.1rem)');
    expect(status).toContain('justify-self: end');
  });

  it('places the required-card count beside a smaller Personal details heading', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const heading = css.match(/\.about-details \.section__heading\s*\{([^}]*)\}/)?.[1] ?? '';
    const title = css.match(/\.about-details \.section__title\s*\{([^}]*)\}/)?.[1] ?? '';
    const status = css.match(/\.about-details__status\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(heading).toContain('grid-template-columns: minmax(0, 1fr) auto');
    expect(heading).toContain('flex: 1');
    expect(title).toContain('font-size: clamp(1.6rem, 2.4vw, 2.1rem)');
    expect(status).toContain('grid-column: 2');
    expect(status).toContain('justify-self: end');
  });

  it('keeps About you touch targets usable without resizing the top bar', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const choice = css.match(/\.about-questions \.facts__choice\s*\{([^}]*)\}/)?.[1] ?? '';
    const head = css.match(/\.about-details \.details-card__head\s*\{([^}]*)\}/)?.[1] ?? '';
    const actions = css.match(/\.about-group__actions,\s*\.about-details \.section__actions\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(choice).toContain('min-height: 44px');
    expect(head).toContain('width: 100%');
    expect(head).toContain('min-height: 44px');
    expect(actions).toContain('position: sticky');
    expect(css).not.toContain(".spine[data-about='yes'] .app-header");
    expect(css).toContain(".app-header__crumbs .app-header__crumb:not([aria-current='page'])");
  });

  it('centres checkbox ticks and gives save feedback a restrained animation', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const box = css.match(/\.facts__checklist-box\s*\{([^}]*)\}/)?.[1] ?? '';
    const tick = css.match(/\.facts__checklist-box::after\s*\{([^}]*)\}/)?.[1] ?? '';
    const saving = css.match(/\.app-header__save\[data-save='saving'\] \.icon\s*\{([^}]*)\}/)?.[1] ?? '';
    const saved = css.match(/\.app-header__save\[data-save='saved'\] \.icon\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(box).toContain('display: grid');
    expect(box).toContain('place-items: center');
    expect(tick).toContain('position: static');
    expect(saving).toContain('animation:');
    expect(saved).toContain('animation:');
    expect(css).toContain(".app-header__save[data-save='saving'] .icon");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain('.facts__stops-summary:hover .facts__stops-preview');
    expect(css).toContain(".facts__stops:not([open]) > .facts__stops-body");
  });

  it('draws attention to the block being filled without ignoring reduced motion', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    expect(css).toContain(".facts__card[data-active='yes'] .facts__card-icon");
    expect(css).toContain(".details-card[data-open='yes'] .details-card__icon");
    expect(css).toContain('@keyframes about-work-pulse');
    const completeOpen = ".about-details .details-card[data-state='complete'][data-open='yes'] .details-card__icon";
    expect(css.split(completeOpen).length - 1).toBe(2);
  });

  it('fills the current top breadcrumb so the location is obvious', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const current = css.match(/\.app-header__crumb\[aria-current='page'\]\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(current).toContain('background: var(--ledger-seal)');
    expect(current).toContain('color: var(--ledger-seal-ink)');
    expect(current).toContain('font-weight: 600');
  });

  it('shows the save words on a wide bar and keeps them screen-reader-only on a phone bar', () => {
    // jsdom has no layout and does not apply media queries, so the honest check is the
    // stylesheet contract: by default the save words are visible, and inside the phone
    // media block they keep the exact screen-reader-only pattern (mark-only on a narrow bar).
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const phone = [...css.matchAll(/@media \(max-width: 48rem\) \{([\s\S]*?)\n\}/g)]
      .map((match) => match[1])
      .find((block) => block.includes('.app-header__save-text')) ?? '';
    const phoneText = phone.match(/\.app-header__save-text\s*\{([^}]*)\}/)?.[1] ?? '';

    for (const decl of [
      'position: absolute;',
      'width: 1px;',
      'height: 1px;',
      'padding: 0;',
      'border: 0;',
      'margin: -1px;',
      'overflow: hidden;',
      'clip: rect(0 0 0 0);',
      'white-space: nowrap;',
    ]) {
      expect(phoneText, decl).toContain(decl);
    }

    const outsidePhone = css.replace(/@media \(max-width: 48rem\) \{[\s\S]*?\n\}/g, '');
    const outside = outsidePhone.match(/\.app-header__save-text\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(outside).not.toContain('clip:');
    expect(outside).not.toContain('width: 1px');
  });

  it('wraps donation choices and stacks review figures on phones', () => {
    const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
    const phone = [...css.matchAll(/@media \(max-width: 48rem\) \{([\s\S]*?)\n\}/g)]
      .map((match) => match[1])
      .find((block) => block.includes('.review__row')) ?? '';

    expect(phone).toMatch(/\.pill-select\s*\{[^}]*flex-wrap:\s*wrap;[^}]*max-width:\s*100%;/);
    expect(phone).toMatch(/\.review__hero\s*\{[^}]*grid-template-columns:\s*1fr;/);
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
