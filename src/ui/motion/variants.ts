import type { Variants } from 'framer-motion';
import { DURATION, EASE } from './tokens';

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

type TransitionLike = Record<string, unknown>;

export function instantTransition(transition: TransitionLike = {}): TransitionLike {
  if (transition.type === 'spring') return { type: 'tween', duration: 0 };
  const rest: TransitionLike = { ...transition };
  delete rest.repeat;
  delete rest.repeatType;
  delete rest.repeatDelay;
  delete rest.delay;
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
