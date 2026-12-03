// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { sectionIssues } from '../../../../src/ui/session/checks';
import { loadSection } from '../../../../src/ui/session/sections';
import type { ManualAnswers } from '../../../../src/ui/session/answers';

afterEach(cleanup);

const salary: ManualAnswers = {
  pan: 'ABCPE1234F',
  salaryRows: [{
    employerName: 'Employer 1',
    grossSalary: 1_200_000_00,
    tds: 0,
    exemptions: 0,
    retirementExemptions: 5_000_000_00,
    employerNps: 100_00,
    natureOfEmployment: 'PE',
  }],
  basicPlusDa: undefined,
};

const FACTS = {
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
} as const;

describe('section Continue checks', () => {
  it('shows every salary issue at 390, blocks Continue and focuses the first field', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    const onNext = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={salary}
        form="ITR-1"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('salary', salary)}
      />,
    );
    const next = container.querySelector('.section__next') as HTMLButtonElement;

    fireEvent.click(next);

    const expected = sectionIssues('salary', salary);
    expect(expected.length).toBeGreaterThan(1);
    for (const issue of expected) {
      expect(screen.getByText(issue.message)).toBeTruthy();
    }
    expect(onNext).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement?.id).toBe(
      `section-${expected[0].fieldId?.split('.').join('-')}`,
    ));
  });

  it('checks a seeded TDS amount that has no visible row', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = { otherTds: 100_00 };
    const { container } = render(
      <Section
        spec={loadSection('paid')}
        values={values}
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('paid', values)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    expect(screen.getByText(sectionIssues('paid', values)[0].message)).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('blocks an empty business section with the approved business sentence', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = {};
    const facts = { ...FACTS, business: true };
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={values}
        form="ITR-4"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('business', values, facts)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    const alerts = screen.getAllByRole('alert').map((node) => node.textContent ?? '').join(' ');
    expect(alerts).toContain(
      'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
    );
    expect(alerts).not.toContain('Please fill in these before you continue');
    expect(onNext).not.toHaveBeenCalled();
  });

  it('blocks an empty business section for a professional with the same sentence', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = {};
    const facts = { ...FACTS, professional: true };
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={values}
        form="ITR-4"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('business', values, facts)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    const alerts = screen.getAllByRole('alert').map((node) => node.textContent ?? '').join(' ');
    expect(alerts).toContain(
      'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
    );
    expect(alerts).not.toContain('Please fill in these before you continue');
    expect(onNext).not.toHaveBeenCalled();
  });

  it('keeps the required-field prompt for a started business section', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = { businessKind: '44AD' };
    const facts = { ...FACTS, business: true };
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={values}
        form="ITR-4"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('business', values, facts)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    const alerts = screen.getAllByRole('alert').map((node) => node.textContent ?? '').join(' ');
    expect(alerts).toContain('Please fill in these before you continue');
    expect(alerts).not.toContain(
      'You said you have business or professional income, but the business screen has no answer.',
    );
    expect(onNext).not.toHaveBeenCalled();
  });

  it('blocks an empty salary section when the facts say there is a salary', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = {};
    const facts = { ...FACTS, salary: true };
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={values}
        form="ITR-1"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('salary', values, facts)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    expect(
      screen.getByText(
        'You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact.',
      ),
    ).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('lets Continue pass once the rules are fixed', () => {
    const onNext = vi.fn();
    const fixed: ManualAnswers = {
      ...salary,
      basicPlusDa: 6_000_000_00,
      salaryRows: [{ ...salary.salaryRows![0], exemptions: 5_000_000_00 }],
    };
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={fixed}
        form="ITR-1"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('salary', fixed)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('lets Continue pass on ITR-1 once the employer type is answered', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = {
      pan: 'ABCPE1234F',
      salaryRows: [{
        employerName: 'Employer 1',
        grossSalary: 1_200_000_00,
        tds: 0,
        exemptions: 0,
        retirementExemptions: 0,
        employerNps: 100_00,
        natureOfEmployment: 'OTH',
      }],
      basicPlusDa: 6_000_000_00,
    };
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={values}
        form="ITR-1"
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('salary', values)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('blocks Continue on an other-income row with a zero amount and names the field', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = { otherRows: [{ kind: 'savings', amount: 0 }] };
    const { container } = render(
      <Section
        spec={loadSection('other')}
        values={values}
        onChange={vi.fn()}
        onNext={onNext}
        checkIssues={() => sectionIssues('other', values)}
      />,
    );

    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);

    const alerts = screen.getAllByRole('alert').map((node) => node.textContent ?? '').join(' ');
    expect(alerts).toContain(
      'Other income row 1: the amount must be more than zero. Enter an amount or remove the row.',
    );
    expect(onNext).not.toHaveBeenCalled();
  });
});
