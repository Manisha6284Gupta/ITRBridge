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

    const computed = normalizeOtherSources(fragment, ctx.regime);
    leftovers.push(...computed.warnings);

    if (itr2Family(form)) {
      const os = (into as AnyRec).ScheduleOS;
      const horse = os.IncOthThanOwnRaceHorse;
      horse.GrossIncChrgblTaxAtAppRate = toRupees(computed.gross);
      horse.DividendGross = toRupees(computed.dividend);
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
    } else {
      const block = form === 'ITR-1'
        ? (into as AnyRec).ITR1_IncomeDeductions
        : (into as AnyRec).IncomeDeductions;
      block.IncomeOthSrc = toRupees(computed.gross);
      block.DeductionUs57iia = toRupees(computed.familyPensionDeduction);
      const details = block.OthersInc.OthersIncDtlsOthSrc as AnyRec[];
      details.length = 0;
      for (const row of computed.rows) {
        const detail: AnyRec = { OthSrcNatureDesc: row.nature, OthSrcOthAmount: toRupees(row.amount) };
        if (row.nature === 'OTH' && row.description) {
          if (row.description.length > 125) {
            leftovers.push('Other income: one description is longer than the form allows - shorten it before filing.');
          } else {
            detail.OthSrcOthNatOfInc = row.description;
          }
        }
        details.push(detail);
      }
    }

    sectionTotals.grossThisSection = computed.net;
    return { sectionTotals, leftovers };
  },
  rules,
};
