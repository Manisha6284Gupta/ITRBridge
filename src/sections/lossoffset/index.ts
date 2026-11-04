// Task 18: Schedule CYLA/BFLA/CFL writer for ITR-2/3. Placement and AY-column
// validation live in the pure engine helper; this plugin only fills the forms.
import type { LossCflHead, LossFrag } from '../../modules/types';
import { toRupees } from '../../modules/money/money';
import { EngineError } from '../../modules/engine/errors';
import { salaryHeadNet } from '../../modules/engine/compute';
import { CAP_57IIA } from '../../modules/engine/constants';
import { hasBflaSetoff, placeBFLossesBucketed } from '../../modules/engine/losses';
import lossFields from '../../../data/loss-fields.json';
import type { FormKey, SectionPlugin } from '../_contract';

type AnyRec = Record<string, any>;

const CF_FIELD = lossFields.cflField as Record<LossCflHead, string>;
const SUMMARY_FIELDS = lossFields.summaryFields as Record<'ITR-2' | 'ITR-3', string[]>;

const fieldsFor = (form: FormKey): string[] =>
  form === 'ITR-2' || form === 'ITR-3' ? SUMMARY_FIELDS[form] : [];

const writeSummary = (node: AnyRec, totals: Record<string, number>, form: FormKey): void => {
  const detail = node.LossSummaryDetail;
  for (const field of fieldsFor(form)) detail[field] = totals[field] ?? 0;
};

const addTotal = (totals: Record<string, number>, field: string, amount: number): void => {
  totals[field] = (totals[field] ?? 0) + amount;
};

const bflaField = (head: string): string | undefined =>
  hasBflaSetoff(head) ? CF_FIELD[head as LossCflHead] : undefined;

const writeHpTotals = (target: AnyRec, hpLoss: number, hpSetOff: number): void => {
  target.ScheduleCYLA.TotalCurYr.TotHPlossCurYr = toRupees(hpLoss);
  target.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff = toRupees(hpSetOff);
  target.ScheduleCYLA.LossRemAftSetOff.BalHPlossCurYrAftSetoff = toRupees(
    Math.max(0, hpLoss - hpSetOff),
  );
};


const expectedCyla = (
  head: LossFrag['cylaBuckets'][number]['head'],
  income: Parameters<SectionPlugin['map']>[1],
  regime: 'old' | 'new',
): number => {
  switch (head) {
    case 'Salary':
      return salaryHeadNet(income, regime);
    case 'HP':
      return regime === 'old' ? income.houseProperty : income.housePropertyNew;
    case 'STCG20Per':
      return income.specialPlus.stcg111a;
    case 'STCGAppRate':
      return income.stcgSlab ?? 0;
    case 'LTCG12_5Per':
      return income.specialPlus.ltcg112 + income.specialPlus.ltcg112a;
    case 'OthSrcExclRaceHorse': {
      const familyPension = Math.max(0, income.familyPension ?? 0);
      const familyDeduction = familyPension > 0
        ? Math.min(Math.round(familyPension / 3), CAP_57IIA[regime])
        : 0;
      return income.otherIncome + income.dividend + familyPension - familyDeduction;
    }
    case 'BusProfExclSpecProf':
      return income.presumptive.profit;
    case 'STCG30Per':
    case 'SpeculativeInc':
    case 'SpecifiedInc':
      return 0;
  }
};

const assertCylaMatchesIncome = (
  loss: LossFrag,
  income: Parameters<SectionPlugin['map']>[1],
  regime: 'old' | 'new',
): void => {
  for (const row of loss.cylaBuckets) {
    const expected = expectedCyla(row.head, income, regime);
    if (row.currentYear !== expected) {
      throw new EngineError(
        'LOSS_CYLA_INCOME_MISMATCH',
        `CYLA ${row.head} says ${row.currentYear} paise but the return has ${expected} paise - build both from one income source.`,
      );
    }
  }
};

export const lossoffset: SectionPlugin = {
  id: 'lossoffset',
  forms: ['ITR-2', 'ITR-3'],
  schemaRef: {
    'ITR-2': ['ScheduleCYLA', 'ScheduleBFLA', 'ScheduleCFL'],
    'ITR-3': ['ScheduleCYLA', 'ScheduleBFLA', 'ScheduleCFL'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const target = into as AnyRec;
    const loss = (income.fragments as { loss?: LossFrag }).loss;
    const hpLoss = Math.max(
      0,
      -(ctx.regime === 'old'
        ? (income.hpPreClampNet ?? income.houseProperty)
        : income.housePropertyNew),
    );
    // A current-year HP loss cannot be guessed: the engine's set-off result is required.
    if (hpLoss > 0 && ctx.engine?.hpCurLossSetOff === undefined) {
      throw new EngineError(
        'LOSS_ENGINE_CONTEXT_REQUIRED',
        'A current-year house-property loss needs the engine set-off result - pass the computeBothRegimes output into the plugin context, never guess it.',
      );
    }
    const hpCurSetOff = ctx.engine?.hpCurLossSetOff?.[ctx.regime] ?? 0;
    const currentCflRupees = toRupees(Math.max(0, hpLoss - hpCurSetOff));
    const currentCflField = CF_FIELD.HP;
    const writeCurrentCfl = (): void => {
      if (currentCflRupees === 0) return;
      writeSummary(target.ScheduleCFL.CurrentAYloss, { [currentCflField]: currentCflRupees }, form);
      writeSummary(target.ScheduleCFL.TotalLossCFSummary, { [currentCflField]: currentCflRupees }, form);
    };
    const hpByHead = ctx.engine?.hpCurLossSetOffByHead?.[ctx.regime];
    const hpSetOffFor = (head: LossFrag['cylaBuckets'][number]['head']): number => {
      switch (head) {
        case 'Salary': return hpByHead?.salary ?? 0;
        case 'BusProfExclSpecProf': return hpByHead?.business ?? 0;
        case 'STCGAppRate': return hpByHead?.stcgSlab ?? 0;
        case 'OthSrcExclRaceHorse': return hpByHead?.otherSources ?? 0;
        case 'STCG20Per': return hpByHead?.stcg111a ?? 0;
        case 'LTCG12_5Per': return (hpByHead?.ltcg112a ?? 0) + (hpByHead?.ltcg112 ?? 0);
        default: return 0;
      }
    };

    if (!loss || (loss.cylaBuckets.length === 0 && loss.bfla.length === 0 && loss.cfl.length === 0)) {
      if (income.bflLoss > 0 || income.capitalLossBf > 0) {
        leftovers.push(
          'Brought-forward loss is present but no loss buckets were supplied - Schedule CYLA/BFLA/CFL were not written.',
        );
        return { sectionTotals: { head: 'lossoffset', grossThisSection: 0 }, leftovers };
      }
      if (hpLoss > 0) {
        // Current-year HP loss without a loss fragment: write CYLA from the
        // return income plus the engine's set-off split.
        for (const head of [
          'Salary', 'STCG20Per', 'STCGAppRate', 'LTCG12_5Per',
          'OthSrcExclRaceHorse', 'BusProfExclSpecProf',
        ] as const) {
          if (form === 'ITR-2' && head === 'BusProfExclSpecProf') continue;
          const current = expectedCyla(head, income, ctx.regime);
          const setOff = hpSetOffFor(head);
          if (current <= 0 && setOff <= 0) continue;
          const inc = target.ScheduleCYLA[head].IncCYLA;
          inc.IncOfCurYrUnderThatHead = toRupees(current);
          if (setOff > 0) inc.HPlossCurYrSetoff = toRupees(setOff);
          inc.IncOfCurYrAfterSetOff = toRupees(Math.max(0, current - setOff));
        }
        writeHpTotals(target, hpLoss, hpCurSetOff);
      }
      writeCurrentCfl();
      return { sectionTotals: { head: 'lossoffset', grossThisSection: 0 }, leftovers };
    }
    if (
      (income.bflLoss > 0 || income.capitalLossBf > 0)
      && loss.bfla.length === 0
      && loss.cfl.length === 0
    ) {
      leftovers.push(
        'Brought-forward loss is present but no BFLA/CFL rows were supplied - the CYLA rows alone cannot account for it.',
      );
      return { sectionTotals: { head: 'lossoffset', grossThisSection: 0 }, leftovers };
    }

    assertCylaMatchesIncome(loss, income, ctx.regime);
    // A carried-forward loss with nothing set off this year needs no Schedule CYLA rows. The
    // schedule matters when a brought-forward loss is used or a house-property loss is set off.
    if (loss.bfla.length > 0 || hpLoss > 0) {
      const suppliedHeads = new Set(loss.cylaBuckets.map((row) => row.head));
      for (const head of [
        'Salary', 'HP', 'STCG20Per', 'STCGAppRate', 'LTCG12_5Per',
        'OthSrcExclRaceHorse', 'BusProfExclSpecProf',
      ] as const) {
        if (expectedCyla(head, income, ctx.regime) > 0 && !suppliedHeads.has(head)) {
          leftovers.push(`Loss schedule: ${head} income is present but has no Schedule CYLA row.`);
        }
      }
    }
    const placed = placeBFLossesBucketed(form as 'ITR-2' | 'ITR-3', loss);

    for (const row of placed.cyla) {
      const inc = target.ScheduleCYLA[row.head].IncCYLA;
      const setOff = hpSetOffFor(row.head);
      inc.IncOfCurYrUnderThatHead = toRupees(row.currentYear);
      if (setOff > 0) inc.HPlossCurYrSetoff = toRupees(setOff);
      inc.IncOfCurYrAfterSetOff = toRupees(Math.max(0, row.currentYear - setOff));
    }
    if (hpLoss > 0) writeHpTotals(target, hpLoss, hpCurSetOff);

    for (const row of placed.bfla) {
      const inc = target.ScheduleBFLA[row.head].IncBFLA;
      inc.IncOfCurYrUndHeadFromCYLA = toRupees(row.currentYear);
      if (hasBflaSetoff(row.head)) {
        inc.BFlossPrevYrUndSameHeadSetoff = toRupees(row.setOff);
      }
      if (form === 'ITR-3' && row.head !== 'Salary') {
        inc.BFUnabsorbedDeprSetoff = 0;
        inc.BFAllUs35Cl4Setoff = 0;
      }
      inc.IncOfCurYrAfterSetOffBFLosses = toRupees(row.after);
    }

    const bflaSetOffRupees = placed.bfla.reduce((sum, row) => sum + toRupees(row.setOff), 0);
    const afterBflaRupees = placed.bfla.reduce((sum, row) => sum + toRupees(row.after), 0);
    target.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff = bflaSetOffRupees;
    if (form === 'ITR-3') {
      target.ScheduleBFLA.TotalBFLossSetOff.TotUnabsorbedDeprSetoff = 0;
      target.ScheduleBFLA.TotalBFLossSetOff.TotAllUs35Cl4Setoff = 0;
    }
    target.ScheduleBFLA.IncomeOfCurrYrAftCYLABFLA = afterBflaRupees;

    const cfTotals: Record<string, number> = {};
    if (placed.cfl.length > 0) {
      for (const row of placed.cfl) {
        const detail = target.ScheduleCFL[row.column].CarryFwdLossDetail;
        detail.DateOfFiling = row.dateOfFiling;
        const field = CF_FIELD[row.head];
        const rupees = toRupees(row.amount);
        detail[field] = (detail[field] ?? 0) + rupees;
        addTotal(cfTotals, field, rupees);
      }
    }

    const bflaTotals: Record<string, number> = {};
    for (const row of placed.bfla) {
      const field = bflaField(row.head);
      if (field !== undefined) addTotal(bflaTotals, field, toRupees(row.setOff));
    }

    const earlierTotals: Record<string, number> = { ...cfTotals };
    for (const [field, amount] of Object.entries(bflaTotals)) addTotal(earlierTotals, field, amount);

    const cfl = target.ScheduleCFL;
    writeSummary(cfl.TotalOfBFLossesEarlierYrs, earlierTotals, form);
    writeSummary(cfl.AdjTotBFLossInBFLA, bflaTotals, form);
    writeSummary(cfl.CurrentAYloss, { [currentCflField]: currentCflRupees }, form);
    const totalCf = { ...cfTotals };
    addTotal(totalCf, currentCflField, currentCflRupees);
    writeSummary(cfl.TotalLossCFSummary, totalCf, form);

    return {
      sectionTotals: { head: 'lossoffset', grossThisSection: 0 },
      leftovers,
    };
  },
};
