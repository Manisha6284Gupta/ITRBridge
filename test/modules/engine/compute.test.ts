// Task 5: both-regime computation. Golden sweep (every Task 4 id, including
// s.89 relief) proves the oracle port; unit tests pin the ported behaviours the
// sweep alone cannot discriminate. Money is integer paise; rates are integer
// basis-points.
import { describe, expect, it } from 'vitest';
import { loadGolden, paise } from '../../golden/load';
import type { NormalizedIncome } from '../../../src/modules/types';
import { fromOracleInput } from '../../golden/map';
import { computeBothRegimes, EngineError } from '../../../src/modules/engine/compute';
import { MoneyError } from '../../../src/modules/money/money';

// ---------------------------------------------------------------------------
// Test helper imported from test/golden/map.ts (see the head comment there).
// ---------------------------------------------------------------------------
describe('computeBothRegimes — golden sweep vs itr-wala engine 1.3.0', () => {
  const golden = loadGolden();

  for (const gl of golden.cases) {
    it(`matches oracle components for ${gl.id}`, () => {
      const input = gl.input as Record<string, unknown>;
      const result = computeBothRegimes(fromOracleInput(input), {
        age: (gl.input.age_category === 'senior' ? 60 : gl.input.age_category === 'super_senior' ? 80 : 18) as 18 | 60 | 80,
        // Belated = a return-purpose filing after its due date (oracle compute()).
        filedLate: gl.input.purpose === 'return' && String(gl.input.filing_date) > String(gl.input.due_date),
      });
      for (const regime of ['new', 'old'] as const) {
        const t = gl.expected[regime].tax as Record<string, number>;
        const actual = result[regime];
        const expected = {
          taxableTotal: paise(gl.expected[regime].total_income),
          slabTax: paise(t.slab_tax),
          specialTaxTotal: paise(t.special_tax),
          // Golden stores gross rebate and gross surcharge with separate relief
          // fields; the engine contract folds and nets them respectively.
          rebate87a: paise(t.rebate_87a + t.marginal_relief_87a),
          surcharge: paise(t.surcharge - t.surcharge_marginal_relief),
          cess: paise(t.cess),
          total: paise(t.total_tax_liability),
          relief89: paise(t.relief_89),
          // The channel is the oracle's own string list, verbatim and ordered.
          warnings: gl.expected[regime].warnings ?? [],
        };
        // special/ccd1Allowed are internal form-writing carriers, not oracle
        // contract fields; they have their own pinned tests.
        const { special: _special, ccd1Allowed: _ccd1, ...contract } = actual;
        expect(contract, gl.id).toEqual(expected);
      }
    });
  }

  it('selects the cheaper regime structurally', () => {
    for (const gl of golden.cases) {
      const result = computeBothRegimes(fromOracleInput(gl.input as Record<string, unknown>), {
        age: (gl.input.age_category === 'senior' ? 60 : gl.input.age_category === 'super_senior' ? 80 : 18) as 18 | 60 | 80,
      });
      const cheaper = result.new.total < result.old.total ? 'new' : result.old.total < result.new.total ? 'old' : 'new';
      expect(result.selected, gl.id).toBe(cheaper);
    }
  });
});

// ---------------------------------------------------------------------------
// Unit pins for ported behaviours the sweep cannot discriminate.
// ---------------------------------------------------------------------------
describe('computeBothRegimes — ported behaviours', () => {
  const base: NormalizedIncome = {
    salary: 0,
    dividend: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    otherIncome: 0,
    agricultural: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    capitalLossBf: 0,
    bflLoss: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  };

  it('new 87A tests s.288A-rounded slab-rate income, not total income', () => {
    const r = computeBothRegimes(
      { ...base, salary: 110_000_000, specialPlus: { ...base.specialPlus, ltcg112a: 20_000_000 } },
      { age: 18 },
    );
    // Slab ₹10.25L → ₹42,500 rebate; 112A ₹2L leaves ₹75,000 taxable → ₹9,375.
    expect(r.new.taxableTotal).toBe(122_500_000);
    expect(r.new.slabTax).toBe(4_250_000);
    expect(r.new.specialTaxTotal).toBe(937_500);
    expect(r.new.rebate87a).toBe(4_250_000);
    expect(r.new.cess).toBe(37_500);
    expect(r.new.total).toBe(975_000);
    expect(r.new.warnings).toContain(
      'Special-rate income is outside 87A; only slab-rate income is tested.',
    );
  });

  it('new 87A marginal relief catches 12.1L slab income and leaves special tax untouched', () => {
    const slabOnly = computeBothRegimes({ ...base, salary: 128_500_000 }, { age: 18 });
    // Slab ₹12.10L → ₹6,150 tax, excess ₹10,000, relief ₹5,150 → ₹1,040.
    expect(slabOnly.new.rebate87a).toBe(5_150_000);
    expect(slabOnly.new.total).toBe(1_040_000);

    const withSpecial = computeBothRegimes(
      { ...base, salary: 128_500_000, specialPlus: { ...base.specialPlus, stcg111a: 10_000_000 } },
      { age: 18 },
    );
    // ₹20,000 special tax is outside the rebate: 6,150 + 2,000 − 5,150 = ₹3,000 + cess = ₹31,200.
    expect(withSpecial.new.specialTaxTotal).toBe(2_000_000);
    expect(withSpecial.new.rebate87a).toBe(5_150_000);
    expect(withSpecial.new.total).toBe(3_120_000);
  });

  it('new 87A keeps the full rebate at a ₹12L slab even with special income above the threshold', () => {
    const r = computeBothRegimes(
      { ...base, salary: 127_500_000, specialPlus: { ...base.specialPlus, ltcg112a: 20_000_000 } },
      { age: 18 },
    );
    expect(r.new.slabTax).toBe(6_000_000);
    expect(r.new.rebate87a).toBe(6_000_000);
    expect(r.new.total).toBe(975_000);
    expect(r.new.warnings).toContain(
      'Special-rate income is outside 87A; only slab-rate income is tested.',
    );
  });

  it('s.89 relief is netted after cess and capped at the pre-relief tax', () => {
    const r = computeBothRegimes(
      { ...base, salary: 150_000_000, relief89: 50_000_000 },
      { age: 18 },
    );
    // New pre-relief ₹97,500; old pre-relief ₹2,57,400 — the ₹5L input caps.
    expect(r.new.relief89).toBe(9_750_000);
    expect(r.new.total).toBe(0);
    expect(r.new.warnings).toContain(
      'Relief under s.89 of 97,500 applied - Form 10E must be e-filed BEFORE the return, or CPC disallows the relief and raises a demand.',
    );
    expect(r.old.relief89).toBe(25_740_000);
    expect(r.old.total).toBe(0);
  });

  it('s.89 relief leaves total income untouched and refuses a negative amount', () => {
    const plain = computeBothRegimes({ ...base, salary: 150_000_000 }, { age: 18 });
    const relieved = computeBothRegimes({ ...base, salary: 150_000_000, relief89: 5_000_000 }, { age: 18 });
    expect(relieved.new.taxableTotal).toBe(plain.new.taxableTotal);
    expect(relieved.new.total).toBe(plain.new.total - 5_000_000);
    expect(() => computeBothRegimes({ ...base, relief89: -1 }, { age: 18 })).toThrow(/relief89.*>= 0/);
  });

  it('business income without a presumptive section warns about the quarterly instalments', () => {
    const r = computeBothRegimes(
      { ...base, salary: 1_000_000, presumptive: { applicable: true, turnover: 0, profit: 500_000, cashShare: 0 } },
      { age: 18 },
    );
    const note = 'Presumptive section not supplied: using quarterly advance-tax instalments. Confirm eligibility and set presumptive_section to 44AD or 44ADA for the single March instalment. 44AE is unsupported.';
    expect(r.new.warnings).toContain(note);
    expect(r.old.warnings).toContain(note);
  });

  it('presumptive-only legacy input without a section warns to record the section', () => {
    const r = computeBothRegimes(
      { ...base, presumptive: { applicable: true, turnover: 0, profit: 500_000, cashShare: 0 } },
      { age: 18 },
    );
    expect(r.new.warnings).toContain(
      'Legacy FY 2025-26 presumptive-only input: retaining the single March instalment. Confirm 44AD/44ADA eligibility and record presumptive_section.',
    );
  });

  it('new regime burns unused basic exemption in fixed order 111A → 112A → 112', () => {
    // salary ₹1,50,000 → new slab ₹75,000; unused BE ₹3,25,000.
    // Fixed order: 111A ₹2,00,000 fully absorbed; 112A (after its ₹1.25L
    // tax-stage exemption, only ₹25,000) absorbed; 112 absorbs the last ₹1,00,000
    // → ₹50,000 taxable × 12.5% = ₹6,250 + 4% cess = ₹6,500. (Not the cheapest
    // possible absorption — the new regime uses the fixed highest-rate-first order.)
    const r = computeBothRegimes(
      { ...base, salary: 15_000_000,
        specialPlus: { stcg111a: 20_000_000, ltcg112a: 15_000_000, ltcg112: 15_000_000 } },
      { age: 18 },
    );
    expect(r.new.total).toBe(650_000);
  });

  it('old regime permutes absorption orders and keeps the cheapest lawful outcome', () => {
    // Unused old BE ₹1,50,000; 111A ₹2,00,000 + 112 ₹1,00,000.
    // 111A-first: 111A rem ₹50,000 (₹10,000 tax, rebateable); 112 ₹12,500 tax
    //   → special ₹22,500; TI ₹4,00,000 → old 87A rebate min(22,500, 12,500)
    //   = ₹12,500 → after ₹10,000 → total ₹10,400.
    // 112-first: 112 wiped, 111A rem ₹1,50,000 (₹30,000 tax), rebate capped
    //   ₹12,500 → after ₹17,500 → total ₹18,200 — rejected.
    const r = computeBothRegimes(
      { ...base, salary: 15_000_000,
        specialPlus: { stcg111a: 20_000_000, ltcg112a: 0, ltcg112: 10_000_000 } },
      { age: 18 },
    );
    expect(r.old.total).toBe(1_040_000);
  });

  it('house-property loss sets off against capital gains, 111A first, never VDA/winnings', () => {
    // Old regime: salary net ₹1,50,000 + HP −₹2,00,000 → residual ₹50,000 set off: 111A ₹20,000 first, then ₹30,000 of 112.
    // BE absorption (slab income 0) then wipes the remaining ₹30,000 of 112 → ₹0.
    const r = computeBothRegimes(
      { ...base, salary: 20_000_000, houseProperty: -20_000_000, housePropertyNew: 0,
        specialPlus: { stcg111a: 2_000_000, ltcg112a: 0, ltcg112: 6_000_000, vda: 5_000_000 } },
      { age: 18 },
    );
    // Old: after set-off + absorption, 111A/112A/112 all zero; VDA ₹50,000 × 30% = ₹15,000; TI ₹50,000 ≤ 5L but
    // rebate excludes VDA tax → total = 15,000 + 4% cess = ₹15,600, ₹10-rounded.
    expect(r.old.total).toBe(1_560_000);
    // New: HP loss not set off (hpNew = 0): slab = ₹1,25,000; unused BE ₹3,75,000
    // absorbs 111A ₹20,000 and 112 ₹60,000 → special = VDA ₹15,000 (VDA is never absorbed).
    expect(r.new.total).toBe(1_560_000);
  });

  it('mixed HP portfolio: old nets to zero must not zero the new regime', () => {
    // let-out profit ₹1,80,000 (same both regimes) + self-occupied interest ₹1,80,000:
    // old net = 0, new net = ₹1,80,000. The required pair makes this unambiguous.
    const r = computeBothRegimes(
      { ...base, salary: 20_000_000, houseProperty: 0, housePropertyNew: 18_000_000 }, { age: 18 },
    );
    // New: slab = ₹2,15,000 (+1,80,000 − 75,000 std on ₹2,00,000 salary is ₹1,25,000 + 1,80,000 − ... )
    // Exact: salary net ₹1,25,000, HP +₹1,80,000 → slab ₹3,05,000, taxable ₹3,05,000 → 5% band → ₹1,525 + cess = ₹1,586, ₹10-rounded.
    expect(r.new.taxableTotal).toBe(30_500_000); // new: ₹1,25,000 salary net + ₹1,80,000 HP
    expect(r.old.taxableTotal).toBe(15_000_000); // old: ₹1,50,000 salary net + ₹0 HP
  });

  it('s.288A rounds total income to the nearest ₹10, half-up', () => {
    const down = computeBothRegimes({ ...base, salary: 100_004 * 100 }, { age: 18 });
    expect(down.new.taxableTotal).toBe(2_500_000); // ₹25,004 slab → ₹25,000

    const up = computeBothRegimes({ ...base, salary: 3_75_005 * 100 }, { age: 18 });
    expect(up.new.taxableTotal).toBe(30_001_000); // ₹3,00,005 slab → ₹3,00,010
  });

  it('dividend income escapes the 25%/37% exclusive tiers (clause (c)/(d) exclusion)', () => {
    // Salary ₹1,99,00,000 + dividend ₹10,00,000 → TI ₹2,09,00,000 crosses ₹2Cr only inclusively.
    // excl = TI − dividend = ₹1,98,25,000 ≤ ₹2Cr → 15% total-measure tier, NOT 25%.
    const r = computeBothRegimes(
      { ...base, salary: 199_00_000 * 100, dividend: 10_00_000 * 100 }, { age: 18 },
    );
    // slab = ₹2,08,25,000 → slab tax ₹5,827,500; surcharge 15% = ₹874,125 (15% ≤ 15% cap: no dividend re-attribution);
    // cess 4% → total ₹69,69,690.
    expect(r.new.surcharge).toBe(87_412_500);
    expect(r.new.total).toBe(696_969_000);
  });

  it('belated filing locks selection to the new regime (s.115BAC(6)) while keeping both results', () => {
    const r = computeBothRegimes({ ...base, salary: 120_000_000 }, { age: 18, filedLate: true });
    expect(r.selected).toBe('new');
    expect(r.reasonCode).toBe('belated_locked');
    expect(r.old.total).toBeGreaterThan(r.new.total);
  });

  it('employer NPS caps differ by regime and employer type; missing basic+DA is refused', () => {
    const capped = computeBothRegimes(
      { ...base, salary: 150_000_000, employerNps: 10_000_000, basicPlusDa: 80_000_000, employerNpsGovernment: false },
      { age: 18 },
    );
    expect(capped.old.taxableTotal).toBe(137_000_000); // ₹14,50,000 − ₹80,000 (10% cap)
    expect(capped.new.taxableTotal).toBe(132_500_000); // ₹14,25,000 − ₹1,00,000 (under the 14% cap)

    const government = computeBothRegimes(
      { ...base, salary: 150_000_000, employerNps: 10_000_000, basicPlusDa: 80_000_000, employerNpsGovernment: true },
      { age: 18 },
    );
    expect(government.old.taxableTotal).toBe(135_000_000); // ₹14,50,000 − ₹1,00,000 (14% cap)
    expect(government.new.taxableTotal).toBe(132_500_000);

    const unknown = computeBothRegimes(
      { ...base, salary: 150_000_000, employerNps: 10_000_000, basicPlusDa: 80_000_000 },
      { age: 18 },
    );
    expect(unknown.old.taxableTotal).toBe(137_000_000);
    expect(unknown.old.warnings.some((warning) => /government|category/i.test(warning))).toBe(true);

    expect(() => computeBothRegimes(
      { ...base, salary: 150_000_000, employerNps: 10_000_000 },
      { age: 18 },
    )).toThrow(EngineError);
  });

  it('s.16(ii) entertainment allowance is subtracted in the old regime only', () => {
    const r = computeBothRegimes(
      { ...base, salary: 10_000_000, entertainmentAllowance16ii: 500_000 },
      { age: 18 },
    );
    expect(r.old.taxableTotal).toBe(4_500_000); // ₹1,00,000 − std ₹50,000 − entertainment ₹5,000
    expect(r.new.taxableTotal).toBe(2_500_000); // new std ₹75,000; entertainment ignored
    expect(r.new.warnings.some((warning) => /entertainment/i.test(warning))).toBe(true);
  });

  it('80CCD(1) is capped at 10% of basic+DA and shares the 1.5L aggregate', () => {
    const subCap = computeBothRegimes(
      {
        ...base,
        salary: 20_000_000,
        basicPlusDa: 10_000_000,
        deductionsOld: { '80ccd_1': 5_000_000 },
      },
      { age: 18 },
    );
    expect(subCap.old.taxableTotal).toBe(14_000_000); // ₹2,00,000 − std ₹50,000 − ₹10,000
    expect(subCap.old.warnings.some((warning) => /80CCD\(1\)/i.test(warning))).toBe(true);
    expect(subCap.new.warnings.some((warning) => /personal NPS/i.test(warning))).toBe(true);

    const aggregate = computeBothRegimes(
      {
        ...base,
        salary: 30_000_000,
        basicPlusDa: 30_000_000,
        deductionsOld: { '80c': 15_000_000, '80ccd_1': 5_000_000 },
      },
      { age: 18 },
    );
    expect(aggregate.old.taxableTotal).toBe(10_000_000); // ₹3,00,000 − std ₹50,000 − aggregate ₹1,50,000
    expect(aggregate.old.warnings.some((warning) => /aggregate/i.test(warning))).toBe(true);
  });

  it('80CCD(1) uses 20% of GTI when there is no salary', () => {
    const r = computeBothRegimes(
      { ...base, otherIncome: 10_000_000, deductionsOld: { '80ccd_1': 3_000_000 } },
      { age: 18 },
    );
    expect(r.old.taxableTotal).toBe(8_000_000);
  });

  it('80CCD(1) with salary but no basic+DA is a typed refusal', () => {
    expect(() => computeBothRegimes(
      { ...base, salary: 20_000_000, deductionsOld: { '80ccd_1': 5_000_000 } },
      { age: 18 },
    )).toThrow(/CCD1_BASIC_DA_REQUIRED|basic\+DA/i);
  });

  it('agricultural income above ₹5,000 is a loud typed error; ≤ ₹5,000 changes nothing', () => {
    const neutral = computeBothRegimes({ ...base, salary: 20_000_000 }, { age: 18 });
    const withAgri = computeBothRegimes({ ...base, salary: 20_000_000, agricultural: 500_000 }, { age: 18 });
    expect(withAgri.new.total).toBe(neutral.new.total);
    expect(() => computeBothRegimes({ ...base, salary: 20_000_000, agricultural: 500_001 }, { age: 18 }))
      .toThrow(EngineError);
  });

  it('unknown non-zero Chapter VI-A keys are a loud typed error', () => {
    expect(() => computeBothRegimes({ ...base, deductionsOld: { '80zz': 100_00 } }, { age: 18 }))
      .toThrow(EngineError);
  });

  it('44AE is not a supported presumptive section (oracle parity)', () => {
    expect(() => computeBothRegimes(
      { ...base, presumptive: { applicable: true, section: '44AE' as '44AD', turnover: 0, profit: 100_000, cashShare: 0 } },
      { age: 18 },
    )).toThrow(EngineError);
  });

  it('80E education-loan interest is old-regime-only and loudly skipped in the new regime', () => {
    const r = computeBothRegimes(
      { ...base, salary: 10_000_000, deductionsOld: { '80e': 2_000_000 } },
      { age: 18 },
    );
    expect(r.old.taxableTotal).toBe(3_000_000); // ₹1,00,000 − std ₹50,000 − 80E ₹20,000
    expect(r.new.taxableTotal).toBe(2_500_000); // ₹1,00,000 − new std ₹75,000; 80E ignored
    expect(r.new.warnings.some((warning) => /education-loan interest/.test(warning))).toBe(true);
  });

  it('negative money inputs are rejected at the trust boundary', () => {
    expect(() => computeBothRegimes({ ...base, salary: -1 }, { age: 18 })).toThrow(MoneyError);
  });

  it('exposes the allowed 80CCD(1) on the 20%-GTI branch, capped by the ₹1.5L aggregate', () => {
    const r = computeBothRegimes(
      { ...base, otherIncome: 100_000_000, deductionsOld: { '80ccd_1': 30_000_000 } },
      { age: 18 },
    );
    // 20% of ₹10L = ₹2L, then the s.80CCE ₹1.5L aggregate binds.
    expect(r.old.ccd1Allowed).toBe(15_000_000);
    expect(r.old.taxableTotal).toBe(85_000_000);
  });

  it('exposes the allowed 80CCD(1) on the basic+DA branch', () => {
    const r = computeBothRegimes(
      {
        ...base,
        salary: 100_000_000,
        basicPlusDa: 60_000_000,
        deductionsOld: { '80ccd_1': 20_000_000 },
      },
      { age: 18 },
    );
    // 10% of ₹6L basic+DA = ₹60,000.
    expect(r.old.ccd1Allowed).toBe(6_000_000);
  });
});
