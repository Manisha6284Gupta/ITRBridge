// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(cleanup);

const TODAY = '2026-07-01';

describe('the other-income section', () => {
  it('offers the six kinds the form has, and no winnings', () => {
    render(
      <Section
        spec={loadSection('other')}
        values={{ otherRows: [{}] }}
        onChange={() => undefined}
        onNext={() => undefined}
      />,
    );
    fireEvent.click(document.querySelector('[data-field="otherRows"] .collapsible-card__header') as HTMLElement);
    const kind = document.querySelector('[data-field="kind"] select') as HTMLSelectElement;
    const labels = [...kind.options].map((option) => option.textContent).filter(Boolean);

    expect(labels).toEqual([
      'Savings-account interest',
      'Fixed-deposit or other interest',
      'Dividend',
      'Family pension',
      'Interest on an income-tax refund',
      'Other income',
    ]);
    expect(labels.join(' ')).not.toMatch(/winnings|lottery/i);
  });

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
