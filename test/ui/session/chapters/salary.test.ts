import { beforeAll, describe, expect, it } from 'vitest';
import { compilePipeline, type PipelineResult } from '../../../../src/core/orchestrator';
import { FormTotalsError } from '../../../../src/core/readTotals';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { salary as salaryChapter } from '../../../../src/ui/session/chapters/salary';
import type { ChapterContext } from '../../../../src/ui/session/chapters/context';
import { toReviewLedger } from '../../../../src/ui/session/ledger';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

// The salary chapter never reads ctx; the stub only satisfies the signature.
const stubCtx: ChapterContext = {
  totals: {
    totalPaid: 0,
    taxAndInterest: 0,
    refundOrPayable: 0,
    tds: 0,
    tcs: 0,
    advance: 0,
    selfAssessment: 0,
  },
  refFor: () => undefined,
};

describe('the salary chapter on a return with no ScheduleS block', () => {
  // P2.2-FIX-06: ScheduleS is optional at the ITR-2/ITR-3 root, so a salary-less
  // return whose all-zero ScheduleS was pruned carries no block at all.
  it('returns no salary rows on ITR-2 and ITR-3', () => {
    for (const form of ['ITR-2', 'ITR-3'] as const) {
      expect(salaryChapter.read({}, form, stubCtx)).toEqual([]);
    }
  });
});

describe('a salary-less ITR-2 whose ScheduleS was pruned (P2.2)', () => {
  // The e2e audit's retired filer: other income plus one short-term share sale
  // (reason `stcg111a`) and no salary, so the writer leaves the all-zero ScheduleS
  // and the pruner removes it — the compiled root has no block at all.
  let result: PipelineResult;

  beforeAll(async () => {
    result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          employerName: undefined,
          grossSalary: undefined,
          salary17_1: undefined,
          employerAddress: undefined,
          employerCity: undefined,
          employerState: undefined,
          natureOfEmployment: undefined,
          otherIncome: 500_000,
          dividend: 200_000,
          savingsInterest: 100_000,
          shareSales: [{
            name: 'Infosys Limited',
            qty: '10',
            buyDate: '2025-01-10',
            sellDate: '2025-09-10',
            buyValue: 20_000_000,
            sellValue: 25_000_000,
            charges: 0,
          }],
        },
        TODAY,
      ),
      ALL_PLUGINS,
    );
  }, 60_000);

  it('compiles to ITR-2 whose written root really has no ScheduleS', () => {
    expect(result.forms.new.form).toBe('ITR-2');
    const root = (result.forms.new.json as { ITR: { ITR2: Record<string, unknown> } }).ITR.ITR2;
    expect('ScheduleS' in root).toBe(false);
  });

  it('builds both regime ledgers with no salary chapter', () => {
    for (const regime of ['old', 'new'] as const) {
      const ledger = toReviewLedger(result, regime);
      expect(ledger.find((entry) => entry.head === 'salary')).toBeUndefined();
    }
  });
});

describe('a present ScheduleS block is still validated', () => {
  it('throws when the block is present but carries no totals', () => {
    const read = () => salaryChapter.read({ ScheduleS: {} }, 'ITR-2', stubCtx);
    expect(read).toThrow(FormTotalsError);
    expect(read).toThrow('Ledger: the form has no TotalGrossSalary.');
  });

  it('throws the original sentence when the block is not an object', () => {
    const read = () => salaryChapter.read({ ScheduleS: 'garbage' }, 'ITR-2', stubCtx);
    expect(read).toThrow(FormTotalsError);
    expect(read).toThrow('Ledger: the form has no ScheduleS block.');
  });
});
