// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { classifyBatch } from '../../../src/ui/session/classifyBatch';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

const prefill = (pan: string): string =>
  JSON.stringify({
    personalInfo: { assesseeName: { firstName: 'Ravi', lastName: 'Sharma' }, pan },
    filingStatus: { returnFileSec: 11 },
  });

/**
 * A mixed drop must come back sorted, with every problem named. The plan's rule for this whole layer
 * is that an unreadable or unrecognised file is a loud card, never a silent discard.
 */
describe('classifyBatch', () => {
  it('sorts a mixed drop into one result per file, in the order given', async () => {
    const results = await classifyBatch([
      { name: 'ais.csv', bytes: bytes('Description,Value\nSavings bank interest,12500') },
      { name: 'prefill.json', bytes: bytes(prefill('ABCPE1234F')) },
      { name: 'notes.txt', bytes: bytes('nothing useful') },
    ]);

    expect(results.map((result) => result.fileName)).toEqual([
      'ais.csv',
      'prefill.json',
      'notes.txt',
    ]);
    expect(results[0].detectedKind).toBe('ais');
    expect(results[1].detectedKind).toBe('prefill');
    expect(results[2].detectedKind).toBe('unknown');
  });

  it('names a file it cannot place instead of dropping it', async () => {
    const [result] = await classifyBatch([{ name: 'mystery.pdf', bytes: bytes('some words') }]);

    expect(result.detectedKind).toBe('unknown');
    expect(result.status).toBe('unknown');
    expect(result.warnings.join(' ')).toMatch(/mystery\.pdf/);
  });

  it('flags the second copy of the same prefill as a duplicate of the first', async () => {
    const same = prefill('ABCPE1234F');
    const results = await classifyBatch([
      { name: 'prefill.json', bytes: bytes(same) },
      { name: 'prefill (1).json', bytes: bytes(same) },
    ]);

    expect(results[1].duplicateOf).toBe('prefill.json');
    expect(results[1].status).toBe('duplicate');
  });

  it('flags a prefill carrying a different PAN, because two people cannot file one return', async () => {
    const results = await classifyBatch([
      { name: 'a.json', bytes: bytes(prefill('ABCPE1234F')) },
      { name: 'b.json', bytes: bytes(prefill('XYZAB5678C')) },
    ]);

    expect(results[1].status).toBe('mismatch');
    expect(results[1].warnings.join(' ')).toMatch(/PAN/i);
  });

  it('keeps two broker workbooks apart, because several accounts make one return', async () => {
    // Distinct bytes, because two brokers means two different files. Identical bytes would rightly
    // be called the same paper.
    const results = await classifyBatch([
      { name: 'zerodha.xlsx', bytes: bytes('PK\u0003\u0004zerodha-trades-2026') },
      { name: 'groww.xlsx', bytes: bytes('PK\u0003\u0004groww-trades-2026') },
    ]);

    expect(results[0].detectedKind).toBe('broker');
    expect(results[1].detectedKind).toBe('broker');
    expect(results[1].duplicateOf).toBeUndefined();
  });

  it('calls the very same bytes under a new name a duplicate', async () => {
    const same = 'PK\u0003\u0004one-broker-export';
    const results = await classifyBatch([
      { name: 'zerodha.xlsx', bytes: bytes(same) },
      { name: 'zerodha (1).xlsx', bytes: bytes(same) },
    ]);

    expect(results[1].duplicateOf).toBe('zerodha.xlsx');
    expect(results[1].status).toBe('duplicate');
  });

  it('gives every result the fields the screen draws a card from', async () => {
    const [result] = await classifyBatch([
      { name: 'prefill.json', bytes: bytes(prefill('ABCPE1234F')) },
    ]);

    expect(result).toMatchObject({
      fileName: 'prefill.json',
      detectedKind: 'prefill',
      status: 'ready',
    });
    expect(Array.isArray(result.warnings)).toBe(true);
    expect(typeof result.summary).toBe('string');
  });

  it('returns nothing for an empty drop', async () => {
    expect(await classifyBatch([])).toEqual([]);
  });
});
