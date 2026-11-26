// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Task 3 asks for circular step-state markers in the left rail and the section map. The state
 * markers already existed as text glyphs (a tick, a dot, a lock); this pins that each one is drawn
 * as a circle, so the rail reads as a step trail rather than a list.
 *
 * Read from the stylesheet rather than a rendered node: a circle is a border-radius, and jsdom does
 * not compute stylesheet rules.
 */
const css = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

function ruleFor(selector: string): string | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  return match?.[1];
}

describe('step markers are circular', () => {
  it('draws the rail status as a round badge', () => {
    const rule = ruleFor('.ledger-panel__status');
    expect(rule, '.ledger-panel__status is missing').toBeDefined();
    expect(rule).toMatch(/border-radius:\s*(50%|999px)/);
    expect(rule).toMatch(/width:/);
    expect(rule).toMatch(/height:/);
  });

  it('draws the done tick inside a circle, not as loose text', () => {
    const rule = ruleFor('.ledger-panel__tick');
    expect(rule, '.ledger-panel__tick is missing').toBeDefined();
    expect(rule).toMatch(/border-radius:\s*(50%|999px)/);
  });

  it('draws the locked mark inside the same circle', () => {
    const rule = ruleFor('.ledger-panel__lock');
    expect(rule).toBeDefined();
    expect(rule).toMatch(/border-radius:\s*(50%|999px)/);
  });

  it('draws the section chip as a round pill, so the two maps read alike', () => {
    const rule = ruleFor('.section-map__chip');
    expect(rule).toBeDefined();
    expect(rule).toMatch(/border-radius:\s*(50%|999px)/);
  });

  it('gives every point state a visible ring, so a state is never colour alone', () => {
    for (const state of ['done', 'active', 'locked', 'todo']) {
      const rule = ruleFor(`.ledger-panel__point[data-state='${state}'] .ledger-panel__status`);
      expect(rule, `no status ring for ${state}`).toBeDefined();
      expect(rule, `${state} has no border`).toMatch(/border:\s*1px solid/);
    }
  });
});
