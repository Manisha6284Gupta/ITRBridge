import { describe, expect, it } from 'vitest';
import { UNAUDITED_234I } from '../../src/core/explain';
import type { ExplainSource } from '../../src/modules/types';
import why from '../../data/ui/why/core.en.json';
import { compileSample } from '../fixtures/compile';

const SOURCES: ExplainSource[] = ['engine', 'form16', 'prefill', 'manual', 'broker', 'summary'];

const result = await compileSample();
const refs = result.forms.old.explain ?? [];

describe('ExplanationRef', () => {
  it('covers exactly the six headline figures', () => {
    expect(refs.map((ref) => ref.ruleId)).toEqual([
      'totalIncome',
      'totalTax',
      'rebate87A',
      'cess',
      'tdsCredit',
      'refundOrPayable',
    ]);
  });

  it('carries semantic keys and typed sources, never prose', () => {
    for (const ref of refs) {
      expect(ref.inputs.length, ref.ruleId).toBeGreaterThan(0);
      for (const input of ref.inputs) {
        expect(input.key, ref.ruleId).toMatch(/^[a-z][A-Za-z0-9]*$/);
        expect(Number.isInteger(input.valuePaise), input.key).toBe(true);
        expect(SOURCES, input.key).toContain(input.source);
      }
    }
  });

  it('adds up to the figure it explains (within the s.288B rupee-ten band)', () => {
    const totalTax = refs.find((ref) => ref.ruleId === 'totalTax');
    expect(totalTax?.inputs.map((input) => input.key)).toContain('rebate87a');
    expect(totalTax?.inputs.map((input) => input.key)).toContain('relief89');

    const deductions = new Set(['rebate87a', 'relief89']);
    const summed = (totalTax?.inputs ?? []).reduce(
      (sum, input) => sum + (deductions.has(input.key) ? -input.valuePaise : input.valuePaise),
      0,
    );

    expect(Math.abs(summed - result.forms.old.totals.total)).toBeLessThanOrEqual(1_000);
  });

  it('marks the refund/payable figure as carrying the unaudited 234-I fee', () => {
    const refund = refs.find((ref) => ref.ruleId === 'refundOrPayable');
    expect(refund?.flags).toContain(UNAUDITED_234I);
  });

  it('labels the TDS line with the certificate when a PDF/parsed certificate was given', () => {
    const tds = refs.find((ref) => ref.ruleId === 'tdsCredit');
    expect(tds?.inputs[0]).toMatchObject({ key: 'tds', source: 'form16' });
  });

  it('reads the refund/payable inputs from the summary, not the engine', () => {
    const refund = refs.find((ref) => ref.ruleId === 'refundOrPayable');
    expect(refund?.inputs.map((input) => input.source)).toEqual(['summary', 'summary']);
  });

  it('has a plain-language write-up for every ref, key and flag it emits', () => {
    expect(refs.length).toBe(6);
    for (const ref of refs) {
      expect(Object.keys(why.sources).length, 'sources').toBeGreaterThan(0);
      expect(Object.keys(why.rules), ref.ruleId).toContain(ref.ruleId);
      for (const input of ref.inputs) {
        expect(Object.keys(why.inputs), `${ref.ruleId}.${input.key}`).toContain(input.key);
      }
      for (const flag of ref.flags ?? []) {
        expect(Object.keys(why.flags), `${ref.ruleId}.${flag}`).toContain(flag);
      }
    }
  });
});
