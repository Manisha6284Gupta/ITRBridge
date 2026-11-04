import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

describe('the other-income section', () => {
  it('writes the two amounts the person typed into the file, once each', async () => {
    // R2: the answers used to become scalars with no detail rows, and the engine refused the
    // whole return. The rows and the scalar now come from the same two answers.
    const result = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, otherIncome: 1_700_000, dividend: 800_000 },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.new.runs.L1.pass).toBe(true);
    expect(result.forms.new.runs.L2.pass).toBe(true);
    const itr1 = (result.forms.new.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    expect(itr1.ITR1_IncomeDeductions.IncomeOthSrc).toBe(25_000);
  });
});
