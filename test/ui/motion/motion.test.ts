// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMBIENT, DURATION, EASE, SPRING } from '../../../src/ui/motion/tokens';
import {
  chapterTransition,
  figureWrite,
  goldShiver,
  headlineLine,
  headlineLines,
  instantTransition,
  instantize,
  islandPulse,
  odometerRoll,
  sealPress,
  sealRing,
} from '../../../src/ui/motion/variants';
import { readReducedMotion, useMotionPrefs } from '../../../src/ui/motion/reduced';

const VARIANTS = {
  chapterTransition,
  figureWrite,
  goldShiver,
  headlineLine,
  headlineLines,
  islandPulse,
  odometerRoll,
  sealPress,
  sealRing,
};

const ALLOWED_KEYS = new Set([
  'opacity',
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'transformOrigin',
  'transition',
]);

/** CSS keyframes are written in CSS properties, not framer's shorthand — same two properties. */
const ALLOWED_CSS = new Set(['transform', 'opacity']);

/**
 * Keyframe blocks, read by brace depth rather than by newline. A newline-anchored pattern misses
 * a block written on one line or indented inside an at-rule, which would let a stray property in.
 */
function keyframeBlocks(css: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const heads = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)];

  for (const head of heads) {
    const start = head.index + head[0].length;
    let depth = 1;
    let cursor = start;
    while (cursor < css.length && depth > 0) {
      if (css[cursor] === '{') depth += 1;
      else if (css[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    out.push([head[1], css.slice(start, cursor - 1)]);
  }
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.motion;
});

describe('motion tokens', () => {
  it('pins the choreography values', () => {
    expect(DURATION).toEqual({ fast: 0.18, base: 0.32, slow: 0.6, chapter: 0.9, odometer: 0.5 });
    expect(EASE.standard).toEqual([0.22, 1, 0.36, 1]);
    expect(EASE.inOut).toEqual([0.65, 0, 0.35, 1]);
    expect(SPRING.island.type).toBe('spring');
    expect(AMBIENT.daylightSweep.repeat).toBe(Infinity);
    expect(AMBIENT.islandBreath.repeat).toBe(Infinity);
    expect(AMBIENT.gleam.repeat).toBe(Infinity);
    expect(AMBIENT.grainShimmer.repeat).toBe(Infinity);
  });
});

describe('motion law — transform and opacity only', () => {
  for (const [name, variants] of Object.entries(VARIANTS)) {
    it(`${name} animates nothing else`, () => {
      for (const [state, variant] of Object.entries(variants)) {
        for (const key of Object.keys(variant as Record<string, unknown>)) {
          expect(ALLOWED_KEYS.has(key), `${name}.${state} animates ${key}`).toBe(true);
        }
      }
    });
  }

  it('keeps every CSS keyframe inside the motion law', () => {
    const sheets = ['ledger.css', 'app.css', 'landing.css'].map((name) =>
      readFileSync(join(process.cwd(), 'src/ui/theme', name), 'utf8'),
    );

    for (const css of sheets) {
      const blocks = keyframeBlocks(css);
      // Nothing may be skipped: every `@keyframes` in the sheet must yield a block to inspect.
      expect(blocks.length, 'a @keyframes block was not read').toBe(
        [...css.matchAll(/@keyframes\s+/g)].length,
      );

      for (const [name, body] of blocks) {
        for (const property of body.matchAll(/([a-z-]+)\s*:/g)) {
          expect(ALLOWED_CSS.has(property[1]), `${name} animates ${property[1]}`).toBe(true);
        }
      }
    }
  });

  it('reads a keyframe however it is written, so the gate cannot be dodged', () => {
    const shapes = [
      '@keyframes oneLine { to { filter: blur(2px); } }',
      '@keyframes indented {\n            to { box-shadow: 0 0 red; }\n        }',
      '@media (min-width: 40rem) {\n  @keyframes nested { from { background: red; } }\n}',
    ];

    for (const css of shapes) {
      const blocks = keyframeBlocks(css);
      expect(blocks, css).toHaveLength(1);
      expect(blocks[0][1], css).toMatch(/filter|box-shadow|background/);
    }
  });
});

describe('instant variants', () => {
  it('zeroes ambient transitions and drops their repeats', () => {
    for (const ambient of Object.values(AMBIENT)) {
      const instant = instantTransition(ambient);
      expect(instant.duration).toBe(0);
      expect(instant).not.toHaveProperty('repeat');
      expect(instant).not.toHaveProperty('repeatDelay');
    }
  });

  it('instantizes every state of a variant set', () => {
    const instant = instantize(chapterTransition) as Record<
      string,
      { transition: Record<string, unknown>; opacity?: number }
    >;
    for (const state of Object.values(instant)) {
      expect(state.transition['duration']).toBe(0);
      expect(state.transition).not.toHaveProperty('repeat');
    }
    expect(instant['visible'].opacity).toBe(1);
  });

  it('turns a spring into a zero-length tween', () => {
    expect(instantTransition(SPRING.seal)).toEqual({ type: 'tween', duration: 0 });
  });

  it('keeps the animated properties', () => {
    const instant = instantize({ fade: { opacity: 0.5, transition: { duration: 3 } } }) as Record<
      string,
      { opacity: number }
    >;
    expect(instant.fade.opacity).toBe(0.5);
  });
});

describe('reduced motion', () => {
  function stubMatchMedia(initial: boolean) {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: initial,
      media: query,
      addEventListener: (_: string, cb: (event: { matches: boolean }) => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: (event: { matches: boolean }) => void) =>
        listeners.delete(cb),
    }));
    return (next: boolean) => {
      for (const cb of listeners) cb({ matches: next });
    };
  }

  it('reads the preference, and defaults to motion when the API is missing', () => {
    stubMatchMedia(true);
    expect(readReducedMotion()).toBe(true);
    vi.unstubAllGlobals();
    vi.stubGlobal('matchMedia', undefined);
    expect(readReducedMotion()).toBe(false);
  });

  it('kills ambient and marks the document when the device asks for less motion', () => {
    stubMatchMedia(true);
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current).toEqual({ reduced: true, ambient: false });
    expect(document.documentElement.dataset.motion).toBe('reduced');
  });

  it('keeps motion and marks the document as full otherwise', () => {
    stubMatchMedia(false);
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current).toEqual({ reduced: false, ambient: true });
    expect(document.documentElement.dataset.motion).toBe('full');
  });

  it('follows a live preference change', () => {
    const fire = stubMatchMedia(false);
    const { result } = renderHook(() => useMotionPrefs());
    expect(result.current.ambient).toBe(true);
    act(() => fire(true));
    expect(result.current).toEqual({ reduced: true, ambient: false });
    expect(document.documentElement.dataset.motion).toBe('reduced');
  });
});
