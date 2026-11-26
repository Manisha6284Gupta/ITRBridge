// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { PillSelect } from '../../../src/ui/components/PillSelect';

afterEach(() => cleanup());

const OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
  { value: 'unsure', label: 'Not sure' },
] as const;

describe('PillSelect', () => {
  it('is a radiogroup with checked, selected and option test hooks', () => {
    render(<PillSelect label="Did you receive HRA?" value="no" options={OPTIONS} onChange={() => {}} />);

    expect(screen.getByRole('radiogroup', { name: 'Did you receive HRA?' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'No' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'No' }).getAttribute('data-selected')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Yes' }).getAttribute('data-selected')).toBe('false');
    expect(screen.getByRole('radio', { name: 'Yes' }).getAttribute('data-option')).toBe('yes');
    expect(screen.getByRole('radio', { name: 'No' }).querySelector('.pill-select__indicator')).toBeTruthy();
  });

  it('changes the selected option on click', () => {
    const onChange = vi.fn();
    render(<PillSelect label="Choose one" value="no" options={OPTIONS} onChange={onChange} />);

    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenCalledWith('yes');
  });

  it('moves with arrow keys, wraps at the end and moves focus with selection', () => {
    const onChange = vi.fn();
    function Controlled() {
      const [value, setValue] = useState<string>('unsure');
      return (
        <PillSelect
          label="Choose one"
          value={value}
          options={OPTIONS}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Controlled />);
    const unsure = screen.getByRole('radio', { name: 'Not sure' });
    const yes = screen.getByRole('radio', { name: 'Yes' });

    fireEvent.keyDown(unsure, { key: 'ArrowRight' });

    expect(onChange).toHaveBeenCalledWith('yes');
    expect(document.activeElement).toBe(yes);
    expect(yes.getAttribute('tabindex')).toBe('0');
  });

  it('supports Home and End without treating them as text input', () => {
    const onChange = vi.fn();
    render(<PillSelect label="Choose one" value="no" options={OPTIONS} onChange={onChange} />);
    const no = screen.getByRole('radio', { name: 'No' });

    fireEvent.keyDown(no, { key: 'Home' });
    fireEvent.keyDown(no, { key: 'End' });

    expect(onChange.mock.calls.map(([value]) => value)).toEqual(['yes', 'unsure']);
  });
});
