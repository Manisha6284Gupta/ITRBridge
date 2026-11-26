import type { Variants } from 'framer-motion';
import { DURATION, EASE, SPRING } from './tokens';

const standard = { duration: DURATION.base, ease: EASE.standard };

export const chapterTransition: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: DURATION.chapter, ease: EASE.inOut } },
  exit: { opacity: 0, y: -8, transition: { duration: DURATION.slow, ease: EASE.inOut } },
};

export const headlineLines: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};

export const headlineLine: Variants = {
  hidden: { opacity: 0, y: '110%' },
  visible: { opacity: 1, y: '0%', transition: standard },
};

export const figureWrite: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: standard },
};

export const sealPress: Variants = {
  idle: { scale: 1 },
  pressed: { scale: [1, 0.94, 1.02, 1], transition: { duration: DURATION.slow, ease: EASE.press } },
};

export const sealRing: Variants = {
  idle: { opacity: 0, scale: 0.6 },
  pressed: {
    opacity: [0.8, 0],
    scale: [0.6, 1.8],
    transition: { duration: DURATION.chapter, ease: EASE.standard },
  },
};

export const goldShiver: Variants = {
  idle: { x: 0 },
  shiver: { x: [0, -1.5, 1.5, -1, 0], transition: { duration: DURATION.slow, ease: EASE.inOut } },
};

export const islandPulse: Variants = {
  rest: { scale: 1 },
  pulse: { scale: [1, 1.02, 1], transition: standard },
};

export const odometerRoll: Variants = {
  rest: { y: 0, opacity: 1 },
  roll: { y: [8, 0], opacity: [0, 1], transition: { duration: DURATION.odometer, ease: EASE.standard } },
};

/** A grid of cards entering together. The parent only staggers; each child owns its movement. */
export const staggerGrid: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

/** One card in a staggered grid: a short rise, and it settles. */
export const cardReveal: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: SPRING.settle },
};

/** The dropzone lifts a little while a file is held over it. Scale only, so the layout cannot jump. */
export const dropzoneHover: Variants = {
  rest: { scale: 1 },
  hover: { scale: 1.01, transition: { duration: DURATION.fast, ease: EASE.standard } },
};

/**
 * A cap or comparison bar filling. `scaleX` on a fixed-width track, never `width`: width animates
 * layout and janks the whole row, and the motion law forbids it.
 */
export const barScaleX: Variants = {
  empty: { scaleX: 0 },
  full: { scaleX: 1, transition: { duration: DURATION.slow, ease: EASE.standard } },
};

/** A drawer or dialog arriving. Scales from just under full size so it lands rather than pops. */
export const modalPop: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: SPRING.snappy },
  exit: { opacity: 0, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE.inOut } },
};

/** A tab panel swapping in place. No drift, because the tab strip above it must not appear to move. */
export const tabPanelFade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATION.fast, ease: EASE.standard } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE.inOut } },
};

type TransitionLike = Record<string, unknown>;

export function instantTransition(transition: TransitionLike = {}): TransitionLike {
  if (transition.type === 'spring') return { type: 'tween', duration: 0 };
  const rest: TransitionLike = { ...transition };
  delete rest.repeat;
  delete rest.repeatType;
  delete rest.repeatDelay;
  delete rest.delay;
  // A stagger is still motion: left in place, children would cascade in one after another even
  // though every child is instant. Reducing motion must remove the whole cascade, not just each step.
  delete rest.staggerChildren;
  delete rest.delayChildren;
  delete rest.staggerDirection;
  return { ...rest, duration: 0, delay: 0 };
}

export function instantize<T extends Record<string, unknown>>(variants: T): T {
  const out: Record<string, unknown> = {};
  for (const [state, variant] of Object.entries(variants)) {
    const source = variant as TransitionLike & { transition?: TransitionLike };
    out[state] = { ...source, transition: instantTransition(source.transition) };
  }
  return out as T;
}
