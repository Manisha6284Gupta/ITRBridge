export const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const DURATION = {
  fast: 0.18,
  base: 0.32,
  slow: 0.6,
  chapter: 0.9,
  odometer: 0.5,
} as const;

export const EASE = {
  standard: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  press: [0.34, 1.56, 0.64, 1],
} as const;

export const SPRING = {
  island: { type: 'spring', stiffness: 220, damping: 26, mass: 0.8 },
  figure: { type: 'spring', stiffness: 120, damping: 20, mass: 1 },
  seal: { type: 'spring', stiffness: 300, damping: 18, mass: 0.9 },
  /** A tab underline or a segmented pill: quick, and it stops without wobbling. */
  snappy: { type: 'spring', stiffness: 520, damping: 34, mass: 0.6 },
  /** An accordion opening: heavy enough to feel settled rather than springy. */
  settle: { type: 'spring', stiffness: 180, damping: 30, mass: 0.9 },
} as const;

export const AMBIENT = {
  daylightSweep: { duration: 26, repeat: Infinity, ease: 'linear' },
  islandBreath: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
  gleam: { duration: 7, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' },
  grainShimmer: { duration: 9, repeat: Infinity, ease: 'linear' },
} as const;
