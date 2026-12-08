// Task 15: deduction rules — caps, total reconciliation, allowed <= claimed.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Fragments, NormalizedIncome } from '../../../src/modules/types';
import { deductions } from '../../../src/sections/deductions';
import { rules } from '../../../src/sections/deductions/rules';

type AnyRec = Record<string, any>;

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));

const income = (): NormalizedIncome & { fragments: Fragments } => ({
  ...assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: { '80c': 20_000_000, '80d': 3_000_000 },
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  }),
  fragments: {
    deductions: {
      section80C: [{ identificationNo: 'ELSS-1', amount: 20_000_000 }],
      section80D: {
        seniorSelfFamily: 'N',
        parentsSenior: 'N',
        eligibleAmount: 3_000_000,
        selfFamilyPremium: 1_500_000,
        parentsPremium: 1_500_000,
        insurers: [
          { tier: 'selfFamily', senior: false, insurerName: 'Star Health', policyNo: 'P-100', amount: 1_500_000 },
          { tier: 'parents', senior: false, insurerName: 'Star Health', policyNo: 'P-200', amount: 1_500_000 },
        ],
      },
    },
  },
});

const formRoot = (): Record<string, any> => {
  const skeleton = buildSkeleton(itr1Schema, 'ITR-1') as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR.ITR1;
};

const registry = registerPlugins([deductions]);
const capsRule = rules.find((entry) => entry.id === 'deductions.caps-and-total')!;
const claimRule = rules.find((entry) => entry.id === 'deductions.allowed-not-above-claim')!;

describe('deduction rules', () => {
  it('passes after a consistent aggregate fill', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    expect(capsRule.check({ ITR: { ITR1: form } })).toBeNull();
    expect(claimRule.check({ ITR: { ITR1: form } })).toBeNull();
  });

  it('flags a section above its cap', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80C = 200_000;
    expect(capsRule.check({ ITR: { ITR1: form } })).toMatch(/cap/i);
  });

  it('flags a total that does not equal the section sum', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.TotalChapVIADeductions = 1;
    expect(capsRule.check({ ITR: { ITR1: form } })).toMatch(/total/i);
  });

  it('flags allowed above claimed', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80D = 4_000_000;
    expect(claimRule.check({ ITR: { ITR1: form } })).toMatch(/exceeds the claim/i);
  });
});

describe('deduction eligibility rules', () => {
  const rule = (id: string) => rules.find((entry) => entry.id === id)!;
  const json = (form: AnyRec) => ({ ITR: { ITR1: form } });

  it('treats an absent ScheduleVIA as zero on ITR-2/3 but flags the missing ITR-1 block', () => {
    const caps = rule('deductions.caps-and-total');
    expect(caps.check({ ITR: { ITR1: {} } })).toMatch(/income block is missing/);
    expect(caps.check({ ITR: { ITR2: {} } })).toBeNull();
  });

  it('enforces exact 80DD/80U/80DDB tier amounts', () => {
    const dd = rule('deductions.tier-amounts');
    expect(dd.check(json({ Schedule80DD: { NatureOfDisability: '1', DeductionAmount: 100_000 } }))).toMatch(/75,000|75000|must be/i);
    expect(dd.check(json({ Schedule80DD: { NatureOfDisability: '1', DeductionAmount: 75_000 } }))).toBeNull();
    expect(dd.check(json({ Schedule80U: { NatureOfDisability: '2', DeductionAmount: 125_000 } }))).toBeNull();
    expect(dd.check(json({
      ITR1_IncomeDeductions: {
        UsrDeductUndChapVIA: { Section80DDB: 100_000, Section80DDBUsrType: '1' },
        DeductUndChapVIA: {},
      },
    }))).toMatch(/40,000|40000|must be/i);
  });

  it('enforces the 80EE family windows and exclusivity', () => {
    const ee = rule('deductions.80ee-windows');
    expect(ee.check(json({ Schedule80EE: { Schedule80EEDtls: [{ DateofLoan: '2018-01-01', TotalLoanAmt: 100_000 }] } }))).toMatch(/outside/i);
    expect(ee.check(json({ Schedule80EE: { Schedule80EEDtls: [{ DateofLoan: '2016-06-01', TotalLoanAmt: 3_000_000 }] } }))).toBeNull();
    expect(ee.check(json({
      Schedule80EE: { Schedule80EEDtls: [{ DateofLoan: '2016-06-01', TotalLoanAmt: 1 }] },
      Schedule80EEA: { Schedule80EEADtls: [{ DateofLoan: '2020-06-01', TotalLoanAmt: 1 }] },
    }))).toMatch(/cannot both/i);
    expect(ee.check(json({ Schedule80EEA: { PropStmpDtyVal: 50_000_000 } }))).toMatch(/45,00,000|4500000/i);
    expect(ee.check(json({ Schedule80EEA: { PropStmpDtyVal: 1_000_000 } }))).toBeNull();
    expect(ee.check(json({ Schedule80EEB: { Schedule80EEBDtls: [{ DateofLoan: '2024-01-01', TotalLoanAmt: 1 }] } }))).toMatch(/outside/i);
  });

  it('rejects 80GGC cash', () => {
    const ruleGgc = rule('deductions.80ggc-cash');
    expect(ruleGgc.check(json({ Schedule80GGC: { Schedule80GGCDetails: [{ DonationAmtCash: 1 }] } }))).toMatch(/cash/i);
    expect(ruleGgc.check(json({ Schedule80GGC: { Schedule80GGCDetails: [{ DonationAmtCash: 0 }] } }))).toBeNull();
  });

  it('enforces 80D tier caps', () => {
    const rule80d = rule('deductions.80d-tiers');
    expect(rule80d.check(json({ Schedule80D: { Sec80DSelfFamSrCtznHealth: { SelfAndFamily: 30_000 } } }))).toMatch(/cap/i);
    expect(rule80d.check(json({ Schedule80D: { Sec80DSelfFamSrCtznHealth: { SelfAndFamily: 25_000 } } }))).toBeNull();
  });
});
