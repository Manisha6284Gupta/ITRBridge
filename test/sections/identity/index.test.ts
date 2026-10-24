// Task 13: identity plugin. Fed only by IdentityFrag (zero engine numbers);
// writes only the schemaRef-permitted identity nodes for each form family.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Fragments, IdentityFrag, NormalizedIncome } from '../../../src/modules/types';
import { identity } from '../../../src/sections/identity';

const HERE = dirname(fileURLToPath(import.meta.url));

const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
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

const withIdentity = (frag?: IdentityFrag): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: frag ? { identity: frag } : {},
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2'): Record<string, unknown> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, unknown>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([identity]);

const fullFrag: IdentityFrag = {
  pan: 'ABCDE1234F',
  name: { first: 'RAVI', middle: 'K', last: 'SHARMA' },
  dob: '1990-01-15',
  email: 'ravi@example.com',
  mobile: '9876543210',
  address: {
    residenceNo: '12',
    residenceName: 'Lotus Apartments',
    roadOrStreet: 'MG Road',
    localityOrArea: 'Kothrud',
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '27',
    countryCode: '91',
    pinCode: '411001',
  },
  banks: [
    { bankName: 'HDFC BANK', accountNumber: '123456789012', ifsc: 'HDFC0001234', accountType: 'SB', useForRefund: true },
  ],
};

describe('identity.map — ITR-1 family', () => {
  it('fills PersonalInfo and the Refund bank block from the fragment', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('identity', 'ITR-1', withIdentity(fullFrag), form);
    expect(result.leftovers).toEqual([]);

    const personal = form.PersonalInfo as Record<string, Record<string, unknown>>;
    expect(personal.PAN).toBe('ABCDE1234F');
    expect(personal.AssesseeName).toMatchObject({ FirstName: 'RAVI', MiddleName: 'K', SurNameOrOrgName: 'SHARMA' });
    expect(personal.DOB).toBe('1990-01-15');
    expect(personal.Address).toMatchObject({
      ResidenceNo: '12',
      ResidenceName: 'Lotus Apartments',
      RoadOrStreet: 'MG Road',
      LocalityOrArea: 'Kothrud',
      CityOrTownOrDistrict: 'PUNE',
      StateCode: '27',
      CountryCode: '91',
      PinCode: '411001',
      EmailAddress: 'ravi@example.com',
      MobileNo: '9876543210',
    });

    const refund = form.Refund as Record<string, Record<string, Array<Record<string, unknown>>>>;
    expect(refund.BankAccountDtls.AddtnlBankDetails).toEqual([
      {
        IFSCCode: 'HDFC0001234',
        BankName: 'HDFC BANK',
        BankAccountNo: '123456789012',
        AccountType: 'SB',
        UseForRefund: 'true',
      },
    ]);
  });

  it('reports a bank without an account type instead of guessing one', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'identity',
      'ITR-1',
      withIdentity({ banks: [{ bankName: 'HDFC BANK', accountNumber: '123456789012', ifsc: 'HDFC0001234' }] }),
      form,
    );
    expect(result.leftovers.some((entry) => /accountType/.test(entry))).toBe(true);
    const refund = form.Refund as Record<string, Record<string, Array<Record<string, unknown>>>>;
    expect(refund.BankAccountDtls.AddtnlBankDetails).toEqual([]);
  });

  it('does nothing without an identity fragment', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const before = JSON.stringify(form);
    const result = registry.apply('identity', 'ITR-1', withIdentity(), form);
    expect(result.leftovers).toEqual([]);
    expect(JSON.stringify(form)).toBe(before);
  });
});

describe('identity.map — ITR-2 family', () => {
  it('writes PersonalInfo inside PartA_GEN1 and banks inside PartB_TTI.Refund', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('identity', 'ITR-2', withIdentity(fullFrag), form);

    expect(form).not.toHaveProperty('PersonalInfo');
    const partA = form.PartA_GEN1 as Record<string, Record<string, unknown>>;
    expect(partA.PersonalInfo.PAN).toBe('ABCDE1234F');
    const partB = form.PartB_TTI as Record<string, any>;
    expect(partB.Refund.BankAccountDtls.AddtnlBankDetails).toHaveLength(1);
  });
});
