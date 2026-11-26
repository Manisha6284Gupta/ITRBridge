// Task 24: cross-source reconciliation (D12). Every field supplied by more than
// one source is compared exactly; a mismatch is a visible alert, never a block.
// Resolution is per leaf with manual > form16 > broker > prefill, so a partial
// manual entry never erases an uncontested form-16 key.
import { describe, expect, it } from 'vitest';
import { reconcileSources, type SourceValue } from '../../src/core/sourceReconciliation';

const value = (
  path: string,
  source: SourceValue['source'],
  amount: string | number,
): SourceValue => ({ path, source, value: amount });

describe('reconcileSources', () => {
  it('agrees silently and uses the highest-precedence source', () => {
    const result = reconcileSources([
      value('salary', 'prefill', 1_000),
      value('salary', 'form16', 1_000),
      value('salary', 'manual', 1_000),
    ]);
    expect(result.alerts).toEqual([]);
    expect(result.use).toEqual([{ path: 'salary', source: 'manual', value: 1_000 }]);
  });

  it('alerts on a form16-vs-prefill mismatch and keeps the certificate', () => {
    const result = reconcileSources([
      value('salary', 'prefill', 1_000),
      value('salary', 'form16', 900),
    ]);
    expect(result.alerts).toEqual([{
      path: 'salary',
      used: { source: 'form16', value: 900 },
      other: { source: 'prefill', value: 1_000 },
    }]);
    expect(result.use).toEqual([{ path: 'salary', source: 'form16', value: 900 }]);
  });

  it('keeps a manual value but names the certificate figure', () => {
    const result = reconcileSources([
      value('deductionsOld.80c', 'form16', 150_000),
      value('deductionsOld.80c', 'manual', 120_000),
    ]);
    expect(result.alerts).toEqual([{
      path: 'deductionsOld.80c',
      used: { source: 'manual', value: 120_000 },
      other: { source: 'form16', value: 150_000 },
    }]);
  });

  it('resolves per leaf, so form16-only keys survive a partial manual overlap', () => {
    const result = reconcileSources([
      value('salary', 'manual', 100),
      value('salary', 'form16', 90),
      value('professionalTax', 'form16', 5),
    ]);
    expect(result.alerts).toEqual([{
      path: 'salary',
      used: { source: 'manual', value: 100 },
      other: { source: 'form16', value: 90 },
    }]);
    expect(result.use).toEqual([
      { path: 'salary', source: 'manual', value: 100 },
      { path: 'professionalTax', source: 'form16', value: 5 },
    ]);
  });

  it('names every conflicting source when three values disagree', () => {
    const result = reconcileSources([
      value('salary', 'prefill', 1_000),
      value('salary', 'form16', 900),
      value('salary', 'manual', 1_100),
    ]);
    expect(result.alerts).toEqual([
      {
        path: 'salary',
        used: { source: 'manual', value: 1_100 },
        other: { source: 'form16', value: 900 },
      },
      {
        path: 'salary',
        used: { source: 'manual', value: 1_100 },
        other: { source: 'prefill', value: 1_000 },
      },
    ]);
    expect(result.use).toEqual([{ path: 'salary', source: 'manual', value: 1_100 }]);
  });

  it('does not compare a field only one source supplies', () => {
    const result = reconcileSources([
      value('dividend', 'prefill', 50_000),
      value('otherIncome', 'manual', 10_000),
    ]);
    expect(result.alerts).toEqual([]);
    expect(result.use).toHaveLength(2);
  });

  it('names the broker figure when manual capital gains win', () => {
    const result = reconcileSources([
      value('specialPlus.ltcg112a', 'broker', 1_000_000),
      value('specialPlus.ltcg112a', 'manual', 900_000),
    ]);
    expect(result.alerts).toEqual([{
      path: 'specialPlus.ltcg112a',
      used: { source: 'manual', value: 900_000 },
      other: { source: 'broker', value: 1_000_000 },
    }]);
  });

  it('compares exactly, including string case', () => {
    const result = reconcileSources([
      value('identity.pan', 'prefill', 'ABCDE1234F'),
      value('identity.pan', 'manual', 'abcde1234f'),
    ]);
    expect(result.alerts).toHaveLength(1);
  });

  it('refuses malformed input instead of resolving it silently', () => {
    expect(() => reconcileSources([value('', 'manual', 1)])).toThrow(/path/i);
    expect(() => reconcileSources([value('salary', 'manual', Number.NaN)])).toThrow(/number/i);
    expect(() => reconcileSources([
      value('salary', 'manual', 1),
      value('salary', 'manual', 2),
    ])).toThrow(/duplicate/i);
  });
});

/**
 * The papers that arrived after the engine's first four sources. Each is named here rather than
 * folded into `prefill`: an AIS compared as `prefill` against the portal file is prefill-against-
 * prefill, which the engine refuses to compare, so the disagreement would vanish unmentioned.
 */
describe('every paper that can state a figure has its own name', () => {
  it('reports an AIS that disagrees with the portal file', () => {
    const result = reconcileSources([
      value('otherIncome', 'prefill', 50_000_00),
      value('otherIncome', 'ais', 62_500_00),
    ]);

    expect(result.alerts).toEqual([{
      path: 'otherIncome',
      used: { source: 'ais', value: 62_500_00 },
      other: { source: 'prefill', value: 50_000_00 },
    }]);
  });

  it('keeps the certificate of record above every secondary paper', () => {
    const result = reconcileSources([
      value('salary', 'form16', 1_200_000_00),
      value('salary', 'ais', 1_100_000_00),
      value('salary', 'prefill', 1_000_000_00),
    ]);

    expect(result.use).toEqual([{ path: 'salary', source: 'form16', value: 1_200_000_00 }]);
    expect(result.alerts).toHaveLength(2);
  });

  it('keeps a person’s own figure above every paper', () => {
    const result = reconcileSources([
      value('otherIncome', 'manual', 70_000_00),
      value('otherIncome', 'ais', 62_500_00),
      value('otherIncome', 'bankInterest', 60_000_00),
    ]);

    expect(result.use).toEqual([{ path: 'otherIncome', source: 'manual', value: 70_000_00 }]);
  });

  it('ranks the department’s own statement above a bank certificate', () => {
    const result = reconcileSources([
      value('tds.other', 'bankInterest', 5_000_00),
      value('tds.other', '26as', 6_000_00),
    ]);

    expect(result.use).toEqual([{ path: 'tds.other', source: '26as', value: 6_000_00 }]);
  });

  it('names every disagreeing source when four papers state the same figure', () => {
    const result = reconcileSources([
      value('deductionsOld.80c', 'deductions', 150_000_00),
      value('deductionsOld.80c', 'form16', 120_000_00),
      value('deductionsOld.80c', 'form12bb', 130_000_00),
      value('deductionsOld.80c', 'prefill', 100_000_00),
    ]);

    expect(result.use).toEqual([
      { path: 'deductionsOld.80c', source: 'form16', value: 120_000_00 },
    ]);
    expect(result.alerts.map((alert) => alert.other.source).sort()).toEqual([
      'deductions',
      'form12bb',
      'prefill',
    ]);
  });
});
