// Task 19: business-presumptive plugin — 44AD/44ADA columns inside ITR-3's
// PARTA_PL (plus the Schedule BP current-year set-off block) and ITR-4's
// ScheduleBP; the unselected section and the 44AE block stay at defaults.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, NormalizedIncome, PresumptiveIncome } from '../../../src/modules/types';
import { businessPresumptive } from '../../../src/sections/businessPresumptive';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

type Form = 'ITR-3' | 'ITR-4';

const income = (presumptive: Partial<PresumptiveIncome> = {}): NormalizedIncome & { fragments: Fragments } => ({
  ...assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0, ...presumptive },
  }),
  fragments: {},
});

const formRoot = (form: Form): Record<string, any> => {
  const schema = form === 'ITR-3' ? itr3Schema : itr4Schema;
  const skeleton = buildSkeleton(schema, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([businessPresumptive]);

const AD44 = {
  applicable: true,
  section: '44AD' as const,
  turnover: 30_000_000,
  cashShare: 1_000_000,
  profit: 1_820_000,
  businessName: 'Acme Traders',
  businessNatureCode: '09022',
};

const ADA44 = {
  applicable: true,
  section: '44ADA' as const,
  turnover: 5_000_000,
  cashShare: 500_000,
  profit: 2_500_000,
  businessName: 'Acme Software',
  businessNatureCode: '14001',
};

describe('businessPresumptive.map — ITR-4', () => {
  it('fills the 44AD block and leaves 44ADA/44AE at their skeleton defaults', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply('businessPresumptive', 'ITR-4', income(AD44), form, { regime: 'new' });

    expect(form.ScheduleBP.PersumptiveInc44AD).toMatchObject({
      GrsTotalTrnOver: toRupees(30_000_000),
      GrsTrnOverBank: toRupees(29_000_000),
      GrsTotalTrnOverInCash: toRupees(1_000_000),
      GrsTrnOverAnyOthMode: 0,
      PersumptiveInc44AD6Per: toRupees(1_740_000),
      PersumptiveInc44AD8Per: toRupees(80_000),
      TotPersumptiveInc44AD: toRupees(1_820_000),
    });
    expect(form.ScheduleBP.PersumptiveInc44ADA).toEqual(fresh.ScheduleBP.PersumptiveInc44ADA);
    expect(form.ScheduleBP.PersumptiveInc44AE).toEqual(fresh.ScheduleBP.PersumptiveInc44AE);
    expect(form.ScheduleBP.GoodsDtlsUs44AE).toEqual([]);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 1_820_000 });
    expect(result.leftovers.some((entry) => /bank receipts/i.test(entry))).toBe(true);
    expect(result.leftovers.some((entry) => /business name/i.test(entry))).toBe(false);
    expect(form.ScheduleBP.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
  });

  it('fills the 44ADA block and leaves 44AD untouched', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    registry.apply('businessPresumptive', 'ITR-4', income(ADA44), form, { regime: 'new' });

    expect(form.ScheduleBP.PersumptiveInc44ADA).toMatchObject({
      GrsReceipt: toRupees(5_000_000),
      GrsTrnOverBank44ADA: toRupees(4_500_000),
      GrsTotalTrnOverInCash44ADA: toRupees(500_000),
      GrsTrnOverAnyOthMode44ADA: 0,
      TotPersumptiveInc44ADA: toRupees(2_500_000),
    });
    expect(form.ScheduleBP.PersumptiveInc44AD).toEqual(fresh.ScheduleBP.PersumptiveInc44AD);
  });
});

describe('businessPresumptive.map — ITR-3', () => {
  it('fills the 44AD columns in PARTA_PL and the Schedule BP set-off block', () => {
    const form = formRoot('ITR-3');
    const fresh = formRoot('ITR-3');
    const result = registry.apply('businessPresumptive', 'ITR-3', income(AD44), form, { regime: 'new' });

    expect(form.PARTA_PL.PersumptiveInc44AD).toMatchObject({
      GrsTrnOverOrReceipt: toRupees(30_000_000),
      GrsTrnOverBank: toRupees(29_000_000),
      GrsTotalTrnOverInCash: toRupees(1_000_000),
      GrsTrnOverAnyOthMode: 0,
      PersumptiveInc44AD6Per: toRupees(1_740_000),
      PersumptiveInc44AD8Per: toRupees(80_000),
      TotPersumptiveInc44AD: toRupees(1_820_000),
    });
    expect(form.ITR3ScheduleBP.BusSetoffCurrYr).toMatchObject({
      LossSetOffOnBusLoss: 0,
      TotLossSetOffOnBus: 0,
      LossRemainSetOffOnBus: 0,
    });
    expect(form.ITR3ScheduleBP.BusSetoffCurrYr.SpeculativeInc)
      .toEqual(fresh.ITR3ScheduleBP.BusSetoffCurrYr.SpeculativeInc);
    expect(form.PARTA_PL.PersumptiveInc44ADA).toEqual(fresh.PARTA_PL.PersumptiveInc44ADA);
    expect(form.PARTA_PL.NatOfBus44AE).toEqual([]);
    expect(form.PARTA_PL.GoodsDtlsUs44AE).toEqual([]);
    expect(form.PARTA_PL.TotalNumOfMonths).toBe(0);
    expect(form.PARTA_PL.TotalPrsumptvIncUs44E).toBe(0);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 1_820_000 });
    expect(form.PARTA_PL.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
    expect(form.PartA_GEN2.NatOfBus.NatureOfBusiness).toEqual([
      { Code: '09022', TradeName1: 'Acme Traders' },
    ]);
  });

  it('fills the 44ADA columns in PARTA_PL and leaves 44AD untouched', () => {
    const form = formRoot('ITR-3');
    const fresh = formRoot('ITR-3');
    registry.apply('businessPresumptive', 'ITR-3', income(ADA44), form, { regime: 'new' });

    expect(form.PARTA_PL.PersumptiveInc44ADA).toMatchObject({
      GrsReceipt: toRupees(5_000_000),
      GrsTrnOverBank44ADA: toRupees(4_500_000),
      GrsTotalTrnOverInCash44ADA: toRupees(500_000),
      GrsTrnOverAnyOthMode44ADA: 0,
      TotPersumptiveInc44ADA: toRupees(2_500_000),
    });
    expect(form.PARTA_PL.PersumptiveInc44AD).toEqual(fresh.PARTA_PL.PersumptiveInc44AD);
  });
});

describe('businessPresumptive.map — refusals and defaults', () => {
  it('leaves the schedules untouched and reports a missing section', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ applicable: true, turnover: 1_000_000, profit: 80_000, cashShare: 0 }),
      form,
      { regime: 'new' },
    );

    expect(form.ScheduleBP).toEqual(fresh.ScheduleBP);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 0 });
    expect(result.leftovers.some((entry) => /section/i.test(entry))).toBe(true);
  });

  it('writes only the total when the declared profit exceeds the 6%/8% split', () => {
    const form = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ ...AD44, profit: 2_000_000 }),
      form,
      { regime: 'new' },
    );

    expect(form.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(toRupees(2_000_000));
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD6Per).toBe(0);
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD8Per).toBe(0);
    expect(result.leftovers.some((entry) => /6%|8%|split/i.test(entry))).toBe(true);
  });

  it('leaves the 6%/8% columns unwritten when the shades are not whole rupees', () => {
    const form = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ ...AD44, turnover: 101_525, cashShare: 625, profit: 6_104 }),
      form,
      { regime: 'new' },
    );

    expect(form.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(toRupees(6_104));
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD6Per).toBe(0);
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD8Per).toBe(0);
    expect(result.leftovers.some((entry) => /6%|8%|split/i.test(entry))).toBe(true);
  });

  it('refuses a turnover above the form maximum', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 3_000_000_100, cashShare: 0, profit: 240_000_000 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/3,00,00,000/);
  });

  it('drops the 44AD cap to ₹2Cr when cash receipts exceed 5%', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 2_500_000_000, cashShare: 300_000_000, profit: 200_000_000 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/2,00,00,000/);
  });

  it('applies the ₹50L 44ADA cap when cash receipts exceed 5%', () => {
    // ₹60L turnover with 10% cash is outside 44ADA; the gate sends it to
    // ITR-3, and the plugin must not then write a ₹75L-capped claim.
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-3',
        income({
          applicable: true,
          section: '44ADA',
          turnover: 600_000_000,
          cashShare: 60_000_000,
          profit: 300_000_000,
        }),
        formRoot('ITR-3'),
        { regime: 'new' },
      ),
    ).toThrow(/50,00,000/);
  });

  it('keeps the ₹75L 44ADA cap when cash receipts are within 5%', () => {
    const form = formRoot('ITR-3');
    registry.apply(
      'businessPresumptive',
      'ITR-3',
      income({
        applicable: true,
        section: '44ADA',
        turnover: 600_000_000,
        cashShare: 0,
        profit: 300_000_000,
      }),
      form,
      { regime: 'new' },
    );
    expect(form.PARTA_PL.PersumptiveInc44ADA.GrsReceipt).toBe(6_000_000);
  });

  it('refuses a 44ADA claim below the 50% profit floor', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-3',
        income({
          applicable: true,
          section: '44ADA',
          turnover: 600_000_000,
          cashShare: 0,
          profit: 100_000_000, // ₹10,00,000 = 16.7%
        }),
        formRoot('ITR-3'),
        { regime: 'new' },
      ),
    ).toThrow(/below 50%/i);
  });

  it('refuses a 44AD claim below the 6%/8% profit floor', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, profit: 1_000_000 }), // floor is ₹18,20,000
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/statutory floor/i);
  });

  it('refuses cash receipts above the turnover', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 1_000_000, cashShare: 1_000_001 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/cash receipts/i);
  });

  it('does nothing when presumptive income is absent', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply('businessPresumptive', 'ITR-4', income(), form, { regime: 'new' });
    expect(form.ScheduleBP).toEqual(fresh.ScheduleBP);
    expect(result.leftovers).toEqual([]);
  });
});
