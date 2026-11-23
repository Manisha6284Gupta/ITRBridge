// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Review } from '../../../../src/ui/scenes/review';
import { orderChapters } from '../../../../src/ui/scenes/review/contract';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';
import type { ReviewLedgerVM, ReviewRow } from '../../../../src/ui/session/vm';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const row = (over: Partial<ReviewRow> = {}): ReviewRow => ({
  id: 'salary-gross',
  labelKey: 'ledger.grossSalary',
  paise: 120000000,
  state: 'unsealed',
  ...over,
});

const chapter = (head: string, rows: ReviewRow[]): ReviewLedgerVM => ({
  head,
  chapter: head,
  rows,
});

const heads = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('[data-head]')].map((node) => node.getAttribute('data-head') ?? '');

describe('review — chapters come from the form manifest', () => {
  it('orders chapters the way the form composes them, whatever order they arrive in', () => {
    const ordered = orderChapters('ITR-1', [
      chapter('taxes', [row()]),
      chapter('salary', [row()]),
      chapter('deductions', [row()]),
    ]);

    expect(ordered.map((entry) => entry.head)).toEqual(['salary', 'deductions', 'taxes']);
  });

  it('drops chapters for heads this form does not compose', () => {
    const ordered = orderChapters('ITR-1', [
      chapter('salary', [row()]),
      chapter('businessBooks', [row()]),
    ]);

    expect(ordered.map((entry) => entry.head)).toEqual(['salary']);
  });

  it('never renders a chapter with no rows', () => {
    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[chapter('deductions', [row()]), chapter('salary', [])]}
        onEdit={vi.fn()}
      />,
    );

    expect(heads(container)).toEqual(['deductions']);
  });

  it('renders the chapters in manifest order on screen', () => {
    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[chapter('deductions', [row()]), chapter('salary', [row()])]}
        onEdit={vi.fn()}
      />,
    );

    expect(heads(container)).toEqual(['salary', 'deductions']);
  });
});

describe('review — the person’s answers', () => {
  it('lists an answer with its source and a Change control', () => {
    const onEdit = vi.fn();
    render(
      <Review
        form="ITR-1"
        chapters={[]}
        onEdit={vi.fn()}
        summaries={[
          {
            id: 'salary',
            label: 'Your salary: Acme Systems · ₹12,00,000',
            source: 'From your Form 16',
            onEdit,
          },
        ]}
      />,
    );

    expect(screen.getByText(/Acme Systems · ₹12,00,000/)).toBeTruthy();
    expect(screen.getByText('From your Form 16')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^change$/i }));
    expect(onEdit).toHaveBeenCalledWith('salary');
  });
});

describe('review — the tax change', () => {  it('writes the tax change line after a recompute', () => {
    render(
      <Review form="ITR-1" chapters={[]} taxChangePaise={100_000} onEdit={vi.fn()} />,
    );
    expect(screen.getByText(/tax changed by/i)).toBeTruthy();
  });
});

describe('review — paused sections', () => {
  it('names a paused section and links it back', () => {
    const onOpenSection = vi.fn();
    render(
      <Review
        form="ITR-1"
        chapters={[]}
        paused={[{ id: 'house', labelKey: 'section.house.title' }]}
        onOpenSection={onOpenSection}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(/paused/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /house/i }));
    expect(onOpenSection).toHaveBeenCalledWith('house');
  });
});

describe('review — sealing', () => {
  it('persists a sealed row to the store and shows it sealed', async () => {
    const { container } = render(
      <Review form="ITR-1" chapters={[chapter('salary', [row()])]} onEdit={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /this looks right/i }));

    await waitFor(() => expect(getSession().sealedRows).toContain('salary-gross'));
    await waitFor(() =>
      expect(container.querySelector('[data-row-id="salary-gross"]')?.getAttribute('data-state')).toBe(
        'sealed',
      ),
    );
  });

  it('shows a row that was sealed in an earlier visit as sealed', async () => {
    await saveSession({ sealedRows: ['salary-gross'] });

    const { container } = render(
      <Review form="ITR-1" chapters={[chapter('salary', [row()])]} onEdit={vi.fn()} />,
    );

    expect(container.querySelector('[data-row-id="salary-gross"]')?.getAttribute('data-state')).toBe(
      'sealed',
    );
  });
});

describe('review — what needs the user', () => {
  it('emits an edit event carrying the row id instead of a seal button', () => {
    const onEdit = vi.fn();
    render(
      <Review
        form="ITR-1"
        chapters={[chapter('otherSources', [row({ id: 'os-1', state: 'ask' })])]}
        onEdit={onEdit}
      />,
    );

    expect(screen.queryByRole('button', { name: /seal this row/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /answer this/i }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith('os-1');
  });

  it('keeps an ask row unsealed even when the store already lists it', async () => {
    await saveSession({ sealedRows: ['os-1'] });

    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[chapter('otherSources', [row({ id: 'os-1', state: 'ask' })])]}
        onEdit={vi.fn()}
      />,
    );

    expect(container.querySelector('[data-row-id="os-1"]')?.getAttribute('data-state')).toBe('ask');
  });
});

describe('review — a 112A row', () => {
  it('shows both dates, each as its own time element', () => {
    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[
          chapter('capGains', [
            row({
              id: '112a-1',
              labelKey: 'ledger.equityProceeds',
              dates: { acquired: '2023-05-01', transferred: '2025-11-20' },
            }),
          ]),
        ]}
        onEdit={vi.fn()}
      />,
    );

    const times = [...container.querySelectorAll('time')].map((node) => node.getAttribute('datetime'));
    expect(times).toEqual(['2023-05-01', '2025-11-20']);
  });
});

describe('review — labels', () => {
  it('resolves row labels through the copy deck, never the raw key', () => {
    const { container } = render(
      <Review form="ITR-1" chapters={[chapter('salary', [row()])]} onEdit={vi.fn()} />,
    );

    expect(container.textContent).toContain('Gross salary');
    expect(container.textContent).not.toContain('ledger.grossSalary');
  });
});
