// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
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

  it('offers Nothing here applies as its own way forward', () => {
    const onNext = vi.fn();
    render(<Section spec={loadSection('savings')} values={{}} onChange={vi.fn()} onNext={onNext} />);

    fireEvent.click(screen.getByRole('button', { name: /nothing here applies/i }));

    expect(onNext).toHaveBeenCalled();
  });
});
