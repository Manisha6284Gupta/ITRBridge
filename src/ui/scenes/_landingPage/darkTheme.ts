import { useEffect, useState } from 'react';

/**
 * Follows the document's `data-theme`, which `bootstrap` and the toggle own. Reading it rather than
 * keeping a second copy means the page cannot disagree with the button.
 */
export function useDarkTheme(): boolean {
  const read = (): boolean =>
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
  const [dark, setDark] = useState(read);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setDark(read()));
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return dark;
}
