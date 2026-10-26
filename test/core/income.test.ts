// Task 6: NormalizedIncome assembly (founder amendment). Later sources fill
// missing keys only; any disagreement or missing required key is loud.
import { describe, expect, it } from 'vitest';
import { assembleIncome, IncomeError } from '../../src/core/income';
import type { NormalizedIncome } from '../../src/modules/types';

const zero: Partial<NormalizedIncome> = {
  dividend: 0,
  otherIncome: 0,
  houseProperty: 0,
  housePropertyNew: 0,
  deductionsOld: {},
  specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
  agricultural: 0,
  bflLoss: 0,
  capitalLossBf: 0,
  presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
};

describe('assembleIncome', () => {
  const without = (key: keyof NormalizedIncome): Partial<NormalizedIncome> => {
    const o = { ...zero } as Record<string, unknown>;
    delete o[key];
    return o as Partial<NormalizedIncome>;
  };

  it('fills missing keys in call order; equal duplicate values are not conflicts', () => {
    const r = assembleIncome(
      { ...without('dividend'), salary: 1_000 },
      { source: 'form16', income: { salary: 1_000, deductionsOld: { '80c': 500 } } },
      { source: 'prefill', income: { dividend: 200, deductionsOld: { '80d': 300 } } },
    );
    expect(r.salary).toBe(1_000);
    expect(r.dividend).toBe(200);
    expect(r.deductionsOld).toEqual({ '80c': 500, '80d': 300 });
    expect(r.specialPlus).toEqual({ stcg111a: 0, ltcg112a: 0, ltcg112: 0 });
  });

  it('throws a source-named conflict when two parts disagree', () => {
    expect(() =>
      assembleIncome({ ...zero, salary: 1_000 }, { source: 'prefill', income: { salary: 2_000 } }),
    ).toThrow(/conflict on 'salary'.*1000.*prefill.*2000/i);
    expect(() =>
      assembleIncome({ ...zero, salary: 1_000 }, { source: 'prefill', income: { salary: 2_000 } }),
    ).toThrow(IncomeError);
  });

  it('throws when a required key was never supplied', () => {
    expect(() => assembleIncome({ salary: 1_000 })).toThrow(/dividend/);
  });

  it('rejects non-integer or negative money at the boundary', () => {
    expect(() => assembleIncome({ ...zero, salary: 1_000.5 })).toThrow(/integer/i);
    expect(() => assembleIncome({ ...zero, salary: -5 })).toThrow(/>= 0/);
    expect(() => assembleIncome({ ...zero, salary: 1_000, houseProperty: -100 })).not.toThrow();
    expect(() => assembleIncome({ ...zero, salary: 1_000, relief89: 1.5 })).toThrow(/integer/i);
    expect(() => assembleIncome({ ...zero, salary: 1_000, relief89: -1 })).toThrow(/>= 0/);
  });

  it('rejects wrong-typed contract sub-objects instead of reading them as empty', () => {
    expect(() =>
      assembleIncome({ ...zero, salary: 1_000, deductionsOld: 5 as unknown as Record<string, number> }),
    ).toThrow(/plain object/i);
    expect(() =>
      assembleIncome({ ...zero, salary: 1_000, specialPlus: 'x' as unknown as NormalizedIncome['specialPlus'] }),
    ).toThrow(/plain object/i);
  });

  it('hpPreClampNet is integer paise and may be negative (a loss)', () => {
    expect(() => assembleIncome({ ...zero, salary: 1_000, hpPreClampNet: -20_000 })).not.toThrow();
    expect(() => assembleIncome({ ...zero, salary: 1_000, hpPreClampNet: 1.5 })).toThrow(/integer/i);
  });
});
