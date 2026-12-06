// Task 14C: other-sources rules — the printed total must equal its rows and
// (ITR-2/3) the ScheduleOS balance must equal gross minus s.57(iia).
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

// --- Schedule OS dividend consistency (CBDT ITR-2 Validation Rules AY 2026-27
// V1.0, wordings verified in the STOP file and re-read from the official PDF).
// These are consistency checks between the return's own figures; they do not
// re-derive or certify any tax treatment; golden values stay the arbiter.

/** The sibling DateRange blocks rules 219-223 tie to Sl.No.10; the app writes them at zero. */
const OS_SIBLINGS: ReadonlyArray<string> = [
  'DividendIncUs115BBDAaiii',
  'DividendIncUs115A1ai',
  'DividendIncUs115AC',
  'DividendIncUs115ACA',
  'DividendIncUs115AD1i',
  'DividendDTAA',
];

const sumRange = (block: AnyRec | undefined): number => {
  const range: Record<string, unknown> | undefined = block?.DateRange;
  if (!range) return 0;
  return Object.values(range).reduce((total: number, value) => total + (typeof value === 'number' ? value : 0), 0);
};

/** ITR-1 rule 145 / ITR-4 rule 185: each DIV row's quarterly breakup must equal the row amount. */
const dividendRowFinding = (rows: AnyRec[], ruleNo: string): string | null => {
  for (const [index, row] of rows.entries()) {
    if (row.OthSrcNatureDesc !== 'DIV') continue;
    const amount = row.OthSrcOthAmount ?? 0;
    const breakup = sumRange(row.DividendInc);
    if (breakup !== amount) {
      return `Other sources: row ${index + 1} (dividend, ₹${amount.toLocaleString('en-IN')}) does not equal its quarterly breakup of dividend income (₹${breakup.toLocaleString('en-IN')}) - add the receipt date or quarter (manual review) (rule ${ruleNo}).`;
    }
  }
  return null;
};

/** The s.57 dividend-interest cap rule number: ITR-2 rule 216, ITR-3 rule 529. */
const s57RuleNo = (envelope: AnyRec): string => (envelope.ITR3 !== undefined ? '529' : '216');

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
        return `Other sources: line 6 (₹${line6.toLocaleString('en-IN')}) does not equal line 1 (₹${line1.toLocaleString('en-IN')}) - line 3 (₹${line3.toLocaleString('en-IN')}) + line 4 (₹${line4.toLocaleString('en-IN')}) + line 5 (₹${line5.toLocaleString('en-IN')}) - line 5a (₹${line5a.toLocaleString('en-IN')}).`;
      }
      // Schedule OS line 7: 2 + 6 (ITR-2 rule 193; ITR-3 rule 509).
      if (line7 !== line2 + line6) {
        return `Other sources: line 7 (₹${line7.toLocaleString('en-IN')}) does not equal line 2 (₹${line2.toLocaleString('en-IN')}) + line 6 (₹${line6.toLocaleString('en-IN')}).`;
      }
      // Schedule OS line 9: 7 + 8e (ITR-3 rule 511).
      if (line9 !== line7 + line8e) {
        return `Other sources: line 9 (₹${line9.toLocaleString('en-IN')}) does not equal line 7 (₹${line7.toLocaleString('en-IN')}) + line 8e (₹${line8e.toLocaleString('en-IN')}).`;
      }
      // v1 writes no special-rate or race-horse income; a value here is a loud leftover.
      if (line2 !== 0 || (horse.OthersGross ?? 0) !== 0) {
        return 'Other sources: line 2d special-rate income is not supported by v1 - remove it or use the full return.';
      }
      if (line8e !== 0) {
        return 'Other sources: line 8e race-horse income is not supported by v1 - remove it.';
      }

      // Rule 218: 1a = 1ai + 1aii + 1aiii.
      const line1a = horse.DividendGross ?? 0;
      const line1ai = horse.DividendOthThan22e ?? 0;
      const line1aii = horse.Dividend22e ?? 0;
      const line1aiii = horse.Dividend22f ?? 0;
      if (line1a !== line1ai + line1aii + line1aiii) {
        return `Other sources: 1a DividendGross (₹${line1a.toLocaleString('en-IN')}) does not equal 1ai + 1aii + 1aiii (₹${line1ai.toLocaleString('en-IN')} + ₹${line1aii.toLocaleString('en-IN')} + ₹${line1aiii.toLocaleString('en-IN')}).`;
      }

      // Rule 190: line 1 = 1a + 1b + 1c + 1d + 1e + FamilyPension. The official
      // wording stops at 1e, but the utility writes the app's family pension in
      // its own horse-line field beside the 1a-1e components while line 1 (the
      // writer's `computed.gross`) includes it — so the return's own arithmetic
      // needs FamilyPension to balance. Flagged to the PM as a follow-up.
      if (line1 !== line1a + (horse.InterestGross ?? 0) + (horse.RentFromMachPlantBldgs ?? 0)
        + (horse.Tot562x ?? 0) + (horse.AnyOtherIncome ?? 0) + (horse.FamilyPension ?? 0)) {
        return `Other sources: line 1 (₹${line1.toLocaleString('en-IN')}) does not equal 1a + 1b + 1c + 1d + 1e + family pension.`;
      }

      // Rule 214: the Sl.No.10 breakup equals 1a(i) minus DTAA minus the s.57
      // interest the app never writes, so the breakup must equal 1a(i).
      const breakup = sumRange(os.DividendIncUs115BBDA);
      if (breakup !== line1ai) {
        return `Other sources: the Sl.No.10 quarterly breakup (₹${breakup.toLocaleString('en-IN')}) falls short of 1a(i) (₹${line1ai.toLocaleString('en-IN')}) - add the missing dividend receipt quarter (manual review).`;
      }

      // Rules 219-223: each sibling DateRange block agrees with its Sl.No.10
      // row; the app writes no DTAA/115A/115AC/115ACA/115AD dividend, so zero.
      for (const sibling of OS_SIBLINGS) {
        if (sumRange(os[sibling]) !== 0) {
          return `Other sources: ${sibling} carries an amount but no supporting Sl.No.10 row - remove it or use the full return.`;
        }
      }

      // Rules 216 (ITR-2) / 529 (ITR-3): interest expenditure on dividend
      // u/s 57(1) never exceeds 20% of the dividend income. The app writes no
      // such expense, so the field stays absent — but an injected or future
      // value must still be loud. Integer compare only (one fifth, no floats);
      // the compiled form is rupee-denominated.
      const intExp57 = horse.Deductions?.IntExp57 ?? 0;
      const dividendGross = line1a;
      if (intExp57 > 0 && 5 * intExp57 > dividendGross) {
        return `Other sources: interest expenditure on dividend u/s 57(1) (₹${intExp57.toLocaleString('en-IN')}) is more than 20% of the dividend income (₹${dividendGross.toLocaleString('en-IN')}; the cap is ₹${Math.floor(dividendGross / 5).toLocaleString('en-IN')}) (rule ${s57RuleNo(envelope)}).`;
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
      return `Other sources: IncomeOthSrc (₹${block.IncomeOthSrc.toLocaleString('en-IN')}) does not equal the detail rows (₹${sum.toLocaleString('en-IN')}).`;
    }
    // Rules 145 (ITR-1) / 185 (ITR-4): the total of Dividend income equals the
    // sum of the Quarterly breakup of Dividend Income — checked per DIV row.
    return dividendRowFinding(rows, key === 'ITR4' ? '185' : '145');
  },
};

export const rules: Rule[] = [totalConsistent];
