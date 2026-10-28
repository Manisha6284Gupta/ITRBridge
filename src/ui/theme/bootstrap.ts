import { applyMotionAttr, readReducedMotion } from '../motion/reduced';
import { applyTheme, readStoredTheme, resolveTheme, type Theme } from './theme';

/**
 * Both signals land on the document element before React renders, so nothing flashes: the
 * stored theme wins over the device preference, and motion follows the device's reduced flag.
 */
export function bootstrapTheme(
  root: { setAttribute(name: string, value: string): void },
  prefersDark: boolean,
): Theme {
  const theme = resolveTheme(readStoredTheme(), prefersDark);
  applyTheme(root, theme);
  applyMotionAttr(root, readReducedMotion());
  return theme;
}

/** The call the page shell makes; the shell itself stays empty of logic. */
export function bootOnThisPage(): Theme | undefined {
  if (typeof document === 'undefined') return undefined;
  const prefersDark =
    typeof globalThis.matchMedia === 'function' &&
    globalThis.matchMedia('(prefers-color-scheme: dark)').matches;
  return bootstrapTheme(document.documentElement, prefersDark);
}
