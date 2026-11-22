// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FixThese } from '../../../../src/ui/scenes/fixThese';

afterEach(cleanup);

const props = {
  mustFix: [] as string[],
  pleaseCheck: [] as string[],
  acknowledged: [] as string[],
  onAcknowledge: vi.fn(),
  onNext: vi.fn(),
  onBack: vi.fn(),
};

describe('FixThese', () => {
  it('blocks Continue while anything must be fixed', () => {
    render(<FixThese {...props} mustFix={['L2 broke']} />);
    expect((screen.getByRole('button', { name: /continue/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('L2 broke')).toBeTruthy();
  });

  it('keeps Continue disabled until every Please check is acknowledged', () => {
    const { rerender } = render(<FixThese {...props} pleaseCheck={['a', 'b']} />);
    const next = (): HTMLButtonElement =>
      screen.getByRole('button', { name: /continue/i }) as HTMLButtonElement;
    expect(next().disabled).toBe(true);
    rerender(<FixThese {...props} pleaseCheck={['a', 'b']} acknowledged={['a']} />);
    expect(next().disabled).toBe(true);
    rerender(<FixThese {...props} pleaseCheck={['a', 'b']} acknowledged={['a', 'b']} />);
    expect(next().disabled).toBe(false);
  });

  it('calls onAcknowledge with the item that was ticked', () => {
    const onAcknowledge = vi.fn();
    render(<FixThese {...props} pleaseCheck={['a']} onAcknowledge={onAcknowledge} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'a' }));
    expect(onAcknowledge).toHaveBeenCalledWith('a');
  });

  it('says Nothing to fix when both lists are empty', () => {
    render(<FixThese {...props} />);
    expect(screen.getByText(/nothing to fix/i)).toBeTruthy();
  });
});
