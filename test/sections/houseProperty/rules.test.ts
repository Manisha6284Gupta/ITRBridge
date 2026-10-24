// Task 14B: house-property row arithmetic rule.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Fragments, HousePropertyFrag, NormalizedIncome } from '../../../src/modules/types';
import { houseProperty } from '../../../src/sections/houseProperty';
import { rules } from '../../../src/sections/houseProperty/rules';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));

const zeroIncome = (): NormalizedIncome =>
  assembleIncome({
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
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const frag: HousePropertyFrag = {
  properties: [
    {
      type: 'let_out',
      address: { addrDetail: '1 Test Road', cityOrTownOrDistrict: 'PUNE', stateCode: '19', countryCode: '91' },
      owner: 'SE',
      sharePercent: 100,
      rentReceived: 60_000_000,
      municipalTaxes: 2_000_000,
      interestPaid: 15_000_000,
    },
  ],
};

const formRoot = (): Record<string, any> => {
  const skeleton = buildSkeleton(itr2Schema, 'ITR-2') as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR.ITR2;
};

const registry = registerPlugins([houseProperty]);
const rule = rules.find((entry) => entry.id === 'houseProperty.row-arithmetic')!;

describe('houseProperty rules', () => {
  it('passes the row arithmetic after the plugin fills the schedule', () => {
    const form = formRoot();
    registry.apply(
      'houseProperty',
      'ITR-2',
      { ...zeroIncome(), fragments: { houseProperty: frag } as Fragments },
      form,
      { regime: 'old' },
    );
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });

  it('flags a row whose IncomeOfHP does not equal BalanceALV minus TotalDeduct', () => {
    const form = formRoot();
    registry.apply(
      'houseProperty',
      'ITR-2',
      { ...zeroIncome(), fragments: { houseProperty: frag } as Fragments },
      form,
      { regime: 'old' },
    );
    form.ScheduleHP.PropertyDetails[0].Rentdetails.IncomeOfHP = 1;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/IncomeOfHP/i);
  });
});
