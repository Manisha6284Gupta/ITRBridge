// Task 14C: other-sources normalizer — totals, s.57(iia), 80TTA/80TTB split.
import { describe, expect, it } from 'vitest';
import { derive80TtaTtb, normalizeOtherSources } from '../../src/core/otherSources';
import type { OtherSourcesFrag } from '../../src/modules/types';

const frag: OtherSourcesFrag = {
  rows: [
    { nature: 'SAV', amount: 5_000_000, source: 'ais' },
    { nature: 'IFD', amount: 12_000_000, source: 'bank' },
    { nature: 'DIV', amount: 3_000_000, source: 'ais' },
    { nature: 'FAP', amount: 9_000_000, source: 'manual' },
    { nature: 'OTH', amount: 1_000_000, source: 'manual' },
  ],
};

describe('normalizeOtherSources', () => {
  it('sums the natures and applies the old-regime family-pension cap', () => {
    const result = normalizeOtherSources(frag, 'old');
    expect(result.gross).toBe(30_000_000);
    expect(result.familyPensionDeduction).toBe(1_500_000);
    expect(result.net).toBe(28_500_000);
    expect(result.savings).toBe(5_000_000);
    expect(result.fd).toBe(12_000_000);
    expect(result.dividend).toBe(3_000_000);
  });

  it('caps the family-pension deduction at ₹15k old / ₹25k new', () => {
    const big: OtherSourcesFrag = { rows: [{ nature: 'FAP', amount: 60_000_000, source: 'manual' }] };
    expect(normalizeOtherSources(big, 'old').familyPensionDeduction).toBe(1_500_000);
    expect(normalizeOtherSources(big, 'new').familyPensionDeduction).toBe(2_500_000);
  });

  it('warns on duplicate rows', () => {
    const result = normalizeOtherSources({ rows: [frag.rows[0], frag.rows[0]] }, 'old');
    expect(result.warnings.some((warning) => /duplicate/i.test(warning))).toBe(true);
  });
});

describe('derive80TtaTtb', () => {
  it('gives a regular taxpayer the savings-only 80TTA cap', () => {
    expect(derive80TtaTtb(frag, 18, 'old').amount).toBe(1_000_000);
  });

  it('gives a senior the savings+FD 80TTB cap', () => {
    expect(derive80TtaTtb(frag, 60, 'old').amount).toBe(5_000_000);
  });

  it('is zero in the new regime', () => {
    expect(derive80TtaTtb(frag, 60, 'new').amount).toBe(0);
  });

  it('respects an explicit claim below the cap and never exceeds the base', () => {
    expect(derive80TtaTtb(frag, 18, 'old', 500_000).amount).toBe(500_000);
    expect(derive80TtaTtb(frag, 18, 'old', 5_000_000).amount).toBe(1_000_000);
  });
});
