// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TRAILER_SCENES, Trailer, sceneDrift } from '../../../src/ui/scenes/_trailer';

afterEach(cleanup);

describe('trailer stage', () => {
  it('pins six scenes in spec order', () => {
    const { container } = render(<Trailer reduced={false} />);
    expect(
      [...container.querySelectorAll('[data-trailer-scene]')].map((n) =>
        n.getAttribute('data-trailer-scene'),
      ),
    ).toEqual([...TRAILER_SCENES]);
    expect(container.querySelectorAll('[data-hold]')).toHaveLength(6);
  });

  it('marks the stage unpinned when the device asks for less motion', () => {
    const { container } = render(<Trailer reduced />);
    expect(container.querySelector('.landing__trailer')?.getAttribute('data-pinned')).toBe('no');
  });

  it('keeps every scene in the document with motion reduced', () => {
    const { container } = render(<Trailer reduced />);
    expect(container.querySelectorAll('[data-trailer-scene]')).toHaveLength(6);
  });

  it('binds no motion style at all when motion is reduced', () => {
    const { container } = render(<Trailer reduced />);
    for (const scene of container.querySelectorAll('[data-trailer-scene]')) {
      expect((scene as HTMLElement).hasAttribute('style')).toBe(false);
    }
  });
});

describe('scene drift', () => {
  it('gives every scene one monotonic slice of its own', () => {
    const { input } = sceneDrift(2, 6, 24);
    expect(input[0]).toBeCloseTo(2 / 6);
    expect(input.at(-1)).toBeCloseTo(3 / 6);
    expect(input).toEqual([...input].sort((a, b) => a - b));
  });

  it('drifts the full distance the caller asked for', () => {
    expect(sceneDrift(1, 6, 24).output).toEqual([24, -24]);
  });

  it('leaves the last scene on screen at the end of the page', () => {
    const last = sceneDrift(5, 6, 24);
    expect(last.input.at(-1)).toBe(1);
  });
});
