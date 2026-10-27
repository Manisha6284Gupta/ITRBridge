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
      const deductions = horse.Deductions?.TotDeductions ?? 0;
      const gross = os.TotOthSrcNoRaceHorse ?? 0;
      const net = gross - deductions;
      if (os.IncChargeable !== net) {
        return `Other sources: IncChargeable (${os.IncChargeable} paise) does not equal gross (${gross}) minus deductions (${deductions}).`;
      }
      if (horse.BalanceNoRaceHorse !== net) {
        return `Other sources: ScheduleOS balance (${horse.BalanceNoRaceHorse} paise) does not equal gross minus deductions.`;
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
