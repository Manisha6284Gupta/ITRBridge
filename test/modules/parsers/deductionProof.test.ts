import { describe, expect, it } from 'vitest';
import { parseDeductionProof } from '../../../src/modules/parsers/deductionProof';
import type { Line } from '../../../src/modules/parsers/form16';

const line = (text: string, page = 1): Line => ({ page, y: 0, cells: [{ x: 0, text }] });

describe('parseDeductionProof', () => {
  it('reads an 80C premium and names its section', () => {
    const [proof] = parseDeductionProof([
      line('Life Insurance Premium Receipt'),
      line('Section 80C'),
      line('Premium paid 25000.00'),
    ]);

    expect(proof.section).toBe('80C');
    expect(proof.amount).toBe(2_500_000);
  });

  it('reads an 80D premium', () => {
    const [proof] = parseDeductionProof([
      line('Health Insurance'),
      line('Section 80D'),
      line('Total premium 21800.00'),
    ]);

    expect(proof.section).toBe('80D');
    expect(proof.amount).toBe(2_180_000);
  });

  it('reads 80CCD before 80C, so the longer name wins', () => {
    const [proof] = parseDeductionProof([line('Section 80CCD(1B)'), line('18000.00')]);

    expect(proof.section).toBe('80CCD');
  });

  it('reports a receipt it cannot place, with no amount', () => {
    const [proof] = parseDeductionProof([line('Some receipt'), line('12000.00')]);

    expect(proof.section).toBe('unknown');
    expect(proof.amount).toBeUndefined();
    expect(proof.warnings[0]).toMatch(/which section/i);
  });

  it('keeps one result per receipt, so a three-page file is three rows', () => {
    const proofs = parseDeductionProof([
      line('Life Insurance Premium Receipt', 1),
      line('Section 80C', 1),
      line('Premium paid 25000.00', 1),
      line('Health Insurance', 2),
      line('Section 80D', 2),
      line('Total premium 21800.00', 2),
      line('Unit linked plan', 3),
      line('Section 80C', 3),
      line('Amount 50000.00', 3),
    ]);

    expect(proofs).toHaveLength(3);
    expect(proofs.map((proof) => proof.section)).toEqual(['80C', '80D', '80C']);
    expect(proofs.map((proof) => proof.amount)).toEqual([2_500_000, 2_180_000, 5_000_000]);
  });

  it('reads the policy number printed on an 80C receipt', () => {
    const [proof] = parseDeductionProof([
      line('Section 80C'),
      line('Policy No: LIC-12345'),
      line('Premium paid 25000.00'),
    ]);

    expect(proof.identificationNo).toBe('LIC-12345');
    expect(proof.amount).toBe(2_500_000);
  });

  it('does not read a prose word as the identification number', () => {
    const [proof] = parseDeductionProof([
      line('Section 80C'),
      line('Policy number is not shown'),
      line('Premium paid 25000.00'),
    ]);

    expect(proof.identificationNo).toBeUndefined();
  });

  it('leaves the identification number absent when the receipt prints none', () => {
    const [proof] = parseDeductionProof([
      line('Section 80C'),
      line('Premium paid 25000.00'),
    ]);

    expect(proof.section).toBe('80C');
    expect(proof.identificationNo).toBeUndefined();
  });

  it('reads insurer name and policy number from an 80D certificate', () => {
    const [proof] = parseDeductionProof([
      line('Section 80D'),
      line('Insurer Name: Star Health Insurance'),
      line('Policy No: P-999'),
      line('Total premium 21800.00'),
    ]);

    expect(proof.insurerName).toBe('Star Health Insurance');
    expect(proof.policyNo).toBe('P-999');
    expect(proof.amount).toBe(2_180_000);
  });

  it('leaves the policy number absent when the certificate does not print it', () => {
    const [proof] = parseDeductionProof([
      line('Section 80D'),
      line('Insurer Name: Star Health Insurance'),
      line('Total premium 21800.00'),
    ]);

    expect(proof.insurerName).toBe('Star Health Insurance');
    expect(proof.policyNo).toBeUndefined();
  });

  it('never merges or sums receipts: each page keeps its own number and amount', () => {
    const proofs = parseDeductionProof([
      line('Section 80C', 1),
      line('Policy No: LIC-1', 1),
      line('Premium paid 25000.00', 1),
      line('Section 80C', 2),
      line('Policy No: LIC-2', 2),
      line('Premium paid 50000.00', 2),
    ]);

    expect(proofs.map((proof) => proof.identificationNo)).toEqual(['LIC-1', 'LIC-2']);
    expect(proofs.map((proof) => proof.amount)).toEqual([2_500_000, 5_000_000]);
  });

  it('reads no identifiers from a page that names two sections', () => {
    const [proof] = parseDeductionProof([
      line('Section 80C'),
      line('Section 80D'),
      line('Policy No: X-1'),
      line('Insurer Name: Star Health Insurance'),
      line('25000.00'),
    ]);

    expect(proof.section).toBe('unknown');
    expect(proof.identificationNo).toBeUndefined();
    expect(proof.policyNo).toBeUndefined();
    expect(proof.insurerName).toBeUndefined();
  });

  it('never merges two sections printed on one page; it names the clash', () => {
    const [proof] = parseDeductionProof([
      line('Section 80C'),
      line('Section 80D'),
      line('25000.00'),
    ]);

    expect(proof.section).toBe('unknown');
    expect(proof.warnings[0]).toMatch(/more than one section/i);
  });
});
