// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { motionValue } from 'framer-motion';
import { describe, expect, it } from 'vitest';
import { formatRupees } from '../../../../src/ui/components/MoneyFig/format';
import { MoneyFig } from '../../../../src/ui/components/MoneyFig';

describe('formatRupees', () => {
  it('groups Indian-style from integer paise', () => {
    expect(formatRupees(123456700)).toBe('₹12,34,567');
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(100)).toBe('₹1');
    expect(formatRupees(1000000000)).toBe('₹1,00,00,000');
  });

  it('writes a negative figure with a real minus sign', () => {
    expect(formatRupees(-5000)).toBe('−₹50');
  });

  it('rounds to the rupee, and rounds away the top of the range', () => {
    expect(formatRupees(99_999_999_900)).toBe('₹99,99,99,999');
    expect(formatRupees(99_999_999_999)).toBe('₹1,00,00,00,000');
  });

  it('refuses a float instead of quietly truncating it', () => {
    expect(() => formatRupees(1.5)).toThrow(/integer paise/);
  });
});

describe('MoneyFig', () => {
  it('formats a static figure', () => {
    const { container } = render(<MoneyFig paise={123456700} />);
    expect(container.textContent).toBe('₹12,34,567');
  });

  it('renders a mid-roll float without throwing', () => {
    const { container } = render(<MoneyFig paise={motionValue(1234.56)} />);
    expect(container.textContent).toBe('₹12');
  });
});
