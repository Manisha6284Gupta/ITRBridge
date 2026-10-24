// Task 14C: other-sources plugin. The math lives in core/otherSources; this
// plugin writes the nature-coded detail rows (ITR-1/4) or the aggregate
// ScheduleOS fields (ITR-2/3), for the regime side. Gross vs s.57(iia) is
// explicit; the section total passed to core summaries is the net head.
import { normalizeOtherSources } from '../../core/otherSources';
import type { OtherSourcesFrag } from '../../modules/types';
import type { FormKey, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

export const otherSources: SectionPlugin = {
  id: 'otherSources',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['ITR1_IncomeDeductions'],
    'ITR-4': ['IncomeDeductions'],
    'ITR-2': ['ScheduleOS'],
    'ITR-3': ['ScheduleOS'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const sectionTotals = { head: 'otherSources', grossThisSection: 0 };
    const fragment = (income.fragments as { otherSources?: OtherSourcesFrag }).otherSources;
    if (!fragment || fragment.rows.length === 0) {
      return { sectionTotals, leftovers };
    }

    const computed = normalizeOtherSources(fragment, ctx.regime);
    leftovers.push(...computed.warnings);

    if (itr2Family(form)) {
      const os = (into as AnyRec).ScheduleOS;
      const horse = os.IncOthThanOwnRaceHorse;
      horse.GrossIncChrgblTaxAtAppRate = computed.gross;
      horse.DividendGross = computed.dividend;
      horse.InterestGross = computed.savings + computed.fd + computed.tax;
      horse.IntrstFrmSavingBank = computed.savings;
      horse.IntrstFrmTermDeposit = computed.fd;
      horse.IntrstFrmIncmTaxRefund = computed.tax;
      horse.FamilyPension = computed.familyPension;
      horse.AnyOtherIncome = computed.other;
      horse.OthersGross = computed.other;
      horse.Deductions.DeductionUs57iia = computed.familyPensionDeduction;
      horse.Deductions.TotDeductions = computed.familyPensionDeduction;
      horse.BalanceNoRaceHorse = computed.net;
      os.TotOthSrcNoRaceHorse = computed.gross;
      os.IncChargeable = computed.net;
    } else {
      const block = form === 'ITR-1'
        ? (into as AnyRec).ITR1_IncomeDeductions
        : (into as AnyRec).IncomeDeductions;
      block.IncomeOthSrc = computed.gross;
      block.DeductionUs57iia = computed.familyPensionDeduction;
      const details = block.OthersInc.OthersIncDtlsOthSrc as AnyRec[];
      details.length = 0;
      for (const row of computed.rows) {
        const detail: AnyRec = { OthSrcNatureDesc: row.nature, OthSrcOthAmount: row.amount };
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
