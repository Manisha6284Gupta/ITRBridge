// Task 14C: other-sources plugin. The math lives in core/otherSources; this
// plugin writes the nature-coded detail rows (ITR-1/4) or the aggregate
// ScheduleOS fields (ITR-2/3), for the regime side. Gross vs s.57(iia) is
// explicit; the section total passed to core summaries is the net head.
import { normalizeOtherSources } from '../../core/otherSources';
import { toRupees } from '../../modules/money/money';
import type { OtherSourcesFrag } from '../../modules/types';
import type { FormKey, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

// Schedule OS Sl.No.10 receipt windows. ITR-2's DateRangeType and ITR-3's
// DateRangeTypeOS differ in the second bucket (verified by node against
// data/cbdt/ITR-2_2026_Main_V1.2.json and ITR-3_2026_Main_V1.1.json).
const ITR2_QUARTER_KEYS = ['Upto15Of6', 'Upto15Of9', 'Up16Of9To15Of12', 'Up16Of12To15Of3', 'Up16Of3To31Of3'] as const;
const ITR3_QUARTER_KEYS = ['Upto15Of6', 'Up16Of6To15Of9', 'Up16Of9To15Of12', 'Up16Of12To15Of3', 'Up16Of3To31Of3'] as const;
// ITR-1 and ITR-4 rows use the same DateRangeType bucket names as ITR-2
// (verified by node against data/cbdt/ITR-1_2026_Main_V1.1.json and
// ITR-4_2026_Main_V1.1.json — five buckets, no Up16Of6To15Of9 variant).
const ITR14_QUARTER_KEYS = ITR2_QUARTER_KEYS;

/**
 * The Schedule OS top-level DateRange fields. The first is Sl.No.10's 1a(i)
 * breakup, written from real receipt dates; the rest are the rules 219-223
 * siblings (DTAA, 115A, 115AC, 115ACA, 115AD, lottery, 89A), which the app
 * writes at zero so they stay consistent with their zero Sl.No.10 rows.
 */
const OS_DATERANGE_FIELDS = [
  'DividendIncUs115BBDA',
  'DividendIncUs115BBDAaiii',
  'DividendIncUs115A1ai',
  'DividendIncUs115AC',
  'DividendIncUs115ACA',
  'DividendIncUs115AD1i',
  'DividendDTAA',
  'IncFrmLottery',
  'NOT89A',
] as const;

/** Round on the running total so the buckets always sum to the schedule total (no ₹1 drift). */
const writeQuarters = (range: AnyRec, keys: readonly string[], buckets: number[]): void => {
  let cumulative = 0;
  let written = 0;
  buckets.forEach((amount, index) => {
    cumulative += amount;
    const rounded = toRupees(cumulative);
    const value = rounded - written;
    range[keys[index]] = value;
    written = rounded;
  });
};

export const otherSources: SectionPlugin = {
  id: 'otherSources',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': [
      'ITR1_IncomeDeductions.IncomeOthSrc',
      'ITR1_IncomeDeductions.OthersInc',
      'ITR1_IncomeDeductions.DeductionUs57iia',
    ],
    'ITR-4': [
      'IncomeDeductions.IncomeOthSrc',
      'IncomeDeductions.OthersInc',
      'IncomeDeductions.DeductionUs57iia',
    ],
    'ITR-2': ['ScheduleOS'],
    'ITR-3': ['ScheduleOS'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const sectionTotals = { head: 'otherSources', grossThisSection: 0 };
    const fragment = (income.fragments as { otherSources?: OtherSourcesFrag }).otherSources;
    if (!fragment || fragment.rows.length === 0) {
      if (income.dividend !== 0 || income.otherIncome !== 0 || (income.familyPension ?? 0) !== 0) {
        leftovers.push('Other income is present but no source rows were supplied - confirm the AIS/certificate details.');
      }
      return { sectionTotals, leftovers };
    }

    const computed = normalizeOtherSources(fragment, ctx.regime, form);
    leftovers.push(...computed.warnings);

    if (itr2Family(form)) {
      const os = (into as AnyRec).ScheduleOS;
      const horse = os.IncOthThanOwnRaceHorse;
      horse.GrossIncChrgblTaxAtAppRate = toRupees(computed.gross);
      horse.DividendGross = toRupees(computed.dividend);
      // Ordinary domestic dividends are 1a(i); 1a(ii) [s.2(22)e] and 1a(iii) do not occur in v1
      // (ITR-2 rule 218: 1a = 1ai + 1aii + 1aiii).
      horse.DividendOthThan22e = toRupees(computed.dividend);
      horse.Dividend22e = 0;
      horse.Dividend22f = 0;
      horse.InterestGross = toRupees(computed.savings + computed.fd + computed.tax);
      horse.IntrstFrmSavingBank = toRupees(computed.savings);
      horse.IntrstFrmTermDeposit = toRupees(computed.fd);
      horse.IntrstFrmIncmTaxRefund = toRupees(computed.tax);
      horse.FamilyPension = toRupees(computed.familyPension);
      // Line 1e is ordinary other income. Line 2d (`OthersGross`) is only for income taxed at
      // special rates, which v1 does not model, so it stays zero.
      horse.AnyOtherIncome = toRupees(computed.other);
      horse.Deductions.DeductionUs57iia = toRupees(computed.familyPensionDeduction);
      horse.Deductions.TotDeductions = toRupees(computed.familyPensionDeduction);
      horse.BalanceNoRaceHorse = toRupees(computed.net);
      // Line 7 is line 2 + line 6; v1 has no line 2, so it is the net normal income.
      os.TotOthSrcNoRaceHorse = toRupees(computed.net);
      os.IncChargeable = toRupees(computed.net);
      // Sl.No.10: 1a(i) carries the real quarterly breakup; every sibling block
      // (1a(iii), DTAA, 115A/AC/ACA/AD, lottery, 89A) stays zero-consistent.
      const quarterKeys = form === 'ITR-3' ? ITR3_QUARTER_KEYS : ITR2_QUARTER_KEYS;
      for (const field of OS_DATERANGE_FIELDS) {
        const buckets = field === 'DividendIncUs115BBDA' ? computed.dividendQuarters : [0, 0, 0, 0, 0];
        writeQuarters(os[field].DateRange, quarterKeys, buckets);
      }
    } else {
      const block = form === 'ITR-1'
        ? (into as AnyRec).ITR1_IncomeDeductions
        : (into as AnyRec).IncomeDeductions;
      block.IncomeOthSrc = toRupees(computed.gross);
      block.DeductionUs57iia = toRupees(computed.familyPensionDeduction);
      const details = block.OthersInc.OthersIncDtlsOthSrc as AnyRec[];
      details.length = 0;
      for (const [index, row] of computed.rows.entries()) {
        const detail: AnyRec = { OthSrcNatureDesc: row.nature, OthSrcOthAmount: toRupees(row.amount) };
        if (row.nature === 'OTH' && row.description) {
          if (row.description.length > 125) {
            leftovers.push('Other income: one description is longer than the form allows - shorten it before filing.');
          } else {
            detail.OthSrcOthNatOfInc = row.description;
          }
        }
        // Rules 145/185 (ITR-1/ITR-4): each DIV row carries its own quarterly
        // breakup, written from that row's real receipt date; a row without an
        // in-year date keeps zero buckets and the loud normalizer warning.
        const buckets = computed.rowQuarters[index];
        if (buckets !== null) {
          detail.DividendInc = { DateRange: {} };
          writeQuarters(detail.DividendInc.DateRange, ITR14_QUARTER_KEYS, buckets);
        }
        details.push(detail);
      }
    }

    sectionTotals.grossThisSection = computed.net;
    return { sectionTotals, leftovers };
  },
  rules,
};
