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
    const stopped: FilingFacts = { ...empty, stops: ['crypto'] };
    render(<Facts facts={stopped} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /continue/i })).toBeNull();
    expect(screen.getByText(/needs its own schedule/i)).toBeTruthy();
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

  it('lets a carried-forward loss through to the losses screen', () => {
    expect(factsStop({ ...empty, carriedLoss: true })).toBeNull();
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

  it('lets business income through to the business screen', () => {
    expect(factsStop({ ...empty, business: true })).toBeNull();
    // "Not sure" refuses nothing: it is a reason to explain, not an answer.
    expect(factsStop({ ...empty, business: 'unsure' })).toBeNull();
  });

  it('does not guess a form when the person is not sure', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
    expect(factsStop({ ...empty, carriedLoss: 'unsure' })).toBeNull();
  });
});

describe('facts — the journey preview', () => {
  it('shows an unlock line and never adds a second Continue', () => {
    render(
      <Facts
        facts={{ business: false, house: 1, shares: false, carriedLoss: false, stops: [] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={[]}
      />,
    );
    expect(screen.getByText(/house property/i)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /continue/i })).toHaveLength(1);
  });

  it('offers Keep paused and Remove for a paused section', () => {
    const onPause = vi.fn();
    const paused = [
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
    ] as never;
    render(
      <Facts
        facts={{ business: false, house: 0, shares: false, carriedLoss: false, stops: [] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={paused}
        onPause={onPause}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /remove/i }));
    expect(onPause).toHaveBeenCalledWith((paused as unknown[])[0], 'remove');
  });

  it('proposes a fact from the papers without changing it silently', () => {
    const onChange = vi.fn();
    render(
      <Facts
        facts={null}
        onChange={onChange}
        onNext={vi.fn()}
        proposals={[{ field: 'shares', value: true, labelKey: 'facts.proposal.broker' }]}
      />,
    );
    expect(screen.getByText(/from your papers/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /use this/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ shares: true }));
  });
});
