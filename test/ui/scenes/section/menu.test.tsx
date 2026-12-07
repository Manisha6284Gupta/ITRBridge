// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionMenu } from '../../../../src/ui/scenes/section/SectionMenu';

afterEach(cleanup);

const base = {
  id: 'salary',
  titleKey: 'section.salary.title',
  whyKey: 'journey.why.salary',
  point: 'income',
  icon: 'payslip',
  order: 1,
  planIndex: 1,
  state: 'open',
};

const sections = [base] as never;

describe('SectionMenu', () => {
  it('shows the point icon beside the title', () => {
    const { container } = render(
      <SectionMenu
        point="income"
        sections={sections}
        onOpen={vi.fn()}
        onPause={vi.fn()}
        onFacts={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('.section-menu__title .icon')).toBeTruthy();
  });

  it('opens the first open section from the menu Continue', () => {
    const onNext = vi.fn();
    render(
      <SectionMenu
        point="income"
        sections={sections}
        onOpen={vi.fn()}
        onPause={vi.fn()}
        onFacts={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).toHaveBeenCalled();
  });

  it('says how many of the open answers are ready', () => {
    render(
      <SectionMenu
        point="income"
        sections={
          [
            { ...base, state: 'done' },
            { ...base, id: 'other', titleKey: 'section.other.title', state: 'open' },
            { ...base, id: 'house', titleKey: 'section.house.title', state: 'locked' },
          ] as never
        }
        onOpen={vi.fn()}
        onPause={vi.fn()}
        onFacts={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByText('1 of 2 ready')).toBeTruthy();
  });
});
