import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('layout favicon', () => {
  it('links to /favicon.ico in the head', () => {
    const layout = readFileSync(join(process.cwd(), 'src/pages/_layout.astro'), 'utf8');

    expect(layout).toContain('<link rel="icon" href="/favicon.ico" sizes="16x16" />');
  });

  it('ships a public/favicon.ico with ICO magic bytes', () => {
    const path = join(process.cwd(), 'public/favicon.ico');

    expect(existsSync(path)).toBe(true);
    const bytes = readFileSync(path);

    expect([...bytes.subarray(0, 4)]).toEqual([0x00, 0x00, 0x01, 0x00]);
  });
});
