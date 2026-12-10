import { useSyncExternalStore } from 'react';

/**
 * Follows the document's `data-theme`, which `bootstrap` and the toggle own. Reading it rather than
 * keeping a second copy means the page cannot disagree with the button.
 *
 * The server snapshot is `false` (light): landing markup is server-rendered without a document,
 * so the hydration render must draw light, after which the store adopts the document theme.
 * A client-only render reads the document theme straight away.
 */
function subscribe(onChange: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function snapshot(): boolean {
  return (
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
  );
}

const serverSnapshot = (): boolean => false;

export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
