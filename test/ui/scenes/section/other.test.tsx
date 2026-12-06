// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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
    fireEvent.click(document.querySelector('[data-field="otherRows"] .collapsible-card__toggle') as HTMLElement);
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

  it('asks before removing a row that holds a value, and never for a blank row', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const onChange = vi.fn();
    const { rerender } = render(
      <Section
        spec={loadSection('other')}
        values={{ otherRows: [{ kind: 'savings', amount: 500_000 }] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    const remove = () =>
      document.querySelector('[data-field="otherRows"] .collapsible-card__remove') as HTMLButtonElement;

    fireEvent.click(remove());
    expect(confirm).toHaveBeenCalledWith(copy('section.removeRowConfirm'));
    expect(onChange).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(remove());
    expect(onChange).toHaveBeenCalledWith('otherRows', [], 'otherRows');

    onChange.mockClear();
    confirm.mockClear();
    rerender(
      <Section
        spec={loadSection('other')}
        values={{ otherRows: [{}] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(remove());
    expect(confirm).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith('otherRows', [], 'otherRows');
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
    // The typed dividend carries no receipt date, so rules 145/185 leave the
    // quarterly breakup short on purpose — the loud path, asserted below.
    expect(result.forms.new.runs.L2.pass).toBe(false);
    expect(result.forms.new.runs.L2.errors.join(' ')).toMatch(/quarterly breakup/);
    const itr1 = (result.forms.new.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    expect(itr1.ITR1_IncomeDeductions.IncomeOthSrc).toBe(25_000);
  });
});

describe('the other-income dividend date (FIX-07 repair)', () => {
  const openRow = () =>
    fireEvent.click(document.querySelector('[data-field="otherRows"] .collapsible-card__toggle') as HTMLElement);

  it('shows a labelled date on a dividend row only, with the fallback help text', () => {
    render(
      <Section
        spec={loadSection('other')}
        values={{ otherRows: [{ kind: 'dividend', amount: 40_000 }] }}
        onChange={() => undefined}
        onNext={() => undefined}
      />,
    );
    openRow();
    const received = document.querySelector('[data-field="receivedOn"] input') as HTMLInputElement;
    expect(received).not.toBeNull();
    const label = document.querySelector('label[data-field="receivedOn"] .section__label') as HTMLElement;
    expect(label.textContent).toContain('Received on');
    const help = document.querySelector('label[data-field="receivedOn"] .section__help') as HTMLElement;
    expect(help.textContent).toMatch(/read from your papers/i);
  });

  it('hides the date on non-dividend rows', () => {
    render(
      <Section
        spec={loadSection('other')}
        values={{ otherRows: [{ kind: 'savings', amount: 5_000 }] }}
        onChange={() => undefined}
        onNext={() => undefined}
      />,
    );
    openRow();
    expect(document.querySelector('[data-field="receivedOn"]')).toBeNull();
  });

  it('keeps the typed date through the manual path and compiles clean', async () => {
    const answers = { ...COMPLETE_ANSWERS, otherRows: [{ kind: 'dividend' as const, amount: 40_000_000, receivedOn: '2025-05-10' }] };
    // The UI answer reaches the schedule rows with its date (the ITR-2/3 breakup
    // writing itself is pinned in test/sections/otherSources/index.test.ts).
    const inputs = buildManualInputs(answers, TODAY);
    expect(inputs.otherSources?.rows).toEqual([
      { nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' },
    ]);

    const result = await compilePipeline(inputs, ALL_PLUGINS);
    expect(result.forms.new.runs.L1.pass).toBe(true);
    expect(result.forms.new.runs.L2.pass).toBe(true);
  });
});
