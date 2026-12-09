// Task 14B: HRA worksheet math (core-owned). least of:
//   actual HRA received,
//   rent paid - 10% of basic+DA,
//   50% (metro) / 40% (non-metro) of basic+DA.
// The oracle takes the exemption as an input and never computes this, so the
// worksheet is a cross-check only: it must never override Form 16's printed
// 2(e) figure (D25). Integer paise, nearest-paise rounding.
import { assertMoney, toRupees } from '../modules/money/money';
import { HRA_METRO_BP, HRA_NON_METRO_BP, HRA_RENT_BASE_BP } from '../modules/engine/constants';
import type { HraFrag } from '../modules/types';

export interface HraComputation {
  exempt: number;
  salaryBase: number;
  tenPercent: number;
  percentLimit: number;
  warnings: string[];
}

export function normalizeHra(frag: HraFrag): HraComputation {
  assertMoney(frag.actualHra, 'hra.actualHra');
  assertMoney(frag.rentPaid, 'hra.rentPaid');
  assertMoney(frag.basic, 'hra.basic');
  assertMoney(frag.da, 'hra.da');
  const commission = frag.commission ?? 0;
  assertMoney(commission, 'hra.commission');
  const salaryBase = frag.basic + frag.da + commission;
  const tenPercent = Math.round((salaryBase * HRA_RENT_BASE_BP) / 10_000);
  const percentBp = frag.placeOfwork === '1' ? HRA_METRO_BP : HRA_NON_METRO_BP;
  const percentLimit = Math.round((salaryBase * percentBp) / 10_000);
  const rentHeadroom = Math.max(0, frag.rentPaid - tenPercent);
  const exempt = Math.min(frag.actualHra, rentHeadroom, percentLimit);
  const warnings: string[] = [];
  if (salaryBase === 0) {
    warnings.push('HRA worksheet: basic + DA is zero - the 10%/40–50% limits cannot be checked.');
  }
  if (frag.rentPaid === 0 && frag.actualHra > 0) {
    warnings.push('HRA worksheet: HRA is claimed but no rent is entered - confirm the declaration.');
  }
  if (frag.actualHra > 0 && frag.rentPaid > frag.actualHra) {
    const rent = `₹${toRupees(frag.rentPaid).toLocaleString('en-IN')}`;
    const received = `₹${toRupees(frag.actualHra).toLocaleString('en-IN')}`;
    warnings.push(
      `HRA worksheet: rent paid (${rent}) is more than the HRA you received (${received}) - the exemption cannot be more than the HRA you received.`,
    );
  }
  if (commission > 0) {
    warnings.push(
      'HRA worksheet: commission is included in the salary base only when it is a fixed percentage of turnover per the terms of employment (Rule 2A) - confirm before relying on this worksheet.',
    );
  }
  return { exempt, salaryBase, tenPercent, percentLimit, warnings };
}
