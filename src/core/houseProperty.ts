// Task 14B: house-property normalizer (core-owned math). Mirrors the oracle's
// raw model: NAV = max(0, rent - municipal tax); 30% standard deduction on
// let-out/deemed property; self-occupied interest capped at 2L in the old
// regime and disallowed in the new; old net clamped at -2L (s.71(3A)); new net
// clamped at 0. Integer paise; 30%/10% rounding is to the nearest paise.
import { assertMoney } from '../modules/money/money';
import {
  HP_LOSS_CLAMP,
  HP_SELF_OCCUPIED_INTEREST_CAP,
  HP_STANDARD_DEDUCTION_BP,
} from '../modules/engine/constants';
import type { HousePropertyFrag } from '../modules/types';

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
  }>;
  warnings: string[];
}

export function normalizeHouseProperty(frag: HousePropertyFrag): HousePropertyComputation {
  const properties: HousePropertyComputation['properties'] = [];
  const warnings: string[] = [];
  let oldNet = 0;
  let newNet = 0;
  let selfOccInterest = 0;

  frag.properties.forEach((property, index) => {
    const label = `House property ${index + 1}`;
    if (property.sharePercent !== 100) {
      throw new Error(`${label}: only 100% ownership is supported (got ${property.sharePercent}%) - split the property manually.`);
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

    if (property.municipalTaxes > property.rentReceived) {
      warnings.push(`${label}: municipal taxes exceed rent - annual value is set to zero.`);
    }
    const nav = Math.max(0, property.rentReceived - property.municipalTaxes);
    const standardDeduction = Math.round((nav * HP_STANDARD_DEDUCTION_BP) / 10_000);

    let interestAllowedOld: number;
    let interestAllowedNew: number;
    if (property.type === 'self_occupied') {
      interestAllowedOld = Math.min(property.interestPaid, HP_SELF_OCCUPIED_INTEREST_CAP);
      interestAllowedNew = 0;
      if (property.interestPaid > HP_SELF_OCCUPIED_INTEREST_CAP) {
        warnings.push(`${label}: self-occupied interest exceeds the ₹2,00,000 old-regime cap - the excess is not deductible.`);
      }
      selfOccInterest += property.interestPaid;
    } else {
      interestAllowedOld = property.interestPaid;
      interestAllowedNew = property.interestPaid;
    }

    const netOld = nav - standardDeduction - interestAllowedOld;
    const netNew = nav - standardDeduction - interestAllowedNew;
    oldNet += netOld;
    newNet += netNew;
    properties.push({ input: property, nav, standardDeduction, interestAllowedOld, interestAllowedNew, netOld, netNew });
  });

  const preClampOld = oldNet;
  const old = preClampOld < 0 ? Math.max(preClampOld, -HP_LOSS_CLAMP) : preClampOld;
  const newValue = newNet < 0 ? 0 : newNet;

  return { old, new: newValue, preClampOld, selfOccInterest, properties, warnings };
}
