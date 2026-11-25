// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Start } from '../../../../src/ui/scenes/start';

afterEach(cleanup);

describe('start — one question, two answers', () => {
  it('asks the question and offers both answers', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/what do you have for this year/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /i have my papers/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /i don't have them/i })).toBeTruthy();
  });

  it('shows no dropzone before a choice is made', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('takes each answer to its own branch', () => {
    const onPapers = vi.fn();
    const onEmpty = vi.fn();
    render(<Start onPapers={onPapers} onEmpty={onEmpty} />);

    fireEvent.click(screen.getByRole('button', { name: /i have my papers/i }));
    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    expect(onPapers).toHaveBeenCalledTimes(1);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });
});

describe('start — what you need', () => {
  it('shows the needs, how it works and the trust line', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/^pan$/i)).toBeTruthy();
    expect(screen.getAllByText(/form 16/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/bank details/i)).toBeTruthy();
    expect(screen.getByText(/no portal password/i)).toBeTruthy();
    expect(screen.getByText(/three steps/i)).toBeTruthy();
  });

  it('marks the papers path as recommended and names its files', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const papers = screen.getByRole('button', { name: /i have my papers/i });
    expect(container.querySelector('.start__badge')?.textContent).toMatch(/recommended/i);
    expect(papers.textContent).toMatch(/form 16/i);
    expect(papers.textContent).toMatch(/drop files or select/i);
  });

  it('gives the manual path a reassurance and a typing cue', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    const manual = screen.getByRole('button', { name: /i don't have them/i });
    expect(manual.textContent).toMatch(/no problem/i);
    expect(manual.textContent).toMatch(/start typing manually/i);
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
    const bank = screen.getByRole('button', { name: /^bank interest certificate$/i });
    const crypto = screen.getByRole('button', { name: /^crypto \/ vda transaction statement$/i });

    fireEvent.click(bank);
    expect(
      screen.getByText(/ask your bank or deposit company for the interest certificate/i),
    ).toBeTruthy();
    expect(screen.getByText(/no reader for this paper/i)).toBeTruthy();

    fireEvent.click(crypto);
    expect(screen.getByText(/this version cannot file schedule vda/i)).toBeTruthy();
    expect(screen.getByText(/not supported in this version/i)).toBeTruthy();
  });

  it('ends with the local-only promise and the how-it-works accordion', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/nothing is uploaded to any server/i)).toBeTruthy();
    expect(screen.getByText(/stays locally in this browser/i)).toBeTruthy();
    const summary = screen.getByText(/how this works/i);
    expect(summary.closest('summary')).toBeTruthy();
  });
});
