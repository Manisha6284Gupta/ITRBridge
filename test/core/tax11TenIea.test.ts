import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../src/forms/plugins';
import { buildManualInputs, type ManualAnswers } from '../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../fixtures/answers';

/**
 * TAX-11: ITR-4 needs the current-year Form 10-IEA answer (B) whenever the
 * earlier-year answer (A23) is No. The new-regime side derives B = N; the
 * old-regime side writes the collected current-year facts.
 */
const businessAnswers = (over: Partial<ManualAnswers> = {}): ManualAnswers => ({
  ...COMPLETE_ANSWERS,
  salaryRows: [{
    employerName: 'Sunrise Stores',
    grossSalary: 60_000_000,
    tds: 0,
    salary17_1: 60_000_000,
    basicSalary: 30_000_000,
    perquisites17_2: 0,
    profits17_3: 0,
    exemptions: 0,
    retirementExemptions: 0,
    professionalTax: 250_000,
    entertainmentAllowance: 0,
    employerNps: 0,
    natureOfEmployment: 'OTH',
  }],
  businessKind: '44AD',
  businessName: 'Gupta General Store',
  businessNature: '09023',
  businessTurnover: 600_000_000,
  businessCash: 40_000_000,
  businessProfit: 60_000_000,
  tenIea: 'N',
  ...over,
});

const filingOf = (side: { json: unknown }): Record<string, unknown> => {
  const itr4 = (side.json as { ITR: { ITR4: Record<string, unknown> } }).ITR.ITR4;
  return itr4.FilingStatus as Record<string, unknown>;
};

describe('TAX-11 current-year Form 10-IEA (ITR-4)', () => {
  it('new regime: A23 = N derives B = N with no acknowledgement or date, no extra answer needed', async () => {
    const result = await compilePipeline(buildManualInputs(businessAnswers(), '2026-07-15'), ALL_PLUGINS);
    const side = result.forms.new;
    expect(side.form).toBe('ITR-4');
    const filing = filingOf(side);
    expect(filing.Form10IEAEarlierAYOldRegime).toBe('N');
    expect(filing.F10IEACurrAYOldRegime).toBe('N');
    expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
  });

  it('old regime: A23 = N with B = Y writes all three current-year fields', async () => {
    const answers = businessAnswers({
      tenIeaCurrAY: 'Y',
      tenIeaCurrAck: '123456789012345',
      tenIeaCurrDate: '2026-07-10',
    });
    const result = await compilePipeline(buildManualInputs(answers, '2026-07-15'), ALL_PLUGINS);
    const filing = filingOf(result.forms.old);
    expect(filing.F10IEACurrAYOldRegime).toBe('Y');
    expect(filing.F10IEAAckNoCurrAYOldTax).toBe(123456789012345);
    expect(filing.F10IEADateCurrAYOldTax).toBe('2026-07-10');
    // The new side still derives N and carries no filing details.
    const fresh = filingOf(result.forms.new);
    expect(fresh.F10IEACurrAYOldRegime).toBe('N');
    expect(fresh).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(fresh).not.toHaveProperty('F10IEADateCurrAYOldTax');
  });

  it('old regime: B = N writes no acknowledgement or date', async () => {
    const result = await compilePipeline(
      buildManualInputs(businessAnswers({ tenIeaCurrAY: 'N' }), '2026-07-15'),
      ALL_PLUGINS,
    );
    const filing = filingOf(result.forms.old);
    expect(filing.F10IEACurrAYOldRegime).toBe('N');
    expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
  });

  it('A23 = Y never gets a fabricated B on either side', async () => {
    const result = await compilePipeline(
      buildManualInputs(businessAnswers({ tenIea: 'Y' }), '2026-07-15'),
      ALL_PLUGINS,
    );
    for (const side of [result.forms.old, result.forms.new]) {
      expect(filingOf(side)).not.toHaveProperty('F10IEACurrAYOldRegime');
    }
  });
});
