// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  barScaleX,
  cardReveal,
  dropzoneHover,
  instantize,
  modalPop,
  staggerGrid,
  tabPanelFade,
} from '../../../src/ui/motion/variants';

/**
 * Reduced motion must reach every variant, not only the one the old test happened to check.
 * `instantize` is what the screens run when the person asks for less motion, so each new variant is
 * put through it here: zero duration, no repeat, and the animated properties left as they are.
 */
const NEW_VARIANTS = {
  barScaleX,
  cardReveal,
  dropzoneHover,
  modalPop,
  staggerGrid,
  tabPanelFade,
};

describe('every new variant can be made instant', () => {
  for (const [name, variants] of Object.entries(NEW_VARIANTS)) {
    it(`${name} loses all of its duration and repetition`, () => {
      const instant = instantize(variants) as Record<string, Record<string, unknown>>;

      for (const [state, value] of Object.entries(instant)) {
        const transition = value.transition as Record<string, unknown>;
        expect(transition.duration, `${name}.${state}`).toBe(0);
        expect(transition, `${name}.${state}`).not.toHaveProperty('repeat');
        expect(transition, `${name}.${state}`).not.toHaveProperty('repeatDelay');
        expect(transition, `${name}.${state}`).not.toHaveProperty('staggerChildren');
      }
    });
  }

  it('keeps the properties the variant animates, so nothing jumps to a wrong value', () => {
    const instant = instantize(cardReveal) as Record<string, Record<string, unknown>>;
    expect(instant.visible.opacity).toBe(1);
    expect(instant.visible.y).toBe(0);
    expect(instant.hidden.opacity).toBe(0);
  });

  it('turns a spring transition into a zero-length tween', () => {
    // cardReveal used SPRING.settle; a spring cannot express "no time at all".
    const instant = instantize(cardReveal) as Record<string, Record<string, unknown>>;
    expect((instant.visible.transition as Record<string, unknown>).type).toBe('tween');
  });
});
