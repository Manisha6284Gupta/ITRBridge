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

    expect(
      container.querySelectorAll('[data-field="house"] .section__row'),
    ).toHaveLength(1);
    const rent = container.querySelector('[data-field="rent"] input') as HTMLInputElement;
    expect(rent.value).toBe('24,000');
  });

  it('shows one blank row for each group before offering another', () => {
    const { container } = render(
      <Section spec={loadSection('house')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    for (const id of ['house', 'houseCoOwners', 'houseLoans']) {
      expect(
        container.querySelectorAll(`[data-field="${id}"] .section__row`),
        id,
      ).toHaveLength(1);
    }
    expect(screen.queryByRole('button', { name: /add another property/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove this one/i })).toBeNull();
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
    expect(onChange).toHaveBeenLastCalledWith('house', [letOut, {}], 'house');

    fireEvent.click(screen.getByRole('button', { name: /remove this one/i }));
    expect(onChange).toHaveBeenLastCalledWith('house', [], 'house');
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

  it('maps the co-owner rows and refuses shares that do not add to 100', () => {
    const inputs = buildManualInputs(
      {
        ...COMPLETE_ANSWERS,
        house: [{ ...letOut, share: 50 }],
        houseCoOwners: [{ property: 1, name: 'Spouse', pan: 'ABCDE1234F', share: 50 }],
      },
      '2026-07-01',
    );

    expect(inputs.houseProperty?.properties[0]).toMatchObject({
      sharePercent: 50,
      coOwners: [{ name: 'Spouse', pan: 'ABCDE1234F', sharePercent: 50 }],
    });
    expect(() =>
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          house: [{ ...letOut, share: 50 }],
          houseCoOwners: [{ property: 1, name: 'Spouse', share: 40 }],
        },
        '2026-07-01',
      ),
    ).toThrow(/must add to 100%/i);
  });

  it('maps several loan rows and uses their interest total', () => {
    const loan = {
      property: 1,
      lenderType: 'B' as const,
      lenderName: 'HDFC BANK',
      accountNo: 'HL1',
      date: '2020-04-01',
      totalLoan: 5_000_000,
      outstanding: 4_000_000,
      interest: 1_500_000,
      qualifiesFor2L: 'yes' as const,
    };
    const inputs = buildManualInputs(
      {
        ...COMPLETE_ANSWERS,
        house: [{ ...letOut, interestPaid: 2_500_000 }],
        houseLoans: [loan, { ...loan, accountNo: 'HL2', interest: 1_000_000 }],
      },
      '2026-07-01',
    );

    expect(inputs.houseProperty?.properties[0].loans).toHaveLength(2);
    expect(inputs.houseProperty?.properties[0].interestPaid).toBe(2_500_000);
  });

  it('compiles a 50% co-owned let-out property into the form', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          house: [{ ...letOut, share: 50 }],
          houseCoOwners: [{ property: 1, name: 'Spouse', share: 50 }],
        },
        '2026-07-01',
      ),
      ALL_PLUGINS,
    );

    const itr1 = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    const row = itr1.ITR1_IncomeDeductions.PropertyDetails[0];
    expect(row.PropCoOwnedFlg).toBe('YES');
    expect(row.AsseseeShareProperty).toBe(50);
    expect(row.CoOwners[0]).toMatchObject({ NameCoOwner: 'Spouse', PercentShareProperty: 50 });
    // The half share of ₹24,000 rent, less its 30% standard deduction.
    expect(row.Rentdetails.AnnualLetableValue).toBe(12_000);
    expect(row.Rentdetails.IncomeOfHP).toBe(8_400);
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
