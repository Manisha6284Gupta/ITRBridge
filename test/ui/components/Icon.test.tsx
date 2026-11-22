// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon } from '../../../src/ui/components/Icon';
import { journeyData } from '../../../src/ui/session/journey';

afterEach(cleanup);

describe('Icon', () => {
  it('has an svg for every icon named in the journey data', () => {
    const names = new Set([
      ...journeyData.points.map((point) => point.icon),
      ...journeyData.sections.map((section) => section.icon),
    ]);
    for (const name of names) {
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg'), name).toBeTruthy();
      unmount();
    }
  });
});
