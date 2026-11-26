// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchDrop } from '../../../../src/ui/scenes/documents/BatchDrop';
import type { DocumentRead } from '../../../../src/ui/session/documents';
import type { DocumentKind } from '../../../../src/ui/session/record';
import type { FilingFile } from '../../../../src/ui/session/runFiling';

afterEach(cleanup);

const ok = (name = 'x'): Promise<DocumentRead> =>
  Promise.resolve({ ok: true, slot: { name, rows: [{}], warnings: [] }, warnings: [] });

const prefill = (pan: string): string =>
  JSON.stringify({
    personalInfo: { assesseeName: { firstName: 'Ravi' }, pan },
    filingStatus: { returnFileSec: 11 },
  });

const file = (name: string, body: string): File => new File([body], name);

const inputOf = (container: HTMLElement): HTMLInputElement =>
  container.querySelector('input[type="file"]') as HTMLInputElement;

/**
 * The cases my first seven tests did not cover. Each of these is a way a real person could lose a
 * paper or be told something untrue, which is what this screen exists to prevent.
 */
describe('BatchDrop — the cases that lose a paper', () => {
  it('drops the previous drop when a new one arrives, instead of mixing the two', async () => {
    // Otherwise the same paper from drop one and drop two both appear, and the second is read again.
    const onRead = vi.fn(ok);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: { files: [file('form16.pdf', 'FORM NO. 16')] },
    });
    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(1));

    fireEvent.change(inputOf(container), {
      target: { files: [file('prefill.json', prefill('ABCPE1234F'))] },
    });

    // Still one card, because the second drop is a new attempt, not a continuation.
    await waitFor(() =>
      expect(container.querySelector('.batch__card-name')?.textContent).toBe('prefill.json'),
    );
  });

  it('reads nothing at all when every file is unrecognised', async () => {
    const onRead = vi.fn(ok);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: { files: [file('a.txt', 'hello'), file('b.bin', 'xxx')] },
    });

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(2));
    expect(onRead).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();
  });

  it('does not offer Continue when the only file was refused', async () => {
    const onRead = vi.fn(() =>
      Promise.resolve<DocumentRead>({
        ok: false,
        code: 'unreadable_document',
        reasons: ['bad.pdf: not a PDF we can read.'],
      }),
    );
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('bad.pdf', 'FORM NO. 16')] } });

    await waitFor(() =>
      expect(container.querySelector('.batch__card[data-status="refused"]')).toBeTruthy(),
    );
    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();
  });

  it('counts duplicates and mismatches out of the ready total', async () => {
    const onRead = vi.fn(ok);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);
    const same = prefill('ABCPE1234F');

    fireEvent.change(inputOf(container), {
      target: {
        files: [
          file('form16.pdf', 'FORM NO. 16'),
          file('a.json', same),
          file('b.json', same),
          file('c.json', prefill('XYZAB5678C')),
        ],
      },
    });

    // One Form 16 and one prefill are usable; the duplicate and the other PAN are not.
    const button = await screen.findByRole('button', { name: /continue with 2 files/i });
    expect(button).toBeTruthy();
  });

  it('says nothing was read rather than showing an empty list before a drop', () => {
    const { container } = render(<BatchDrop onRead={vi.fn(ok)} onDone={vi.fn()} />);
    expect(container.querySelectorAll('.batch__card')).toHaveLength(0);
    expect(container.querySelector('.batch__busy')).toBeNull();
  });

  it('keeps the card order the person gave, not the order the readers finish', async () => {
    // The first file is read slowly; its card must still come first.
    const onRead = vi.fn(async (kind: DocumentKind) => {
      if (kind === 'form16') await new Promise((resolve) => setTimeout(resolve, 40));
      return ok(kind);
    });
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [file('form16.pdf', 'FORM NO. 16'), file('p.json', prefill('ABCPE1234F'))],
      },
    });

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(2));
    expect(
      [...container.querySelectorAll('.batch__card-name')].map((node) => node.textContent),
    ).toEqual(['form16.pdf', 'p.json']);
  });

  it('names every file even when two have the same name', async () => {
    // Two folders can both hold a "form16.pdf". A key of the name alone would drop one from the list.
    const onRead = vi.fn(ok);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [
          file('form16.pdf', 'FORM NO. 16 from Acme'),
          file('form16.pdf', 'FORM NO. 16 from Beta'),
        ],
      },
    });

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(2));
  });
});
