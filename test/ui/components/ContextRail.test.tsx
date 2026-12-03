// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextRail } from '../../../src/ui/components/ContextRail';

afterEach(cleanup);

/**
 * The right rail is the island's honest replacement: the same estimate, beside the work instead of
 * over it. It shows at wide desktop only, so `.section` keeps its width on a 1024px laptop.
 */
describe('ContextRail', () => {
  it('shows the chosen side and an estimate, never the word final', () => {
    render(<ContextRail regime="new" taxPaise={11200000} regimeLabel="New regime" onSwap={vi.fn()} />);

    expect(screen.getByText('New regime')).toBeTruthy();
    expect(screen.getByText('₹1,12,000')).toBeTruthy();
    expect(screen.getAllByText(/estimate/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/final/i)).toBeNull();
  });

  it('never claims a refund or a payable figure, which waits on the D1 rows', () => {
    render(<ContextRail regime="old" taxPaise={9000000} regimeLabel="Old regime" onSwap={vi.fn()} />);
    expect(screen.queryByText(/refund/i)).toBeNull();
    expect(screen.queryByText(/payable/i)).toBeNull();
  });

  it('offers the regime swap as a button, not a link that loses work', () => {
    const onSwap = vi.fn();
    render(<ContextRail regime="new" taxPaise={100} regimeLabel="New regime" onSwap={onSwap} />);
    screen.getByRole('button', { name: /switch/i }).click();
    expect(onSwap).toHaveBeenCalledTimes(1);
  });

  it('states the local-only promise, because that is the product promise', () => {
    render(<ContextRail regime="new" taxPaise={100} regimeLabel="New regime" onSwap={vi.fn()} />);
    expect(screen.getByText(/nothing is uploaded to any server/i)).toBeTruthy();
  });

  it('is a beside-the-work rail, never a floating overlay over the fields', () => {
    const { container } = render(
      <ContextRail regime="new" taxPaise={100} regimeLabel="New regime" onSwap={vi.fn()} />,
    );
    // The class the shell keys its third column on must be present, and no island may come back.
    expect(container.querySelector('.context-rail')).toBeTruthy();
    expect(container.querySelector('.dynamic-island')).toBeNull();
  });

  it('offers the paper shortcut only when the caller can take it somewhere', () => {
    const { rerender } = render(
      <ContextRail regime="new" taxPaise={100} regimeLabel="New regime" onSwap={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /another paper/i })).toBeNull();

    rerender(
      <ContextRail
        regime="new"
        taxPaise={100}
        regimeLabel="New regime"
        onSwap={vi.fn()}
        onUpload={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /another paper/i })).toBeTruthy();
  });
});
