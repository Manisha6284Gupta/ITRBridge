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
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));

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

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'): Record<string, unknown> => {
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
    const result = registry.apply('identity', 'ITR-1', withIdentity(fullFrag), form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(form.Form_ITR1).toMatchObject({ FormName: 'ITR-1', AssessmentYear: '2026', SchemaVer: 'Ver1.0' });
    expect(form.CreationInfo).toMatchObject({ SWCreatedBy: 'SW00000000', JSONCreatedBy: 'SW00000000' });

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
      PinCode: 411001,
      EmailAddress: 'ravi@example.com',
      MobileNo: 9876543210,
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
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /accountType/.test(entry))).toBe(true);
    const refund = form.Refund as Record<string, Record<string, Array<Record<string, unknown>>>>;
    expect(refund.BankAccountDtls.AddtnlBankDetails).toEqual([]);
  });

  it('writes only the regime declaration without an identity fragment', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('identity', 'ITR-1', withIdentity(), form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(form.FilingStatus).toMatchObject({ OptOutNewTaxRegime: 'Y' });
    expect(form.PersonalInfo).toMatchObject({ PAN: '', DOB: '' });
  });
});

describe('identity.map — ITR-2 family', () => {
  it('writes PersonalInfo inside PartA_GEN1 and banks inside PartB_TTI.Refund', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('identity', 'ITR-2', withIdentity(fullFrag), form, { regime: 'new' });

    expect(form).not.toHaveProperty('PersonalInfo');
    const partA = form.PartA_GEN1 as Record<string, Record<string, unknown>>;
    expect(partA.PersonalInfo.PAN).toBe('ABCDE1234F');
    expect((partA.FilingStatus as Record<string, unknown>).OptOutNewTaxRegime).toBe('N');
    const partB = form.PartB_TTI as Record<string, any>;
    expect(partB.Refund.BankAccountDtls.AddtnlBankDetails).toHaveLength(1);
  });
});

describe('identity.map — regime declaration', () => {
  it('marks the old side as opted out (ITR-1) and the new side as default (ITR-2)', () => {
    const itr1 = formRoot(itr1Schema, 'ITR-1');
    registry.apply('identity', 'ITR-1', withIdentity(), itr1, { regime: 'old' });
    expect((itr1.FilingStatus as Record<string, unknown>).OptOutNewTaxRegime).toBe('Y');

    const itr2 = formRoot(itr2Schema, 'ITR-2');
    registry.apply('identity', 'ITR-2', withIdentity(), itr2, { regime: 'new' });
    expect(((itr2.PartA_GEN1 as Record<string, any>).FilingStatus as Record<string, unknown>).OptOutNewTaxRegime).toBe('N');
  });

  it('writes the required ITR-4 Form10-IEA answer only when the user supplied it', () => {
    const answered = formRoot(itr4Schema, 'ITR-4');
    registry.apply(
      'identity',
      'ITR-4',
      { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: 'N' } } },
      answered,
      { regime: 'new' },
    );
    expect((answered.FilingStatus as Record<string, unknown>).Form10IEAEarlierAYOldRegime).toBe('N');

    const unanswered = formRoot(itr4Schema, 'ITR-4');
    const result = registry.apply('identity', 'ITR-4', withIdentity(), unanswered, { regime: 'new' });
    expect(result.leftovers.some((entry) => /Form10IEA/i.test(entry))).toBe(true);
  });

  it('writes OptOldRegimeCurrAY on ITR-3 from the regime (old = Y, new = N)', () => {
    const oldForm = formRoot(itr3Schema, 'ITR-3');
    registry.apply('identity', 'ITR-3', withIdentity(), oldForm, { regime: 'old' });
    expect(((oldForm.PartA_GEN1 as Record<string, any>).FilingStatus as Record<string, unknown>).OptOldRegimeCurrAY).toBe('Y');

    const newForm = formRoot(itr3Schema, 'ITR-3');
    registry.apply('identity', 'ITR-3', withIdentity(), newForm, { regime: 'new' });
    expect(((newForm.PartA_GEN1 as Record<string, any>).FilingStatus as Record<string, unknown>).OptOldRegimeCurrAY).toBe('N');
  });

  it('does not write OptOldRegimeCurrAY on ITR-1, ITR-2 or ITR-4 (ITR-3-only field)', () => {
    const itr1 = formRoot(itr1Schema, 'ITR-1');
    registry.apply('identity', 'ITR-1', withIdentity(), itr1, { regime: 'old' });
    expect(JSON.stringify(itr1)).not.toContain('OptOldRegimeCurrAY');

    const itr2 = formRoot(itr2Schema, 'ITR-2');
    registry.apply('identity', 'ITR-2', withIdentity(), itr2, { regime: 'old' });
    expect(JSON.stringify(itr2)).not.toContain('OptOldRegimeCurrAY');

    const itr4 = formRoot(itr4Schema, 'ITR-4');
    registry.apply('identity', 'ITR-4', withIdentity(), itr4, { regime: 'old' });
    expect(JSON.stringify(itr4)).not.toContain('OptOldRegimeCurrAY');
  });

  // The skeleton pre-seeds every FilingStatus key, so absence is proven by removing the
  // current-year keys first and checking the plugin does not bring them back.
  const withoutCurrKeys = (form: Record<string, unknown>): Record<string, unknown> => {
    const filing = form.FilingStatus as Record<string, unknown>;
    delete filing.F10IEACurrAYOldRegime;
    delete filing.F10IEAAckNoCurrAYOldTax;
    delete filing.F10IEADateCurrAYOldTax;
    return filing;
  };

  it('derives current-year B = N on the new-regime ITR-4 side when A23 is N, with no ack/date', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    withoutCurrKeys(form);
    registry.apply(
      'identity',
      'ITR-4',
      { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: 'N' } } },
      form,
      { regime: 'new' },
    );
    const filing = form.FilingStatus as Record<string, unknown>;
    expect(filing.Form10IEAEarlierAYOldRegime).toBe('N');
    expect(filing.F10IEACurrAYOldRegime).toBe('N');
    expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
  });

  it('writes all three current-year fields on the old-regime ITR-4 side when B = Y', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    const result = registry.apply(
      'identity',
      'ITR-4',
      {
        ...zeroIncome(),
        fragments: {
          regime: {
            form10IeaEarlierAYOldRegime: 'N',
            form10IeaCurrAYOldRegime: 'Y',
            form10IeaCurrAckNumber: '123456789012345',
            form10IeaCurrDate: '2026-07-10',
          },
        },
      },
      form,
      { regime: 'old' },
    );
    const filing = form.FilingStatus as Record<string, unknown>;
    expect(filing.F10IEACurrAYOldRegime).toBe('Y');
    expect(filing.F10IEAAckNoCurrAYOldTax).toBe(123456789012345);
    expect(filing.F10IEADateCurrAYOldTax).toBe('2026-07-10');
    expect(result.leftovers.some((entry) => /10IEA|10-IEA/i.test(entry))).toBe(false);
  });

  it('writes only B = N on the old-regime ITR-4 side when B = N, inventing no filing details', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    withoutCurrKeys(form);
    registry.apply(
      'identity',
      'ITR-4',
      {
        ...zeroIncome(),
        fragments: {
          regime: {
            form10IeaEarlierAYOldRegime: 'N',
            form10IeaCurrAYOldRegime: 'N',
            form10IeaCurrAckNumber: '123456789012345',
            form10IeaCurrDate: '2026-07-10',
          },
        },
      },
      form,
      { regime: 'old' },
    );
    const filing = form.FilingStatus as Record<string, unknown>;
    expect(filing.F10IEACurrAYOldRegime).toBe('N');
    expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
  });

  it('does not fabricate B when A23 is Y or NA', () => {
    for (const earlier of ['Y', 'NA'] as const) {
      for (const side of ['old', 'new'] as const) {
        const form = formRoot(itr4Schema, 'ITR-4');
        withoutCurrKeys(form);
        registry.apply(
          'identity',
          'ITR-4',
          {
            ...zeroIncome(),
            fragments: {
              regime: {
                form10IeaEarlierAYOldRegime: earlier,
                form10IeaCurrAYOldRegime: 'Y',
                form10IeaCurrAckNumber: '123456789012345',
                form10IeaCurrDate: '2026-07-10',
              },
            },
          },
          form,
          { regime: side },
        );
        const filing = form.FilingStatus as Record<string, unknown>;
        expect(filing.Form10IEAEarlierAYOldRegime).toBe(earlier);
        expect(filing).not.toHaveProperty('F10IEACurrAYOldRegime');
        expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
        expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
      }
    }
  });

  it('leaves a loud leftover (never a default) when the old side has no current-year answer', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    withoutCurrKeys(form);
    const result = registry.apply(
      'identity',
      'ITR-4',
      { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: 'N' } } },
      form,
      { regime: 'old' },
    );
    const filing = form.FilingStatus as Record<string, unknown>;
    expect(filing).not.toHaveProperty('F10IEACurrAYOldRegime');
    expect(result.leftovers.some((entry) => /current/i.test(entry) && /10IEA|10-IEA/i.test(entry))).toBe(true);
  });

  it('refuses to write an invalid acknowledgement or date for B = Y', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    withoutCurrKeys(form);
    const result = registry.apply(
      'identity',
      'ITR-4',
      {
        ...zeroIncome(),
        fragments: {
          regime: {
            form10IeaEarlierAYOldRegime: 'N',
            form10IeaCurrAYOldRegime: 'Y',
            form10IeaCurrAckNumber: '12345',
            form10IeaCurrDate: '10-07-2026',
          },
        },
      },
      form,
      { regime: 'old' },
    );
    const filing = form.FilingStatus as Record<string, unknown>;
    expect(filing.F10IEACurrAYOldRegime).toBe('Y');
    expect(filing).not.toHaveProperty('F10IEAAckNoCurrAYOldTax');
    expect(filing).not.toHaveProperty('F10IEADateCurrAYOldTax');
    expect(result.leftovers.some((entry) => /acknowledgement/i.test(entry))).toBe(true);
    expect(result.leftovers.some((entry) => /date/i.test(entry))).toBe(true);
  });

  it('writes a supplied IEA answer on ITR-3 instead of dropping it', () => {
    const itr3 = formRoot(itr3Schema, 'ITR-3');
    registry.apply(
      'identity',
      'ITR-3',
      { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: 'N' } } },
      itr3,
      { regime: 'new' },
    );
    expect((((itr3.PartA_GEN1 as Record<string, any>).FilingStatus as Record<string, unknown>).Form10IEAEarlierAYOldRegime)).toBe('N');
  });

  // ITR-3 schema enum is Y/N only; "NA" (did not file for an earlier year) means No there.
  it('maps NA to N on ITR-3 and keeps Y/N unchanged', () => {
    for (const [stored, written] of [['NA', 'N'], ['Y', 'Y'], ['N', 'N']] as const) {
      const itr3 = formRoot(itr3Schema, 'ITR-3');
      registry.apply(
        'identity',
        'ITR-3',
        { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: stored } } },
        itr3,
        { regime: 'new' },
      );
      const filing = ((itr3.PartA_GEN1 as Record<string, any>).FilingStatus as Record<string, unknown>);
      expect(filing.Form10IEAEarlierAYOldRegime).toBe(written);
    }
  });

  // ITR-4 schema enum is Y/N/NA, so NA stays NA there (and no current-year B follows it).
  it('keeps the stored answer unchanged on ITR-4, including NA', () => {
    for (const stored of ['NA', 'Y', 'N'] as const) {
      const form = formRoot(itr4Schema, 'ITR-4');
      registry.apply(
        'identity',
        'ITR-4',
        { ...zeroIncome(), fragments: { regime: { form10IeaEarlierAYOldRegime: stored } } },
        form,
        { regime: 'new' },
      );
      const filing = form.FilingStatus as Record<string, unknown>;
      expect(filing.Form10IEAEarlierAYOldRegime).toBe(stored);
    }
  });

});

describe('identity.map — revised return (D1)', () => {
  it('writes the revised-return markers from the original filing facts', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('identity', 'ITR-1', withIdentity(fullFrag), form, {
      regime: 'old',
      revisedReturn: { originalAckNumber: '123456789012345', originalFiledOn: '2026-07-15' },
    });
    expect(form.FilingStatus as Record<string, unknown>).toMatchObject({
      ReturnFileSec: 17,
      ReceiptNo: '123456789012345',
      OrigRetFiledDate: '2026-07-15',
    });
  });

  it('leaves the original-return markers alone without a revision', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('identity', 'ITR-1', withIdentity(fullFrag), form, { regime: 'old' });
    expect((form.FilingStatus as Record<string, unknown>).ReturnFileSec).toBe(11);
    expect((form.FilingStatus as Record<string, unknown>).ReceiptNo).toBe('');
  });
});
