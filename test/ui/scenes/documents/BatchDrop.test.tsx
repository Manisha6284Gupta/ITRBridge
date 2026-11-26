// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchDrop } from '../../../../src/ui/scenes/documents/BatchDrop';
import type { DocumentRead } from '../../../../src/ui/session/documents';
import type { DocumentKind } from '../../../../src/ui/session/record';
import type { FilingFile } from '../../../../src/ui/session/runFiling';

afterEach(cleanup);

/** A reader that always succeeds, with a slot shape the record accepts. */
const ok = (name = 'x'): Promise<DocumentRead> =>
  Promise.resolve({ ok: true, slot: { name, rows: [{}], warnings: [] }, warnings: [] });

/** A reader the test controls, typed so the mock's arguments are checkable. */
const reader = (impl: (kind: DocumentKind, file: FilingFile) => Promise<DocumentRead> = ok) =>
  vi.fn(impl);

const prefill = (pan: string): string =>
  JSON.stringify({
    personalInfo: { assesseeName: { firstName: 'Ravi' }, pan },
    filingStatus: { returnFileSec: 11 },
  });

const file = (name: string, body: string): File => new File([body], name);

const inputOf = (container: HTMLElement): HTMLInputElement =>
  container.querySelector('input[type="file"]') as HTMLInputElement;

/**
 * Task 7's core: several papers in one drop. The classifier decides what each file is, and each one
 * is stored under its own kind, so a person with a Form 16, a prefill and two broker files does not
 * have to walk through them one screen at a time.
 */
describe('BatchDrop', () => {
  it('takes several files at once', () => {
    const { container } = render(<BatchDrop onRead={reader()} onDone={vi.fn()} />);
    const input = inputOf(container);

    expect(input.multiple).toBe(true);
    expect(input.getAttribute('accept')).toContain('.pdf');
    expect(input.getAttribute('accept')).toContain('.json');
    expect(input.getAttribute('accept')).toContain('.xlsx');
  });

  it('reads each placed file under its own kind', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [
          file('form16.pdf', 'FORM NO. 16 Certificate under section 203'),
          file('prefill.json', prefill('ABCPE1234F')),
        ],
      },
    });

    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(2));
    expect(onRead.mock.calls[0][0]).toBe('form16');
    expect(onRead.mock.calls[1][0]).toBe('prefill');
  });

  it('names a file it cannot place and does not read it', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('notes.txt', 'my own notes')] } });

    const card = await waitFor(() => {
      const found = container.querySelector('.batch__card[data-status="unknown"]');
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    expect(card.querySelector('.batch__card-name')?.textContent).toBe('notes.txt');
    expect(card.textContent).toMatch(/could not be placed/i);
    expect(onRead).not.toHaveBeenCalled();
  });

  it('warns when two prefills carry different PANs, and reads only the first', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [file('a.json', prefill('ABCPE1234F')), file('b.json', prefill('XYZAB5678C'))],
      },
    });

    const mismatch = await waitFor(() => {
      const found = container.querySelector('.batch__card[data-status="mismatch"]');
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    expect(mismatch.textContent).toMatch(/one return belongs to one pan/i);
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1));
  });

  it('shows a card for every file, so nothing disappears', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [
          file('form16.pdf', 'FORM NO. 16'),
          file('prefill.json', prefill('ABCPE1234F')),
          file('mystery.bin', 'nothing'),
        ],
      },
    });

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(3));
  });

  it('offers Continue only after a file was read, and counts the ready ones', async () => {
    const onRead = reader();
    const onDone = vi.fn();
    const { container } = render(<BatchDrop onRead={onRead} onDone={onDone} />);

    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();

    fireEvent.change(inputOf(container), { target: { files: [file('form16.pdf', 'FORM NO. 16')] } });

    const go = await screen.findByRole('button', { name: /continue with 1 file/i });
    fireEvent.click(go);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('names the paper a reader refused, and does not count it as ready', async () => {
    // A refused paper is not a success: counting it would let Continue go on with a file that put
    // nothing into the return.
    const onRead = vi.fn((kind: DocumentKind) =>
      kind === 'form16'
        ? Promise.resolve<DocumentRead>({
            ok: false,
            code: 'unreadable_document',
            reasons: ['form16.pdf: not a PDF we can read.'],
          })
        : ok('p.json'),
    );
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: { files: [file('form16.pdf', 'FORM NO. 16'), file('p.json', prefill('ABCPE1234F'))] },
    });

    const refused = await waitFor(() => {
      const found = container.querySelector('.batch__card[data-status="refused"]');
      expect(found).toBeTruthy();
      return found as HTMLElement;
    });
    expect(refused.textContent).toMatch(/not a pdf we can read/i);
    // Only the one paper that was read is counted.
    expect(await screen.findByRole('button', { name: /continue with 1 file/i })).toBeTruthy();
  });
});
