// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchDrop } from '../../../../src/ui/scenes/documents/BatchDrop';
import { readDocument } from '../../../../src/ui/session/documents';

// The real reader loads its parser lazily; five seconds is too short under parallel load.
vi.setConfig({ testTimeout: 15000 });

afterEach(cleanup);

const prefill = JSON.stringify({
  personalInfo: { assesseeName: { firstName: 'Ravi', lastName: 'Sharma' }, pan: 'ABCPE1234F' },
  filingStatus: { returnFileSec: 11 },
});

/**
 * The one test that uses the REAL readers rather than a mock. Every other BatchDrop test injects
 * `onRead`, so nothing so far proves the classifier's kind and the reader actually agree: a mismatch
 * there would send a file to a reader that refuses it, and the screen would look broken.
 */
describe('BatchDrop with the real readers', () => {
  it('sends a real prefill to the prefill reader and gets a slot back', async () => {
    const onRead = vi.fn(readDocument);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, {
      target: { files: [new File([prefill], 'prefill.json')] },
    });

    const card = await waitFor(() => {
      const found = container.querySelector('.batch__card');
      expect(found?.getAttribute('data-status')).toBe('ready');
      return found as HTMLElement;
    });
    expect(card.textContent).toMatch(/portal download/i);
    expect(onRead.mock.calls[0][0]).toBe('prefill');
  });

  it('sends a real AIS CSV to the AIS reader', async () => {
    const onRead = vi.fn(readDocument);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, {
      target: {
        files: [
          new File(['Description,Value\nSavings bank interest,12500'], 'ais.csv'),
        ],
      },
    });

    await waitFor(() =>
      expect(container.querySelector('.batch__card')?.getAttribute('data-status')).toBe('ready'),
    );
    expect(onRead.mock.calls[0][0]).toBe('ais');
  });

  it('agrees on the kind for a file the reader then refuses, and says so honestly', async () => {
    // A PDF heading sends this to the Form 16 reader, which cannot read a one-line text file. The
    // card must say it was refused, not that it was ready.
    //
    // The Form 16 reader loads pdf.js on first use, which is slower than the default wait. The
    // timeout is raised rather than the assertion loosened: a flaky test is worse than a failing one.
    const onRead = vi.fn(readDocument);
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, {
      target: { files: [new File(['FORM NO. 16 Certificate under section 203'], 'fake.pdf')] },
    });

    await waitFor(
      () =>
        expect(container.querySelector('.batch__card')?.getAttribute('data-status')).toBe('refused'),
      { timeout: 5000 },
    );
    expect(onRead.mock.calls[0][0]).toBe('form16');
    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();
  });
});
