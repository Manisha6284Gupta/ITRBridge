// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionMap } from '../../../src/ui/components/SectionMap';

afterEach(cleanup);

const sections = [
  {
    id: 'salary',
    titleKey: 'section.salary.title',
    whyKey: 'journey.why.salary',
    point: 'income',
    icon: 'payslip',
    order: 1,
    planIndex: 1,
    state: 'open',
    summary: 'Acme Systems · ₹12,00,000',
  },
  {
    id: 'house',
    titleKey: 'section.house.title',
    whyKey: 'journey.why.house',
    point: 'income',
    icon: 'roof',
    order: 2,
    planIndex: 2,
    state: 'paused',
  },
] as const;

describe('SectionMap', () => {
  it('preview is read-only', () => {
    render(<SectionMap sections={[...sections]} mode="preview" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Acme Systems · ₹12,00,000')).toBeTruthy();
  });

  it('shows no Stopped chip in the About You preview', () => {
    const { container } = render(
      <SectionMap
        sections={[
          {
            id: 'salary',
            titleKey: 'section.salary.title',
            whyKey: 'journey.why.salary',
            point: 'income',
            icon: 'payslip',
            order: 1,
            state: 'stopped',
          } as never,
        ]}
        mode="preview"
      />,
    );
    expect(container.querySelectorAll('.section-map__chip')).toHaveLength(0);
  });

  it('interactive opens a card and offers paused actions as siblings', () => {
    const onOpen = vi.fn();
    const onPause = vi.fn();
    const { container } = render(
      <SectionMap
        sections={[...sections]}
        mode="interactive"
        onOpen={onOpen}
        onPause={onPause}
      />,
    );
    // One clear target per card: the card itself, not a second button with the same title.
    expect(screen.getAllByRole('button', { name: /salary/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /salary/i }));
    expect(onOpen).toHaveBeenCalledWith(sections[0]);

    const paused = container.querySelector('[data-section="house"]');
    expect(paused?.querySelector('button button')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /keep paused/i }));
    expect(onPause).toHaveBeenCalledWith(sections[1], 'keep');
  });
});
