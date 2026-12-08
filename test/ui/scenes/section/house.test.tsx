// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs, remapHouseReferences, syncHouseInterestTotals, type HouseAnswer, type ManualAnswers } from '../../../../src/ui/session/answers';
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

const openCard = (container: HTMLElement, field: string, index = 0): void => {
  const header = container.querySelectorAll(
    `[data-field="${field}"] .collapsible-card__toggle`,
  )[index] as HTMLElement;
  if (header.getAttribute('aria-expanded') === 'false') fireEvent.click(header);
};

function HouseHarness({
  initial,
  onChange,
}: {
  initial: Partial<ManualAnswers>;
  onChange: (id: string, value: unknown, path?: string) => void;
}) {
  const [values, setValues] = useState(initial);
  return (
    <Section
      spec={loadSection('house')}
      values={values}
      onChange={(id, value, path) => {
        setValues((all) => ({ ...all, [id]: value }) as Partial<ManualAnswers>);
        onChange(String(id), value, path);
      }}
      onNext={vi.fn()}
    />
  );
}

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
    openCard(container, 'house');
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
    expect(screen.queryByRole('button', { name: /add co-owner/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /add home loan/i })).toBeNull();
    expect(
      screen.getByRole('radiogroup', { name: /does anyone else own this property/i }),
    ).toBeTruthy();
    expect(
      screen.getByRole('radiogroup', { name: /do you pay a home loan on this property/i }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /add another property/i })).toBeNull();
    expect([...container.querySelectorAll('.section__group')].some((node) => node.textContent === 'Properties')).toBe(false);
  });

  it('adds, edits and removes co-owners from the same property', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onChange = vi.fn();
    const { container } = render(
      <HouseHarness
        initial={{ house: [letOut], houseProperties: 1 }}
        onChange={onChange}
      />,
    );
    const owners = container.querySelector('[data-field="houseCoOwners"]') as HTMLElement;
    const ownersNow = () => container.querySelector('[data-field="houseCoOwners"]') as HTMLElement;

    expect(within(owners).queryByLabelText('Number of co-owners')).toBeNull();
    fireEvent.click(within(owners).getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenLastCalledWith(
      'houseCoOwners',
      [{ property: 1 }],
      'houseCoOwners',
    );

    const count = within(ownersNow()).getByLabelText('Number of co-owners') as HTMLInputElement;
    expect(count.value).toBe('1');
    fireEvent.change(count, { target: { value: '2' } });
    expect(ownersNow().querySelectorAll('.house-item')).toHaveLength(2);

    fireEvent.change(container.querySelector('#section-houseCoOwners-0-name') as HTMLInputElement, {
      target: { value: 'Anita Rao' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      'houseCoOwners',
      [expect.objectContaining({ property: 1, name: 'Anita Rao' }), { property: 1 }],
      'houseCoOwners.0.name',
    );

    fireEvent.click(
      within(ownersNow()).getAllByRole('button', { name: /remove this co-owner/i })[1],
    );
    expect(ownersNow().querySelectorAll('.house-item')).toHaveLength(1);

    fireEvent.click(within(ownersNow()).getByRole('radio', { name: 'No' }));
    expect(confirm).toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith('houseCoOwners', [], 'houseCoOwners');
    expect(ownersNow().querySelectorAll('.house-item')).toHaveLength(0);
  });

  it('opens and closes the home-loan questions from the property', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onChange = vi.fn();
    const { container } = render(
      <HouseHarness initial={{ house: [letOut], houseProperties: 1 }} onChange={onChange} />,
    );
    const loans = container.querySelector('[data-field="houseLoans"]') as HTMLElement;

    expect(container.querySelector('#section-houseLoans-0-lenderName')).toBeNull();
    fireEvent.click(within(loans).getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenLastCalledWith('houseLoans', [{ property: 1 }], 'houseLoans');
    expect(container.querySelector('#section-houseLoans-0-lenderName')).toBeTruthy();

    fireEvent.change(container.querySelector('#section-houseLoans-0-lenderName') as HTMLInputElement, {
      target: { value: 'HDFC Bank' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      'houseLoans',
      [expect.objectContaining({ property: 1, lenderName: 'HDFC Bank' })],
      'houseLoans.0.lenderName',
    );

    fireEvent.click(
      within(container.querySelector('[data-field="houseLoans"]') as HTMLElement).getByRole('radio', {
        name: 'No',
      }),
    );
    expect(confirm).toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith('houseLoans', [], 'houseLoans');
  });

  it('shows only the fields that fit the property type', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('house')} values={{ house: [{ ...letOut, type: 'self_occupied', rent: undefined, municipalTaxes: undefined }] }} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    openCard(container, 'house');
    expect(container.querySelector('[data-field="rent"]')).toBeNull();
    expect(container.querySelector('[data-field="municipalTaxes"]')).toBeNull();
    expect(container.querySelector('[data-field="loanPurpose"]')).toBeTruthy();

    rerender(
      <Section spec={loadSection('house')} values={{ house: [letOut] }} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    openCard(container, 'house');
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
    openCard(container, 'house');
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
    openCard(container, 'house');
    expect(container.querySelector('[data-field="qualifiesFor2L"]')).toBeNull();
  });

  it('accepts decimal shares and keeps co-owners under their property', () => {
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
    openCard(container, 'house');
    expect((container.querySelector('[data-field="share"] input') as HTMLInputElement).value).toBe('33.33');
    expect(container.querySelector('[data-field="houseCoOwners"] [data-field="property"]')).toBeNull();
    expect(
      (container.querySelector('[data-field="houseCoOwners"] [data-field="name"] input') as HTMLInputElement).value,
    ).toBe('Spouse');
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
    openCard(container, 'house');
    expect(container.querySelector('.collapsible-card__title')?.textContent).toContain('Property 1');
    expect(container.querySelector('.collapsible-card__meta')?.textContent).toContain('Flat 3');
    expect(container.querySelector('.collapsible-card__meta')?.textContent).toContain('Pune');
    expect(container.querySelector('[data-field="interestPaid"]')).toBeNull();
    expect(container.querySelector('.section__house-interest-total')?.textContent).toContain('15,000');
  });

  it('shows as many properties as About you says and points back there to change the count', () => {
    const onChange = vi.fn();
    const onEditHouses = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: [letOut], houseProperties: 2 }}
        onChange={onChange}
        onNext={vi.fn()}
        onEditHouses={onEditHouses}
      />,
    );
    const cards = container.querySelectorAll('[data-field="house"] .collapsible-card');

    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector('.collapsible-card__title')?.textContent).toContain(
      'Property 1 of 2',
    );
    expect(cards[1].querySelector('.collapsible-card__title')?.textContent).toContain(
      'Property 2 of 2',
    );
    expect(cards[0].querySelector('.collapsible-card__status')?.textContent).toBe('Complete');
    expect(cards[1].querySelector('.collapsible-card__status')?.textContent).toBe('Not started');
    expect(cards[0].querySelector('.collapsible-card__subtotal-note')?.textContent).toContain(
      'your 100% share',
    );
    expect(screen.queryByRole('button', { name: /add another property/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove this one/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /edit in about you/i }));
    expect(onEditHouses).toHaveBeenCalled();

    openCard(container, 'house', 1);
    fireEvent.change(container.querySelector('#section-house-1-addrDetail') as HTMLInputElement, {
      target: { value: 'Flat 4' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      'house',
      [letOut, expect.objectContaining({ addrDetail: 'Flat 4' })],
      'house.1.addrDetail',
    );
  });

  it('shows exactly the number of properties from About, with no add or remove property button', () => {
    const rows = [
      { ...letOut, addrDetail: 'One' },
      { ...letOut, addrDetail: 'Two' },
      { ...letOut, addrDetail: 'Three' },
    ];
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: rows, houseProperties: 3 }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('[data-field="house"] .collapsible-card')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /add another property/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove this one/i })).toBeNull();
  });

  it('blocks Continue until every About property has a card', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('house')}
        values={{ house: [letOut], houseProperties: 2 }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/fill all 2 property cards/i)).toBeTruthy();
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

  it('says the self-occupied interest counts in the Old regime only (UI-23)', () => {
    const selfOccupied: HouseAnswer = {
      ...letOut,
      type: 'self_occupied',
      rent: 0,
      municipalTaxes: 0,
      interestPaid: 2_500_000,
      loanPurpose: 'buy',
    };
    const { container, rerender } = render(
      <Section
        spec={loadSection('house')}
        values={{ house: [selfOccupied] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(container.querySelector('[data-insight="house"]')?.textContent).toBe(
      'NAV ₹0; 30% standard deduction ₹0; self-occupied interest ₹25,000 of ₹2,00,000 (counts in the Old regime only).',
    );

    rerender(
      <Section
        spec={loadSection('house')}
        values={{ house: [{ ...selfOccupied, interestPaid: 1_000_000, loanPurpose: undefined }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-insight="house"]')?.textContent).toBe(
      'NAV ₹0; 30% standard deduction ₹0; self-occupied interest ₹10,000 (counts in the Old regime only). Loan purpose needs review before the cap can be shown.',
    );
  });
});
