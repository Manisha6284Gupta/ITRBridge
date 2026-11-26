// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoneyField } from '../../../src/ui/components/MoneyField';

afterEach(() => cleanup());

describe('MoneyField', () => {
  it('shows the rupee prefix, Indian grouping and a paper source pill', () => {
    const { container } = render(
      <MoneyField label="Gross salary" value={120000000} onChange={() => {}} source="form16" />,
    );

    expect(container.querySelector('.money-field__prefix')?.textContent).toBe('₹');
    expect((screen.getByLabelText('Gross salary') as HTMLInputElement).value).toBe('12,00,000');
    expect(screen.getByLabelText('Gross salary').getAttribute('inputmode')).toBe('numeric');
    expect(screen.getByText('From paper')).toBeTruthy();
  });

  it('marks an edited answer and reads exact rupees back as integer paise', () => {
    const onChange = vi.fn();
    render(<MoneyField label="Basic salary" value={0} onChange={onChange} source="edited" />);

    expect(screen.getByText('Edited')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Basic salary'), {
      target: { value: '12,00,000.50' },
    });
    expect(onChange).toHaveBeenCalledWith(120000050);
    expect((screen.getByLabelText('Basic salary') as HTMLInputElement).value).toBe('12,00,000.50');
  });

  it('keeps an invalid draft visible, rejects it and shows an inline error', () => {
    const onChange = vi.fn();
    render(<MoneyField label="Salary" value={10000} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Salary'), { target: { value: '12abc' } });

    expect(onChange).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Salary') as HTMLInputElement).value).toBe('12abc');
    expect(screen.getByLabelText('Salary').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Enter an amount in rupees');
  });

  it('keeps the caret at the same typed digit when grouping changes', () => {
    function Controlled() {
      const [value, setValue] = useState<number | null>(120000000);
      return <MoneyField label="Salary" value={value} onChange={setValue} />;
    }
    render(<Controlled />);
    const input = screen.getByLabelText('Salary') as HTMLInputElement;

    fireEvent.focus(input);
    fireEvent.change(input, {
      target: { value: '112,00,000', selectionStart: 1, selectionEnd: 1 },
    });

    expect(input.value).toBe('1,12,00,000');
    expect(input.selectionStart).toBe(1);
  });

  it('offers the paper value with house formatting and can dismiss the proposal', () => {
    const onUseProposal = vi.fn();
    const onDismissProposal = vi.fn();
    render(
      <MoneyField
        label="Employer TDS"
        value={10000000}
        onChange={() => {}}
        proposal={{ value: 123456700 }}
        onUseProposal={onUseProposal}
        onDismissProposal={onDismissProposal}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Use paper value ₹12,34,567/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(onUseProposal).toHaveBeenCalledWith(123456700);
    expect(onDismissProposal).toHaveBeenCalledOnce();
  });
});
