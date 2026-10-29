import { useEffect, useState } from 'react';
import { applyTheme, readStoredTheme, resolveTheme, storeTheme, type Theme } from '../../theme/theme';
import { copy } from '../../session/copy';

function initialTheme(): Theme {
  const fromDocument = document.documentElement.getAttribute('data-theme');
  if (fromDocument === 'light' || fromDocument === 'dark') return fromDocument;
  const prefersDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return resolveTheme(readStoredTheme(), prefersDark);
}

export function ThemeToggle() {
  // `/` is server-rendered, so the first render must not touch `document`; the bootstrap has
  // already set the attribute before hydration, so reading it in the effect does not flicker.
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    setTheme(initialTheme());
  }, []);

  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={copy('a11y.theme.toggle', { theme: next })}
      onClick={() => {
        applyTheme(document.documentElement, next);
        storeTheme(next);
        setTheme(next);
      }}
    >
      {copy('a11y.theme.toggle', { theme: next })}
    </button>
  );
}
