import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../vitest.config';

const ROOTS = [
  'src/pages',
  'src/ui/scenes',
  'src/ui/components',
  'src/ui/motion',
  'src/ui/session',
  'src/ui/theme',
  'data/ui',
];

describe('UI scaffold', () => {
  it('creates every folder root the plan lands code in', () => {
    for (const rel of ROOTS) {
      expect(existsSync(join(process.cwd(), rel)), rel).toBe(true);
    }
  });

  it('collects .tsx tests and leaves the Playwright folder to Playwright', () => {
    const include = [config.test?.include ?? []].flat().join(' ');
    const exclude = [config.test?.exclude ?? []].flat().join(' ');
    expect(include).toContain('tsx');
    expect(exclude).toContain('test/e2e-ui');
  });
});
