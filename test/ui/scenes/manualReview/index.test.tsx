// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManualReview } from '../../../../src/ui/scenes/manualReview';
import { toManualReviewVM } from '../../../../src/ui/scenes/manualReview/contract';
import { clearSession, saveSession } from '../../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  await clearSession();
});

describe('manualReview — what it says', () => {
  it('renders every reason the pipeline gave, in order', async () => {
    await saveSession({
      warnings: ['Compiled on the main thread: this browser has no Web Worker support.'],
    });
    render(
      <ManualReview
        reasons={['Form 16 belongs to 2018-19, not 2025-26.', 'Only one employer certificate was read.']}
        onBack={vi.fn()}
        onRestart={vi.fn()}
      />,
    );

    const items = [...document.querySelectorAll('[data-reason]')].map((node) => node.textContent);
    expect(items).toEqual([
      'Form 16 belongs to 2018-19, not 2025-26.',
      'Only one employer certificate was read.',
    ]);
  });

  it('names the file the user gave it, so the reason is traceable', async () => {
    render(
      <ManualReview reasons={['notes.txt: not a PDF, JSON or broker workbook.']} onBack={vi.fn()} onRestart={vi.fn()} />,
    );

    expect(screen.getByText(/notes\.txt/)).toBeTruthy();
  });
});

describe('manualReview — never a dead end', () => {
  it('offers both ways out: back to the answers, and a fresh start', async () => {
    const onBack = vi.fn();
    const onRestart = vi.fn();
    render(<ManualReview reasons={['Something needs your eyes.']} onBack={onBack} onRestart={onRestart} />);

    fireEvent.click(screen.getByRole('button', { name: /back to my answers/i }));
    fireEvent.click(screen.getByRole('button', { name: /start again/i }));

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('offers Reload only when it is given', async () => {
    const onReload = vi.fn();
    const { rerender } = render(
      <ManualReview
        reasons={['This part of the app failed to load.']}
        onBack={vi.fn()}
        onRestart={vi.fn()}
        onReload={onReload}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /reload/i }));
    expect(onReload).toHaveBeenCalledTimes(1);

    rerender(<ManualReview reasons={['Something needs your eyes.']} onBack={vi.fn()} onRestart={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /reload/i })).toBeNull();
  });

  it('can hand the user a copy of their answers and warnings', async () => {
    await saveSession({ door: 'papers', answers: { pan: 'ABCPE1234F' }, warnings: ['check 80G'] });
    const { container } = render(
      <ManualReview reasons={['r']} onBack={vi.fn()} onRestart={vi.fn()} />,
    );

    const link = container.querySelector('a[download]') as HTMLAnchorElement;
    const payload = JSON.parse(decodeURIComponent((link.getAttribute('href') ?? '').split(',')[1]));
    expect(payload.answers).toEqual({ pan: 'ABCPE1234F' });
    expect(payload.warnings).toContain('check 80G');
    expect(payload.door).toBe('papers');
  });
});

describe('manualReview — from a runner error', () => {
  it('turns an error envelope into reasons, with the code visible', () => {
    const vm = toManualReviewVM({
      status: 'error',
      code: 'manual_review_needed',
      reasons: ['Form 16: the assessment year is not 2025-26.'],
      warnings: [],
    });

    expect(vm.code).toBe('manual_review_needed');
    expect(vm.reasons).toEqual(['Form 16: the assessment year is not 2025-26.']);
  });
});
