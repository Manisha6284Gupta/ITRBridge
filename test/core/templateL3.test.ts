// Task 23: L3 conformance. The CBDT utility's own upload key map decides
// whether a compiled leaf is understood by the utility. Computed totals are
// exempt (the utility recalculates them); they live in the committed
// data/cbdt/templates/totals-ok.json. The AY-2024 maps are the forced fallback
// while the AY-2026 container is encrypted, so AY-2026-only leaves are
// expected to be reported until a v1.2.5 unlock supplies the exact tree.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateTemplateL3 } from '../../src/core/validateTemplateL3';

const HERE = dirname(fileURLToPath(import.meta.url));

const template = JSON.parse(
  readFileSync(join(HERE, '../../data/cbdt/templates/uploaditr1_2024.json'), 'utf8'),
) as Record<string, string>;

describe('validateTemplateL3 - real AY-2024 ITR-1 utility template', () => {
  it('accepts a compiled subset whose leaves are in the template key-tree', () => {
    expect(validateTemplateL3({
      ITR: {
        ITR1: {
          PersonalInfo: {
            PAN: 'ABCDE1234F',
            AssesseeName: { FirstName: 'RAVI' },
          },
        },
      },
    }, template)).toEqual({ pass: true, errors: [] });
  });

  it('normalises array rows: compiled indices match the template bracket notation', () => {
    expect(validateTemplateL3({
      ITR: {
        ITR1: {
          TDSonSalaries: {
            TDSonSalary: [{
              EmployerOrDeductorOrCollectDetl: { TAN: 'MUMA12345B' },
              IncChrgSal: 500000,
              TotalTDSSal: 20000,
            }],
          },
          ITR1_IncomeDeductions: {
            OthersInc: {
              OthersIncDtlsOthSrc: [{
                NOT89A: [{ NOT89ACountrycode: '91', NOT89AAmount: 1000 }],
                DividendInc: { DateRange: { Upto15Of6: 500 } },
              }],
            },
          },
        },
      },
    }, template)).toEqual({ pass: true, errors: [] });
  });

  it('reports every leaf the utility does not map, sorted by path', () => {
    const result = validateTemplateL3({
      ITR: {
        ITR1: {
          PersonalInfo: { PAN: 'ABCDE1234F', Nickname: 'RAVI' },
          FilingStatus: { AnotherNewField: 'Y' },
        },
      },
    }, template);

    expect(result).toEqual({
      pass: false,
      errors: [
        { path: 'ITR.ITR1.FilingStatus.AnotherNewField', message: 'not in the utility template key-tree' },
        { path: 'ITR.ITR1.PersonalInfo.Nickname', message: 'not in the utility template key-tree' },
      ],
    });
  });

  it('exempts a computed total listed in totals-ok.json', () => {
    expect(validateTemplateL3({
      ITR: { ITR1: { ITR1_TaxComputation: { IntrstPay: { FeeFurnish234I: 5000 } } } },
    }, template)).toEqual({ pass: true, errors: [] });
  });

  it('does not treat empty objects or arrays as leaves', () => {
    expect(validateTemplateL3({
      ITR: {
        ITR1: {
          PersonalInfo: {},
          Refund: { BankAccountDtls: {} },
          ScheduleTCS: { TCS: [] },
        },
      },
    }, template)).toEqual({ pass: true, errors: [] });
  });
});

describe('validateTemplateL3 - every extracted template parses', () => {
  for (const form of [1, 2, 3, 4]) {
    it(`ITR-${form} template maps its PersonalInfo.PAN path`, () => {
      const parsed = JSON.parse(
        readFileSync(join(HERE, `../../data/cbdt/templates/uploaditr${form}_2024.json`), 'utf8'),
      ) as Record<string, string>;

      const personalInfo = { PAN: 'ABCDE1234F' };
      const compiled = form === 1 || form === 4
        ? { ITR: { [`ITR${form}`]: { PersonalInfo: personalInfo } } }
        : { ITR: { [`ITR${form}`]: { PartA_GEN1: { PersonalInfo: personalInfo } } } };

      expect(validateTemplateL3(compiled, parsed)).toEqual({ pass: true, errors: [] });
    });
  }
});
