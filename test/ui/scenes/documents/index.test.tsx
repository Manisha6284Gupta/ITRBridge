// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Documents } from '../../../../src/ui/scenes/documents';

afterEach(cleanup);

describe('documents — one at a time', () => {
  it('shows one document and names it', () => {
    render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(screen.getAllByRole('heading').length).toBe(1);
    expect(screen.getByLabelText(/choose file/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /i don't have this/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^skip$/i })).toBeTruthy();
  });

  it('offers no dropzone-free path to a receipt: nothing is claimed before a file', () => {
    const { container } = render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(container.querySelector('[data-receipt]')).toBeNull();
  });

  it('reports what was read and offers the next document', async () => {
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: [],
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/14 figures/i)).toBeTruthy();
  });

  it('shows the refusal sentence and keeps the other two actions', async () => {
    const read = vi.fn(async () => ({
      ok: false as const,
      code: 'unreadable_document',
      reasons: ['form16.pdf: this is not a PDF we can read.'],
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/not a pdf we can read/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^skip$/i })).toBeTruthy();
  });

  it('tells skip apart from "I don\'t have this"', () => {
    const onSkip = vi.fn();
    render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={onSkip} onDone={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have this/i }));
    expect(onSkip).toHaveBeenCalledWith('absent');

    fireEvent.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(onSkip).toHaveBeenCalledWith('later');
  });

  it('names the document the data file chose, and offers its own file filter', () => {
    const { container } = render(
      <Documents kind="broker" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(container.querySelector('.document__title')?.textContent).toBe('Broker file');
    expect(container.querySelector('input[type="file"]')?.getAttribute('accept')).toBe('.xls,.xlsx');
  });
});
