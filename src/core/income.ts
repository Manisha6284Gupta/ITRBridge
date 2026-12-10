// Task 6 (founder amendment): NormalizedIncome assembly owner (arch §3 core =
// orchestrator home). Parser/manual partials merge here; later sources fill
// missing keys only. Disagreements and missing required keys are typed, loud
// errors — never a silent overwrite or default.
import type { NormalizedIncome } from '../modules/types';
import { assertMoney } from '../modules/money/money';

export class IncomeError extends Error {
  constructor(
    public code: 'INCOME_CONFLICT' | 'INCOME_MISSING' | 'INCOME_TYPE' | 'FORM16_UNUSABLE',
    message: string,
  ) {
    super(message);
    this.name = 'IncomeError';
  }
}

type AnyRec = Record<string, unknown>;

const isPlainObject = (v: unknown): v is AnyRec =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function mergeInto(target: AnyRec, src: AnyRec, source: string, path: string): void {
  for (const [k, v] of Object.entries(src)) {
    if (v === undefined) continue;
    const key = path ? `${path}.${k}` : k;
    const cur = target[k];
    if (isPlainObject(v)) {
      if (cur === undefined) target[k] = {};
      mergeInto(target[k] as AnyRec, v, source, key);
    } else if (cur === undefined) {
      target[k] = v;
    } else if (cur !== v) {
      throw new IncomeError(
        'INCOME_CONFLICT',
        `income conflict on '${key}': earlier value ${String(cur)}, ${source} has ${String(v)}`,
      );
    }
  }
}

const REQUIRED_TOP = [
  'salary',
  'dividend',
  'otherIncome',
  'houseProperty',
  'housePropertyNew',
  'deductionsOld',
  'specialPlus',
  'presumptive',
  'agricultural',
  'bflLoss',
  'capitalLossBf',
] as const;

const REQUIRED_SUB: Record<string, readonly string[]> = {
  specialPlus: ['stcg111a', 'ltcg112a', 'ltcg112'],
  presumptive: ['applicable', 'turnover', 'profit', 'cashShare'],
};

/** Assemble the full income from partials, in call order. */
export function assembleIncome(
  base: Partial<NormalizedIncome>,
  ...parts: Array<{ source: string; income: Partial<NormalizedIncome> }>
): NormalizedIncome {
  const merged: AnyRec = {};
  mergeInto(merged, base as AnyRec, 'base', '');
  for (const part of parts) mergeInto(merged, part.income as AnyRec, part.source, '');

  // Contract sub-objects must be plain objects: a wrong-typed deductionsOld
  // (e.g. a number) would otherwise read as "no claims" downstream, silently.
  for (const parent of ['deductionsOld', 'specialPlus', 'presumptive'] as const) {
    if (merged[parent] !== undefined && !isPlainObject(merged[parent])) {
      throw new IncomeError('INCOME_TYPE', `${parent} must be provided as a plain object, got ${typeof merged[parent]}`);
    }
  }

  const missing: string[] = REQUIRED_TOP.filter((k) => merged[k] === undefined);
  for (const [parent, keys] of Object.entries(REQUIRED_SUB)) {
    const obj = merged[parent] as AnyRec | undefined;
    for (const k of keys) if (!obj || obj[k] === undefined) missing.push(`${parent}.${k}`);
  }
  if (missing.length > 0) {
    throw new IncomeError('INCOME_MISSING', `missing required income key(s): ${missing.join(', ')}`);
  }

  // Trust boundary: money is integer paise. HP nets may be losses (negative).
  const money: Array<[string, boolean]> = [
    ['salary', false], ['salaryExemptAllowances', false], ['professionalTax', false],
    ['entertainmentAllowance16ii', false],
    ['dividend', false], ['otherIncome', false], ['stcgSlab', false],
    ['houseProperty', true], ['housePropertyNew', true],
    ['familyPension', false], ['employerNps', false], ['basicPlusDa', false],
    ['tds', false], ['tcs', false], ['relief89', false],
    ['hpSelfOccInterest', false], ['hpPreClampNet', true],
    ['agricultural', false], ['agriculturalGross', false], ['agriculturalExpenses', false],
    ['bflLoss', false], ['capitalLossBf', false],
  ];
  for (const [k, allowNegative] of money) {
    const v = merged[k];
    if (v !== undefined) assertMoney(v, k, allowNegative);
  }
  for (const [k, v] of Object.entries(merged.deductionsOld as AnyRec)) assertMoney(v, `deductionsOld.${k}`);
  for (const [k, v] of Object.entries(merged.specialPlus as AnyRec)) assertMoney(v, `specialPlus.${k}`);
  for (const k of ['turnover', 'profit', 'cashShare']) {
    assertMoney((merged.presumptive as AnyRec)[k], `presumptive.${k}`);
  }
  for (const k of [
    'noBooksSundryDebtors', 'noBooksSundryCreditors', 'noBooksStockInTrade', 'noBooksCashBalance',
  ]) {
    const v = (merged.presumptive as AnyRec)[k];
    if (v !== undefined) assertMoney(v, `presumptive.${k}`);
  }
  return merged as unknown as NormalizedIncome;
}
