import { useEffect, useState, useSyncExternalStore } from 'react';
import { applyTheme, readStoredTheme, resolveTheme, storeTheme, type Theme } from '../../theme/theme';
import { copy } from '../../session/copy';
import { Icon } from '../Icon';

function initialTheme(): Theme {
  const fromDocument = document.documentElement.getAttribute('data-theme');
  if (fromDocument === 'light' || fromDocument === 'dark') return fromDocument;
  const prefersDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return resolveTheme(readStoredTheme(), prefersDark);
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function themeSnapshot(): Theme {
  return typeof document === 'undefined' ? 'light' : initialTheme();
}

const lightSnapshot = (): Theme => 'light';

/**
 * A two-state switch, not a button that says what it does. `/` is server-rendered with the
 * light side, so the hydration render must draw the same side or React throws hydration
 * errors (the icon child cannot be patched). The store's server snapshot is `light`; after
 * hydration it adopts the document theme, and a client-only render reads it straight away.
 */
export function ThemeToggle() {
  const documentTheme = useSyncExternalStore(subscribeTheme, themeSnapshot, lightSnapshot);
  const [theme, setTheme] = useState<Theme>(documentTheme);

  useEffect(() => {
    setTheme(documentTheme);
  }, [documentTheme]);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = copy('a11y.theme.toggle', { theme: next });

  return (
    <button
      type="button"
      className="theme-toggle"
      role="switch"
      aria-checked={theme === 'dark'}
      aria-label={label}
      title={label}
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
        <Icon name={theme === 'dark' ? 'moon' : 'sun'} />
      </span>
    </button>
  );
}
