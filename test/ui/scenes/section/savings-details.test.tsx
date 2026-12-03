// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const field = (id: string): HTMLElement =>
  document.querySelector(`[data-field="${id}"]`) as HTMLElement;

describe('the savings gates', () => {
  it('asks the seven gates and shows no group until one is chosen', () => {
    render(<Section spec={loadSection('savings')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);

    for (const id of [
      'savingsHasInvestments',
      'savingsHasInterest',
      'savingsHas80D',
      'savingsHas80DDB',
      'savingsHas80E',
      'savingsHasDisability',
      'savingsHasDonations',
    ]) {
      expect(field(id)).toBeTruthy();
    }
    expect(field('savings80C')).toBeNull();
    expect(field('savingsInterest')).toBeNull();
    expect(field('savings80D')).toBeNull();
    expect(field('savings80DdbAmount')).toBeNull();
    expect(field('donations')).toBeNull();
  });

  it('shows only the group the person opened', () => {
    render(
      <Section
        spec={loadSection('savings')}
        values={{ savingsHas80DDB: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(field('savings80DdbUserType')).toBeTruthy();
    expect(field('savings80DdbDisease')).toBeTruthy();
    expect(field('savings80DdbAmount')).toBeTruthy();
    expect(field('savings80C')).toBeNull();
    expect(field('savings80D')).toBeNull();
    expect(field('savings80E')).toBeNull();
    const disease = field('savings80DdbDisease').querySelector('select') as HTMLSelectElement;
    expect(disease.options).toHaveLength(15);
  });

  it('shows Donations when the answer is Yes', () => {
    render(
      <Section
        spec={loadSection('savings')}
        values={{ savingsHasDonations: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(field('donations')).toBeTruthy();
  });

  it('requires the main amount for every gate answered Yes', () => {
    const onNext = vi.fn();
    const gates = {
      savingsHasInvestments: 'yes',
      savingsHasInterest: 'yes',
      savingsHas80D: 'yes',
      savingsHasDisability: 'yes',
      savingsHas80E: 'yes',
    } as const;
    const amounts = {
      savings80C: 0,
      savingsInterest: 0,
      savings80D: 0,
      savings80DD: 0,
      savings80U: 0,
      savings80E: 0,
    };
    const { rerender } = render(
      <Section spec={loadSection('savings')} values={gates} onChange={vi.fn()} onNext={onNext} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
    const message = screen.getByText(/please fill in these before you continue/i).textContent ?? '';
    for (const key of [
      'q.savings80C',
      'q.savingsInterest',
      'q.savings80D',
      'q.savings80DD',
      'q.savings80U',
      'q.savings80E',
    ] as const) {
      expect(message).toContain(copy(key));
    }
    expect(onNext).not.toHaveBeenCalled();

    rerender(
      <Section
        spec={loadSection('savings')}
        values={{ ...gates, ...amounts }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('offers Nothing here applies as its own way forward', () => {
    const onNext = vi.fn();
    render(<Section spec={loadSection('savings')} values={{}} onChange={vi.fn()} onNext={onNext} />);

    fireEvent.click(screen.getByRole('button', { name: /nothing here applies/i }));

    expect(onNext).toHaveBeenCalled();
  });

  // P1.1-01: the interest amount is an 80TTA/80TTB claim, and the new regime
  // allows no such deduction — the field itself must say so, loudly, at entry.
  it('warns at the interest field that the new regime deducts none of it', () => {
    render(
      <Section
        spec={loadSection('savings')}
        values={{ savingsHasInterest: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const help = field('savingsInterest').querySelector('.section__help')?.textContent ?? '';
    expect(help).toMatch(/new regime/i);
  });
});
