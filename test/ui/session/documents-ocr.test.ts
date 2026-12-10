// Synthetic scanned/image papers (drawn by a script, see test/fixtures/ocr/README.md):
// routed through the shared upload path, they must reach the letter reader (OCR)
// and come back as parsed values — never a silent empty read.
//
// This file runs in Node, unlike documents.test.ts (jsdom): in Node the letter
// reader loads its engine and language model from public/ocr/ on disk, while a
// jsdom window would make it fetch them over HTTP, which no test server serves.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { figuresIn, readDocument } from '../../../src/ui/session/documents';

const OCR_FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/ocr');

const bytesOf = (path: string): ArrayBuffer => {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

describe('readDocument — synthetic scanned PDF and image routing', () => {
  it('reads a synthetic image-only 26AS PDF through the shared path', async () => {
    const read = await readDocument('26as', {
      name: 'synthetic-26as-scanned.pdf',
      bytes: bytesOf(join(OCR_FIXTURES, 'synthetic-26as-scanned.pdf')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const result = (read.slot as { result: { salaryTds: Array<{ amount: number }> } }).result;
    expect(result.salaryTds).toHaveLength(1);
    expect(result.salaryTds[0].amount).toBe(10_000_00);
    expect(figuresIn('26as', read.slot)).toBe(1);
  }, 60_000);

  it('reads a synthetic standalone PNG receipt through the shared path', async () => {
    const read = await readDocument('deductions', {
      name: 'synthetic-deduction-receipt.png',
      bytes: bytesOf(join(OCR_FIXTURES, 'synthetic-deduction-receipt.png')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const proofs = (read.slot as { proofs: Array<{ section: string; amount?: number }> }).proofs;
    expect(proofs[0].section).toBe('80C');
    expect(proofs[0].amount).toBe(150_000_00);
  }, 60_000);

  it('reads a synthetic AIS photo instead of sending it to the CSV reader', async () => {
    const read = await readDocument('ais', {
      name: 'synthetic-ais.png',
      bytes: bytesOf(join(OCR_FIXTURES, 'synthetic-ais.png')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const rows = (read.slot as { rows: Array<{ nature: string; amount: number }> }).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].nature).toBe('SAV');
    expect(rows[0].amount).toBe(12_500_00);
  }, 60_000);

  it('refuses a blank image out loud instead of inventing a figure', async () => {
    const read = await readDocument('deductions', {
      name: 'synthetic-blank.png',
      bytes: bytesOf(join(OCR_FIXTURES, 'synthetic-blank.png')),
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('synthetic-blank.png');
  }, 60_000);
});
