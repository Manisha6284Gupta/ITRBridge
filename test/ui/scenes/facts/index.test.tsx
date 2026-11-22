// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts } from '../../../../src/ui/scenes/facts';
import { factsStop, formHints } from '../../../../src/ui/scenes/facts/contract';
import type { FilingFacts } from '../../../../src/ui/session/record';

afterEach(cleanup);

const empty: FilingFacts = { business: false, house: 0, shares: false, carriedLoss: false, stops: [] };

describe('facts — what is asked', () => {
  it('asks all four facts in data order and offers not sure', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(
      [...container.querySelectorAll('[data-fact]')].map((node) => node.getAttribute('data-fact')),
    ).toEqual(['business', 'house', 'shares', 'carriedLoss']);
    expect(screen.getByRole('group', { name: /business, freelance or professional/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /rent out|home loan/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /sell any shares or mutual funds/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /loss carried forward/i })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /not sure/i })).toHaveLength(3);
  });

  it('asks the refusals only after the person opens them', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.queryByLabelText(/crypto or virtual assets/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /some of these apply/i }));
    expect(screen.getByLabelText(/resident of india/i)).toBeTruthy();
    expect(screen.getByLabelText(/crypto or virtual assets/i)).toBeTruthy();
    expect(screen.getByLabelText(/lottery or game show/i)).toBeTruthy();
    expect(screen.getByLabelText(/farm income above/i)).toBeTruthy();
  });

  it('settles an answered card into a sentence with a Change control', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Facts facts={{ ...empty, business: true }} onChange={onChange} onNext={vi.fn()} />,
    );
    expect(screen.getByText('You have business or professional income.')).toBeTruthy();
    expect(screen.queryByText(/we will open business/i)).toBeNull();

    const card = container.querySelector('[data-fact="business"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /change/i }));
    const reopened = container.querySelector('[data-fact="business"]') as HTMLElement;
    expect(within(reopened).queryByText('You have business or professional income.')).toBeNull();
    fireEvent.click(within(reopened).getByRole('button', { name: /^yes$/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ business: true }));
  });

  it('passes the count through as a number, never a boolean', () => {
    const onChange = vi.fn();
    const { container } = render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);
    const house = container.querySelector('[data-fact="house"]') as HTMLElement;

    fireEvent.click(within(house).getByRole('button', { name: /more than two/i }));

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

    fireEvent.click(screen.getByRole('button', { name: /some of these apply/i }));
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
  it('shows a settled answer and never adds a second Continue', () => {
    render(
      <Facts
        facts={{ business: false, house: 1, shares: false, carriedLoss: false, stops: [] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={[]}
      />,
    );
    expect(screen.getByText('You own one house or flat.')).toBeTruthy();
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
