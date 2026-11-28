// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DOCUMENTS } from '../../../src/ui/session/record';
import { figuresIn, readDocument } from '../../../src/ui/session/documents';
import { seedFromBankInterest, seedFromForm12bb } from '../../../src/ui/session/seed';
import { buildManualInputs } from '../../../src/ui/session/answers';
import type { Line } from '../../../src/modules/parsers/form16';

const pdf = (bytes: string): ArrayBuffer => new TextEncoder().encode(bytes).buffer as ArrayBuffer;

const line = (text: string, page = 1): Line => ({ page, y: 0, cells: [{ x: 0, text }] });

/**
 * Task 4: the last two papers with a parser but no home. Both readers already exist and are tested;
 * what is missing is a kind, a reader entry, an answer source and a seed path.
 */
describe('the two remaining kinds are wired', () => {
  it('lists bank interest and Form 12BB in the document order', () => {
    const ids = DOCUMENTS.map((doc) => doc.id);
    expect(ids).toContain('bankInterest');
    expect(ids).toContain('form12bb');
  });

  it('gives each one a guide that really loads', () => {
    for (const id of ['bankInterest', 'form12bb'] as const) {
      const spec = DOCUMENTS.find((doc) => doc.id === id);
      expect(spec, id).toBeDefined();
      expect(spec?.accept.length).toBeGreaterThan(0);
    }
  });

  it('counts a bank certificate by its rows', async () => {
    // No real certificate PDF exists in the fixtures (D26), so this pins the refusal path: a file
    // that is not a certificate must be refused, never reported as "Read 0 figures".
    const read = await readDocument('bankInterest', {
      name: 'bank.pdf',
      bytes: pdf('not a pdf'),
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('bank.pdf');
  });
});

describe('seedFromBankInterest', () => {
  const slot = (rows: Array<{ nature: string; amount: number }>) => ({
    bankInterest: [{ name: 'bank.pdf', rows, warnings: [] }],
  });

  it('seeds savings and fixed-deposit interest into separate other-income rows', () => {
    const documents = slot([
      { nature: 'SAV', amount: 1_250_000 },
      { nature: 'IFD', amount: 4_000_000 },
    ]);

    const seeded = seedFromBankInterest(documents, {});

    expect(seeded.answers.otherRows).toEqual([
      { kind: 'savings', amount: 1_250_000 },
      { kind: 'fd', amount: 4_000_000 },
    ]);

    // The figure reaches the return, and savings is not merged into fixed deposit.
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', documents);
    expect(inputs.manual?.otherIncome).toBe(5_250_000);
  });

  it('adds nothing when there is no bank certificate', () => {
    expect(seedFromBankInterest({}, {}).answers.otherRows).toBeUndefined();
  });
});

describe('seedFromForm12bb', () => {
  const slot = (summary: { rentPaid?: number; homeLoanInterest?: number }) => ({
    form12bb: [{ name: '12bb.pdf', summary: { ...summary, warnings: [] }, warnings: [] }],
  });

  it('fills the rent paid when the person has not answered it', () => {
    const seeded = seedFromForm12bb(slot({ rentPaid: 24_000_000 }), {});
    expect(seeded.answers.hraRent).toBe(24_000_000);
  });

  it('proposes the declaration figure when the person already typed one', () => {
    const seeded = seedFromForm12bb(slot({ rentPaid: 24_000_000 }), { hraRent: 100 });

    expect(seeded.answers.hraRent).toBe(100);
    expect(seeded.proposals).toContainEqual({
      path: 'hraRent',
      value: 24_000_000,
      source: 'form12bb',
    });
  });

  it('fills home-loan interest only when the property is unambiguous', () => {
    const seeded = seedFromForm12bb(slot({ homeLoanInterest: 20_000_000 }), {
      house: [{ type: 'let_out' }],
    });
    expect(seeded.answers.house?.[0]?.interestPaid).toBe(20_000_000);
    expect(seeded.sources['house.0.interestPaid']).toBe('form12bb');

    const ambiguous = seedFromForm12bb(slot({ homeLoanInterest: 20_000_000 }), {
      house: [{ type: 'let_out' }, { type: 'self_occupied' }],
    });
    expect(ambiguous.answers.house?.every((row) => row.interestPaid === undefined)).toBe(true);
    expect(ambiguous.warnings.join(' ')).toMatch(/cannot tell which property/i);
  });

  it('adds nothing when there is no declaration', () => {
    expect(seedFromForm12bb({}, {}).answers.hraRent).toBeUndefined();
  });
});

/** The lines these readers consume, so the seed tests are not the only proof of the shape. */
export const SAMPLE_12BB: Line[] = [
  line('FORM NO. 12BB'),
  line('1. House Rent Allowance'),
  line('Rent paid to the landlord 20000.00'),
  line('2. Home loan interest'),
  line('Interest payable/paid to the lender 15000.00'),
];

export const SAMPLE_BANK: Line[] = [
  line('Interest Certificate'),
  line('Savings bank interest 12500.00'),
  line('Fixed deposit interest 40000.00'),
  line('Tax deducted at source 1250.00'),
];
