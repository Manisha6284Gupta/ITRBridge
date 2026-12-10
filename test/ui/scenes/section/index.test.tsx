// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { copy } from '../../../../src/ui/session/copy';
import type { ManualAnswers } from '../../../../src/ui/session/answers';
import { loadSection, parseSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const field = (id: string): HTMLElement =>
  document.querySelector(`[data-field="${id}"]`) as HTMLElement;

const openRow = (container: HTMLElement, fieldId: string, index = 0): void => {
  const header = container.querySelectorAll(
    `[data-field="${fieldId}"] .collapsible-card__toggle`,
  )[index] as HTMLElement;
  if (header.getAttribute('aria-expanded') === 'false') fireEvent.click(header);
};

describe('the one section screen', () => {
  it('renders exactly the fields the data gives, and nothing else', () => {
    const spec = loadSection('details');
    const { container } = render(
      <Section spec={spec} values={{ revised: 'yes' }} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    const labels = [...container.querySelectorAll('[data-field]')]
      .map((node) => node.getAttribute('data-field'))
      .sort();
    expect(labels).toEqual(spec.fields.map((entry) => entry.id).sort());
  });

  it('hides a field the likely form does not use, and keeps it without a form', () => {
    const { rerender } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} form="ITR-1" />,
    );
    expect(field('declarationDate')).toBeNull();

    rerender(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} form="ITR-3" />,
    );
    expect(field('declarationDate')).toBeTruthy();

    rerender(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} form={null} />,
    );
    expect(field('declarationDate')).toBeTruthy();
  });

  it('does not block on a required row field the likely form hides', () => {
    const onNext = vi.fn();
    const values: ManualAnswers = {
      pan: 'ABCPE1234F',
      salaryRows: [{ employerName: 'Acme', grossSalary: 4_500_000, tds: 0, natureOfEmployment: 'OTH' }],
    };
    const { container, rerender } = render(
      <Section
        spec={loadSection('salary')}
        values={values}
        onChange={vi.fn()}
        onNext={onNext}
        form="ITR-1"
      />,
    );
    expect(field('employerAddress')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).toHaveBeenCalled();
    expect(screen.getByText(/saved automatically in this browser/i)).toBeTruthy();

    rerender(
      <Section
        spec={loadSection('salary')}
        values={values}
        onChange={vi.fn()}
        onNext={onNext}
        form="ITR-2"
      />,
    );
    openRow(container, 'salaryRows');
    expect(field('employerAddress')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('alert').some((node) => /employer address/i.test(node.textContent ?? ''))).toBe(true);
  });

  it('shows money in rupees and hands back paise', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{}] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'salaryRows');

    fireEvent.change(field('grossSalary').querySelector('input') as HTMLInputElement, {
      target: { value: '45000' },
    });

    expect(onChange).toHaveBeenCalledWith(
      'salaryRows',
      [{ grossSalary: 4_500_000 }],
      'salaryRows.0.grossSalary',
    );
  });

  it('shows a required message beside the field after blur', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{}] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'salaryRows');
    fireEvent.blur(field('employerName').querySelector('input') as HTMLInputElement);
    expect(screen.getByText(copy('section.requiredInline'))).toBeTruthy();
  });

  it('shows where a seeded answer came from and offers a conflict', () => {
    const onUseProposal = vi.fn();
    const onDismissProposal = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ pan: 'MINE1234F' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sources={{ pan: 'form16' }}
        proposals={[{ path: 'pan', value: 'THEIRS1234F', source: 'form16' }]}
        onUseProposal={onUseProposal}
        onDismissProposal={onDismissProposal}
      />,
    );

    fireEvent.click(container.querySelector('[data-card="pan"] .details-card__toggle') as HTMLElement);
    expect(screen.getByText(copy('seed.source.form16'))).toBeTruthy();
    expect(screen.getByText(/The Form 16 says THEIRS1234F/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy('seed.use') }));
    expect(onUseProposal).toHaveBeenCalledWith('pan', 'THEIRS1234F');
    fireEvent.click(screen.getByRole('button', { name: copy('seed.keep') }));
    expect(onDismissProposal).toHaveBeenCalledWith('pan');
  });

  it('passes the answer path for a row field', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{}] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'salaryRows');
    fireEvent.change(field('employerName').querySelector('input') as HTMLInputElement, {
      target: { value: 'Acme' },
    });
    expect(onChange).toHaveBeenCalledWith(
      'salaryRows',
      [{ employerName: 'Acme' }],
      'salaryRows.0.employerName',
    );
  });

  it('starts a repeating group with one blank row and no add button', () => {
    const onChange = vi.fn();
    render(<Section spec={loadSection('salary')} values={{}} onChange={onChange} onNext={vi.fn()} />);

    expect(document.querySelectorAll('.section__row')).toHaveLength(1);
    expect(document.querySelector('.collapsible-card__title')?.textContent).toBe('Employer 1');
    expect(screen.queryByRole('button', { name: /add another employer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove this one/i })).toBeNull();

    fireEvent.change(field('employerName').querySelector('input') as HTMLInputElement, {
      target: { value: 'Acme' },
    });
    expect(onChange).toHaveBeenCalledWith(
      'salaryRows',
      [{ employerName: 'Acme' }],
      'salaryRows.0.employerName',
    );
  });

  it('keeps another row visible but enables it only once the last one is complete', () => {
    const complete = { employerName: 'Acme', grossSalary: 4_500_000, tds: 0, natureOfEmployment: 'OTH' as const };
    const { rerender } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'Acme' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        form="ITR-1"
      />,
    );
    expect((screen.getByRole('button', { name: /add another employer/i }) as HTMLButtonElement).disabled).toBe(true);

    rerender(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [complete] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        form="ITR-1"
      />,
    );
    expect((screen.getByRole('button', { name: /add another employer/i }) as HTMLButtonElement).disabled).toBe(false);

    rerender(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [complete, {}] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        form="ITR-1"
      />,
    );
    expect((screen.getByRole('button', { name: /add another employer/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelectorAll('.section__row')).toHaveLength(2);
    expect([...document.querySelectorAll('.collapsible-card__title')].map((node) => node.textContent)).toEqual([
      'Acme',
      'Another employer 2',
    ]);
  });

  it('shows a stored amount as the rupees the person typed', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ grossSalary: 4_500_000 }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'salaryRows');

    const input = field('grossSalary').querySelector('input') as HTMLInputElement;
    // Stored as paise; shown as the rupees the person typed.
    expect(input.value).toBe('45,000');
  });

  it('shows a choice by its name, not its code', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);

    const select = field('capacity').querySelector('select') as HTMLSelectElement;
    const labels = [...select.options].map((option) => option.textContent);
    expect(labels).toContain(copy('q.capacity.self'));
    expect(labels).not.toContain('S');
  });

  it('offers no Continue when the section has nothing to ask', () => {
    // A section with no fields must not mark itself done by showing a Continue. No shipped data
    // file is empty now; the check keeps that rule for the next one that arrives empty.
    const empty = { ...loadSection('losses'), fields: [] };
    render(<Section spec={empty} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /continue/i })).toBeNull();
    expect(screen.getByText(copy('section.nothingYet'))).toBeTruthy();
  });

  it('goes back when there is a screen behind it', () => {
    const onBack = vi.fn();
    render(
      <Section
        spec={loadSection('salary')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        onBack={onBack}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('says an amount is not a number instead of storing it', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{}] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'salaryRows');

    fireEvent.change(field('grossSalary').querySelector('input') as HTMLInputElement, {
      target: { value: '4o' },
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(copy('section.badAmount'))).toBeTruthy();
  });
});

describe('required answers cannot be skipped', () => {
  const clickContinue = (): void => {
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  };

  it('blocks Continue and names every empty required field once the section is started', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ grossSalary: 4_500_000 }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );

    clickContinue();

    expect(onNext).not.toHaveBeenCalled();
    const message = screen.getByText(/please fill in/i).textContent ?? '';
    for (const key of [
      'q.employerName',
      'q.employerAddress',
      'q.employerCity',
      'q.employerState',
      'q.natureOfEmployment',
    ] as const) {
      expect(message).toContain(copy(key));
    }
  });

  it('lets an untouched section mean "nothing to add"', () => {
    const onNext = vi.fn();
    render(<Section spec={loadSection('salary')} values={{}} onChange={vi.fn()} onNext={onNext} />);

    clickContinue();

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('never lets the one section that is always needed pass empty', () => {
    const onNext = vi.fn();
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={onNext} />);

    clickContinue();

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.pan'));
  });

  it('checks the required fields inside a row the person added', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('house')}
        values={{ house: [{}] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );

    clickContinue();

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i)).toBeTruthy();
  });

  it('asks the Form 10-IEA question where a business return is being filled', () => {
    const onNext = vi.fn();
    const answers = {
      businessKind: '44AD' as const,
      businessName: 'Acme Traders',
      businessNature: '09022',
      businessTurnover: 100_000,
      businessProfit: 8_000,
      noBooksSundryDebtors: 0,
      noBooksSundryCreditors: 0,
      noBooksStockInTrade: 0,
      noBooksCashBalance: 0,
    };
    const { rerender } = render(
      <Section spec={loadSection('business')} values={answers} onChange={vi.fn()} onNext={onNext} />,
    );

    clickContinue();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.tenIea'));

    // An earlier-year No asks the separate current-year question (TAX-11).
    rerender(
      <Section
        spec={loadSection('business')}
        values={{ ...answers, tenIea: 'N' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    clickContinue();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.tenIeaCurrAY'));

    rerender(
      <Section
        spec={loadSection('business')}
        values={{ ...answers, tenIea: 'N', tenIeaCurrAY: 'N' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    clickContinue();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('asks for the acknowledgement and date only when this year\'s Form 10-IEA is Yes', () => {
    const onNext = vi.fn();
    const base = {
      businessKind: '44AD' as const,
      businessName: 'Acme Traders',
      businessNature: '09022',
      businessTurnover: 100_000,
      businessProfit: 8_000,
      noBooksSundryDebtors: 0,
      noBooksSundryCreditors: 0,
      noBooksStockInTrade: 0,
      noBooksCashBalance: 0,
      tenIea: 'N' as const,
      tenIeaCurrAY: 'Y' as const,
    };
    const { rerender } = render(
      <Section spec={loadSection('business')} values={base} onChange={vi.fn()} onNext={onNext} />,
    );

    clickContinue();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.tenIeaCurrAck'));

    rerender(
      <Section
        spec={loadSection('business')}
        values={{ ...base, tenIeaCurrAck: '123456789012345' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    clickContinue();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.tenIeaCurrDate'));

    rerender(
      <Section
        spec={loadSection('business')}
        values={{ ...base, tenIeaCurrAck: '123456789012345', tenIeaCurrDate: '2026-07-10' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    clickContinue();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('section labels and formats', () => {
  it('breaks a long form into plain groups', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    for (const key of [
      'section.details.group.you',
      'section.details.group.contact',
      'section.details.group.address',
      'section.details.group.bank',
      'section.details.group.declaration',
    ] as const) {
      expect(screen.getByRole('heading', { name: copy(key) })).toBeTruthy();
    }
  });

  it('marks a required field quietly, with Required in its readable name', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    const pan = field('pan').querySelector('input') as HTMLInputElement;
    expect(pan.getAttribute('aria-required')).toBe('true');
    expect(screen.getByLabelText(/PAN.*Required/i)).toBe(pan);
    expect(document.querySelector('.section__need[data-required="no"]')).toBeNull();

    const middle = field('middleName').querySelector('input') as HTMLInputElement;
    expect(middle.getAttribute('aria-required')).toBe('false');
  });

  it('shows a plain message for a short mobile and keeps the value', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{ mobile: '12345' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const mobile = field('mobile').querySelector('input') as HTMLInputElement;
    fireEvent.blur(mobile);
    expect(screen.getByText(/10 digits/i)).toBeTruthy();
    expect(mobile.value).toBe('12345');
  });

  it('shows a plain message for a bad email and a bad PAN', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{ email: 'not-an-email', pan: 'ABC123' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const email = field('email').querySelector('input') as HTMLInputElement;
    fireEvent.blur(email);
    expect(screen.getByText(/valid email/i)).toBeTruthy();

    const pan = field('pan').querySelector('input') as HTMLInputElement;
    fireEvent.blur(pan);
    expect(screen.getByText(/PAN like/i)).toBeTruthy();
  });

  it('shows the source and why for a section that came from papers', () => {
    render(
      <Section
        spec={loadSection('salary')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        whyKey="journey.why.salary"
        source="papers"
      />,
    );
    expect(screen.getByText(/from your papers/i)).toBeTruthy();
    expect(screen.getByText(/why we ask/i)).toBeTruthy();
  });

  it('holds Continue on a wrong PAN instead of passing it on', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('details')}
        values={{ pan: 'ABC123' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(copy('section.badPan'))).toBeTruthy();
    expect(
      (field('pan').querySelector('input') as HTMLInputElement).getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('moves between the answers under the same point', () => {
    const onOpen = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        steps={{
          labelKey: 'journey.point.income',
          items: [
            { id: 'salary', labelKey: 'section.salary.title', state: 'done', current: true },
            { id: 'other', labelKey: 'section.other.title', state: 'open', current: false },
          ],
          onOpen,
        }}
      />,
    );

    expect(
      container.querySelector('.section-steps__item[aria-current="step"]')?.textContent,
    ).toContain(copy('section.salary.title'));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(copy('section.other.title')) }));
    expect(onOpen).toHaveBeenCalledWith('other');
  });

  it('wraps the section chips on a phone-width screen so no chip is clipped', () => {
    // jsdom has no layout and does not apply media queries, so the honest check is the
    // stylesheet contract (the same way the theme tests assert styles): at phone width
    // the chip list must wrap instead of running past the right edge.
    const css = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');
    const phone = [...css.matchAll(/@media \(max-width: 48rem\) \{([\s\S]*?)\n\}/g)]
      .map((match) => match[1])
      .find((block) => block.includes('.section-steps__list')) ?? '';

    expect(phone).toMatch(/\.section-steps__list\s*\{[^}]*flex-wrap:\s*wrap;/);
  });

  it('marks empty required fields and announces the error', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(
      (field('pan').querySelector('input') as HTMLInputElement).getAttribute('aria-invalid'),
    ).toBe('true');
  });

  it('checks PIN, IFSC and a future date on blur', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{ pinCode: '123', bankRows: [{ ifsc: 'BAD' }], dob: '2999-01-01' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const pin = field('pinCode').querySelector('input') as HTMLInputElement;
    fireEvent.blur(pin);
    expect(screen.getByText(copy('section.badPin'))).toBeTruthy();

    const ifsc = field('ifsc').querySelector('input') as HTMLInputElement;
    fireEvent.blur(ifsc);
    expect(screen.getByText(copy('section.badIfsc'))).toBeTruthy();

    const dob = field('dob').querySelector('input') as HTMLInputElement;
    fireEvent.blur(dob);
    expect(screen.getByText(copy('section.futureDate'))).toBeTruthy();
  });

  it('requires an employer TAN only when tax was deducted', () => {
    const { rerender } = render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'A', grossSalary: 100, tds: 100 }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.employerTan'));

    rerender(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'A', grossSalary: 100, tds: 0 }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).not.toContain(copy('q.employerTan'));
  });

  it('asks for the employer tax before the section can continue', () => {
    render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'A', grossSalary: 100 }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.employerTds'));
  });

  it('hides a field until its gate says yes', () => {
    const spec = parseSection({
      id: 'details',
      titleKey: 'section.details.title',
      appliesTo: ['ITR-1'],
      canBeEmpty: false,
      fields: [
        { id: 'revised', labelKey: 'q.revised', kind: 'choice', options: [{ value: 'yes', labelKey: 'q.revised.yes' }] },
        { id: 'pan', labelKey: 'q.pan', kind: 'text', visibleWhen: { field: 'revised', equals: 'yes' } },
      ],
    });
    const { rerender } = render(<Section spec={spec} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(document.querySelector('[data-field="pan"]')).toBeNull();
    rerender(<Section spec={spec} values={{ revised: 'yes' }} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(document.querySelector('[data-field="pan"]')).not.toBeNull();
  });

  it('requires a dependent field when a money answer is positive', () => {
    const spec = parseSection({
      id: 'details',
      titleKey: 'section.details.title',
      appliesTo: ['ITR-1'],
      canBeEmpty: false,
      fields: [
        { id: 'grossSalary', labelKey: 'q.grossSalary', kind: 'money' },
        { id: 'employerName', labelKey: 'q.employerName', kind: 'text', requiredWhenPositive: 'grossSalary' },
      ],
    });
    render(<Section spec={spec} values={{ grossSalary: 100 }} onChange={vi.fn()} onNext={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.employerName'));
  });

  it('blocks a partial or blank added row and skips a hidden required field', () => {
    const spec = parseSection({
      id: 'paid',
      titleKey: 'section.paid.title',
      appliesTo: ['ITR-1'],
      canBeEmpty: true,
      fields: [
        {
          id: 'tdsRows',
          labelKey: 'q.otherTds',
          kind: 'rows',
          rowTitleKey: 'section.paid.anotherTds',
          rowRequired: ['deductorTan'],
          fields: [
            { id: 'deductorName', labelKey: 'q.deductorName', kind: 'text' },
            { id: 'deductorTan', labelKey: 'q.deductorTan', kind: 'text' },
            {
              id: 'grossAmount',
              labelKey: 'q.tdsGross',
              kind: 'money',
              required: true,
              visibleWhen: { field: 'deductorName', equals: 'X' },
            },
          ],
        },
      ],
    });

    const { rerender } = render(
      <Section spec={spec} values={{ tdsRows: [{ deductorName: 'A' }] }} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.deductorTan'));

    const onNext = vi.fn();
    rerender(<Section spec={spec} values={{ tdsRows: [{}] }} onChange={vi.fn()} onNext={onNext} />);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.deductorTan'));
  });

  it('does not format-check a hidden field', () => {
    const spec = parseSection({
      id: 'salary',
      titleKey: 'section.salary.title',
      appliesTo: ['ITR-1'],
      canBeEmpty: true,
      fields: [
        { id: 'revised', labelKey: 'q.revised', kind: 'choice', options: [{ value: 'yes', labelKey: 'q.revised.yes' }] },
        { id: 'pan', labelKey: 'q.pan', kind: 'text', format: 'pan', visibleWhen: { field: 'revised', equals: 'yes' } },
      ],
    });
    const onNext = vi.fn();
    render(<Section spec={spec} values={{ pan: 'BAD' }} onChange={vi.fn()} onNext={onNext} />);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(copy('section.badPan'))).toBeNull();
  });

  it('checks a TAN in the paid rows', () => {
    const { container } = render(
      <Section
        spec={loadSection('paid')}
        values={{ tdsRows: [{ deductorTan: 'BAD' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'tdsRows');
    const tan = document.querySelector('[data-field="deductorTan"] input') as HTMLInputElement;
    fireEvent.blur(tan);
    expect(screen.getByText(copy('section.badTan'))).toBeTruthy();
  });

  it('uses email and telephone inputs with autocomplete', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    const email = field('email').querySelector('input') as HTMLInputElement;
    const mobile = field('mobile').querySelector('input') as HTMLInputElement;
    expect(email.type).toBe('email');
    expect(email.autocomplete).toBe('email');
    expect(mobile.type).toBe('tel');
    expect(mobile.autocomplete).toBe('tel');
  });
});
