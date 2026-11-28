import { normalizeHra } from '../../core/hra';
import {
  CAP_80C,
  CAP_80CCD_1B,
  CAP_80G_CASH,
  HP_SELF_OCCUPIED_INTEREST_CAP,
  HP_SELF_OCCUPIED_INTEREST_CAP_30K,
  HP_STANDARD_DEDUCTION_BP,
  PRESUMPTIVE_MIN_BP,
} from '../../modules/engine/constants';

const money = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const rowsOf = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => row !== null && typeof row === 'object')
    : [];

export interface SalaryInsight {
  gross: number;
  parts: number;
  difference: number;
  hra: null | {
    actual: number;
    rentHeadroom: number;
    percentLimit: number;
    exempt: number;
    warnings: string[];
  };
}

/** Live cross-checks only; the engine remains the source of the filed figures. */
export function salaryInsight(values: Record<string, unknown>): SalaryInsight {
  const rows = rowsOf(values.salaryRows);
  const employers = rows.length === 0 ? [values] : rows;
  const gross = employers.reduce((sum, row) => sum + money(row.grossSalary), 0);
  const parts = employers.reduce(
    (sum, row) =>
      sum + money(row.salary17_1) + money(row.perquisites17_2) + money(row.profits17_3),
    0,
  );
  const hra =
    values.hraReceived === 'yes'
      ? (() => {
          const result = normalizeHra({
            basic: money(values.basicPlusDa),
            da: 0,
            actualHra: money(values.hraActual),
            rentPaid: money(values.hraRent),
            placeOfwork: values.hraPlace === '1' ? '1' : '2',
            commission: money(values.hraCommission),
          });
          return {
            actual: money(values.hraActual),
            rentHeadroom: Math.max(0, money(values.hraRent) - result.tenPercent),
            percentLimit: result.percentLimit,
            exempt: result.exempt,
            warnings: result.warnings,
          };
        })()
      : null;
  return { gross, parts, difference: gross - parts, hra };
}

export interface SavingsInsights {
  c: { used: number; cap: number };
  ccd1b: { used: number; cap: number };
  dSelf: { used: number; cap: number };
  dParents: { used: number; cap: number };
  donationCash: number;
  donationCashCap: number;
}

export function savingsInsights(values: Record<string, unknown>): SavingsInsights {
  return {
    c: { used: money(values.savings80C), cap: CAP_80C },
    ccd1b: { used: money(values.savings80Ccd1b), cap: CAP_80CCD_1B },
    dSelf: {
      used: money(values.savings80D),
      cap: values.savings80DSenior === 'Y' ? 5_000_000 : 2_500_000,
    },
    dParents: {
      used: money(values.savings80DParents),
      cap: values.savings80DParentsSenior === 'Y' ? 5_000_000 : 2_500_000,
    },
    donationCash: rowsOf(values.donations).reduce((sum, row) => sum + money(row.cash), 0),
    donationCashCap: CAP_80G_CASH,
  };
}

export interface HouseInsight {
  nav: number;
  standardDeduction: number;
  selfOccupiedInterest: number;
  selfOccupiedCap: number | null;
}

export function houseInsight(values: Record<string, unknown>): HouseInsight {
  const properties = rowsOf(values.house);
  const loans = rowsOf(values.houseLoans);
  let nav = 0;
  let standardDeduction = 0;
  let selfOccupiedInterest = 0;
  let capUnknown = false;
  const categories = new Set<string>();
  for (const [index, row] of properties.entries()) {
    const factor = (money(row.share) || 100) / 100;
    const rowNav = Math.round(Math.max(0, (money(row.rent) - money(row.municipalTaxes)) * factor));
    nav += rowNav;
    standardDeduction += Math.round((rowNav * HP_STANDARD_DEDUCTION_BP) / 10_000);
    if (row.type !== 'self_occupied') continue;
    const propertyLoans = loans.filter((loan) => Number(loan.property) === index + 1);
    const interest = propertyLoans.length > 0
      ? propertyLoans.reduce((sum, loan) => sum + money(loan.interest), 0)
      : money(row.interestPaid);
    selfOccupiedInterest += Math.round(interest * factor);
    if (interest <= 0) continue;
    const category = propertyLoans.length > 0
      ? propertyLoans[0].qualifiesFor2L === true || propertyLoans[0].qualifiesFor2L === 'yes'
        ? 'buy'
        : propertyLoans[0].qualifiesFor2L === false || propertyLoans[0].qualifiesFor2L === 'no'
          ? 'other'
          : undefined
      : row.loanPurpose;
    if (typeof category === 'string') categories.add(category);
    else capUnknown = true;
  }
  const selfOccupiedCap = capUnknown || categories.size > 1
    ? null
    : categories.has('other')
      ? HP_SELF_OCCUPIED_INTEREST_CAP_30K
      : HP_SELF_OCCUPIED_INTEREST_CAP;
  return { nav, standardDeduction, selfOccupiedInterest, selfOccupiedCap };
}

export interface BusinessInsight {
  minimumProfit: number;
  declaredProfit: number;
  shortfall: number;
}

export function businessInsight(values: Record<string, unknown>): BusinessInsight {
  const turnover = money(values.businessTurnover);
  const cash = money(values.businessCash);
  const minimumProfit =
    values.businessKind === '44ADA'
      ? Math.round((turnover * PRESUMPTIVE_MIN_BP.ada44) / 10_000)
      : values.businessKind === '44AD'
        ? Math.round(
            (cash * PRESUMPTIVE_MIN_BP.ad44Cash +
              Math.max(0, turnover - cash) * PRESUMPTIVE_MIN_BP.ad44Digital) /
              10_000,
          )
        : 0;
  const declaredProfit = money(values.businessProfit);
  return {
    minimumProfit,
    declaredProfit,
    shortfall: Math.max(0, minimumProfit - declaredProfit),
  };
}
