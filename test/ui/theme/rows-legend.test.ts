// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * UI-17: a rows fieldset is a grid, which drops the native legend notch, so the top
 * hairline runs through the legend text. The legend must mask that hairline with the
 * page background and be pulled up onto the border.
 *
 * Read from the stylesheet rather than a rendered node: this is a paint fix, and jsdom
 * does not compute stylesheet rules.
 */
const css = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

function ruleFor(selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  return match?.[1];
}

describe('rows fieldset legend sits on the card border', () => {
  it('masks the top hairline behind the legend text', () => {
    const rule = ruleFor('.section__rows > .section__label');
    expect(rule, '.section__rows > .section__label is missing').toBeDefined();
    expect(rule).toMatch(/background:\s*var\(--ledger-bg\)/);
    expect(rule).toMatch(/padding-inline:/);
  });

  it('keeps the legend as wide as its text, so the mask never hides the whole border', () => {
    const rule = ruleFor('.section__rows > .section__label') ?? '';
    expect(rule).toMatch(/(justify-self:\s*start|float:\s*left|width:\s*(auto|max-content|fit-content))/);
  });
});
