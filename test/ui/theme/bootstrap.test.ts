// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { bootstrapTheme } from '../../../src/ui/theme/bootstrap';
import { THEME_KEY } from '../../../src/ui/theme/theme';

const root = () => {
  const attrs = new Map<string, string>();
  return { attrs, setAttribute: (name: string, value: string) => void attrs.set(name, value) };
};

afterEach(() => {
  window.localStorage.clear();
});

describe('bootstrapTheme', () => {
  it('applies the stored theme over the system preference, and the motion flag too', () => {
    window.localStorage.setItem(THEME_KEY, 'light');
    const document = root();

    bootstrapTheme(document, true);

    expect(document.attrs.get('data-theme')).toBe('light');
    expect(document.attrs.get('data-motion')).toBe('full');
  });

  it('falls back to the system preference when nothing was stored', () => {
    const document = root();
    bootstrapTheme(document, true);

    expect(document.attrs.get('data-theme')).toBe('dark');
  });
});
