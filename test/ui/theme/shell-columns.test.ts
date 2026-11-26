// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The three-column shell must depend on the rail actually being rendered. An earlier version always
 * reserved the third column, so the work column lost 256px to an empty slot and the `.section >
 * 700px` check in journey.spec.ts failed before a return existed.
 */
const css = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

function rule(selector: string): string | undefined {
  // Escaped literally, so a selector containing :has(...) still matches.
  const at = css.indexOf(`${selector} {`);
  if (at < 0) return undefined;
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

describe('the context rail does not reserve a column it does not fill', () => {
  it('reaches three columns only when the rail is in the scene', () => {
    const threeCol = rule('.spine__scene:has(.context-rail)');
    expect(threeCol, 'no three-column rule keyed on the rail').toBeDefined();
    expect(threeCol).toMatch(/grid-template-columns:\s*17rem minmax\(0, 1fr\) \d+rem/);
  });

  it('leaves the plain scene at two columns', () => {
    const base = rule('.spine__scene');
    expect(base).toBeDefined();
    // The base rule must not carry a third track.
    expect(base).toMatch(/grid-template-columns:\s*17rem minmax\(0, 1fr\);/);
    expect(base).not.toMatch(/grid-template-columns:[^;]*\d+rem\s*;/);
  });

  it('keeps the rail narrow enough to leave the work column its width', () => {
    // 1440px - 272px rail - 224px context rail - gaps still leaves the stage wide.
    const threeCol = rule('.spine__scene:has(.context-rail)') ?? '';
    const railWidth = /minmax\(0, 1fr\)\s+([\d.]+)rem/.exec(threeCol)?.[1];
    expect(railWidth, threeCol).toBeDefined();
    expect(Number(railWidth)).toBeLessThanOrEqual(14);
  });

  it('keeps the section a single column on a phone', () => {
    // Below 60rem the scene stacks, so the rail is never a third column on a narrow screen.
    const at = css.indexOf('@media (max-width: 60rem)');
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, at + 400);
    expect(block).toMatch(/\.spine__scene\s*\{[^}]*display:\s*block/);
  });
});
