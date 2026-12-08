import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../src/forms/plugins';
import { buildManualInputs, type ManualAnswers } from '../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../fixtures/answers';

/**
 * UI-18 / P4.3-01 core regression (ported from the PM scratch validation in
 * `status/tasks/scratch/p43-salary-business-validation.test.ts`): salary plus
 * presumptive 44AD business is valid ITR-4 territory, through the real core.
 * The synthetic identity fixture is kept as-is.
 */
describe('P4.3 salary + 44AD business (UI-18 core regression)', () => {
  it('compiles the mixed-income case as ITR-4 with L1/L2/L3 passing', async () => {
    const answers: ManualAnswers = {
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
      otherRows: [{ kind: 'savings', amount: 800_000 }],
      businessKind: '44AD',
      businessName: 'Gupta General Store',
      businessNature: '09023',
      businessTurnover: 600_000_000,
      businessCash: 40_000_000,
      businessProfit: 60_000_000,
      tenIea: 'N',
    };
    const result = await compilePipeline(buildManualInputs(answers, '2026-07-15'), ALL_PLUGINS);
    const side = result.forms.new;
    expect(side.form).toBe('ITR-4');
    expect(side.runs.L1.pass).toBe(true);
    expect(side.runs.L2.pass).toBe(true);
    expect(side.runs.L3.pass).toBe(true);

    const itr4 = (side.json as { ITR: { ITR4: Record<string, unknown> } }).ITR.ITR4;
    const income = itr4.IncomeDeductions as Record<string, unknown>;
    // Gross salary ₹6,00,000 less ₹75,000 standard deduction, with professional tax ₹2,500.
    expect(income.IncomeFromSal).toBe(525_000);
    expect(income.IncomeFromBusinessProf).toBe(600_000);
    expect(income.GrossTotIncome).toBe(1_133_000);
    expect(itr4.ScheduleBP).toBeTruthy();
  });
});
