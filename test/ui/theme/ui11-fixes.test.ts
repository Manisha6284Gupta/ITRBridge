import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * UI-11 residuals. Read from the stylesheets like the other theme tests:
 * jsdom does not compute the cascade or media queries, so the contract has to
 * live in the source.
 */
const app = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');
const ledger = readFileSync(join(process.cwd(), 'src/ui/theme/ledger.css'), 'utf8');

/** The body of the first rule for an exact selector, indentation allowed. */
function rule(source: string, selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return source.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`))?.[1];
}

/** The body of the block that follows `opener`, matching nested braces. */
function block(source: string, opener: string): string {
  const start = source.indexOf(opener);
  if (start < 0) return '';
  const open = source.indexOf('{', start + opener.length);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  return '';
}

// The theme cascade is explicit: :root is light, and ledger.css restates the
// dark values twice after it.
const light = ledger.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? '';
const darkMedia =
  ledger.match(
    /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)\s*\{([\s\S]*?)\}/,
  )?.[1] ?? '';
const darkAttr = ledger.match(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\}/)?.[1] ?? '';
const spine = app.match(/\.spine\s*\{([\s\S]*?)\}/)?.[1] ?? '';

function declared(sheetBlock: string, name: string): string | undefined {
  return sheetBlock.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim();
}

/** The value a token takes in the requested theme, or its light fallback. */
function token(name: string, dark = false): string {
  const value =
    (dark ? (declared(darkAttr, name) ?? declared(darkMedia, name)) : undefined) ??
    declared(light, name) ??
    declared(spine, name);
  expect(value, `--${name} is declared`).toBeDefined();
  return value as string;
}

const hex = (value: string): number[] => {
  const raw = value.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16));
};

/** Resolves a hex, a var() or a two-stop color-mix(in srgb, ...) from the sheets. */
function color(value: string, dark = false): number[] {
  const mix = value.match(
    /color-mix\(in srgb,\s*var\(--([\w-]+)\)\s*([\d.]+)%,\s*var\(--([\w-]+)\)\)/,
  );
  if (mix) {
    const a = color(`var(--${mix[1]})`, dark);
    const b = color(`var(--${mix[3]})`, dark);
    const part = Number(mix[2]) / 100;
    return a.map((channel, i) => Math.round(channel * part + b[i] * (1 - part)));
  }
  const ref = value.match(/var\(--([\w-]+)\)/);
  if (ref) return color(token(ref[1], dark), dark);
  if (value.trim().startsWith('#')) return hex(value.trim());
  throw new Error(`cannot resolve colour: ${value}`);
}

const luminance = (rgb: number[]): number => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: number[], b: number[]): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

describe('the Continue label in dark', () => {
  // .section__next keeps the green accent fill, but in dark --ledger-card is
  // near-black ink, so the label needs the light "ink on seal" token.
  const accent = color('var(--app-accent)');
  const base = rule(app, '.section__next') ?? '';
  const darkBlock = block(app, '@media (prefers-color-scheme: dark)');
  const cases: Array<[string, string | undefined]> = [
    ['the explicit dark toggle', rule(app, ":where(:root[data-theme='dark']) .section__next")],
    [
      'a system dark preference',
      rule(darkBlock, ":where(:root:not([data-theme='light'])) .section__next"),
    ],
  ];

  for (const [label, override] of cases) {
    it(`stays at AA on the accent with ${label}`, () => {
      const text =
        override?.match(/color:\s*([^;]+);/)?.[1] ?? base.match(/color:\s*([^;]+);/)?.[1];
      expect(text, 'a colour declaration for .section__next').toBeDefined();
      const ratio = contrast(color(text as string, true), accent);
      expect(ratio, `${text} on the accent is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('leaves the light label exactly as it was', () => {
    expect(base).toMatch(/color:\s*var\(--ledger-card\);/);
    expect(contrast(color('var(--ledger-card)'), accent)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the section-menu Continue label', () => {
  // .section-menu__next fills with --ledger-seal and takes --ledger-bg as its
  // text colour. That token is cream in light but near-black in dark, so the
  // dark label needs the same light ink as the other primary buttons.
  const base = rule(app, '.section-menu__next') ?? '';
  const background = base.match(/background:\s*([^;]+);/)?.[1];
  const baseText = base.match(/color:\s*([^;]+);/)?.[1];
  const darkBlocks = [...app.matchAll(/@media \(prefers-color-scheme: dark\) \{/g)].map(
    (match) => block(app.slice(match.index ?? 0), '@media'),
  );
  const systemOverride = darkBlocks
    .map((body) => rule(body, ":where(:root:not([data-theme='light'])) .section-menu__next"))
    .find((body) => body !== undefined);
  const cases: Array<[string, string | undefined, boolean]> = [
    ['the light theme', undefined, false],
    ['the explicit dark toggle', rule(app, ":where(:root[data-theme='dark']) .section-menu__next"), true],
    ['a system dark preference', systemOverride, true],
  ];

  for (const [label, override, dark] of cases) {
    it(`stays at AA on the seal with ${label}`, () => {
      const text = override?.match(/color:\s*([^;]+);/)?.[1] ?? baseText;
      expect(text, 'a colour declaration for .section-menu__next').toBeDefined();
      expect(background, 'a background declaration for .section-menu__next').toBeDefined();
      const ratio = contrast(color(text as string, dark), color(background as string, dark));
      expect(ratio, `${text} on ${background} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('reduced motion stops the transform transitions', () => {
  const cases: Array<[string, string, string]> = [
    ['app.css', '.facts__choice', app],
    ['ledger.css', '.theme-toggle__thumb', ledger],
  ];

  for (const [sheet, selector, source] of cases) {
    it(`${selector} is still in both reduced-motion rules`, () => {
      // The base rule animates a transform; the two reduced rules must drop it
      // from the transition, while colour transitions may stay.
      const base = rule(source, selector)?.match(/transition:\s*([^;]+);/)?.[1] ?? '';
      expect(base, `${selector} animates a transform at rest`).toContain('transform');

      const blocks = [...source.matchAll(/@media \(prefers-reduced-motion: reduce\) \{/g)]
        .map((match) => block(source.slice(match.index ?? 0), '@media'))
        .filter((body) => rule(body, selector));
      expect(blocks.length, `${sheet} has a reduced-motion media block for ${selector}`).toBe(1);

      const manual = rule(source, `html[data-motion='reduced'] ${selector}`);
      expect(manual, `${sheet} has the manual reduced rule for ${selector}`).toBeDefined();

      for (const body of [blocks[0] ?? '', manual as string]) {
        const transition = body.match(/transition:\s*([^;]+);/)?.[1] ?? '';
        expect(transition, `${selector} in ${sheet} keeps a transition declaration`).not.toBe('');
        expect(transition, `${selector} in ${sheet} still animates a transform`).not.toContain(
          'transform',
        );
      }
    });
  }
});
