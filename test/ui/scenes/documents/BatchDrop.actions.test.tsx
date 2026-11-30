// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchDrop } from '../../../../src/ui/scenes/documents/BatchDrop';
import { copy } from '../../../../src/ui/session/copy';
import type { DocumentRead } from '../../../../src/ui/session/documents';
import { DOCUMENTS, type DocumentKind, type DocumentSlots } from '../../../../src/ui/session/record';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';
import type { FilingFile } from '../../../../src/ui/session/runFiling';

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await clearSession();
});

const ok = (name = 'x'): Promise<DocumentRead> =>
  Promise.resolve({ ok: true, slot: { name, rows: [{}], charges: [], warnings: [] }, warnings: [] });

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

const cardFor = (container: HTMLElement, status: string, name: string): HTMLElement => {
  const card = [...container.querySelectorAll<HTMLElement>('.batch__card')].find(
    (entry) => entry.dataset.status === status && entry.querySelector('.batch__card-name')?.textContent === name,
  );
  if (card === undefined) throw new Error(`no ${status} card for ${name}`);
  return card;
};

describe('BatchDrop card actions', () => {
  it('offers the eight document kinds and Remove on an unknown card', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('notes.txt', 'my own notes')] } });

    const card = await waitFor(() => cardFor(container, 'unknown', 'notes.txt'));
    const select = within(card).getByRole('combobox', { name: 'What is this?' }) as HTMLSelectElement;
    expect(Array.from(select.options).slice(1).map((option) => option.textContent)).toEqual(
      DOCUMENTS.map((spec) => copy(spec.titleKey)),
    );
    expect(within(card).getByRole('button', { name: 'Remove' })).toBeTruthy();
    expect(onRead).not.toHaveBeenCalled();
  });

  it('reads the original bytes under the chosen kind, moves to Ready and shows only the reader warning', async () => {
    const onRead = reader(() =>
      Promise.resolve({
        ok: true,
        slot: { name: 'mystery.bin', rows: [{}], charges: [], warnings: [] },
        warnings: ['Reader warning'],
      }),
    );
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: { files: [file('mystery.bin', 'original file bytes')] },
    });
    const card = await waitFor(() => cardFor(container, 'unknown', 'mystery.bin'));
    fireEvent.change(within(card).getByRole('combobox', { name: 'What is this?' }), {
      target: { value: 'broker' },
    });

    await waitFor(() => expect(card.dataset.status).toBe('ready'));
    expect(onRead).toHaveBeenCalledWith('broker', expect.objectContaining({ name: 'mystery.bin' }));
    expect(Array.from(new Uint8Array(onRead.mock.calls[0][1].bytes))).toEqual(
      Array.from(new TextEncoder().encode('original file bytes')),
    );
    expect(card.textContent).toContain('Reader warning');
    expect(card.textContent).not.toContain('this file could not be placed');
    expect(within(card).queryByRole('combobox', { name: 'What is this?' })).toBeNull();
    expect(within(card).queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('shows every refusal reason and leaves the session unchanged when the chosen kind is wrong', async () => {
    const onRead = reader(() =>
      Promise.resolve({
        ok: false,
        code: 'unreadable_document',
        reasons: ['This is not a broker statement.', 'The workbook has no trade rows.'],
      }),
    );
    const before = getSession();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('mystery.bin', 'not a workbook')] } });
    const card = await waitFor(() => cardFor(container, 'unknown', 'mystery.bin'));
    fireEvent.change(within(card).getByRole('combobox', { name: 'What is this?' }), {
      target: { value: 'broker' },
    });

    await waitFor(() => expect(card.dataset.status).toBe('refused'));
    expect(card.textContent).toContain('Could not be read');
    expect(card.textContent).toContain('This is not a broker statement.');
    expect(card.textContent).toContain('The workbook has no trade rows.');
    expect(getSession().documents).toEqual(before.documents);
    expect(getSession().answers).toEqual(before.answers);
    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();
  });

  it('removes an unknown card without reading or changing the session', async () => {
    const onRead = reader();
    const before = getSession();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('notes.txt', 'my own notes')] } });
    const card = await waitFor(() => cardFor(container, 'unknown', 'notes.txt'));
    fireEvent.click(within(card).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(0));
    expect(onRead).not.toHaveBeenCalled();
    expect(getSession().documents).toEqual(before.documents);
    expect(getSession().answers).toEqual(before.answers);
  });

  it('keeps the original bytes after readers take and empty their input buffer', async () => {
    const original = 'FORM NO. 16 Certificate under section 203';
    const received: string[] = [];
    const onRead = vi.fn(async (_kind: DocumentKind, input: FilingFile) => {
      received.push(new TextDecoder().decode(input.bytes));
      new Uint8Array(input.bytes).fill(0);
      return received.length < 3
        ? { ok: false as const, code: 'unreadable_document', reasons: ['Try another kind.'] }
        : ok(input.name);
    });
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), { target: { files: [file('form16.pdf', original)] } });
    const card = await waitFor(() => cardFor(container, 'refused', 'form16.pdf'));
    fireEvent.change(within(card).getByRole('combobox', { name: 'What is this?' }), {
      target: { value: 'broker' },
    });
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(2));
    fireEvent.change(within(card).getByRole('combobox', { name: 'What is this?' }), {
      target: { value: 'ais' },
    });

    await waitFor(() => expect(card.dataset.status).toBe('ready'));
    expect(received).toEqual([original, original, original]);
  });

  it('does not offer a duplicate its original kind again', async () => {
    const onRead = reader();
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: { files: [file('a.pdf', 'FORM NO. 16'), file('b.pdf', 'FORM NO. 16')] },
    });

    const card = await waitFor(() => cardFor(container, 'duplicate', 'b.pdf'));
    const select = within(card).getByRole('combobox', { name: 'What is this?' }) as HTMLSelectElement;
    expect((select.querySelector('option[value="form16"]') as HTMLOptionElement).disabled).toBe(true);
    expect(Array.from(select.options).filter((option) => !option.disabled)).toHaveLength(7);
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it('offers the actions on duplicate, mismatch and refused cards, but not on a Ready card', async () => {
    const onRead = vi.fn((kind: DocumentKind) =>
      kind === 'form16'
        ? Promise.resolve<DocumentRead>({
            ok: false,
            code: 'unreadable_document',
            reasons: ['Not a readable Form 16.'],
          })
        : ok(kind),
    );
    const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

    fireEvent.change(inputOf(container), {
      target: {
        files: [
          file('form16.pdf', 'FORM NO. 16'),
          file('a.json', prefill('ABCPE1234F')),
          file('b.json', prefill('ABCPE1234F')),
          file('c.json', prefill('XYZAB5678C')),
          file('notes.txt', 'my own notes'),
        ],
      },
    });

    await waitFor(() => expect(container.querySelectorAll('.batch__card')).toHaveLength(5));
    for (const [status, name] of [
      ['duplicate', 'b.json'],
      ['mismatch', 'c.json'],
      ['refused', 'form16.pdf'],
      ['unknown', 'notes.txt'],
    ]) {
      const card = cardFor(container, status, name);
      expect(within(card).getByRole('combobox', { name: 'What is this?' })).toBeTruthy();
      expect(within(card).getByRole('button', { name: 'Remove' })).toBeTruthy();
    }
    const ready = cardFor(container, 'ready', 'a.json');
    expect(within(ready).queryByRole('combobox', { name: 'What is this?' })).toBeNull();
    expect(within(ready).queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it.each(['prefill', 'ais', '26as'] as const)(
    'asks before replacing the paper already held for %s',
    async (kind) => {
      const old = {
        prefill: { name: 'old.json', raw: {}, mapped: {}, fragments: {}, warnings: [] },
        ais: { name: 'old.csv', rows: [], warnings: [] },
        '26as': {
          name: 'old.pdf',
          result: { salaryTds: [], otherTds: [], tcs: [], advance: [], selfAssessment: [] },
          warnings: [],
        },
      } satisfies DocumentSlots;
      await saveSession({ documents: { [kind]: old[kind] } as DocumentSlots });
      const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
      const onRead = reader();
      const { container } = render(<BatchDrop onRead={onRead} onDone={vi.fn()} />);

      fireEvent.change(inputOf(container), { target: { files: [file('notes.txt', 'my own notes')] } });
      const card = await waitFor(() => cardFor(container, 'unknown', 'notes.txt'));
      const select = within(card).getByRole('combobox', { name: 'What is this?' });
      fireEvent.change(select, { target: { value: kind } });

      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/already in your return.*replace/i));
      expect(onRead).not.toHaveBeenCalled();
      expect(card.dataset.status).toBe('unknown');
      expect(getSession().documents[kind]).toEqual(old[kind]);

      fireEvent.change(select, { target: { value: '' } });
      fireEvent.change(select, { target: { value: kind } });
      await waitFor(() => expect(card.dataset.status).toBe('ready'));
      expect(onRead).toHaveBeenCalledTimes(1);
      expect(onRead.mock.calls[0][0]).toBe(kind);
    },
  );
});
