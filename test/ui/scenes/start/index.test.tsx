// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Start } from '../../../../src/ui/scenes/start';

afterEach(cleanup);

describe('start — one question, two answers', () => {
  it('asks the question and offers both answers', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/what do you have for this year/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /upload your tax papers/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /fill step by step/i })).toBeTruthy();
  });

  it('shows no dropzone before a choice is made', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('opens the direct paper chooser when a return already has answers', () => {
    const onPapers = vi.fn();
    const { container } = render(
      <Start
        onPapers={onPapers}
        onEmpty={vi.fn()}
        onUpload={vi.fn()}
        allowDirectUpload
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));
    expect(onPapers).not.toHaveBeenCalled();
    expect((container.querySelector('.start__need-drawer') as HTMLDetailsElement).open).toBe(true);
    expect(container.querySelector('.start__need-file')).toBeTruthy();
    expect(screen.getByText(/add one paper to this return\. your answers stay saved/i)).toBeTruthy();
  });

  it('takes each answer to its own branch', () => {
    const onPapers = vi.fn();
    const onEmpty = vi.fn();
    render(<Start onPapers={onPapers} onEmpty={onEmpty} />);

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));

    expect(onPapers).toHaveBeenCalledTimes(1);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });
});

describe('start — what you need', () => {
  it('shows the needs, how it works and the trust line', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getAllByText(/form 16/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^pan$/i)).toBeNull();
    expect(screen.queryByText(/bank details/i)).toBeNull();
    expect(screen.getByText(/no portal password/i)).toBeTruthy();
    expect(screen.getByText(/three steps/i)).toBeTruthy();
  });

  it('marks the papers path as recommended and names its files', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const papers = screen.getByRole('button', { name: /upload your tax papers/i });
    expect(container.querySelector('.start__badge')?.textContent).toMatch(/recommended/i);
    expect(papers.textContent).toMatch(/form 16/i);
    expect(papers.textContent).toMatch(/choose files/i);
  });

  it('gives the manual path a reassurance and a typing cue', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const manual = screen.getByRole('button', { name: /fill step by step/i });
    expect(manual.textContent).toMatch(/no problem/i);
    expect(manual.textContent).toMatch(/start answering/i);
  });

  it('groups the documents under one keep-these-handy note', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/keep these handy/i)).toBeTruthy();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(4);
  });

  it('names every paper with a guide and opens its steps on click', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    for (const name of [
      /^form 16$/i,
      /^portal download$/i,
      /^broker file$/i,
      /^form 26as$/i,
      /^ais$/i,
      /^80c and 80d proofs$/i,
    ]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }

    const broker = screen.getByRole('button', { name: /^broker file$/i });
    expect(broker.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(broker);
    expect(broker.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/open your broker's reports or statements section/i)).toBeTruthy();
    fireEvent.click(broker);
    expect(screen.queryByText(/open your broker's reports or statements section/i)).toBeNull();
  });

  it('names the extra papers and says plainly which are typed or unsupported', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const homeLoan = screen.getByRole('button', { name: /^home loan interest certificate$/i });
    const foreign = screen.getByRole('button', { name: /^foreign asset \/ esop statement$/i });

    fireEvent.click(homeLoan);
    expect(
      screen.getByText(/a home-loan lender gives a yearly certificate/i),
    ).toBeTruthy();
    expect(screen.getByText(/no reader for this paper/i)).toBeTruthy();

    fireEvent.click(foreign);
    expect(screen.getByText(/this version cannot file schedule fa/i)).toBeTruthy();
    expect(screen.getByText(/not supported in this version/i)).toBeTruthy();
  });

  it('offers the reader a paper already has, instead of calling it typed', () => {
    // `bankInterest` has a reader at documents.ts:341, so the red-line rule applies: a paper that can
    // be read must never be presented as a typing job. A need that names no reader while one exists
    // is a missing-reader bug, and this screen must not say "no reader for this paper" about it.
    const { container } = render(
      <Start onPapers={vi.fn()} onEmpty={vi.fn()} onUpload={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^bank interest certificate$/i }));

    expect(container.querySelector('.start__need-file')).toBeTruthy();
    expect(screen.queryByText(/no reader for this paper/i)).toBeNull();
  });

  it('offers a reader for every kind the app can read', () => {
    // The needs list is hand-written, so a reader added to `READERS` can be missed here. This walks
    // the list and fails by name, which is the only way an omission is visible before a person hits it.
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} onUpload={vi.fn()} />);
    const readable = [
      /^form 16$/i,
      /^portal download$/i,
      /^broker file$/i,
      /^form 26as$/i,
      /^ais$/i,
      /^80c and 80d proofs$/i,
      /^bank interest certificate$/i,
    ];

    for (const name of readable) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(screen.queryByText(/no reader for this paper/i), String(name)).toBeNull();
    }
  });

  it('reads a paper from its chip and offers no second upload once it is added', async () => {
    const onUpload = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: [],
    }));
    const { container, rerender } = render(
      <Start onPapers={vi.fn()} onEmpty={vi.fn()} onUpload={onUpload} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^form 16$/i }));
    const input = container.querySelector('.start__need-file') as HTMLInputElement;
    const file = new File(['pdf'], 'form16.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(screen.getByText(/read 14 figures/i)).toBeTruthy());
    expect(onUpload).toHaveBeenCalledWith('form16', file);

    rerender(
      <Start
        onPapers={vi.fn()}
        onEmpty={vi.fn()}
        onUpload={onUpload}
        added={['form16']}
      />,
    );
    expect(screen.getByText(/added\. the figures from this paper/i)).toBeTruthy();
    expect(container.querySelector('.start__need-file')).toBeNull();
  });

  it('continues to the filled return after a direct paper read', async () => {
    const onRead = vi.fn();
    const onUpload = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'prefill.json', figures: 4, raw: {}, mapped: {}, fragments: {}, warnings: [] },
      warnings: [],
    }));
    const { container } = render(
      <Start
        onPapers={vi.fn()}
        onEmpty={vi.fn()}
        onUpload={onUpload}
        onRead={onRead}
        allowDirectUpload
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^portal download$/i }));
    fireEvent.change(container.querySelector('.start__need-file') as HTMLInputElement, {
      target: { files: [new File(['{}'], 'prefill.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1));
  });

  it('takes a file for a paper with no reader and says it is not opened', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^home loan interest certificate$/i }));
    const input = container.querySelector('.start__need-file') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['pdf'], 'homeloan.pdf', { type: 'application/pdf' })] },
    });

    expect(
      screen.getByText(/selected: homeloan\.pdf\. the app does not open this file yet/i),
    ).toBeTruthy();
    expect(container.querySelector('.start__need-file')).toBeNull();
  });

  it('offers no upload for a schedule this version refuses, and keeps an other-paper chip', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^other document$/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^foreign asset \/ esop statement$/i }));
    expect(container.querySelector('.start__need-file')).toBeNull();
  });

  it('shows one clear next action, a short walkthrough with checked numbers and no time claim', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const papers = screen.getByRole('button', { name: /upload your tax papers/i });
    const manual = screen.getByRole('button', { name: /fill step by step/i });
    expect(papers.className).toContain('start__answer');
    expect(manual.className).toContain('start__answer');
    expect(container.querySelector('.start__answer[data-door="papers"]')?.className).toContain(
      'start__answer',
    );
    const hint = container.querySelector('.start__answer[data-door="papers"] .start__answer-hint');
    expect(hint?.textContent).toMatch(/Form 16, portal prefill, broker statement/i);
    expect(screen.getByText(/₹12,50,000 salary gives a ₹75,000 standard deduction/i)).toBeTruthy();
    expect(screen.getByText(/nothing is uploaded to any server/i)).toBeTruthy();
    expect(screen.getByText(/stays locally in this browser/i)).toBeTruthy();
    expect(container.textContent).not.toMatch(/minutes?|hours?/i);
    expect((container.querySelector('.start__need-drawer') as HTMLDetailsElement).open).toBe(false);
  });

  it('states the year once and the bytes uploaded once', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);

    expect(container.querySelector('.start__ay')?.textContent).toBe('AY 2026-27');
    // The seal is the hard fact. The footer carries the promise, so the seal must not repeat it.
    expect(container.querySelector('.start__seal')?.textContent).toMatch(/0 bytes uploaded/i);
    expect(container.querySelectorAll('.start__seal').length).toBe(1);
  });
});
