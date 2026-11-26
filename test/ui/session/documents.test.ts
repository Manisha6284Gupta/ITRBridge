// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { figuresIn, nextDocument, readDocument } from '../../../src/ui/session/documents';
import { markDeferred, markSkipped } from '../../../src/ui/session/record';
import { clearSession, emptySession } from '../../../src/ui/session/store';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/broker');

const bytesOf = (path: string): ArrayBuffer => {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

afterEach(clearSession);

describe('nextDocument', () => {
  it('offers the first document when nothing is done', () => {
    expect(nextDocument(emptySession())).toBe('form16');
  });

  it('skips past a document that is filled', () => {
    const state = {
      ...emptySession(),
      documents: { form16: [{ name: 'a.pdf', figures: 3, summary: {} }] },
    };
    expect(nextDocument(state)).toBe('prefill');
  });

  it('skips past a document the person said they do not have', () => {
    expect(nextDocument(markSkipped(emptySession(), 'form16'))).toBe('prefill');
  });

  it('returns nothing when every document is done or skipped', () => {
    let state = emptySession();
    for (const kind of [
      'form16',
      'prefill',
      'broker',
      'ais',
      '26as',
      'deductions',
      'bankInterest',
      'form12bb',
    ] as const) {
      state = markSkipped(state, kind);
    }
    expect(nextDocument(state)).toBeNull();
  });

  it('passes over a deferred document now, and offers it again next time', () => {
    const state = markDeferred(emptySession(), 'form16');
    expect(nextDocument(state)).toBe('prefill');
    expect(nextDocument(state, true)).toBe('form16');
  });
});

describe('readDocument', () => {
  it('reads a broker statement into rows, and reports what it read', async () => {
    const read = await readDocument('broker', {
      name: 'upstox_pnl.xlsx',
      bytes: bytesOf(join(FIXTURES, 'upstox_pnl.xlsx')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect((read.slot as { rows: unknown[] }).rows).toHaveLength(10);
  });

  it('keeps the period charges the statement declares', async () => {
    const read = await readDocument('broker', {
      name: 'upstox_pnl.xlsx',
      bytes: bytesOf(join(FIXTURES, 'upstox_pnl.xlsx')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect((read.slot as { charges: unknown[] }).charges).toHaveLength(8);
  });

  it('refuses a workbook it cannot place, with a sentence and not a throw', async () => {
    const read = await readDocument('broker', {
      name: 'notes.xlsx',
      bytes: new TextEncoder().encode('not a workbook').buffer as ArrayBuffer,
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('notes.xlsx');
  });

  it('refuses a JSON file that is not valid JSON, in plain words', async () => {
    const read = await readDocument('prefill', {
      name: 'prefill.json',
      bytes: new TextEncoder().encode('{oops').buffer as ArrayBuffer,
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    // §6.2: a sentence a person can act on, never the parser's own message.
    expect(read.reasons[0]).toContain('prefill.json');
    expect(read.reasons[0]).toMatch(/does not look like/i);
    expect(read.reasons[0]).not.toMatch(/position 1|JSON at|SyntaxError/);
  });

  it('counts a broker statement by its trades, not zero figures', async () => {
    const read = await readDocument('broker', {
      name: 'upstox_pnl.xlsx',
      bytes: bytesOf(join(FIXTURES, 'upstox_pnl.xlsx')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(figuresIn('broker', read.slot)).toBe(10);
  });
});

describe('readDocument — the AIS', () => {
  const csv = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

  it('reads an AIS into income rows and never counts TDS as income', async () => {
    const text = [
      'Description,Value',
      'Savings bank interest,12500',
      'Dividend from MFs,8000',
      'TDS on interest,2500',
    ].join('\n');

    const read = await readDocument('ais', { name: 'ais.csv', bytes: csv(text) });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const slot = read.slot as { rows: Array<{ nature: string }> };
    expect(slot.rows).toHaveLength(2);
    expect(slot.rows.map((row) => row.nature)).not.toContain('TAX');
  });

  it('turns a line it does not recognise into other income rather than dropping it', async () => {
    // classifyOtherSource answers 'OTH' for anything it does not know (ais.ts:35), so the row is
    // kept and nothing is lost — that is the promise, and this test pins it.
    const read = await readDocument('ais', {
      name: 'ais.csv',
      bytes: csv(['Description,Value', 'Something new,1200'].join('\n')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect((read.slot as { rows: Array<{ nature: string }> }).rows[0].nature).toBe('OTH');
  });

  it('refuses rather than reporting "Read 0 figures"', async () => {
    const read = await readDocument('ais', { name: 'ais.csv', bytes: csv('nothing here') });

    // documents.ts:6-9 — showing 0 for a successful read was never honest.
    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('ais.csv');
  });

  it('counts the AIS by its rows', async () => {
    const read = await readDocument('ais', {
      name: 'ais.csv',
      bytes: csv(['Description,Value', 'Savings bank interest,12500'].join('\n')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(figuresIn('ais', read.slot)).toBe(1);
  });
});

describe('nextDocument — a record from an older version', () => {
  it('does not reopen a papers loop that was already finished', () => {
    // The facts page is answered only after the papers loop, so `factsAnswered` is a record of a loop
    // that ended. The AIS did not exist when this record was written; it must not send the person
    // back to be asked for a paper the app could not ask for yesterday.
    const state = {
      ...emptySession(),
      confirmed: {
        ...emptySession().confirmed,
        documentsSkipped: ['form16', 'prefill', 'broker'] as const,
        factsAnswered: true,
      },
    };

    expect(nextDocument(state as never)).toBeNull();
  });

  it('still asks for a new paper when the loop was not yet finished', () => {
    const state = {
      ...emptySession(),
      confirmed: {
        ...emptySession().confirmed,
        documentsSkipped: ['form16', 'prefill', 'broker'] as const,
      },
    };

    // Skipping only the first three leaves the next kind, so a live loop still walks the list.
    expect(nextDocument(state as never)).toBe('ais');
  });
});
