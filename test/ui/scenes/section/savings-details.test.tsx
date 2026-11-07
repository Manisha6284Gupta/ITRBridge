import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

describe('the savings details', () => {
  it('maps 80D with its senior caps', () => {
    const inputs = buildManualInputs(
      {
        ...COMPLETE_ANSWERS,
        savings80D: 3_000_000, // ₹30,000 for self and family
        savings80DSenior: 'Y',
        savings80DParents: 4_000_000, // ₹40,000 for parents
        savings80DParentsSenior: 'N',
      },
      TODAY,
    );

    // ₹30,000 allowed for the senior self/family, ₹25,000 for the parents.
    expect(inputs.manual?.deductionsOld?.['80d']).toBe(5_500_000);
    expect(inputs.deductionsDetail?.section80D).toMatchObject({
      seniorSelfFamily: 'Y',
      parentsSenior: 'N',
      eligibleAmount: 5_500_000,
    });
  });

  it('maps one donation with the address the schedule needs', () => {
    const inputs = buildManualInputs(
      {
        ...COMPLETE_ANSWERS,
        donations: [
          {
            doneeName: 'Help Trust',
            doneePan: 'AAATH1234A',
            addrDetail: '1 Road',
            city: 'Pune',
            state: 'Maharashtra',
            pinCode: '411001',
            category: '50_no_appr',
            cash: 1_000_000,
            other: 0,
          },
        ],
      },
      TODAY,
    );

    // ₹10,000 cash to one PAN: only ₹2,000 is eligible, and the 50% rate makes it ₹1,000.
    expect(inputs.manual?.deductionsOld?.['80g']).toBe(100_000);
    expect(inputs.deductionsDetail?.section80G?.[0]).toMatchObject({
      doneeName: 'Help Trust',
      doneePan: 'AAATH1234A',
      category: '50_no_appr',
      donationCash: 1_000_000,
    });
  });

  it('maps the 80DD dependent and the 80E loan', () => {
    const inputs = buildManualInputs(
      {
        ...COMPLETE_ANSWERS,
        savings80DD: 1_250_000,
        savings80DDSeverity: '2',
        savings80DDType: '2',
        savings80DDRelation: '2',
        savings80E: 500_000,
        savings80EType: 'B',
        savings80ELender: 'State Bank',
        savings80EAccount: '123',
        savings80EDate: '2020-04-01',
        savings80ETotal: 10_000_000,
        savings80EOutstanding: 4_000_000,
      },
      TODAY,
    );

    expect(inputs.deductionsDetail?.section80DD).toMatchObject({
      nature: '2',
      type: '2',
      dependentType: '2',
    });
    expect(inputs.deductionsDetail?.section80E?.[0]).toMatchObject({
      lenderName: 'State Bank',
      interest: 500_000,
    });
    expect(inputs.manual?.deductionsOld).toMatchObject({ '80dd': 1_250_000, '80e': 500_000 });
  });

  it('writes the 80D claim and its eligible amount into the old-regime file', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, savings80D: 6_000_000, savings80DSenior: 'Y' },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.old.runs.L1.pass).toBe(true);
    const itr1 = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    // The claim is ₹60,000; the law allows ₹50,000 for a senior, and the tax math uses that cap.
    expect(itr1.ITR1_IncomeDeductions.DeductUndChapVIA.Section80D).toBe(50_000);
    expect(itr1.Schedule80D.Sec80DSelfFamSrCtznHealth.EligibleAmountOfDedn).toBe(50_000);
  });
});
