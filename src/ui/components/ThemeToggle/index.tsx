import { useState } from 'react';
import { applyTheme, readStoredTheme, resolveTheme, storeTheme, type Theme } from '../../theme/theme';
import { copy } from '../../session/copy';

function initialTheme(): Theme {
  const fromDocument = document.documentElement.getAttribute('data-theme');
  if (fromDocument === 'light' || fromDocument === 'dark') return fromDocument;
  const prefersDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return resolveTheme(readStoredTheme(), prefersDark);
}

/**
 * `/` is server-rendered, so the first render cannot touch `document`. Reading it in a lazy
 * initialiser keeps the client's first frame correct (no "switch to dark" on a dark page); the
 * server renders the light label, which `suppressHydrationWarning` lets React patch quietly.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document === 'undefined' ? 'light' : initialTheme(),
  );
  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={copy('a11y.theme.toggle', { theme: next })}
      suppressHydrationWarning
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
