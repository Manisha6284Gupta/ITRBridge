// Task 18: Schedule CYLA/BFLA/CFL writer for ITR-2/3. Placement and AY-column
// validation live in the pure engine helper; this plugin only fills the forms.
import type { LossCflHead, LossFrag } from '../../modules/types';
import { toRupees } from '../../modules/money/money';
import { placeBFLossesBucketed } from '../../modules/engine/losses';
import type { FormKey, SectionPlugin } from '../_contract';

type AnyRec = Record<string, any>;

const CF_FIELD: Record<LossCflHead, string> = {
  HP: 'TotalHPPTILossCF',
  STCG20Per: 'TotalSTCGPTILossCF',
  STCG30Per: 'TotalSTCGPTILossCF',
  STCGAppRate: 'TotalSTCGPTILossCF',
  LTCG12_5Per: 'TotalLTCGPTILossCF',
  BusProfExclSpecProf: 'BusLossOthThanSpecLossCF',
  SpeculativeInc: 'LossFrmSpecBusCF',
  SpecifiedInc: 'LossFrmSpecifiedBusCF',
};

const SUMMARY_FIELDS: Record<FormKey, string[]> = {
  'ITR-1': [],
  'ITR-2': ['TotalHPPTILossCF', 'TotalSTCGPTILossCF', 'TotalLTCGPTILossCF'],
  'ITR-3': [
    'TotalHPPTILossCF',
    'BusLossOthThanSpecLossCF',
    'LossFrmSpecBusCF',
    'LossFrmSpecifiedBusCF',
    'TotalSTCGPTILossCF',
    'TotalLTCGPTILossCF',
    'OthSrcLossRaceHorseCF',
  ],
  'ITR-4': [],
};

const fieldsFor = (form: FormKey): string[] => SUMMARY_FIELDS[form];

const writeSummary = (node: AnyRec, totals: Record<string, number>, form: FormKey): void => {
  const detail = node.LossSummaryDetail;
  for (const field of fieldsFor(form)) detail[field] = toRupees(totals[field] ?? 0);
};

const addTotal = (totals: Record<string, number>, field: string, amount: number): void => {
  totals[field] = (totals[field] ?? 0) + amount;
};

const bflaField = (head: string): string | undefined =>
  head === 'Salary' || head === 'OthSrcExclRaceHorse' ? undefined : CF_FIELD[head as LossCflHead];

const noBflaSetoff = (head: string): boolean =>
  head === 'Salary' || head === 'OthSrcExclRaceHorse';

export const lossoffset: SectionPlugin = {
  id: 'lossoffset',
  forms: ['ITR-2', 'ITR-3'],
  schemaRef: {
    'ITR-2': ['ScheduleCYLA', 'ScheduleBFLA', 'ScheduleCFL'],
    'ITR-3': ['ScheduleCYLA', 'ScheduleBFLA', 'ScheduleCFL'],
  },
  map(form, income, into) {
    const leftovers: string[] = [];
    const target = into as AnyRec;
    const loss = (income.fragments as { loss?: LossFrag }).loss;

    if (!loss || (loss.cylaBuckets.length === 0 && loss.bfla.length === 0 && loss.cfl.length === 0)) {
      if (income.bflLoss > 0 || income.capitalLossBf > 0) {
        leftovers.push(
          'Brought-forward loss is present but no loss buckets were supplied - Schedule CYLA/BFLA/CFL were not written.',
        );
      }
      return { sectionTotals: { head: 'lossoffset', grossThisSection: 0 }, leftovers };
    }

    const placed = placeBFLossesBucketed(form as 'ITR-2' | 'ITR-3', loss);

    for (const row of placed.cyla) {
      const inc = target.ScheduleCYLA[row.head].IncCYLA;
      inc.IncOfCurYrUnderThatHead = toRupees(row.currentYear);
      inc.IncOfCurYrAfterSetOff = toRupees(row.currentYear);
    }

    for (const row of placed.bfla) {
      const inc = target.ScheduleBFLA[row.head].IncBFLA;
      inc.IncOfCurYrUndHeadFromCYLA = toRupees(row.currentYear);
      if (!noBflaSetoff(row.head)) {
        inc.BFlossPrevYrUndSameHeadSetoff = toRupees(row.setOff);
      }
      if (form === 'ITR-3' && row.head !== 'Salary') {
        inc.BFUnabsorbedDeprSetoff = 0;
        inc.BFAllUs35Cl4Setoff = 0;
      }
      inc.IncOfCurYrAfterSetOffBFLosses = toRupees(row.after);
    }

    target.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff = toRupees(placed.totalBflaSetOff);
    if (form === 'ITR-3') {
      target.ScheduleBFLA.TotalBFLossSetOff.TotUnabsorbedDeprSetoff = 0;
      target.ScheduleBFLA.TotalBFLossSetOff.TotAllUs35Cl4Setoff = 0;
    }
    target.ScheduleBFLA.IncomeOfCurrYrAftCYLABFLA = toRupees(placed.totalAfterBfla);

    const cfTotals: Record<string, number> = {};
    if (placed.cfl.length > 0) {
      for (const row of placed.cfl) {
        const detail = target.ScheduleCFL[row.column].CarryFwdLossDetail;
        detail.DateOfFiling = placed.dateOfFiling;
        const field = CF_FIELD[row.head];
        detail[field] = (detail[field] ?? 0) + toRupees(row.amount);
        addTotal(cfTotals, field, row.amount);
      }
    }

    const bflaTotals: Record<string, number> = {};
    for (const row of placed.bfla) {
      const field = bflaField(row.head);
      if (field !== undefined) addTotal(bflaTotals, field, row.setOff);
    }

    const earlierTotals: Record<string, number> = { ...cfTotals };
    for (const [field, amount] of Object.entries(bflaTotals)) addTotal(earlierTotals, field, amount);

    const cfl = target.ScheduleCFL;
    writeSummary(cfl.TotalOfBFLossesEarlierYrs, earlierTotals, form);
    writeSummary(cfl.AdjTotBFLossInBFLA, bflaTotals, form);
    writeSummary(cfl.CurrentAYloss, {}, form);
    writeSummary(cfl.TotalLossCFSummary, cfTotals, form);

    return {
      sectionTotals: { head: 'lossoffset', grossThisSection: 0 },
      leftovers,
    };
  },
};
