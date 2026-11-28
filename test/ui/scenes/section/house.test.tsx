// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs, remapHouseReferences, syncHouseInterestTotals, type HouseAnswer } from '../../../../src/ui/session/answers';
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

  it('starts with one property row and no blank optional owner or loan rows', () => {
    const { container } = render(
      <Section spec={loadSection('house')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    expect(container.querySelectorAll('[data-field="house"] .section__row')).toHaveLength(1);
    expect(container.querySelectorAll('[data-field="houseCoOwners"] .section__row')).toHaveLength(0);
    expect(container.querySelectorAll('[data-field="houseLoans"] .section__row')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /add co-owner/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /add home loan/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /add another property/i })).toBeNull();
    expect([...container.querySelectorAll('.section__group')].some((node) => node.textContent === 'Properties')).toBe(false);
  });

  it('shows only the fields that fit the property type', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('house')} values={{ house: [{ ...letOut, type: 'self_occupied', rent: undefined, municipalTaxes: undefined }] }} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(container.querySelector('[data-field="rent"]')).toBeNull();
    expect(container.querySelector('[data-field="municipalTaxes"]')).toBeNull();
    expect(container.querySelector('[data-field="loanPurpose"]')).toBeTruthy();

    rerender(
      <Section spec={loadSection('house')} values={{ house: [letOut] }} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(container.querySelector('[data-field="rent"]')).toBeTruthy();
    expect(container.querySelector('[data-field="loanPurpose"]')).toBeNull();
  });

  it('shows the self-occupied loan-purpose question only where it applies', () => {
    const loan = {
      property: 1,
      lenderType: 'B' as const,
      lenderName: 'HDFC',
      accountNo: 'HL1',
      date: '2020-01-01',
      totalLoan: 5_000_000,
      outstanding: 4_000_000,
      interest: 1_000_000,
      qualifiesFor2L: 'yes' as const,
    };
    const { container, rerender } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: [{ ...letOut, type: 'self_occupied', rent: 0 }], houseLoans: [loan] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-field="qualifiesFor2L"]')).toBeTruthy();
    expect(container.querySelector('[data-field="loanPurpose"]')).toBeNull();

    rerender(
      <Section
        spec={loadSection('house')}
        values={{ house: [letOut], houseLoans: [loan] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-field="qualifiesFor2L"]')).toBeNull();
  });

  it('accepts decimal shares and offers real property choices', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{
          house: [{ ...letOut, share: 33.33 }],
          houseCoOwners: [{ property: 1, name: 'Spouse', share: 66.67 }],
        }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    expect((container.querySelector('[data-field="share"] input') as HTMLInputElement).value).toBe('33.33');
    const property = container.querySelector('[data-field="property"] select') as HTMLSelectElement;
    expect([...property.options].map((option) => option.textContent)).toContain('Property 1 — Flat 3');
    fireEvent.change(property, { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith(
      'houseCoOwners',
      [{ property: 1, name: 'Spouse', share: 66.67 }],
      'houseCoOwners.0.property',
    );
    fireEvent.change(container.querySelector('[data-field="share"] input') as HTMLInputElement, {
      target: { value: '50.25' },
    });
    expect(onChange).toHaveBeenCalledWith('house', [{ ...letOut, share: 50.25 }], 'house.0.share');
  });

  it('calculates property interest from the loan rows and uses a useful card title', () => {
    const loan = {
      property: 1,
      lenderType: 'B' as const,
      lenderName: 'HDFC Bank',
      accountNo: 'HL1',
      date: '2020-01-01',
      totalLoan: 5_000_000,
      outstanding: 4_000_000,
      interest: 1_500_000,
      qualifiesFor2L: 'yes' as const,
    };
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: [{ ...letOut, interestPaid: 1_500_000 }], houseLoans: [loan] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('.collapsible-card__title')?.textContent).toContain('Flat 3');
    expect(container.querySelector('.collapsible-card__title')?.textContent).toContain('Pune');
    expect(container.querySelector('[data-field="interestPaid"]')).toBeNull();
    expect(container.querySelector('.section__house-interest-total')?.textContent).toContain('15,000');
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

  it('shows ownership mistakes on the page before Continue', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('house')}
        values={{ house: [{ ...letOut, share: 50 }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/add the other co-owner rows/i)).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('keeps loan interest totals and property references in sync', () => {
    const first = { ...letOut, addrDetail: 'First' };
    const second = { ...letOut, addrDetail: 'Second' };
    const loan = {
      property: 2,
      lenderType: 'B' as const,
      lenderName: 'HDFC',
      accountNo: 'HL2',
      date: '2020-01-01',
      totalLoan: 5_000_000,
      outstanding: 4_000_000,
      interest: 1_000_000,
      qualifiesFor2L: 'yes' as const,
    };
    const synced = syncHouseInterestTotals({ house: [first, second], houseLoans: [loan] });
    expect(synced.house?.[1].interestPaid).toBe(1_000_000);

    const remapped = remapHouseReferences([first, second], [second], {
      ...synced,
      houseCoOwners: [{ property: 2, name: 'Spouse', share: 50 }],
    });
    expect(remapped.houseCoOwners?.[0].property).toBe(1);
    expect(remapped.houseLoans?.[0].property).toBe(1);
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
