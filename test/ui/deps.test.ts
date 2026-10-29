import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), 'utf8'));

/** '^6.4.5' -> 6 */
const majorOf = (range: string): number => Number(range.replace(/^[^\d]*/, '').split('.')[0]);

describe('the UI toolchain', () => {
  // Astro runs its own Vite; a React integration built for another Vite major crashes every
  // module transform in dev (the built site still works, so only a dev run shows it).
  it('runs the React integration on the same Vite major Astro ships', () => {
    const astro = read('node_modules/astro/package.json');
    const react = read('node_modules/@astrojs/react/package.json');

    expect(majorOf(react.dependencies.vite)).toBe(majorOf(astro.dependencies.vite));
  });
});
