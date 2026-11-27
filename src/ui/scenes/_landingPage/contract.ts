import landing from '../../../../data/ui/landing.en.json';

/** A colour/font preset. Every value is a CSS-ready string; nothing is derived in the component. */
export interface LandingTheme {
  fontDisplay: string;
  fontBody: string;
  bg: string;
  bgAlt: string;
  heroBox: string;
  card: string;
  ink: string;
  inkSoft: string;
  body: string;
  muted: string;
  line: string;
  lineStrong: string;
  accent: string;
  accentDeep: string;
  accentSoft: string;
  accentTint: string;
  accentLight: string;
  accentLightSoft: string;
  warn: string;
  warnSoft: string;
  darkBg: string;
  darkInk: string;
  darkBody: string;
  darkMuted: string;
}

export type MotionBlock = 'scrollStage' | 'reveal' | 'popup';

export type BlockId =
  | 'notice'
  | 'header'
  | 'hero'
  | 'sources'
  | 'statement'
  | 'stage'
  | 'formPicker'
  | 'papers'
  | 'schedules'
  | 'calculator'
  | 'income'
  | 'mistakes'
  | 'pricing'
  | 'utility'
  | 'privacy'
  | 'faq'
  | 'closing'
  | 'footer';

export interface LandingConfig {
  preset: string;
  /** Used instead of `preset` when the document says `data-theme="dark"`. */
  darkPreset?: string;
  presets: Record<string, LandingTheme>;
  /** Named light/dark preset pairs the visitor can switch between. */
  palettes: Record<string, { light: string; dark: string }>;
  /**
   * The three facts under the hero buttons, in order. Each names a copy key and a drawing, so
   * both the words and the symbols are a data edit.
   */
  heroFacts: Array<{ copy: string; shape: string }>;
  motion: Record<MotionBlock, boolean>;
  blocks: BlockId[];
}

export const LANDING = landing as unknown as LandingConfig;

/** A config that points at the selected palette's light and dark presets. */
export function configForPalette(config: LandingConfig, palette: string): LandingConfig {
  const pair = config.palettes[palette] ?? config.palettes[config.preset];
  if (pair === undefined) return config;
  return { ...config, preset: pair.light, darkPreset: pair.dark };
}

/** The preset a given colour scheme should draw. */
export function presetNameFor(dark: boolean, config: LandingConfig = LANDING): string {
  if (!dark) return config.preset;
  return config.darkPreset && config.presets[config.darkPreset] ? config.darkPreset : config.preset;
}

/**
 * The active theme, or the first declared one when the preset name is wrong. `dark` follows the
 * document's own `data-theme`, so the page and `/app` cannot disagree about the colour scheme.
 */
export function themeFor(config: LandingConfig = LANDING, dark = false): LandingTheme {
  const chosen = config.presets[presetNameFor(dark, config)];
  if (chosen) return chosen;
  const [first] = Object.values(config.presets);
  if (!first) throw new Error('landing.en.json declares no theme preset');
  return first;
}

const PREFIX: Record<keyof LandingTheme, string> = {
  fontDisplay: '--land-font-display',
  fontBody: '--land-font-body',
  bg: '--land-bg',
  bgAlt: '--land-bg-alt',
  heroBox: '--land-hero-box',
  card: '--land-card',
  ink: '--land-ink',
  inkSoft: '--land-ink-soft',
  body: '--land-body',
  muted: '--land-muted',
  line: '--land-line',
  lineStrong: '--land-line-strong',
  accent: '--land-accent',
  accentDeep: '--land-accent-deep',
  accentSoft: '--land-accent-soft',
  accentTint: '--land-accent-tint',
  accentLight: '--land-accent-light',
  accentLightSoft: '--land-accent-light-soft',
  warn: '--land-warn',
  warnSoft: '--land-warn-soft',
  darkBg: '--land-dark-bg',
  darkInk: '--land-dark-ink',
  darkBody: '--land-dark-body',
  darkMuted: '--land-dark-muted',
};

/** The theme as inline custom properties, so a preset switch needs no CSS edit. */
export function themeStyle(theme: LandingTheme): Record<string, string> {
  const style: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme)) style[PREFIX[key as keyof LandingTheme]] = value;
  return style;
}

/**
 * The `@font-face` families a theme actually uses. The sheet declares every preset's faces, so
 * the page must say which of them it loads or the browser fetches all of them (9 faces, ~334 KB
 * of the landing budget for two that are never drawn).
 */
export function themeFamilies(theme: LandingTheme): string[] {
  const named = `${theme.fontDisplay} ${theme.fontBody}`;
  return ['Bricolage Grotesque', 'Public Sans', 'Fraunces', 'Space Grotesk'].filter((family) =>
    named.includes(family),
  );
}

/** The families as the `media` trick the browser honours: print never loads, on screen it does. */
export function fontLoadCss(families: string[]): string {
  if (families.length === 0) return '';
  const faces = families.map((family) => `'${family}'`).join(', ');
  return `@font-face{font-family:${faces};src:local('zz-no-such-face')}`;
}
