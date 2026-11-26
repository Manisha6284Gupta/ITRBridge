// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IncomeMixChart } from '../../../src/ui/components/IncomeMixChart';

afterEach(cleanup);

describe('IncomeMixChart', () => {
  it('draws one SVG segment per positive head and names the chart', () => {
    const { container } = render(
      <IncomeMixChart
        label="Income mix"
        segments={[
          { id: 'salary', label: 'Salary', valuePaise: 1_200_000 },
          { id: 'house', label: 'House', valuePaise: 0 },
          { id: 'shares', label: 'Shares', valuePaise: 300_000 },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: /income mix/i })).toBeTruthy();
    expect(container.querySelectorAll('[data-segment]')).toHaveLength(2);
    expect(screen.getByText('Salary')).toBeTruthy();
    expect(screen.getByText('Shares')).toBeTruthy();
  });

  it('shows an empty chart without inventing a segment', () => {
    const { container } = render(
      <IncomeMixChart label="Income mix" segments={[{ id: 'salary', label: 'Salary', valuePaise: 0 }]} />,
    );
    expect(container.querySelectorAll('[data-segment]')).toHaveLength(0);
  });
});
