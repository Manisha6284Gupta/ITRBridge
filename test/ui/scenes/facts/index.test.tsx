// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts } from '../../../../src/ui/scenes/facts';
import { factsStop, formHints } from '../../../../src/ui/scenes/facts/contract';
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

  it('does not offer Continue until all four are answered', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /continue/i })).toBeNull();
    expect(screen.getByText(/answer all four/i)).toBeTruthy();
  });

  it('offers Continue once all four are answered', () => {
    const answered: FilingFacts = {
      ...empty,
      business: false,
      house: 0,
      shares: false,
      carriedLoss: false,
    };
    render(<Facts facts={answered} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole('button', { name: /continue/i })).toBeTruthy();
  });

  it('never shows both the stop and Continue', () => {
    const loss: FilingFacts = { ...empty, carriedLoss: true };
    render(<Facts facts={loss} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /continue/i })).toBeNull();
    expect(screen.getByText(/cannot build the ITR-2/i)).toBeTruthy();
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

  it('stops the filing, and says why plainly, on a carried-forward loss', () => {
    expect(factsStop({ ...empty, carriedLoss: true })).toEqual({
      key: 'facts.stop.loss',
      stop: 'carriedLoss',
    });
    expect(factsStop({ ...empty, carriedLoss: 'unsure' })).toBeNull();
    expect(factsStop(empty)).toBeNull();
  });

  it('stops on each of the seven refusals, with its own sentence', () => {
    const stops: Array<[string, string]> = [
      ['residence', 'facts.stop.residence'],
      ['crypto', 'facts.stop.crypto'],
      ['lottery', 'facts.stop.lottery'],
      ['farm', 'facts.stop.farm'],
      ['huf', 'facts.stop.huf'],
      ['foreign', 'facts.stop.foreign'],
      ['debtFund', 'facts.stop.debtFund'],
    ];
    for (const [id, key] of stops) {
      expect(factsStop({ ...empty, stops: [id] })).toEqual({ key, stop: id });
    }
  });

  it('stops on business income, which has nowhere to be entered yet', () => {
    expect(factsStop({ ...empty, business: true })).toEqual({
      key: 'facts.stop.business',
      stop: 'business',
    });
    // "Not sure" refuses nothing: it is a reason to explain, not an answer.
    expect(factsStop({ ...empty, business: 'unsure' })).toBeNull();
  });

  it('does not guess a form when the person is not sure', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
    expect(factsStop({ ...empty, carriedLoss: 'unsure' })).toBeNull();
  });
});
