// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const field = (id: string): HTMLElement =>
  document.querySelector(`[data-field="${id}"]`) as HTMLElement;

describe('the one section screen', () => {
  it('renders exactly the fields the data gives, and nothing else', () => {
    const spec = loadSection('salary');
    const { container } = render(
      <Section spec={spec} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    const labels = [...container.querySelectorAll('[data-field]')].map((node) =>
      node.getAttribute('data-field'),
    );
    expect(labels).toEqual(spec.fields.map((entry) => entry.id));
  });

  it('shows money in rupees and hands back paise', () => {
    const onChange = vi.fn();
    render(<Section spec={loadSection('salary')} values={{}} onChange={onChange} onNext={vi.fn()} />);

    fireEvent.change(field('grossSalary').querySelector('input') as HTMLInputElement, {
      target: { value: '45000' },
    });

    expect(onChange).toHaveBeenCalledWith('grossSalary', 4_500_000);
  });

  it('shows a stored amount as the rupees the person typed', () => {
    render(
      <Section
        spec={loadSection('salary')}
        values={{ grossSalary: 4_500_000 }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const input = field('grossSalary').querySelector('input') as HTMLInputElement;
    // Stored as paise; shown as the rupees the person typed.
    expect(input.value).toBe('45000');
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
    render(<Section spec={loadSection('salary')} values={{}} onChange={onChange} onNext={vi.fn()} />);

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
        values={{ grossSalary: 4_500_000 }}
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
    const message = screen.getByText(/please fill in/i).textContent ?? '';
    expect(message).toContain(copy('q.addrDetail'));
    expect(message).toContain(copy('section.house.type'));
  });

  it('asks the Form 10-IEA question where a business return is being filled', () => {
    const onNext = vi.fn();
    const answers = {
      businessKind: '44AD' as const,
      businessName: 'Acme Traders',
      businessNature: '09022',
      businessTurnover: 100_000,
      businessProfit: 8_000,
    };
    const { rerender } = render(
      <Section spec={loadSection('business')} values={answers} onChange={vi.fn()} onNext={onNext} />,
    );

    clickContinue();
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.tenIea'));

    rerender(
      <Section
        spec={loadSection('business')}
        values={{ ...answers, tenIea: 'N' }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    clickContinue();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('section labels and formats', () => {
  it('says Required and Optional in words', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getAllByText(new RegExp(copy('section.required'), 'i')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(new RegExp(copy('section.optional'), 'i')).length).toBeGreaterThan(0);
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
});
