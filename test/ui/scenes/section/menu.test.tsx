// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionMenu } from '../../../../src/ui/scenes/section/SectionMenu';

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
  },
] as never;

describe('SectionMenu', () => {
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
});
