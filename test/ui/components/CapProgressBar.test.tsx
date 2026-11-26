// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CapProgressBar } from '../../../src/ui/components/CapProgressBar';

afterEach(() => cleanup());

describe('CapProgressBar', () => {
  it('shows used and cap rupees with a scaleX fill on a fixed track', () => {
    const { container } = render(
      <CapProgressBar label="80C" usedPaise={7500000} capPaise={15000000} />,
    );

    expect(screen.getByText('80C used: ₹75,000 of ₹1,50,000')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
    expect(container.querySelector<HTMLDivElement>('.cap-progress__fill')?.style.transform).toBe('scaleX(0.5)');
    expect(container.querySelector('.cap-progress')?.getAttribute('data-tone')).toBe('seal');
  });

  it('clamps an over-cap amount to a full bar and explains the excess', () => {
    const { container } = render(
      <CapProgressBar label="80C" usedPaise={16000000} capPaise={15000000} />,
    );

    expect(container.querySelector<HTMLDivElement>('.cap-progress__fill')?.style.transform).toBe('scaleX(1)');
    expect(container.querySelector('.cap-progress')?.getAttribute('data-tone')).toBe('warn');
    expect(screen.getByText('₹10,000 above the limit. Only ₹1,50,000 can be claimed.')).toBeTruthy();
  });

  it('uses the brass tone at the exact cap and clamps negative use to zero', () => {
    const { container, rerender } = render(
      <CapProgressBar label="80C" usedPaise={15000000} capPaise={15000000} />,
    );

    expect(container.querySelector('.cap-progress')?.getAttribute('data-tone')).toBe('brass');
    expect(screen.getByText('Limit reached')).toBeTruthy();

    rerender(<CapProgressBar label="80C" usedPaise={-100} capPaise={15000000} />);
    expect(container.querySelector<HTMLDivElement>('.cap-progress__fill')?.style.transform).toBe('scaleX(0)');
  });
});
