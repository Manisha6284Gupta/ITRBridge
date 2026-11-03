// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts } from '../../../../src/ui/scenes/facts';
import { formHints } from '../../../../src/ui/scenes/facts/contract';
import type { FilingFacts } from '../../../../src/ui/session/record';

afterEach(cleanup);

const empty: FilingFacts = { business: false, house: 0, shares: false, carriedLoss: false, stops: [] };

describe('facts — what is asked', () => {
  it('asks all four facts and offers not sure', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByLabelText(/business, freelance or professional/i)).toBeTruthy();
    expect(screen.getByLabelText(/how many houses or flats/i)).toBeTruthy();
    expect(screen.getByLabelText(/sell any shares or mutual funds/i)).toBeTruthy();
    expect(screen.getByLabelText(/loss carried forward/i)).toBeTruthy();
    expect(screen.getAllByRole('option', { name: /not sure/i }).length).toBeGreaterThan(0);
  });

  it('asks the refusals that no document carries, on this screen', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByLabelText(/resident of india/i)).toBeTruthy();
    expect(screen.getByLabelText(/crypto or virtual assets/i)).toBeTruthy();
    expect(screen.getByLabelText(/lottery or game show/i)).toBeTruthy();
    expect(screen.getByLabelText(/farm income above/i)).toBeTruthy();
  });

  it('passes the count through as a number, never a boolean', () => {
    const onChange = vi.fn();
    render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/how many houses or flats/i), {
      target: { value: 'more' },
    });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ house: 3 }));
  });

  it('ticks a refusal into the list, and unticks it out again', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);

    fireEvent.click(screen.getByLabelText(/crypto or virtual assets/i));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stops: ['crypto'] }));

    const ticked: FilingFacts = { ...empty, stops: ['crypto'] };
    rerender(<Facts facts={ticked} onChange={onChange} onNext={vi.fn()} />);
    fireEvent.click(screen.getByLabelText(/crypto or virtual assets/i));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ stops: [] }));
  });
});

describe('formHints', () => {
  it('says nothing when nothing is decided', () => {
    expect(formHints(empty)).toEqual([]);
  });

  it('rules out the short forms above two homes', () => {
    expect(formHints({ ...empty, house: 3 })).toContain('facts.limit.houses');
  });

  it('treats not sure as a reason to explain, not a refusal', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
  });

  it('rules out the short forms when a loss is carried forward', () => {
    expect(formHints({ ...empty, carriedLoss: true })).toContain('facts.limit.loss');
  });
});
