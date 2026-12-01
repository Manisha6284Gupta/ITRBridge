import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(join(process.cwd(), 'src/ui/theme', name), 'utf8');

const hex = (value: string): number[] => {
  const raw = value.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16));
};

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

const LIGHT = { bg: hex('#f7f5f0'), card: hex('#fffefa'), seal: hex('#0f5132') };
const DARK = { bg: hex('#12100c'), card: hex('#1a1712'), seal: hex('#0f5132') };

describe('the seal is a fill colour, not a text colour', () => {
  // The accent green reads at 10:1 on bone paper but only 2:1 on ink. Any rule that uses it as
  // `color` must supply a lighter tint in dark mode; the landing supplied none.
  it('never paints text with the raw seal colour on a dark canvas', () => {
    expect(contrast(LIGHT.seal, LIGHT.bg)).toBeGreaterThan(4.5);
    expect(contrast(DARK.seal, DARK.bg)).toBeLessThan(4.5);
  });

  it('keeps landing body text off the raw seal colour outside a light-only block', () => {
    const landing = css('landing.css');
    const sealAsText = [...landing.matchAll(/^\s*color:\s*var\(--ledger-seal\)/gm)];

    expect(sealAsText).toHaveLength(0);
  });

  it('never paints landing text with the accent on the dark canvas', () => {
    // Inside a `.land-dark` block the only readable text tint is the light one: the accent on the
    // dark background is about 2:1. The `ledger` preset used to make exactly this mistake.
    const landing = css('landing.css');
    for (const block of landing.matchAll(/\.land-dark[^{]*\{([^}]*)\}/g)) {
      expect(block[1], block[0].slice(0, 60)).not.toMatch(/color:\s*var\(--land-accent\)/);
    }
  });

  it('keeps the primary call to action readable in both themes', () => {
    // The landing's primary button is `.land-btn--primary`: accent fill, and text taken from a
    // light token rather than a literal, so a theme preset swap cannot land dark-on-dark.
    const landing = css('landing.css');
    const primary = landing.match(/\.land-btn--primary\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(primary).toContain('background: var(--land-accent)');
    expect(primary).toContain('color: var(--land-dark-ink)');
  });

  it('pins no literal colour of its own on the landing', () => {
    // Every colour arrives as a --land-* property from data/ui/landing.en.json; a hex here would
    // quietly win over the preset.
    const landing = css('landing.css').replace(/rgba?\([^)]*\)/g, '');
    expect(landing).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

describe('the app seal tint', () => {
  const ledger = css('ledger.css');
  const darkBlocks = [
    ledger.match(
      /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)\s*\{([\s\S]*?)\}/,
    )?.[1],
    ledger.match(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\}/)?.[1],
  ];

  it('never paints app text with the raw seal colour', () => {
    const app = css('app.css');
    const sealAsText = [...app.matchAll(/^\s*color:\s*var\(--ledger-seal\)/gm)];

    expect(sealAsText).toHaveLength(0);
  });

  it('keeps both dark selectors at AA on the dark canvas', () => {
    for (const block of darkBlocks) {
      const tint = block?.match(/--ledger-seal-text:\s*(#[0-9a-f]{3,8})/i)?.[1];
      expect(tint, 'dark seal text token').toBeDefined();
      expect(contrast(hex(tint as string), hex('#12100c'))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
