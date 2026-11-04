// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(cleanup);

const TODAY = '2026-07-01';

describe('the salary section', () => {
  it('compiles an ITR-2 salary with the employer detail the form needs', async () => {
    // Three houses force ITR-2, which is the form whose salary schedule needs the employer's
    // address and type -- the two facts a Form 16 does not print (E7).
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, houseProperties: 3 }, TODAY),
      ALL_PLUGINS,
    );

    expect(result.forms.old.form).toBe('ITR-2');
    expect(result.forms.old.runs.L2.pass).toBe(true);
    const itr2 = (result.forms.old.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;
    expect(itr2.ScheduleS.Salaries[0]).toMatchObject({
      NameOfEmployer: 'Acme Systems',
      NatureOfEmployment: 'OTH',
    });
  });

  it('shows the employer type by name, never its code', () => {
    const { container } = render(
      <Section spec={loadSection('salary')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const select = container.querySelector(
      '[data-field="natureOfEmployment"] select',
    ) as HTMLSelectElement;
    const labels = [...select.options].map((option) => option.textContent);

    expect(labels).toContain('Others');
    expect(labels).not.toContain('OTH');
  });
});
