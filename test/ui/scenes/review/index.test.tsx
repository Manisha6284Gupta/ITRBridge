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

  it('carries one rupee symbol on the tax-change and 80TTA notes', async () => {
    await saveSession({ chosenRegime: null, answers: { savingsInterest: 4_000_000 } });
    const { container } = render(
      <Review form="ITR-1" chapters={[]} taxChangePaise={500_000} onEdit={vi.fn()} />,
    );

    for (const note of [
      container.querySelector('[data-change="up"]'),
      container.querySelector('[data-note="80tta"]'),
    ]) {
      const text = note?.textContent ?? '';
      expect(text).not.toContain('₹₹');
      expect([...text].filter((char) => char === '₹')).toHaveLength(1);
    }
    expect(container.querySelector('[data-change="up"]')?.textContent).toContain('₹5,000');
    expect(container.querySelector('[data-note="80tta"]')?.textContent).toContain('₹40,000');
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

describe('review — the dashboard', () => {
  it('shows the five KPI figures and an accessible income chart', () => {
    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[chapter('salary', [row()])]}
        summary={{ gross: 1_200_000, deductions: 100_000, taxable: 1_100_000, tax: 50_000, paid: 20_000, refundOrPayable: -30_000 }}
        onEdit={vi.fn()}
      />,
    );
    expect(container.querySelectorAll('.review__kpi')).toHaveLength(5);
    expect(container.querySelector('.income-mix__svg')).toBeTruthy();
    expect(screen.getByText(/estimated tax \+ interest & fees/i)).toBeTruthy();
  });

  // P3.1-04: business income is its own slice of the income mix, not folded
  // into another head and not left out.
  it('shows a business segment in the income mix', () => {
    const { container } = render(
      <Review
        form="ITR-3"
        chapters={[
          chapter('businessPresumptive', [
            row({ id: 'business.total', labelKey: 'ledger.businessIncome', paise: 80_000_000 }),
          ]),
        ]}
        summary={{ gross: 85_900_000, deductions: 0, taxable: 85_900_000, tax: 0, paid: 0, refundOrPayable: 0 }}
        onEdit={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-segment="business"]')).toBeTruthy();
    expect(container.querySelector('.income-mix__legend')?.textContent).toContain('₹8,00,000');
  });

  // P1.1-01: an 80TTA/80TTB claim is old-regime only. The review must say so,
  // with the amount, whenever the *shown* regime is new — chosen or merely
  // recommended (the audit scenario: first review lands before any choice).
  it('explains an 80TTA claim on the new-regime review and stays quiet on old', async () => {
    const props = { form: 'ITR-1' as const, chapters: [chapter('salary', [row()])], onEdit: vi.fn() };
    await saveSession({ chosenRegime: null, answers: { savingsInterest: 800_000 } });
    const { rerender } = render(<Review {...props} />);
    const note = screen.getByText(/not allowed under the new regime/i);
    expect(note.textContent).toContain('8,000');

    await saveSession({ chosenRegime: 'old' });
    rerender(<Review {...props} />);
    expect(screen.queryByText(/not allowed under the new regime/i)).toBeNull();
  });

  it('stays quiet on the new-regime review when no savings interest was claimed', async () => {
    await saveSession({ chosenRegime: null });
    render(<Review form="ITR-1" chapters={[chapter('salary', [row()])]} onEdit={vi.fn()} />);
    expect(screen.queryByText(/not allowed under the new regime/i)).toBeNull();
  });

  it('switches between overview, computation, credits and regime', () => {
    const onCompare = vi.fn();
    render(
      <Review
        form="ITR-1"
        chapters={[chapter('taxes', [row({ id: 'tax.total', labelKey: 'ledger.totalTax' })]), chapter('tdsTcs', [row({ id: 'paid.total', labelKey: 'ledger.totalPaid' })])]}
        onEdit={vi.fn()}
        onCompare={onCompare}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /tax computation/i }));
    expect(screen.getByText(/total tax, interest & fees/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /tax credits/i }));
    expect(screen.getByText(/everything already paid/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /regime analyser/i }));
    fireEvent.click(screen.getByRole('button', { name: /compare old and new regimes/i }));
    expect(onCompare).toHaveBeenCalledTimes(1);
  });

  it('confirms a populated head once and stays quiet on a zero-only head', async () => {
    const { container } = render(
      <Review
        form="ITR-1"
        chapters={[
          chapter('salary', [row({ id: 'salary-zero', paise: 0 })]),
          chapter('deductions', [row({ id: 'deductions-80c', labelKey: 'ledger.sec80c', paise: 100_000 })]),
        ]}
        onEdit={vi.fn()}
      />,
    );
    const salary = container.querySelector('[data-head="salary"]') as HTMLElement;
    const deductions = container.querySelector('[data-head="deductions"]') as HTMLElement;
    expect(salary.querySelector('.review__head-confirm')).toBeNull();
    expect(deductions.querySelector('.review__head-confirm')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /this looks right/i })).toBeNull();
    fireEvent.click(deductions.querySelector('.review__head-confirm') as HTMLElement);
    await waitFor(() => expect(getSession().sealedRows).toContain('deductions-80c'));
  });
});

describe('review — sealing', () => {
  it('persists a sealed row to the store and shows it sealed', async () => {
    const { container } = render(
      <Review form="ITR-1" chapters={[chapter('salary', [row()])]} onEdit={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /confirm this head/i }));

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
