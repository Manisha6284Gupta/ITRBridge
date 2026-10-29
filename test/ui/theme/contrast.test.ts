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

  it('keeps the primary call to action readable in both themes', () => {
    const landing = css('landing.css');
    const door = landing.match(/\.landing__door\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(door).toContain('--ledger-seal-ink');
  });
});
