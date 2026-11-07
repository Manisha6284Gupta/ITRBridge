// Task 14C: other-sources rules — the printed total must equal its rows and
// (ITR-2/3) the ScheduleOS balance must equal gross minus s.57(iia).
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

const totalConsistent: Rule = {
  id: 'otherSources.total-consistent',
  check(json) {
    const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
    if (!envelope) return 'Other sources: the ITR envelope is missing.';
    const form = Object.values(envelope)[0] as AnyRec | undefined;
    if (!form) return 'Other sources: the form object is missing.';

    if (form.ScheduleOS) {
      const os = form.ScheduleOS;
      const horse = os.IncOthThanOwnRaceHorse ?? {};
      const line1 = horse.GrossIncChrgblTaxAtAppRate ?? 0;
      const line2 = horse.IncChargeableSpecialRates ?? 0;
      const line3 = horse.Deductions?.TotDeductions ?? 0;
      const line4 = horse.AmtNotDeductibleUs58 ?? 0;
      const line5 = horse.ProfitChargTaxUs59 ?? 0;
      const line5a = horse.Increliefus89AOS ?? 0;
      const line6 = horse.BalanceNoRaceHorse ?? 0;
      const line7 = os.TotOthSrcNoRaceHorse ?? 0;
      const line8e = os.IncFromOwnHorse?.BalanceOwnRaceHorse ?? 0;
      const line9 = os.IncChargeable ?? 0;

      // Schedule OS line 6: 1 - 3 + 4 + 5 - 5a (ITR-2 rule 206).
      if (line6 !== line1 - line3 + line4 + line5 - line5a) {
        return `Other sources: line 6 (${line6} paise) does not equal line 1 (${line1}) - line 3 (${line3}) + line 4 (${line4}) + line 5 (${line5}) - line 5a (${line5a}).`;
      }
      // Schedule OS line 7: 2 + 6 (ITR-2 rule 193; ITR-3 rule 509).
      if (line7 !== line2 + line6) {
        return `Other sources: line 7 (${line7} paise) does not equal line 2 (${line2}) + line 6 (${line6}).`;
      }
      // Schedule OS line 9: 7 + 8e (ITR-3 rule 511).
      if (line9 !== line7 + line8e) {
        return `Other sources: line 9 (${line9} paise) does not equal line 7 (${line7}) + line 8e (${line8e}).`;
      }
      // v1 writes no special-rate or race-horse income; a value here is a loud leftover.
      if (line2 !== 0 || (horse.OthersGross ?? 0) !== 0) {
        return 'Other sources: line 2d special-rate income is not supported by v1 - remove it or use the full return.';
      }
      if (line8e !== 0) {
        return 'Other sources: line 8e race-horse income is not supported by v1 - remove it.';
      }
      return null;
    }

    // ITR-2/3 with no other-sources income: the optional ScheduleOS is absent,
    // which is zero income. On ITR-1/4 the income block is required, so its
    // absence is still a missing writer.
    const key = Object.keys(envelope)[0];
    const block = form.ITR1_IncomeDeductions ?? form.IncomeDeductions;
    if (!block) return key === 'ITR2' || key === 'ITR3' ? null : 'Other sources: the income block is missing.';
    const rows = (block.OthersInc?.OthersIncDtlsOthSrc ?? []) as AnyRec[];
    const sum = rows.reduce((total, row) => total + (row.OthSrcOthAmount ?? 0), 0);
    if (block.IncomeOthSrc !== sum) {
      return `Other sources: IncomeOthSrc (${block.IncomeOthSrc} paise) does not equal the detail rows (${sum} paise).`;
    }
    return null;
  },
};

export const rules: Rule[] = [totalConsistent];
