// Task 14B: house-property normalizer (core-owned math). Mirrors the oracle's
// raw model: NAV = max(0, rent - municipal tax); 30% standard deduction on
// let-out/deemed property; old net clamped at -2L (s.71(3A)); new net clamped
// at 0. Integer paise; 30%/10% rounding is to the nearest paise.
// Task 19E (D40): a self-occupied property's annual value is nil; the old-regime
// s.24(b) cap is aggregate across self-occupied properties (₹2L purchase/
// construction or ₹30k repair/pre-1999/over-5-years), allocated in input order.
import { assertMoney, toRupees } from '../modules/money/money';
import {
  HP_LOSS_CLAMP,
  HP_SELF_OCCUPIED_INTEREST_CAP,
  HP_SELF_OCCUPIED_INTEREST_CAP_30K,
  HP_STANDARD_DEDUCTION_BP,
} from '../modules/engine/constants';
import type { HouseLoanFrag, HousePropertyFrag } from '../modules/types';

export class HousePropertyError extends Error {
  constructor(
    public code:
      | 'HP_SOP_RENT'
      | 'HP_LOAN_QUALIFICATION_MISSING'
      | 'HP_LOAN_CATEGORY_MIXED'
      | 'HP_SHARE_INVALID'
      | 'HP_SHARE_TOTAL'
      | 'HP_COOWNER_MISSING'
      | 'HP_LOAN_INTEREST_MISMATCH',
    message: string,
  ) {
    super(message);
    this.name = 'HousePropertyError';
  }
}

export interface HousePropertyComputation {
  old: number;
  new: number;
  preClampOld: number;
  selfOccInterest: number;
  properties: Array<{
    input: HousePropertyFrag['properties'][number];
    nav: number;
    standardDeduction: number;
    interestAllowedOld: number;
    interestAllowedNew: number;
    netOld: number;
    netNew: number;
    /** The person's share, in paise, for the form rows. */
    rentReceived: number;
    municipalTaxes: number;
    interestPaid: number;
    /** Loan rows with the person's share of each interest. */
    loans: HouseLoanFrag[];
  }>;
  warnings: string[];
}

interface PreparedRow {
  input: HousePropertyFrag['properties'][number];
  label: string;
  nav: number;
  standardDeduction: number;
  rentReceived: number;
  municipalTaxes: number;
  interestPaid: number;
  loans: HouseLoanFrag[];
}

export function normalizeHouseProperty(frag: HousePropertyFrag): HousePropertyComputation {
  const warnings: string[] = [];
  let selfOccInterest = 0;

  const rows: PreparedRow[] = frag.properties.map((property, index) => {
    const label = `House property ${index + 1}`;
    const share = property.sharePercent;
    if (!Number.isFinite(share) || share <= 0 || share > 100) {
      throw new HousePropertyError(
        'HP_SHARE_INVALID',
        `${label}: your share must be more than 0 and at most 100 (got ${share}).`,
      );
    }
    const coOwners = property.coOwners ?? [];
    coOwners.forEach((co, coIndex) => {
      if (!co.name.trim()) {
        throw new HousePropertyError(
          'HP_COOWNER_MISSING',
          `${label}: co-owner ${coIndex + 1} needs a name.`,
        );
      }
      if (!Number.isFinite(co.sharePercent) || co.sharePercent <= 0 || co.sharePercent >= 100) {
        throw new HousePropertyError(
          'HP_SHARE_INVALID',
          `${label}: co-owner ${coIndex + 1}'s share must be more than 0 and less than 100.`,
        );
      }
    });
    if (share < 100 && coOwners.length === 0) {
      throw new HousePropertyError(
        'HP_COOWNER_MISSING',
        `${label}: your share is ${share}%, so add the other co-owner rows.`,
      );
    }
    const coTotal = coOwners.reduce((sum, co) => sum + co.sharePercent, 0);
    if (Math.abs(share + coTotal - 100) > 0.001) {
      throw new HousePropertyError(
        'HP_SHARE_TOTAL',
        `${label}: your share ${share}% plus the co-owners' ${coTotal}% must add to 100%.`,
      );
    }
    if ((property.rentNotRealized ?? 0) > 0) {
      throw new Error(`${label}: rent not realized is not supported in v1 - use the utility/CA or adjust the rent.`);
    }
    if ((property.arrears ?? 0) > 0) {
      throw new Error(`${label}: arrears of unrealized rent are not supported in v1 - use the utility/CA.`);
    }
    assertMoney(property.rentReceived, `${label}.rentReceived`);
    assertMoney(property.municipalTaxes, `${label}.municipalTaxes`);
    assertMoney(property.interestPaid, `${label}.interestPaid`);

    const grossInterest = property.loans && property.loans.length > 0
      ? property.loans.reduce((sum, loan) => sum + loan.interest, 0)
      : property.interestPaid;
    assertMoney(grossInterest, `${label}.loans interest`);
    if (
      property.loans
      && property.loans.length > 0
      && property.interestPaid !== 0
      && property.interestPaid !== grossInterest
    ) {
      throw new HousePropertyError(
        'HP_LOAN_INTEREST_MISMATCH',
        `${label}: the total interest ${property.interestPaid} paise and the loan rows ${grossInterest} paise disagree - one of them is wrong.`,
      );
    }

    const factor = share / 100;
    const rentReceived = Math.round(property.rentReceived * factor);
    const municipalTaxes = Math.round(property.municipalTaxes * factor);
    const interestPaid = Math.round(grossInterest * factor);
    const loans = (property.loans ?? []).map((loan) => ({
      ...loan,
      interest: Math.round(loan.interest * factor),
    }));

    let nav: number;
    if (property.type === 'self_occupied') {
      if (property.rentReceived !== 0) {
        throw new HousePropertyError(
          'HP_SOP_RENT',
          `${label}: a self-occupied property has nil annual value, but rent of ₹${toRupees(property.rentReceived)} was supplied - correct the row; it is never taxed as let-out.`,
        );
      }
      if (property.municipalTaxes > 0) {
        warnings.push(`${label}: municipal taxes on a self-occupied property are not deductible when the annual value is nil - ignored.`);
      }
      nav = 0;
      selfOccInterest += interestPaid;
    } else {
      if (property.municipalTaxes > property.rentReceived) {
        warnings.push(`${label}: municipal taxes exceed rent - annual value is set to zero.`);
      }
      nav = Math.max(0, rentReceived - municipalTaxes);
    }
    const standardDeduction = Math.round((nav * HP_STANDARD_DEDUCTION_BP) / 10_000);
    return {
      input: property,
      label,
      nav,
      standardDeduction,
      rentReceived,
      municipalTaxes,
      interestPaid,
      loans,
    };
  });

  // The s.24(b) cap is aggregate across self-occupied loans of one category.
  const sopWithInterest = rows.filter(
    (row) => row.input.type === 'self_occupied' && row.interestPaid > 0,
  );
  /** The loan details carry the answer for a Form 16 file; the screen supplies it directly. */
  const qualifies = (row: PreparedRow): boolean | undefined => {
    const loans = row.input.loans ?? [];
    if (loans.length > 0) {
      if (loans.some((loan) => loan.qualifiesFor2L === undefined)) return undefined;
      const categories = new Set(loans.map((loan) => loan.qualifiesFor2L));
      if (categories.size > 1) {
        throw new HousePropertyError(
          'HP_LOAN_CATEGORY_MIXED',
          `${row.label}: the loans mix the ₹2,00,000 purchase/construction category with the ₹30,000 repair/pre-1999 category - one aggregate cap cannot apply; split the rows or use the utility/CA.`,
        );
      }
      return loans[0].qualifiesFor2L;
    }
    return row.input.loan?.qualifiesFor2L
      ?? (row.input.loanPurpose === 'buy' ? true : row.input.loanPurpose === 'other' ? false : undefined);
  };
  let sopCap = 0;
  if (sopWithInterest.length > 0) {
    const missing = sopWithInterest.find((row) => qualifies(row) === undefined);
    if (missing) {
      throw new HousePropertyError(
        'HP_LOAN_QUALIFICATION_MISSING',
        `${missing.label}: self-occupied home-loan interest needs a user-confirmed loan purpose (qualifiesFor2L true = purchase/construction ₹2,00,000 cap; false = repair/pre-1999/over-5-years ₹30,000 cap) - never default to ₹2,00,000.`,
      );
    }
    const categories = new Set(sopWithInterest.map((row) => qualifies(row)));
    if (categories.size > 1) {
      throw new HousePropertyError(
        'HP_LOAN_CATEGORY_MIXED',
        'House property: self-occupied loans mix the ₹2,00,000 purchase/construction category with the ₹30,000 repair/pre-1999 category - one aggregate cap cannot apply; split the rows or use the utility/CA.',
      );
    }
    sopCap = qualifies(sopWithInterest[0]) ? HP_SELF_OCCUPIED_INTEREST_CAP : HP_SELF_OCCUPIED_INTEREST_CAP_30K;
    const totalInterest = sopWithInterest.reduce((total, row) => total + row.interestPaid, 0);
    if (totalInterest > sopCap) {
      const capLabel = sopCap === HP_SELF_OCCUPIED_INTEREST_CAP ? '₹2,00,000' : '₹30,000';
      warnings.push(`Self-occupied home-loan interest exceeds the ${capLabel} aggregate old-regime cap - the excess is not deductible.`);
    }
  }

  let oldNet = 0;
  let newNet = 0;
  let remainingCap = sopCap;
  const properties: HousePropertyComputation['properties'] = rows.map((row) => {
    let interestAllowedOld: number;
    if (row.input.type === 'self_occupied') {
      interestAllowedOld = Math.min(row.interestPaid, remainingCap);
      remainingCap -= interestAllowedOld;
    } else {
      interestAllowedOld = row.interestPaid;
    }
    const interestAllowedNew = row.input.type === 'self_occupied' ? 0 : row.interestPaid;
    const netOld = row.nav - row.standardDeduction - interestAllowedOld;
    const netNew = row.nav - row.standardDeduction - interestAllowedNew;
    oldNet += netOld;
    newNet += netNew;
    return {
      input: row.input,
      nav: row.nav,
      standardDeduction: row.standardDeduction,
      interestAllowedOld,
      interestAllowedNew,
      netOld,
      netNew,
      rentReceived: row.rentReceived,
      municipalTaxes: row.municipalTaxes,
      interestPaid: row.interestPaid,
      loans: row.loans,
    };
  });

  const preClampOld = oldNet;
  const old = preClampOld < 0 ? Math.max(preClampOld, -HP_LOSS_CLAMP) : preClampOld;
  const newValue = newNet < 0 ? 0 : newNet;

  return { old, new: newValue, preClampOld, selfOccInterest, properties, warnings };
}
