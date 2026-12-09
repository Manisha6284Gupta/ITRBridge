import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * UI-10: the non-text state marks and the review tabs on a phone.
 *
 * Read from the stylesheet rather than a rendered node: these are paint and
 * layout contracts, and jsdom does not compute stylesheet rules.
 */
const css = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

/** Every rule body for a selector, so a later duplicate cannot hide a regression. */
function rulesFor(selector: string): string[] {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'gm');
  return [...css.matchAll(pattern)].map((match) => match[1]);
}

describe('non-text state marks use the readable seal tint', () => {
  // The raw seal is a fill colour: in dark it sits at about 2:1 on the ink paper,
  // under the 3:1 a state mark needs. --ledger-seal-text is the tinted token that
  // M6 already measured at 5.2:1 or better in dark.
  for (const [selector, property] of [
    ['.date-field__pick:focus-visible', 'outline'],
    [".regime__card[data-selected='true']", 'outline'],
    [".journey-rail__point[aria-current='step'] .journey-rail__tab", 'box-shadow'],
  ] as const) {
    it(`${selector} paints ${property} with --ledger-seal-text`, () => {
      const rules = rulesFor(selector);
      expect(rules.length, `${selector} is missing`).toBeGreaterThan(0);
      for (const rule of rules) {
        expect(rule).toMatch(new RegExp(`${property}:[^;]*var\\(--ledger-seal-text\\)`));
        expect(rule).not.toMatch(/var\(--ledger-seal\)/);
      }
    });
  }
});

describe('the review tabs stay in view on a phone', () => {
  it('pins the tab strip inside the phone block', () => {
    // At 390 the wrapped tab strip would otherwise sit behind the sticky Continue
    // bar. Pinning it to the top keeps every row visible and clickable while the
    // review scrolls; the browser pass confirms the measured overlap.
    const blocks = [...css.matchAll(/@media \(max-width: 48rem\) \{([\s\S]*?)\n\}/g)]
      .map((match) => match[1])
      .filter((block) => /\.review__tabs\s*\{/.test(block));

    expect(blocks, 'exactly one phone block pins the review tabs').toHaveLength(1);
    const tabs = /\.review__tabs\s*\{([^}]*)\}/.exec(blocks[0])?.[1] ?? '';
    expect(tabs).toContain('position: sticky');
    expect(tabs).toContain('top: 0');
    expect(tabs).toContain('background: var(--ledger-bg)');
    expect(tabs).toContain('z-index: 5');
  });
});
