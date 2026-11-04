// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs, type HouseAnswer } from '../../../../src/ui/session/answers';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(cleanup);

const letOut: HouseAnswer = {
  type: 'let_out',
  rent: 2_400_000,
  municipalTaxes: 0,
  interestPaid: 0,
  addrDetail: 'Flat 3',
  city: 'Pune',
  state: 'Maharashtra',
  share: 100,
};

describe('the house section', () => {
  it('shows one block per property, with that property’s figures', () => {
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: [letOut] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('.section__row')).toHaveLength(1);
    const rent = container.querySelector('[data-field="rent"] input') as HTMLInputElement;
    expect(rent.value).toBe('24000');
  });

  it('adds an empty property row and removes one', () => {
    const onChange = vi.fn();
    render(
      <Section
        spec={loadSection('house')}
        values={{ house: [letOut] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /add another property/i }));
    expect(onChange).toHaveBeenLastCalledWith('house', [letOut, {}]);

    fireEvent.click(screen.getByRole('button', { name: /remove this one/i }));
    expect(onChange).toHaveBeenLastCalledWith('house', []);
  });

  it('compiles the property rows and reads the rent back from the file', async () => {
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, house: [letOut] }, '2026-07-01'),
      ALL_PLUGINS,
    );

    const itr1 = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    // ₹24,000 rent less the 30% standard deduction.
    expect(itr1.ITR1_IncomeDeductions.TotalIncomeChargeableUnHP).toBe(16_800);
  });

  it('caps a self-occupied loan at ₹2,00,000 when the purpose is buying', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          house: [
            {
              ...letOut,
              type: 'self_occupied',
              rent: 0,
              interestPaid: 30_000_000,
              loanPurpose: 'buy',
            },
          ],
        },
        '2026-07-01',
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.old.form).toBe('ITR-1');
    const itr1 = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    expect(itr1.ITR1_IncomeDeductions.PropertyDetails[0].Rentdetails.IntOnBorwCap).toBe(200_000);
  });
});
