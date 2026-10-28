import { applyTheme, readStoredTheme, resolveTheme } from './theme';

export function bootstrapTheme(
  root: { setAttribute(name: string, value: string): void },
  prefersDark: boolean,
): void {
  applyTheme(root, resolveTheme(readStoredTheme(), prefersDark));
}
