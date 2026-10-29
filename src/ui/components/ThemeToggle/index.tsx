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
 * A two-state switch, not a button that says what it does. `/` is server-rendered, so the first
 * render cannot touch `document`; reading it lazily keeps the client's first frame correct and
 * `suppressHydrationWarning` lets React patch the server's light-side markup quietly.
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
      role="switch"
      aria-checked={theme === 'dark'}
      aria-label={copy('a11y.theme.toggle', { theme: next })}
      suppressHydrationWarning
      onClick={() => {
        applyTheme(document.documentElement, next);
        storeTheme(next);
        setTheme(next);
      }}
    >
      <span className="theme-toggle__track" aria-hidden="true">
        <span className="theme-toggle__thumb" />
      </span>
      <span className="theme-toggle__icon" aria-hidden="true">
        {theme === 'dark' ? '☾' : '☀'}
      </span>
    </button>
  );
}
