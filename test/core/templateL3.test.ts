// Task 23: L3 conformance. The CBDT utility's own upload key map decides
// whether a compiled leaf is understood by the utility. Computed totals are
// exempt (the utility recalculates them); they live in the committed
// data/cbdt/templates/totals-ok.json. The pipeline uses the AY-2026 maps
// extracted from the official 1.2.5 utility; the AY-2024 maps stay here as the
// mechanism regression tests.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSkeleton } from '../../src/core/skeleton';
import { TemplateSyntaxError, templatePaths, validateTemplateL3 } from '../../src/core/validateTemplateL3';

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

describe('validateTemplateL3 - malformed template syntax is loud', () => {
  const compiled = { ITR: { ITR1: { PersonalInfo: { PAN: 'ABCDE1234F' } } } };

  it('rejects an unbalanced bracket group', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo.Rows[x,y',
    })).toThrow(TemplateSyntaxError);
  });

  it('rejects an unmatched closing bracket', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo.Rows]',
    })).toThrow(TemplateSyntaxError);
  });

  it('rejects an empty comma entry', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo.PAN,,ITR.ITR1.PersonalInfo.PAN',
    })).toThrow(TemplateSyntaxError);
  });

  it('rejects an empty bracket group', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo.Rows[]',
    })).toThrow(TemplateSyntaxError);
  });

  it('rejects empty or doubled dot segments', () => {
    for (const bad of ['ITR.ITR1..PersonalInfo.PAN', '.ITR.ITR1.PersonalInfo.PAN', 'ITR.ITR1.PersonalInfo.PAN.']) {
      expect(() => validateTemplateL3(compiled, { bad })).toThrow(TemplateSyntaxError);
    }
  });

  it('rejects a path that starts with a bracket group', () => {
    expect(() => validateTemplateL3(compiled, { bad: '[PersonalInfo.PAN]' })).toThrow(TemplateSyntaxError);
  });

  it('rejects unterminated template metadata', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo.PAN$$(string|foo|required',
    })).toThrow(TemplateSyntaxError);
  });

  it('rejects text glued to a closing bracket', () => {
    expect(() => validateTemplateL3(compiled, {
      bad: 'ITR.ITR1.PersonalInfo[PAN]X',
    })).toThrow(TemplateSyntaxError);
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

describe('validateTemplateL3 - AY-2024 fallback smoke counts', () => {
  const cases = [
    { form: 'ITR-1', template: 1, schema: 'ITR-1_2026_Main_V1.1.json', absent: 32 },
    { form: 'ITR-2', template: 2, schema: 'ITR-2_2026_Main_V1.2.json', absent: 117 },
    { form: 'ITR-3', template: 3, schema: 'ITR-3_2026_Main_V1.1.json', absent: 160 },
    { form: 'ITR-4', template: 4, schema: 'ITR-4_2026_Main_V1.1.json', absent: 40 },
  ] as const;

  for (const item of cases) {
    it(`${item.form} skeleton reports ${item.absent} unmapped leaves against AY-2024`, () => {
      const schema = JSON.parse(
        readFileSync(join(HERE, `../../data/cbdt/${item.schema}`), 'utf8'),
      ) as Record<string, unknown>;
      const parsed = JSON.parse(
        readFileSync(join(HERE, `../../data/cbdt/templates/uploaditr${item.template}_2024.json`), 'utf8'),
      ) as Record<string, string>;
      const result = validateTemplateL3(buildSkeleton(schema, item.form), parsed);
      expect(result.pass).toBe(false);
      expect(result.errors).toHaveLength(item.absent);
    });
  }
});

describe('validateTemplateL3 - real AY-2026 utility templates', () => {
  for (const form of [1, 2, 3, 4] as const) {
    it(`ITR-${form} skeleton has no unmapped leaves against AY-2026`, () => {
      const schema = JSON.parse(
        readFileSync(
          join(HERE, `../../data/cbdt/ITR-${form}_2026_Main_V${form === 2 ? '1.2' : '1.1'}.json`),
          'utf8',
        ),
      ) as Record<string, unknown>;
      const parsed = JSON.parse(
        readFileSync(
          join(HERE, `../../data/cbdt/templates/uploaditr${form}_2026.json`),
          'utf8',
        ),
      ) as Record<string, string>;

      expect(validateTemplateL3(buildSkeleton(schema, `ITR-${form}`), parsed)).toEqual({
        pass: true,
        errors: [],
      });
    });
  }
});

describe('totals-ok.json entries exist as numeric schema fields', () => {
  const totals = JSON.parse(
    readFileSync(join(HERE, '../../data/cbdt/templates/totals-ok.json'), 'utf8'),
  ) as string[];
  const schemas: Record<string, Record<string, unknown>> = {
    ITR1: JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8')) as Record<string, unknown>,
    ITR2: JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8')) as Record<string, unknown>,
    ITR3: JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8')) as Record<string, unknown>,
    ITR4: JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8')) as Record<string, unknown>,
  };
  const templateFiles: Record<string, string> = {
    ITR1: 'uploaditr1_2024.json',
    ITR2: 'uploaditr2_2024.json',
    ITR3: 'uploaditr3_2024.json',
    ITR4: 'uploaditr4_2024.json',
  };

  const deref = (node: any, root: Record<string, unknown>): any => {
    while (node?.$ref) {
      let target: any = root;
      for (const part of String(node.$ref).slice(2).split('/')) target = target?.[part];
      node = target;
    }
    if (Array.isArray(node?.allOf)) {
      for (const sub of node.allOf) {
        const resolved = deref(sub, root);
        if (resolved?.properties || resolved?.type) return resolved;
      }
    }
    return node;
  };

  const at = (root: Record<string, unknown>, path: string): any => {
    let node: any = deref(root, root);
    for (const part of path.split('.')) {
      node = deref(node, root);
      node = node?.properties?.[part];
      if (!node) return undefined;
    }
    return deref(node, root);
  };

  it('keeps every exemption schema-backed and numeric', () => {
    expect(new Set(totals).size).toBe(totals.length);
    for (const path of totals) {
      const form = path.split('.')[1] as keyof typeof schemas;
      expect(path).toMatch(/^ITR\.ITR[1-4]\./);
      const node = at(schemas[form], path);
      expect(node, path).toBeDefined();
      expect(['integer', 'number'], path).toContain(node.type);
    }
  });

  it('exempts only paths the AY-2024 utility template does not map', () => {
    const mapped = Object.fromEntries(
      Object.entries(templateFiles).map(([form, file]) => {
        const parsed = JSON.parse(
          readFileSync(join(HERE, `../../data/cbdt/templates/${file}`), 'utf8'),
        ) as Record<string, string>;
        return [form, templatePaths(parsed)];
      }),
    ) as Record<string, Set<string>>;
    for (const path of totals) {
      const form = path.split('.')[1];
      expect(mapped[form].has(path), path).toBe(false);
    }
  });
});
