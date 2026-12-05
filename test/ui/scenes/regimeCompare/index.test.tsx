// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline, type PipelineResult, type RegimeSide } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs, type ManualAnswers } from '../../../../src/ui/session/answers';
import { RegimeCompare } from '../../../../src/ui/scenes/regimeCompare';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';
import type { Regime } from '../../../../src/ui/session/vm';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(async () => {
  cleanup();
  await clearSession();
});

interface SideOptions {
  grossPaise?: number;
  standardPaise?: number;
  hraPaise?: number;
  viaPaise?: number;
  cessPaise?: number;
  interestPaise?: number;
}

const rupees = (paise: number): number => paise / 100;

const side = (
  regime: Regime,
  totalTaxPaise: number,
  {
    grossPaise = 200_000_000,
    standardPaise = regime === 'old' ? 500_000 : 750_000,
    hraPaise = regime === 'old' ? 1_000_000 : 0,
    viaPaise = regime === 'old' ? 1_500_000 : 0,
    cessPaise = 0,
    interestPaise = 0,
  }: SideOptions = {},
): RegimeSide => {
  const taxablePaise = grossPaise - viaPaise;
  const taxBeforeCessPaise = totalTaxPaise - cessPaise - interestPaise;
  const netTaxPaise = totalTaxPaise - interestPaise;
  const income = {
    GrossSalary: rupees(grossPaise + standardPaise + hraPaise),
    AllwncExemptUs10: {
      TotalAllwncExemptUs10: rupees(hraPaise),
      AllwncExemptUs10Dtls: hraPaise === 0
        ? []
        : [{ SalNatureDesc: '10(13A)', SalOthAmount: rupees(hraPaise) }],
    },
    DeductionUs16ia: rupees(standardPaise),
    ProfessionalTaxUs16iii: 0,
    IncomeFromSal: rupees(grossPaise),
    GrossTotIncomeIncLTCG112A: rupees(grossPaise),
    TotalIncome: rupees(taxablePaise),
    UsrDeductUndChapVIA: {},
    DeductUndChapVIA: { TotalChapVIADeductions: rupees(viaPaise) },
  };
  return {
    regime,
    form: 'ITR-1',
    json: {
      ITR: {
        ITR1: {
          ITR1_IncomeDeductions: income,
          ITR1_TaxComputation: {
            TotalTaxPayable: rupees(taxBeforeCessPaise),
            Rebate87A: 0,
            EducationCess: rupees(cessPaise),
            TotalIntrstPay: rupees(interestPaise),
            TotTaxPlusIntrstPay: rupees(totalTaxPaise),
          },
          TaxPaid: {
            TaxesPaid: {
              TotalTaxesPaid: 0,
              TDS: 0,
              TCS: 0,
              AdvanceTax: 0,
              SelfAssessmentTax: 0,
            },
            BalTaxPayable: rupees(totalTaxPaise),
          },
          Refund: { RefundDue: 0 },
        },
      },
    },
    reasons: [],
    totals: {
      total: netTaxPaise,
      taxableTotal: taxablePaise,
      slabTax: taxBeforeCessPaise,
      specialTaxTotal: 0,
      rebate87a: 0,
      surcharge: 0,
      cess: cessPaise,
      relief89: 0,
      special: { '111a': 0, '112a': 0, '112': 0 },
      ccd1Allowed: 0,
      warnings: [],
    },
    paid: {
      totalPaid: 0,
      taxAndInterest: totalTaxPaise,
      refundOrPayable: -totalTaxPaise,
      tds: 0,
      tcs: 0,
      advance: 0,
      selfAssessment: 0,
    },
    runs: {},
    warnings: [],
  } as unknown as RegimeSide;
};

const result = (
  oldTax: number,
  newTax: number,
  reasonCode = 'lower_total',
  oldOptions: SideOptions = {},
  newOptions: SideOptions = {},
): PipelineResult =>
  ({
    forms: {
      old: side('old', oldTax, oldOptions),
      new: side('new', newTax, newOptions),
    },
    recommended: {
      regime: reasonCode === 'belated_locked' || newTax <= oldTax ? 'new' : 'old',
      reasonCode,
    },
    warnings: [],
    alerts: [],
    prefill: { unknownKeys: [], errors: [] },
  }) as unknown as PipelineResult;

const scales = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('[data-bar]')].map((node) => node.getAttribute('data-scale') ?? '');

const rowValues = (container: HTMLElement, row: string): string[] =>
  [...container.querySelectorAll(`[data-row="${row}"] .regime__number`)].map(
    (node) => node.textContent ?? '',
  );

describe('regimeCompare — the bars', () => {
  it('scales each side horizontally against the larger tax, not against the income', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(scales(container)).toEqual(['100', '40']);
    expect(container.querySelectorAll('.regime__track')).toHaveLength(2);
    for (const bar of container.querySelectorAll('[data-bar]')) {
      expect(bar.getAttribute('style')).not.toMatch(/width|height/i);
    }
  });

  it('guards the zero case instead of producing NaN', async () => {
    await saveSession({ result: result(0, 0) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(scales(container)).toEqual(['0', '0']);
    expect(container.textContent).not.toContain('NaN');
  });
});

describe('regimeCompare — the savings and comparison table', () => {
  it('says exactly how much the new regime saves', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('.regime__savings')?.textContent).toContain(
      'New regime saves ₹60,000',
    );
  });

  it('names the old regime when it saves more', async () => {
    await saveSession({ result: result(4_000_000, 10_000_000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('.regime__savings')?.textContent).toContain(
      'Old regime saves ₹60,000',
    );
  });

  it('says when both regimes cost the same', async () => {
    await saveSession({ result: result(4_000_000, 4_000_000, 'tie_default_new') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('.regime__savings')?.textContent).toContain(
      'Both regimes cost the same',
    );
  });

  it('compares the displayed total tax, including interest and fees', async () => {
    await saveSession({
      result: result(10_000_000, 9_000_000, 'lower_total', { interestPaise: 1_000_000 }),
    });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('.regime__savings')?.textContent).toContain(
      'New regime saves ₹10,000',
    );
  });

  it('reads every comparison line from the written return in integer paise', async () => {
    await saveSession({
      result: result(
        10_000_000,
        4_000_000,
        'lower_total',
        { cessPaise: 400_000, interestPaise: 100_000 },
        { cessPaise: 160_000 },
      ),
    });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(rowValues(container, 'gross')).toEqual(['₹20,00,000', '₹20,00,000', '₹0']);
    expect(rowValues(container, 'salary')).toEqual(['₹15,000', '₹7,500', '−₹7,500']);
    expect(rowValues(container, 'via')).toEqual(['₹15,000', '₹0', '−₹15,000']);
    expect(rowValues(container, 'taxable')).toEqual(['₹19,85,000', '₹20,00,000', '₹15,000']);
    expect(rowValues(container, 'slab')).toEqual(['₹95,000', '₹38,400', '−₹56,600']);
    expect(rowValues(container, 'cessInterest')).toEqual(['₹5,000', '₹1,600', '−₹3,400']);
    expect(rowValues(container, 'total')).toEqual(['₹1,00,000', '₹40,000', '−₹60,000']);
    expect(container.querySelector('[data-regime="old"] .regime__tax')?.textContent).toContain(
      '₹1,00,000',
    );
    expect(container.querySelector('[data-regime="new"] .regime__tax')?.textContent).toContain(
      '₹40,000',
    );
    expect(container.textContent).toContain('234-I');
  });

  it('shows the section 115BAC(6) lock and prevents an old-regime choice', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000, 'belated_locked') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.textContent).toContain('115BAC(6)');
    expect((screen.getByRole('radio', { name: /old regime/i }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(container.querySelector('[data-regime="old"]')?.getAttribute('data-locked')).toBe('true');
  });

  it('puts the lock reason inside the Old card, described by the disabled radio', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000, 'belated_locked') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    const oldCard = container.querySelector('[data-regime="old"]') as HTMLElement;
    const note = oldCard.querySelector('.regime__card-lock');
    expect(note?.textContent).toContain('115BAC(6)');
    const radio = within(oldCard).getByRole('radio') as HTMLInputElement;
    expect(radio.getAttribute('aria-describedby')).toBe(note?.id);
  });

  it('does not say both regimes cost the same when the old one is locked out', async () => {
    await saveSession({ result: result(4_000_000, 4_000_000, 'belated_locked') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.textContent).not.toContain('Both regimes cost the same');
    expect(container.querySelector('[data-saving]')?.textContent).toMatch(/old regime is locked|cannot choose/i);
  });

  it('keeps the equal-cost heading when nothing is locked', async () => {
    await saveSession({ result: result(4_000_000, 4_000_000, 'tie_default_new') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('[data-saving]')?.textContent).toContain(
      'Both regimes cost the same',
    );
  });
});

describe('regimeCompare — the advice', () => {
  it('shows the reason on the recommended side only', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    const reason = container.querySelector('[data-reason]');
    expect(reason?.textContent).toMatch(/costs less tax/i);
    expect(container.querySelectorAll('[data-reason]')).toHaveLength(1);
    expect(container.querySelector('[data-regime="new"] .regime__badge')?.textContent).toBe(
      'Recommended',
    );
  });

  it('names a lock-out reason in the user’s words', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000, 'belated_locked') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('[data-reason]')?.textContent).toMatch(/filed late/i);
  });

  it('shows an unknown reason code as-is rather than hiding it', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000, 'something_new') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('[data-reason]')?.textContent).toContain('something_new');
  });
});

describe('regimeCompare — the user confirms', () => {
  it('starts with the saved regime and keeps it when going back', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000), chosenRegime: 'new' });
    const onBack = vi.fn();
    render(<RegimeCompare onNext={vi.fn()} onBack={onBack} />);

    expect((screen.getByRole('radio', { name: /new regime/i }) as HTMLInputElement).checked).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(onBack).toHaveBeenCalled();
  });

  it('pre-selects nothing, not even the recommendation', async () => {
    await saveSession({ result: result(10_000_000, 4_000_000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    expect(radios.every((radio) => radio.checked)).toBe(false);
    expect(container.querySelectorAll('[data-selected="true"]')).toHaveLength(0);
    expect((screen.getByRole('button', { name: /use this regime/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('marks the chosen card and writes the regime to the store before moving on', async () => {
    const onNext = vi.fn();
    await saveSession({ result: result(10_000_000, 4_000_000) });
    const { container } = render(<RegimeCompare onNext={onNext} />);

    fireEvent.click(screen.getByRole('radio', { name: /old regime/i }));
    expect(container.querySelector('[data-regime="old"]')?.getAttribute('data-selected')).toBe('true');
    expect(container.querySelector('[data-regime="new"]')?.getAttribute('data-selected')).toBe('false');
    const confirm = screen.getByRole('button', { name: /use this regime/i }) as HTMLButtonElement;
    await waitFor(() => expect(confirm.disabled).toBe(false));
    fireEvent.click(confirm);

    await waitFor(() => expect(getSession().chosenRegime).toBe('old'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('does not confirm a saved old regime after the late-filing lock applies', async () => {
    await saveSession({
      result: result(10_000_000, 4_000_000, 'belated_locked'),
      chosenRegime: 'old',
    });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelectorAll('[data-selected="true"]')).toHaveLength(0);
    expect((screen.getByRole('button', { name: /use this regime/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

// P1.3: a real compiled self-occupied return (Old loss of ₹2,00,000) must render
// the regime comparison instead of crashing with FormTotalsError.
describe('regimeCompare — a compiled self-occupied loss (P1.3)', () => {
  it('renders both regimes from a return with an Old house loss', async () => {
    const compiled = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          house: [{
            type: 'self_occupied' as const,
            addrDetail: '7 Hill View',
            city: 'Mumbai',
            state: 'Maharashtra',
            share: 100,
            loanPurpose: 'buy' as const,
          }],
          houseLoans: [{
            property: 1,
            lenderType: 'B' as const,
            lenderName: 'HDFC Bank',
            accountNo: 'HL123456',
            date: '2020-06-01',
            totalLoan: 40_000_000,
            outstanding: 30_000_000,
            interest: 20_000_000,
            qualifiesFor2L: 'yes' as const,
          }],
        },
        '2026-07-15',
      ),
      ALL_PLUGINS,
    );

    await saveSession({ result: compiled });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    // Both regime cards render and Old stays selectable on a timely date.
    expect(container.querySelector('[data-regime="old"]')).not.toBeNull();
    expect(container.querySelector('[data-regime="new"]')).not.toBeNull();
    const oldRadio = screen.getByRole('radio', { name: /old regime/i }) as HTMLInputElement;
    expect(oldRadio.disabled).toBe(false);
    fireEvent.click(oldRadio);
    expect(container.querySelector('[data-regime="old"]')?.getAttribute('data-selected')).toBe('true');

    // A timely date writes no 234F fee on either side.
    expect(container.textContent).not.toContain('Late filing fee');
  });
});

// P2.1-FIX-03: a compiled ITR-2 (share sales) must render the regime comparison
// instead of crashing with FormTotalsError. The reader asked the return for the
// non-existent PartB_TTI.GrossTotalIncome; the schema writes it on PartB-TI.
describe('regimeCompare — a compiled ITR-2 with share sales (P2.1)', () => {
  // The complete first-run answers of status/audit-e2e/P2.1, same shape as the
  // regression inlined in test/ui/session/answers.test.ts.
  const savedAnswers: ManualAnswers = {
    houseProperties: 0,
    pan: 'EFGPS7890K',
    revised: 'no',
    firstName: 'Karan',
    lastName: 'Singh',
    dob: '1988-02-14',
    fatherName: 'Jasbir Singh',
    email: 'karan.singh@example.com',
    mobile: '9876543214',
    residenceNo: '9 Palm Grove',
    localityOrArea: 'Indiranagar',
    cityOrTownOrDistrict: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560038',
    bankRows: [{
      accountType: 'SB',
      bankName: 'HDFC BANK',
      accountNumber: '12345678901',
      accountConfirmed: true,
      ifsc: 'HDFC0000001',
    }],
    capacity: 'S',
    place: 'Bengaluru',
    salaryRows: [{
      employerName: 'Nimbus Tech Pvt Ltd',
      grossSalary: 200_000_000,
      tds: 20_000_000,
      employerTan: 'MUMA12345B',
      salary17_1: 200_000_000,
      basicSalary: 100_000_000,
      perquisites17_2: 0,
      profits17_3: 0,
      exemptions: 0,
      retirementExemptions: 0,
      professionalTax: 250_000,
      entertainmentAllowance: 0,
      employerNps: 0,
      employerAddress: 'Nimbus House',
      employerCity: 'Bengaluru',
      employerState: 'Karnataka',
      natureOfEmployment: 'OTH',
    }],
    hraReceived: 'no',
    basicPlusDa: 100_000_000,
    otherRows: [{ kind: 'savings', amount: 1_200_000 }],
    shareSales: [
      {
        name: 'Infosys Limited',
        qty: '100',
        buyValue: 10_000_000,
        sellValue: 15_000_000,
        charges: 100_000,
        buyDate: '2025-10-01',
        sellDate: '2026-02-01',
      },
      {
        name: 'Reliance Industries Limited',
        qty: '100',
        buyValue: 20_000_000,
        sellValue: 30_000_000,
        charges: 200_000,
        buyDate: '2023-05-01',
        sellDate: '2026-02-01',
      },
    ],
    savingsHasInvestments: 'no',
    savingsHasInterest: 'yes',
    savingsInterest: 1_200_000,
    savingsHas80D: 'no',
    savingsHas80DDB: 'no',
    savingsHas80E: 'no',
    savingsHasDisability: 'no',
    savingsHasDonations: 'no',
  };

  it('renders both regimes from a return with share sales', async () => {
    const compiled = await compilePipeline(
      buildManualInputs(savedAnswers, '2026-07-15'),
      ALL_PLUGINS,
    );
    expect(compiled.forms.old.form).toBe('ITR-2');

    await saveSession({ result: compiled });
    // The read runs synchronously during render: before the fix the render
    // itself throws, and this test fails with the exact FormTotalsError
    // sentence "Ledger: the form has no PartB_TTI.GrossTotalIncome."
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    // After the fix both regime cards render.
    expect(container.querySelector('[data-regime="old"]')).not.toBeNull();
    expect(container.querySelector('[data-regime="new"]')).not.toBeNull();
  });
});
