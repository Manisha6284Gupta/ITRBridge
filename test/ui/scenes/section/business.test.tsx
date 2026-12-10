// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs, type ManualAnswers } from '../../../../src/ui/session/answers';
import { sectionIssues } from '../../../../src/ui/session/checks';
import { likelyForm } from '../../../../src/ui/session/form';
import type { FilingFacts } from '../../../../src/ui/session/record';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(cleanup);

const TODAY = '2026-07-01';

/** ₹20,00,000 received, none of it in cash, ₹1,60,000 declared (8%, the 44AD floor is 6%). */
const BUSINESS = {
  businessKind: '44AD' as const,
  businessName: 'Acme Traders',
  businessNature: '09022',
  businessTurnover: 200_000_000,
  businessCash: 0,
  businessProfit: 16_000_000,
  // The no-accounts balance sheet is required only on the ITR-3 path; these are
  // hand-typed figures, not derived from turnover, cash or profit.
  noBooksSundryDebtors: 1_000,
  noBooksSundryCreditors: 500,
  noBooksStockInTrade: 2_000,
  noBooksCashBalance: 250,
  // ITR-4 asks for the Form 10-IEA answer; without it the form refuses.
  tenIea: 'N' as const,
};

/** A long-term share sale above the ₹1,25,000 exemption, so ITR-4 is not available. */
const SHARE_SALE = {
  name: 'Infosys Limited',
  qty: '10',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  buyValue: 20_000_000,
  sellValue: 50_000_000,
  charges: 0,
};

describe('the business section', () => {
  it('maps 44AD to the presumptive input the engine reads', () => {
    const inputs = buildManualInputs({ ...COMPLETE_ANSWERS, ...BUSINESS }, TODAY);

    expect(inputs.manual?.presumptive).toMatchObject({
      applicable: true,
      section: '44AD',
      turnover: 200_000_000,
      cashShare: 0,
      profit: 16_000_000,
      businessName: 'Acme Traders',
      businessNatureCode: '09022',
    });
  });

  it('refuses a missing business name in plain words', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE_ANSWERS, ...BUSINESS, businessName: undefined }, TODAY),
    ).toThrow(/business needs its name/i);
  });

  it('refuses a nature code that the chosen section does not allow', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE_ANSWERS, ...BUSINESS, businessNature: '14001' }, TODAY),
    ).toThrow(/not allowed under 44AD/i);
  });

  it('writes an ITR-4 for a presumptive business within the short-form limits', async () => {
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, ...BUSINESS }, TODAY),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-4');
    expect(result.forms.new.runs.L2.pass).toBe(true);
    const itr4 = (result.forms.new.json as { ITR: { ITR4: Record<string, any> } }).ITR.ITR4;
    expect(itr4.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(160_000);
    expect(itr4.ScheduleBP.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
  });

  it('reaches an ITR-3 when a share sale rules out the short form', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, ...BUSINESS, shareSales: [SHARE_SALE] },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-3');
    expect(result.forms.new.runs.L2.pass).toBe(true);
    const itr3 = (result.forms.new.json as { ITR: { ITR3: Record<string, any> } }).ITR.ITR3;
    expect(itr3.PARTA_PL.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(160_000);
    expect(itr3.PARTA_PL.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
    expect(itr3.PartA_GEN2.NatOfBus.NatureOfBusiness).toEqual([
      { Code: '09022', TradeName1: 'Acme Traders' },
    ]);
  });

  it('writes the declaration date the person typed into the ITR-3 file', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          ...BUSINESS,
          shareSales: [SHARE_SALE],
          declarationDate: '2026-08-15',
        },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-3');
    const itr3 = (result.forms.new.json as { ITR: { ITR3: Record<string, any> } }).ITR.ITR3;
    expect(itr3.Verification).toMatchObject({ Date: '2026-08-15', Place: 'Pune' });
  });

  it('falls back to the filing day when no declaration date was typed', async () => {
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, ...BUSINESS, shareSales: [SHARE_SALE] }, TODAY),
      ALL_PLUGINS,
    );

    const itr3 = (result.forms.new.json as { ITR: { ITR3: Record<string, any> } }).ITR.ITR3;
    expect(itr3.Verification.Date).toBe(TODAY);
  });

  it('does not invent a date field on an ITR-4, which has none', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, ...BUSINESS, declarationDate: '2026-08-15' },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-4');
    const itr4 = (result.forms.new.json as { ITR: { ITR4: Record<string, any> } }).ITR.ITR4;
    expect(itr4.Verification).not.toHaveProperty('Date');
  });

  it('refuses a profit below the floor in plain words', () => {
    expect(() =>
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          ...BUSINESS,
          // ₹1,000 on ₹20,00,000 is below the 6% floor; the engine would say "statutory floor".
          businessProfit: 100_000,
        },
        TODAY,
      ),
    ).toThrow(/full business return/i);
  });

  it('refuses a business that keeps account books in plain words', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE_ANSWERS, businessKind: 'books' }, TODAY),
    ).toThrow(/account books/i);
  });

  // The browser case from the tax close-out: 44AD, profit equal to turnover,
  // no losses and no special situations, so the engine chooses ITR-4. The
  // ITR-3-only no-books fields must not appear, and must not block Continue.
  const ITR4_VALUES: ManualAnswers = {
    businessKind: '44AD',
    businessName: 'Acme Traders',
    businessNature: '09022',
    businessTurnover: 200_000_000,
    businessCash: 0,
    businessProfit: 200_000_000,
    tenIea: 'N',
    tenIeaCurrAY: 'N',
  };
  const NO_BOOKS = [
    'noBooksSundryDebtors',
    'noBooksSundryCreditors',
    'noBooksStockInTrade',
    'noBooksCashBalance',
  ];

  it('hides the ITR-3-only no-books fields from a filer bound for ITR-4', () => {
    const facts: FilingFacts = {
      business: true,
      professional: false,
      salary: false,
      house: 0,
      shares: false,
      carriedLoss: false,
      stops: [],
    };
    const onNext = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={ITR4_VALUES}
        form={likelyForm(facts, {}, ITR4_VALUES)}
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('business', ITR4_VALUES, facts)}
      />,
    );

    for (const id of NO_BOOKS) {
      expect(container.querySelector(`[data-field="${id}"]`)).toBeNull();
      expect(document.getElementById(`section-${id}`)).toBeNull();
    }

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('still shows and requires the no-books fields for a carried-loss filer bound for ITR-3', () => {
    const facts: FilingFacts = {
      business: true,
      professional: false,
      salary: false,
      house: 0,
      shares: false,
      carriedLoss: true,
      stops: [],
    };
    const onNext = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={ITR4_VALUES}
        form={likelyForm(facts, {}, ITR4_VALUES)}
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('business', ITR4_VALUES, facts)}
      />,
    );

    for (const id of NO_BOOKS) {
      expect(container.querySelector(`[data-field="${id}"]`)).not.toBeNull();
    }

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);
    expect(onNext).not.toHaveBeenCalled();
  });
});
