export type Theme = 'light' | 'dark';

export const THEME_KEY = 'itrbridge.theme';

export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return prefersDark ? 'dark' : 'light';
}

export function applyTheme(
  root: { setAttribute(name: string, value: string): void },
  theme: Theme,
): void {
  root.setAttribute('data-theme', theme);
}

export function readStoredTheme(): string | null {
  try {
    return globalThis.localStorage?.getItem(THEME_KEY) ?? null;
  } catch {
    return null;
  }
}

export function storeTheme(theme: Theme): void {
  try {
    globalThis.localStorage?.setItem(THEME_KEY, theme);
  } catch (error) {
    console.warn('theme preference not persisted', error);
  }
}
