// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import type { ManualAnswers } from '../../../../src/ui/session/answers';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

afterEach(cleanup);

const TODAY = '2026-07-01';

describe('the pensioner employer type on ITR-1', () => {
  it('asks and requires employer type on ITR-1, so a pensioner can name the payer', () => {
    const row = loadSection('salary').fields.find((field) => field.id === 'salaryRows');
    const nature = row?.fields?.find((field) => field.id === 'natureOfEmployment');
    expect(nature?.appliesTo).toContain('ITR-1');
    const values: ManualAnswers = {
      pan: 'BCDPV5678G',
      salaryRows: [{ employerName: 'Central Government Pension', grossSalary: 8_400_000_00, tds: 0 }],
      basicPlusDa: undefined,
    };
    const onNext = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={values}
        form="ITR-1"
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(container.querySelector('[data-field="salaryRows"] .collapsible-card__toggle') as HTMLElement);
    expect(document.querySelector('[data-field="natureOfEmployment"] select')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.natureOfEmployment'));
  });
});

describe('the pensioner return writes its employer category', () => {
  it('compiles a central-government pensioner on ITR-1 with EmployerCategory PE', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          employerName: 'Central Government Pension',
          employerCity: 'Chennai',
          employerState: 'Tamil Nadu',
          natureOfEmployment: 'PE',
        },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.old.form).toBe('ITR-1');
    const itr1 = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    expect(itr1.PersonalInfo.EmployerCategory).toBe('PE');
  });
});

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

  it('caps employer NPS at 14% for a government employer and 10% for a private one', async () => {
    const gov = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, employerNps: 1_000_000, basicPlusDa: 6_000_000, natureOfEmployment: 'CGOV' },
        TODAY,
      ),
      ALL_PLUGINS,
    );
    const priv = await compilePipeline(
      buildManualInputs(
        { ...COMPLETE_ANSWERS, employerNps: 1_000_000, basicPlusDa: 6_000_000, natureOfEmployment: 'OTH' },
        TODAY,
      ),
      ALL_PLUGINS,
    );
    expect(gov.forms.old.totals.warnings.join(' ')).toMatch(/14%/);
    expect(priv.forms.old.totals.warnings.join(' ')).toMatch(/10%/);
  });

  it('asks for the employer TAN, tax, extra salary deductions and HRA', () => {
    const spec = loadSection('salary');
    const rowFields = spec.fields
      .find((field) => field.id === 'salaryRows')
      ?.fields?.map((field) => String(field.id));
    for (const id of [
      'employerTan',
      'tds',
      'basicSalary',
      'professionalTax',
      'entertainmentAllowance',
      'employerNps',
    ]) {
      expect(rowFields).toContain(id);
    }
    expect(spec.fields.map((field) => String(field.id))).toContain('hraReceived');
    expect(copy('q.exemptions')).toMatch(/other than HRA/i);
  });

  it('shows the HRA fields only after the gate says yes', () => {
    const { rerender } = render(
      <Section spec={loadSection('salary')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(document.querySelector('[data-field="hraActual"]')).toBeNull();
    rerender(
      <Section
        spec={loadSection('salary')}
        values={{ hraReceived: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(document.querySelector('[data-field="hraActual"]')).not.toBeNull();
  });

  it('shows the employer type by name, never its code', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ natureOfEmployment: 'OTH' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('[data-field="salaryRows"] .collapsible-card__toggle') as HTMLElement);
    const select = container.querySelector(
      '[data-field="natureOfEmployment"] select',
    ) as HTMLSelectElement;
    const labels = [...select.options].map((option) => option.textContent);

    expect(labels).toContain('Others');
    expect(labels).not.toContain('OTH');
  });

  it('keeps one compact header row, one HRA heading and an arrow footer', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        onBack={vi.fn()}
        whyKey="journey.why.salary"
      />,
    );
    const next = container.querySelector('.section__next') as HTMLButtonElement;

    expect(container.querySelector('.section')?.getAttribute('data-section')).toBe('salary');
    expect(container.querySelector('.section__why summary .icon')).toBeTruthy();
    expect(screen.getAllByText(copy('section.salary.group.hra'))).toHaveLength(1);
    expect(container.querySelector('.section__actions .section__back')).toBeTruthy();
    expect(next.textContent).toContain(copy('action.continue'));
    expect(next.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  it('puts the delete icon in each employer header, not at the card foot', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'A' }, { employerName: 'B' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(
      container.querySelectorAll('[data-field="salaryRows"] .collapsible-card__remove'),
    ).toHaveLength(2);
    expect(container.querySelector('[data-field="salaryRows"] .section__remove')).toBeNull();
  });
});
