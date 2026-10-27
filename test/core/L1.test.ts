// Task 21: L1 schema gate. ajv@6 validates the compiled form against the
// official draft-04 ITR schema. The full walker skeleton is intentionally
// invalid (empty enums/patterns/minLengths); a populated, user-complete form
// is the gate's pass case. Task 20's populated golden still lacks the
// verification/due-date/lifecycle facts, so its pass is deferred to Task 24
// (deferred register D45) - the gate itself is strict from day one.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pruneUnused } from '../../src/core/orchestrator';
import { validateSchemaL1 } from '../../src/core/validateSchemaL1';

const HERE = dirname(fileURLToPath(import.meta.url));

const itr1Schema = JSON.parse(
  readFileSync(join(HERE, '../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'),
) as Record<string, unknown>;

const skeleton = JSON.parse(
  readFileSync(join(HERE, '../golden/itr1-skeleton.json'), 'utf8'),
) as object;

/** The 19 required leaf keys of the ITR-1 Chapter VI-A user-claim block. */
const chapterVia = (): Record<string, number> => Object.fromEntries(
  [
    'Section80C', 'Section80CCC', 'Section80CCDEmployeeOrSE', 'Section80CCD1B',
    'Section80CCDEmployer', 'Section80D', 'Section80DD', 'Section80DDB',
    'Section80E', 'Section80EE', 'Section80G', 'Section80GG', 'Section80GGA',
    'Section80GGC', 'Section80U', 'Section80TTA', 'Section80TTB',
    'AnyOthSec80CCH', 'TotalChapVIADeductions',
  ].map((key) => [key, 0]),
);

/** The allowed-deduction block adds the two loan sections Usr... omits. */
const chapterViaAllowed = (): Record<string, number> => ({
  ...chapterVia(),
  Section80EEA: 0,
  Section80EEB: 0,
});

/**
 * Smallest legal ITR-1 envelope: only the nine required form blocks and their
 * required leaves. Every value is either a user fact (PAN/name/address/
 * verification) or a zero-valued total - no statutory claim is inferred.
 */
const minimalValid = {
  ITR: {
    ITR1: {
      CreationInfo: {
        SWVersionNo: '1.0',
        SWCreatedBy: 'SW00000001',
        JSONCreatedBy: 'SW00000001',
        JSONCreationDate: '2026-10-23',
        IntermediaryCity: 'Delhi',
        Digest: '-',
      },
      Form_ITR1: {
        FormName: 'ITR-1',
        Description: 'ITR-1',
        AssessmentYear: '2026',
        SchemaVer: 'Ver1.0',
        FormVer: 'Ver1.0',
      },
      PersonalInfo: {
        AssesseeName: { SurNameOrOrgName: 'SHARMA' },
        PAN: 'ABCDE1234F',
        Address: {
          ResidenceNo: '12',
          LocalityOrArea: 'Kothrud',
          CityOrTownOrDistrict: 'PUNE',
          StateCode: '27',
          CountryCode: '91',
          CountryCodeMobile: 91,
          MobileNo: 9876543210,
          EmailAddress: 'ravi@example.com',
        },
        SecondaryAdd: 'N',
        DOB: '1990-01-15',
        EmployerCategory: 'NA',
      },
      FilingStatus: {
        ReturnFileSec: 11,
        OptOutNewTaxRegime: 'N',
        AsseseeRepFlg: 'N',
        ItrFilingDueDate: '2026-07-31',
      },
      ITR1_IncomeDeductions: {
        GrossSalary: 0,
        NetSalary: 0,
        DeductionUs16: 0,
        IncomeFromSal: 0,
        IncomeOthSrc: 0,
        GrossTotIncome: 0,
        GrossTotIncomeIncLTCG112A: 0,
        UsrDeductUndChapVIA: chapterVia(),
        DeductUndChapVIA: chapterViaAllowed(),
        TotalIncome: 0,
      },
      ITR1_TaxComputation: {
        TotalTaxPayable: 0,
        Rebate87A: 0,
        TaxPayableOnRebate: 0,
        EducationCess: 0,
        GrossTaxLiability: 0,
        Section89: 0,
        NetTaxLiability: 0,
        TotalIntrstPay: 0,
        IntrstPay: {
          IntrstPayUs234A: 0,
          IntrstPayUs234B: 0,
          IntrstPayUs234C: 0,
          LateFilingFee234F: 0,
        },
        TotTaxPlusIntrstPay: 0,
      },
      TaxPaid: {
        TaxesPaid: {
          AdvanceTax: 0,
          TDS: 0,
          TCS: 0,
          SelfAssessmentTax: 0,
          TotalTaxesPaid: 0,
        },
        BalTaxPayable: 0,
      },
      Refund: { RefundDue: 0, BankAccountDtls: {} },
      Verification: {
        Declaration: {
          AssesseeVerName: 'RAVI K SHARMA',
          FatherName: 'K SHARMA',
          AssesseeVerPAN: 'ABCDE1234F',
        },
        Capacity: 'S',
        Place: 'PUNE',
      },
    },
  },
};

describe('validateSchemaL1 - official ITR-1 schema', () => {
  it('rejects the bare walker skeleton with draft-04 pattern/enum/empty-string failures', () => {
    const result = validateSchemaL1(skeleton, itr1Schema);

    expect(result.pass).toBe(false);
    expect(result.errors).toContainEqual({
      path: 'ITR.ITR1.CreationInfo.SWVersionNo',
      message: 'should NOT be shorter than 1 characters',
    });
    expect(result.errors).toContainEqual({
      path: 'ITR.ITR1.Form_ITR1.FormName',
      message: 'should match pattern "ITR-1"',
    });
    expect(result.errors).toContainEqual({
      path: 'ITR.ITR1.PersonalInfo.Address.StateCode',
      message: 'should be equal to one of the allowed values',
    });
    // allErrors: the gate must report every failure, not stop at the first.
    expect(new Set(result.errors.map((error) => error.path)).size).toBeGreaterThan(1);
  });

  it('accepts a minimal schema-valid ITR-1 return', () => {
    expect(validateSchemaL1(minimalValid, itr1Schema)).toEqual({ pass: true, errors: [] });
  });

  it('reports a root-level failure at "(root)"', () => {
    const result = validateSchemaL1({}, { type: 'object', required: ['ITR'] });
    expect(result).toEqual({
      pass: false,
      errors: [{ path: '(root)', message: "should have required property 'ITR'" }],
    });
  });

  it('accepts the populated golden after the Task 24 lifecycle facts and pruning', () => {
    const golden = JSON.parse(
      readFileSync(join(HERE, '../golden/itr1-populated.json'), 'utf8'),
    ) as Record<string, any>;
    const pristine = (skeleton as Record<string, any>).ITR.ITR1;
    const root = structuredClone(golden.ITR.ITR1);
    root.FilingStatus.ItrFilingDueDate = '2026-07-31';
    root.CreationInfo.JSONCreationDate = '2026-10-27';
    root.Verification.Declaration = {
      AssesseeVerName: 'RAVI K SHARMA',
      FatherName: 'K SHARMA',
      AssesseeVerPAN: 'ABCPE1234F',
    };
    root.Verification.Capacity = 'S';
    root.Verification.Place = 'PUNE';
    const pruned = pruneUnused(root, pristine, (itr1Schema as any).definitions.ITR1, itr1Schema);
    expect(validateSchemaL1({ ITR: { ITR1: pruned } }, itr1Schema)).toEqual({ pass: true, errors: [] });
  });

  it('throws loudly when a local $ref cannot be resolved', () => {
    expect(() => validateSchemaL1({}, {
      type: 'object',
      properties: { ITR: { $ref: '#/definitions/Missing' } },
    })).toThrow(/Missing|resolve/i);
  });
});
