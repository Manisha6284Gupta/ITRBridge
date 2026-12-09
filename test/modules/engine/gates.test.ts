// Task 8: form eligibility gates — the form-selector decision procedure
// (itr-wala references/form-selector.md, AY 2026-27), hand-ruled where the
// oracle has no values (agri ₹5,000 carve-out, 44AD cash-share caps).
import { describe, expect, it } from 'vitest';
import { selectForm, type GateInput } from '../../../src/modules/engine/gates';
import { computeCG } from '../../../src/modules/engine/capitalGains';
import type { CGRow } from '../../../src/modules/types';

const base: Omit<GateInput, 'capitalGains'> = {
  salary: 10_000_000, // ₹1,00,000
  dividend: 0,
  otherIncome: 0,
  houseProperty: 0,
  housePropertyNew: 0,
  deductionsOld: {},
  specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
  agricultural: 0,
  bflLoss: 0,
  capitalLossBf: 0,
  carriedForward: 0,
  hpCurrentLoss: 0,
  presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  fnoTurnover: 0,
  intradayTurnover: 0,
  hpCount: 1,
  totalIncome: 10_000_000,
};

const gate = (over: Partial<Omit<GateInput, 'capitalGains'>> & { cgRows?: CGRow[] }): GateInput => {
  const { cgRows = [], specialPlus, ...rest } = over;
  const net = (kind: CGRow['kind']): number =>
    cgRows.filter((r) => r.kind === kind).reduce((a, r) => a + r.sale - r.cost - r.expenses, 0);
  return {
    ...base,
    ...rest,
    // specialPlus is the engine-side twin of the rows: build it from them so
    // the gate's coherence check sees one row set (VDA/winnings stay spans).
    specialPlus: {
      ...base.specialPlus,
      ...(specialPlus ?? {}),
      stcg111a: net('111a'),
      ltcg112a: net('112a'),
      ltcg112: net('112'),
    },
    capitalGains: computeCG(cgRows),
  };
};

/** CG row shorthand in paise: a gain becomes sale, a loss becomes cost. */
const cg = (kind: CGRow['kind'], net: number): CGRow => ({
  kind,
  sale: net >= 0 ? net : 0,
  cost: net >= 0 ? 0 : -net,
  expenses: 0,
});

const formOf = (g: GateInput): string => {
  const r = selectForm(g);
  if ('error' in r) throw new Error(`unexpected error: ${r.error.join('; ')}`);
  return r.form;
};

describe('selectForm — ITR-1 eligibility', () => {
  it('salary-only within ₹50L → ITR-1', () => {
    expect(formOf(gate({}))).toBe('ITR-1');
  });

  it('total income exactly ₹50L stays ITR-1; one paisa above → ITR-2', () => {
    expect(formOf(gate({ totalIncome: 500_000_000 }))).toBe('ITR-1');
    expect(formOf(gate({ totalIncome: 500_000_001 }))).toBe('ITR-2');
  });

  it('₹50L gate excludes positive 112A up to ₹1.25L', () => {
    expect(formOf(gate({ totalIncome: 510_000_000, cgRows: [cg('112a', 10_000_000)] }))).toBe('ITR-1');
    expect(formOf(gate({ totalIncome: 510_000_001, cgRows: [cg('112a', 10_000_000)] }))).toBe('ITR-2');
  });

  it('112A exactly ₹1,25,000 with no loss → ITR-1 (the carve-out)', () => {
    expect(formOf(gate({ cgRows: [cg('112a', 12_500_000)] }))).toBe('ITR-1');
  });

  it('112A one paisa above ₹1,25,000 → ITR-2', () => {
    expect(formOf(gate({ cgRows: [cg('112a', 12_500_001)] }))).toBe('ITR-2');
  });

  it('any 111A STCG → ITR-2', () => {
    expect(formOf(gate({ cgRows: [cg('111a', 1)] }))).toBe('ITR-2');
  });

  it('s.112 LTCG → ITR-2', () => {
    expect(formOf(gate({ cgRows: [cg('112', 10_000)] }))).toBe('ITR-2');
  });

  it('slab-rate STCG → ITR-2', () => {
    expect(formOf(gate({ stcgSlab: 5_000 }))).toBe('ITR-2');
  });

  it('current-year capital loss (negative row) → ITR-2 even under the carve-out amount', () => {
    expect(formOf(gate({ cgRows: [cg('112a', 12_500_000), cg('111a', -1_000)] }))).toBe('ITR-2');
  });

  it('brought-forward capital loss → ITR-2', () => {
    expect(formOf(gate({ capitalLossBf: 1 }))).toBe('ITR-2');
  });

  it('brought-forward business loss with no business head → ITR-2, never ITR-1', () => {
    expect(formOf(gate({ bflLoss: 1 }))).toBe('ITR-2');
  });

  it('two house properties stay ITR-1; three → ITR-2', () => {
    expect(formOf(gate({ hpCount: 2 }))).toBe('ITR-1');
    expect(formOf(gate({ hpCount: 3 }))).toBe('ITR-2');
  });

  it('VDA income → ITR-2', () => {
    expect(formOf(gate({ specialPlus: { ...base.specialPlus, vda: 1_000 } }))).toBe('ITR-2');
  });

  it('lottery/game-show winnings → ITR-2', () => {
    expect(formOf(gate({ specialPlus: { ...base.specialPlus, winnings: 1_000 } }))).toBe('ITR-2');
  });

  it('manual disqualifiers (foreign assets) → ITR-2', () => {
    expect(formOf(gate({ disqualifiers: ['foreign_assets'] }))).toBe('ITR-2');
  });

  it('agricultural income up to ₹5,000 stays ITR-1', () => {
    expect(formOf(gate({ agricultural: 500_000 }))).toBe('ITR-1');
  });

  it('agricultural income above ₹5,000 is out of scope (partial integration)', () => {
    const r = selectForm(gate({ agricultural: 500_100 }));
    expect('error' in r).toBe(true);
  });
});

describe('selectForm — business head', () => {
  it('intraday-only → ITR-3 (speculative business)', () => {
    expect(formOf(gate({ intradayTurnover: 100_000 }))).toBe('ITR-3');
  });

  it('F&O presumptive-eligible within caps → ITR-4', () => {
    expect(
      formOf(
        gate({
          fnoTurnover: 1_000_000,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-4');
  });

  it('F&O + 111A → ITR-3', () => {
    expect(
      formOf(
        gate({
          fnoTurnover: 1_000_000,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
          cgRows: [cg('111a', 10_000)],
        }),
      ),
    ).toBe('ITR-3');
  });

  it('CG + F&O → ITR-3 (legal: ITR-3 covers everything ITR-2 does)', () => {
    expect(formOf(gate({ fnoTurnover: 2_000_000, cgRows: [cg('112', 10_000)] }))).toBe('ITR-3');
  });

  it('presumptive above ₹50L total income → ITR-3', () => {
    expect(
      formOf(
        gate({
          totalIncome: 500_000_001,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-3');
  });

  it('44AD: cash receipts ≤5% keep the ₹3Cr cap', () => {
    expect(
      formOf(
        gate({
          presumptive: { applicable: true, section: '44AD', turnover: 3_000_000_000, profit: 183_000_000, cashShare: 150_000_000 },
        }),
      ),
    ).toBe('ITR-4');
  });

  it('44AD: cash receipts above 5% drop the cap to ₹2Cr → ITR-3 above it', () => {
    expect(
      formOf(
        gate({
          presumptive: { applicable: true, section: '44AD', turnover: 2_500_000_000, profit: 155_000_000, cashShare: 250_000_000 },
        }),
      ),
    ).toBe('ITR-3');
  });

  it('44ADA: ₹75L stays ITR-4 when cash receipts ≤5%, one paisa above → ITR-3', () => {
    expect(
      formOf(
        gate({
          presumptive: { applicable: true, section: '44ADA', turnover: 750_000_000, profit: 375_000_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-4');
    expect(
      formOf(
        gate({
          presumptive: { applicable: true, section: '44ADA', turnover: 750_000_100, profit: 375_000_050, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-3');
  });

  it('44ADA: above ₹50L is ITR-4 only when cash receipts are ≤5%', () => {
    const base = { applicable: true, section: '44ADA' as const, turnover: 600_000_000, profit: 300_000_000, cashShare: 0 };
    expect(formOf(gate({ presumptive: base }))).toBe('ITR-4');
    expect(formOf(gate({ presumptive: { ...base, cashShare: 60_000_000 } }))).toBe('ITR-3');
    expect(
      formOf(gate({ presumptive: { ...base, turnover: 500_000_000, profit: 250_000_000, cashShare: 50_000_000 } })),
    ).toBe('ITR-4');
  });

  it('two house properties with eligible presumptive business → ITR-4', () => {
    expect(
      formOf(
        gate({
          hpCount: 2,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-4');
  });

  it('presumptive eligibility without a section is not assumed → ITR-3', () => {
    expect(formOf(gate({ presumptive: { applicable: true, turnover: 1_000_000, profit: 80_000, cashShare: 0 } }))).toBe('ITR-3');
  });

  it('B/F loss with presumptive business → ITR-3, never ITR-4', () => {
    expect(
      formOf(
        gate({
          bflLoss: 1,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-3');
  });

  it('presumptive 44AD with intraday income → ITR-3 (ITR-4 has no speculation schedule)', () => {
    expect(
      formOf(
        gate({
          intradayTurnover: 500_000,
          presumptive: { applicable: true, section: '44AD', turnover: 1_000_000, profit: 80_000, cashShare: 0 },
        }),
      ),
    ).toBe('ITR-3');
  });

  it('rejects non-integer or negative money at the boundary', () => {
    expect(() => selectForm(gate({ totalIncome: Number.NaN }))).toThrow(/integer/i);
    expect(() => selectForm(gate({ totalIncome: 10.5 }))).toThrow(/integer/i);
    expect(() => selectForm(gate({ fnoTurnover: -1 }))).toThrow(/>= 0/);
    expect(() => selectForm(gate({ hpCount: 1.5 }))).toThrow(/integer/i);
  });

  it('records the reasons behind its verdict', () => {
    const r = selectForm(gate({ capitalLossBf: 1 }));
    // A stable code, not a sentence: the screen turns it into words (`form.reason.*`).
    expect('form' in r && r.form === 'ITR-2' ? r.reasons : []).toContain('capitalLossBroughtForward');
    const e = selectForm(gate({ fnoTurnover: 1_000_000_000 }));
    expect('error' in e ? e.error.join(' ') : '').toMatch(/audit/i);
  });

  it('refuses ITR-1 for a loss carried forward, even with no brought-forward loss (E5)', () => {
    // `cfl` is the losses of earlier years still being carried forward. ITR-1 has no ScheduleCFL,
    // so choosing it would drop them without an error.
    expect(formOf(gate({ carriedForward: 25_000_000 }))).not.toBe('ITR-1');
  });

  it('refuses ITR-1 only for the part of a house-property loss left unabsorbed (E6)', () => {
    // The s.71(3A) ₹2L cap decides the form, not the size of the loss: a loss fully set off this
    // year leaves nothing to record, and ITR-1 stays right.
    expect(formOf(gate({ hpCurrentLoss: 1_320_000 }))).not.toBe('ITR-1');
    expect(formOf(gate({ hpCurrentLoss: 0 }))).toBe('ITR-1');
  });

  it('records the carry-forward as its own reason code', () => {
    const choice = selectForm(gate({ carriedForward: 1_000 }));
    expect(choice).toMatchObject({ reasons: ['lossCarriedForward'] });
  });

  it('44AD: profit equal to turnover stays ITR-4; one paise above → ITR-3', () => {
    const ad = { applicable: true, section: '44AD' as const, turnover: 1_000_000, profit: 1_000_000, cashShare: 0 };
    expect(formOf(gate({ presumptive: ad }))).toBe('ITR-4');
    expect(formOf(gate({ presumptive: { ...ad, profit: 1_000_001 } }))).toBe('ITR-3');
  });

  it('44ADA: profit equal to turnover stays ITR-4; one paise above → ITR-3', () => {
    const ada = { applicable: true, section: '44ADA' as const, turnover: 1_000_000, profit: 1_000_000, cashShare: 0 };
    expect(formOf(gate({ presumptive: ada }))).toBe('ITR-4');
    expect(formOf(gate({ presumptive: { ...ada, profit: 1_000_001 } }))).toBe('ITR-3');
  });

  it('44AD below the 6% digital minimum profit → ITR-3', () => {
    const digital = { applicable: true, section: '44AD' as const, turnover: 100_000_000, profit: 5_990_000, cashShare: 0 };
    expect(formOf(gate({ presumptive: digital }))).toBe('ITR-3');
    expect(formOf(gate({ presumptive: { ...digital, profit: 6_000_000 } }))).toBe('ITR-4');
  });

  it('44ADA below 50% of receipts → ITR-3', () => {
    const ada = { applicable: true, section: '44ADA' as const, turnover: 100_000_000, profit: 49_999_900, cashShare: 0 };
    expect(formOf(gate({ presumptive: ada }))).toBe('ITR-3');
    expect(formOf(gate({ presumptive: { ...ada, profit: 50_000_000 } }))).toBe('ITR-4');
  });

  it('incoherent specialPlus vs capitalGains rows is a loud error', () => {
    const coherent = gate({});
    expect(() =>
      selectForm({ ...coherent, specialPlus: { ...coherent.specialPlus, ltcg112a: 1 } }),
    ).toThrow(/one row set/);
  });

  it('combined F&O + intraday turnover at ₹1Cr → audit error, not a form', () => {
    const r = selectForm(gate({ fnoTurnover: 600_000_000, intradayTurnover: 400_000_000 }));
    expect('error' in r).toBe(true);
  });
});
