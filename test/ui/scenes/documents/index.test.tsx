// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Documents } from '../../../../src/ui/scenes/documents';

afterEach(cleanup);

describe('documents — one at a time', () => {
  it('shows one document and names it', () => {
    const { container } = render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    // Two headings now: the batch drop's, and the paper's own. The paper's is the one named after it.
    expect(container.querySelector('.document__title')?.textContent).toBe('Form 16');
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

    const input = document.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/14 figures/i)).toBeTruthy();
  });

  it('says how many answers the paper filled', async () => {
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: [],
      seeded: 7,
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    const input = document.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'form16.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText(/7 answers filled from this paper/i)).toBeTruthy();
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

    const input = document.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/not a pdf we can read/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^skip$/i })).toBeTruthy();
  });

  it('reports a broker statement by its trades, not as zero figures', async () => {
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: {
        name: 'upstox.xlsx',
        rows: [{}, {}, {}],
        charges: [
          { kind: 'charge' as const, label: 'Brokerage', amount: '100.00' },
          { kind: 'charge' as const, label: 'GST', amount: '18.00' },
        ],
        warnings: [],
      },
      warnings: [],
    }));
    render(
      <Documents kind="broker" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    const input = document.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'upstox.xlsx')] } });

    expect(await screen.findByText(/read 3 figures/i)).toBeTruthy();
    expect(screen.getByText(/2 period charges/i)).toBeTruthy();
  });

  it('shows the warnings a reader reported, under the receipt', async () => {
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: ['The professional tax could not be read.'],
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    const input = document.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'form16.pdf')] } });

    expect(await screen.findByText(/professional tax could not be read/i)).toBeTruthy();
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

  it('does not carry one document’s receipt onto the next document', async () => {
    // F2: `receipt` is component state and <Documents> has no key, so after reading a Form 16 the
    // prefill screen showed "Read 14 figures" and its Continue stored the Form 16 slot as a prefill.
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: [],
    }));
    const { rerender, container } = render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    const input = container.querySelector('.document__input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'form16.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText(/14 figures/i)).toBeTruthy();

    rerender(
      <Documents kind="prefill" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(container.querySelector('[data-receipt]')).toBeNull();
  });

  it('shows the document’s own filter after the kind changes', async () => {
    const { rerender, container } = render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    rerender(
      <Documents kind="broker" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(container.querySelector('.document__input')?.getAttribute('accept')).toBe('.xls,.xlsx');
  });

  it('offers no "Next document" button, which could only re-open the same document', () => {
    // F12: onDone computed the next kind from a record where this document was still empty, so it
    // returned the same kind and set the same scene. Nothing changed on screen.
    const { container } = render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    const labels = [...container.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels.some((label) => /next document/i.test(label ?? ''))).toBe(false);
  });
});
