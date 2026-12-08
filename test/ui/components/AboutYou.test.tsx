// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AboutYou } from '../../../src/ui/components/AboutYou';

afterEach(cleanup);

const props = {
  questions: <div>Questions panel</div>,
  details: <div>Details panel</div>,
  onQuestionsContinue: vi.fn(),
  onContinue: vi.fn(),
  onExit: vi.fn(),
};

describe('About you groups', () => {
  it('opens with two choices and one gated Continue action', () => {
    const { container } = render(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete={false}
        detailsComplete={false}
      />,
    );

    expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /open details/i })).toBeTruthy();
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText('Questions panel')).toBeNull();
    expect(screen.queryByText('Details panel')).toBeNull();
  });

  it('opens only the selected group and returns to the overview', () => {
    const onViewChange = vi.fn();
    const { container, rerender } = render(
      <AboutYou
        {...props}
        view="questions"
        onViewChange={onViewChange}
        questionsComplete={false}
        detailsComplete={false}
      />,
    );

    expect(screen.getByText('Questions panel')).toBeTruthy();
    expect(screen.queryByText('Details panel')).toBeNull();
    expect(container.querySelector('.about-group__eyebrow')).toBeNull();
    expect(screen.getByRole('button', { name: /save questions/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to About you' }));
    expect(onViewChange).toHaveBeenCalledWith('overview');

    rerender(
      <AboutYou
        {...props}
        view="details"
        onViewChange={onViewChange}
        questionsComplete={false}
        detailsComplete={false}
      />,
    );
    expect(screen.getByText('Details panel')).toBeTruthy();
    expect(screen.queryByText('Questions panel')).toBeNull();
  });

  it('shows exact remaining-work counts on both group cards', () => {
    render(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete={false}
        detailsComplete={false}
        questionsAnswered={3}
        questionsTotal={5}
        questionsUnsure={1}
        detailsDone={2}
        detailsTotal={5}
      />,
    );

    expect(screen.getByText('3 of 5 questions answered')).toBeTruthy();
    expect(screen.getByText('1 to confirm')).toBeTruthy();
    expect(screen.getByText('2 of 5 required details filled')).toBeTruthy();
  });

  it('enables Continue only when both groups are complete', () => {
    const { container, rerender } = render(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete
        detailsComplete={false}
      />,
    );
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(true);

    rerender(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete
        detailsComplete
      />,
    );
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(false);
    fireEvent.click(container.querySelector('.about-overview__next') as HTMLButtonElement);
    expect(props.onContinue).toHaveBeenCalled();
  });

  it('shows the active refusal instead of the missing-groups hint (UI-22)', () => {
    const { rerender } = render(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete={false}
        detailsComplete
        questionsAnswered={4}
        questionsTotal={4}
        detailsDone={6}
        detailsTotal={6}
      />,
    );
    expect(screen.getByText('Complete both groups to continue.')).toBeTruthy();

    rerender(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete={false}
        detailsComplete
        questionsAnswered={4}
        questionsTotal={4}
        detailsDone={6}
        detailsTotal={6}
        stoppedHint="You have both business and professional income. Nothing was built."
      />,
    );
    expect(
      screen.getByText('You have both business and professional income. Nothing was built.'),
    ).toBeTruthy();
    expect(screen.queryByText('Complete both groups to continue.')).toBeNull();
  });

  it('keeps the ready hint when both groups are complete and nothing is refused (UI-22)', () => {
    render(
      <AboutYou
        {...props}
        view="overview"
        onViewChange={vi.fn()}
        questionsComplete
        detailsComplete
      />,
    );
    expect(screen.getByText('Both groups are complete.')).toBeTruthy();
  });
});
