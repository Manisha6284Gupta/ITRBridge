// Task 14B: house-property row rule — each property's IncomeOfHP must equal
// its BalanceALV minus TotalDeduct. The head total may be clamped (old loss /
// new regime), so this checks the row arithmetic, not the head.
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

const rowArithmetic: Rule = {
  id: 'houseProperty.row-arithmetic',
  check(json) {
    const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
    if (!envelope) return 'House property: the ITR envelope is missing.';
    const form = Object.values(envelope)[0] as AnyRec | undefined;
    if (!form) return 'House property: the form object is missing.';
    const rows = (form.ScheduleHP?.PropertyDetails
      ?? form.ITR1_IncomeDeductions?.PropertyDetails
      ?? form.IncomeDeductions?.PropertyDetails
      ?? []) as AnyRec[];
    for (const [index, row] of rows.entries()) {
      const rent = row.Rentdetails;
      if (!rent) return `House property ${index + 1}: Rentdetails is missing.`;
      if (rent.IncomeOfHP !== rent.BalanceALV - rent.TotalDeduct) {
        return `House property ${index + 1}: IncomeOfHP (${rent.IncomeOfHP}) does not equal BalanceALV (${rent.BalanceALV}) minus TotalDeduct (${rent.TotalDeduct}).`;
      }
    }
    return null;
  },
};

export const rules: Rule[] = [rowArithmetic];
