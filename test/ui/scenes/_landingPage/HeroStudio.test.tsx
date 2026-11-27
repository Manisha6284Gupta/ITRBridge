// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HeroStudio } from '../../../../src/ui/scenes/_landingPage/HeroStudio';

afterEach(cleanup);

describe('HeroStudio', () => {
  it('moves between paper tabs with the arrow keys', () => {
    render(<HeroStudio />);
    const form = screen.getByRole('tab', { name: /^form 16$/i });
    const prefill = screen.getByRole('tab', { name: /^portal download$/i });
    fireEvent.keyDown(form, { key: 'ArrowRight' });
    expect(prefill.getAttribute('data-selected')).toBe('true');
    expect(document.activeElement).toBe(prefill);
  });

  it('lets a visitor switch the example paper and sees the matching figures', async () => {
    render(<HeroStudio />);
    expect(screen.getByText('₹25,57,983')).toBeTruthy();
    expect(screen.getByText('Every figure keeps its source')).toBeTruthy();
    expect(screen.getByText('0 bytes leave this device')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /^ais$/i }));
    await waitFor(() => expect(screen.getByText('₹5,000')).toBeTruthy());
    expect(screen.getByText('₹12,000')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^ais$/i }).getAttribute('data-selected')).toBe('true');
  });
});
