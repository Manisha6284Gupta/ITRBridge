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
    for (const kind of ['form16', 'prefill', 'broker'] as const) state = markSkipped(state, kind);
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
