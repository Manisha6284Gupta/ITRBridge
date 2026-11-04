// Task 20: the single owner of the shared computed blocks. Plugins write only
// their own schedule nodes; this pass writes the income/tax/tax-paid totals,
// the Part B summaries, s.89 relief, and the core reconciliation rules. Every
// cross-schedule tie is checked here (a digit of drift fails), never in a
// plugin.
import type { FormName } from './skeleton';
import type {
  CGResult,
  HpLossSetOffByHead,
  LossSetOffSummary,
  SectionTotals,
  SpecialRateRow,
  TaxResult,
} from '../modules/types';
import { assertMoney, toRupees } from '../modules/money/money';
import { round10r } from '../modules/engine/compute';
import { QUALIFYING_LIMIT_80G_BP } from '../modules/engine/constants';

export class SummaryError extends Error {
  constructor(
    public code:
      | 'SUMMARY_MISMATCH'
      | 'SUMMARY_CONTEXT_REQUIRED'
      | 'SUMMARY_UNSUPPORTED'
      | 'SUMMARY_LIMIT_EXCEEDED',
    message: string,
  ) {
    super(message);
    this.name = 'SummaryError';
  }
}

export interface SummaryEngine {
  tax: TaxResult & CGResult;
  interest: { a234: number; b234: number; c234: number; f234: number; i234: number };
  lossSetOff?: LossSetOffSummary;
  /** Current-year HP loss set off against other heads, selected regime, paise. */
  hpCurLossSetOff?: number;
  /** Gross current-year HP loss before set-off, selected regime, paise. */
  hpCurLoss?: number;
  /** Pre-clamp old-regime HP net (the true loss for the year when s.71(3A) bites). */
  hpPreClampNet?: number;
  /** Selected-regime HP set-off split, for the Table F tie. */
  hpCurLossSetOffByHead?: HpLossSetOffByHead;
  /** Special-rate rows the engine actually taxed, for Schedule SI (E3). */
  specialRows?: SpecialRateRow[];
}

type AnyRec = Record<string, any>;

const pos = (value: number): number => Math.max(0, value);

/** Written form value vs the core-computed value, in the same units. */
const assertEq = (path: string, written: number, computed: number): void => {
  if (written !== computed) {
    throw new SummaryError(
      'SUMMARY_MISMATCH',
      `${path}: the form says ${written} but core computed ${computed} - a one-rupee drift fails.`,
    );
  }
};

/**
 * Section sums and block totals tie on the exact rupee grid. Total income and
 * net tax tie AFTER s.288A/s.288B rounding: the form carries the exact
 * GTI−deductions arithmetic, while the engine rounds at the tax stage.
 */
const assertRound10 = (path: string, valuePaise: number, enginePaise: number): void => {
  if (round10r(valuePaise) !== enginePaise) {
    throw new SummaryError(
      'SUMMARY_MISMATCH',
      `${path}: s.288A-rounded ${round10r(valuePaise)} paise does not tie to the engine's ${enginePaise} paise.`,
    );
  }
};

/**
 * The form's net tax is the sum of its rupee-rounded stations (ITR-1 rules
 * 25/26/27/140), while the engine's `total` applies s.288B to the raw net.
 * The two legitimately sit up to ₹9 apart (every component station rounds by
 * up to 50 paise, and s.288B adds a half-step of 500); anything wider is drift.
 */
const assertNetTaxTie = (path: string, formNetRupees: number, enginePaise: number): void => {
  const formPaise = formNetRupees * 100;
  const delta = Math.abs(formPaise - enginePaise);
  if (delta > 900) {
    throw new SummaryError(
      'SUMMARY_MISMATCH',
      `${path}: the form net ${formPaise} paise is ${delta} paise away from the engine's ${enginePaise} paise - outside the station-rounding envelope.`,
    );
  }
};

const sumNumeric = (obj: AnyRec | undefined): number =>
  Object.values(obj ?? {}).reduce<number>(
    (sum, value) => sum + (typeof value === 'number' ? value : 0),
    0,
  );

const requireBlock = (root: AnyRec, path: string): AnyRec => {
  let node: unknown = root;
  for (const part of path.split('.')) {
    node = (node as AnyRec | undefined)?.[part];
  }
  if (typeof node !== 'object' || node === null) {
    throw new SummaryError('SUMMARY_MISMATCH', `The form has no "${path}" block to summarise.`);
  }
  return node as AnyRec;
};

/**
 * s.80G(4) + ITD 80G FAQ Q21-22: the 10% limit is 10% of adjusted GTI, i.e.
 * GTI before Chapter VI-A minus all Chapter VI-A deductions except 80G, LTCG
 * (112/112A) and s.111A STCG. Exempt income is not in this GTI slice. The
 * limit applies to the eligible donations in the two "subject to qualifying
 * limit" schedules, not to the 100%/50% deduction after it.
 */
const check80gLimit = (
  form: FormName,
  root: AnyRec,
  gtiBeforeViaPaise: number,
  deductionsPaise: number,
  section80gRupees: number,
  special: TaxResult['special'],
): void => {
  const schedule = root.Schedule80G as AnyRec | undefined;
  if (!schedule) return;
  const limited = (schedule.Don100PercentApprReqd?.TotEligibleDon100PercentApprReqd ?? 0)
    + (schedule.Don50PercentApprReqd?.TotEligibleDon50PercentApprReqd ?? 0);
  assertMoney(limited, `${form}.Schedule80G limited eligible donation`);
  if (limited === 0) return;
  assertMoney(section80gRupees, `${form}.DeductUndChapVIA.Section80G`);
  if (section80gRupees * 100 > deductionsPaise) {
    throw new SummaryError(
      'SUMMARY_MISMATCH',
      `${form}: 80G allowed ${section80gRupees} exceeds the total Chapter VI-A deductions ${toRupees(deductionsPaise)}.`,
    );
  }
  const ltcg = pos(special['112a']) + pos(special['112']);
  const stcg111a = pos(special['111a']);
  const adjusted = pos(
    gtiBeforeViaPaise
    - (deductionsPaise - section80gRupees * 100)
    - ltcg
    - stcg111a,
  );
  const limit = Math.floor((adjusted * QUALIFYING_LIMIT_80G_BP) / 10_000); // 10% of adjusted GTI, paise
  if (limited * 100 > limit) {
    throw new SummaryError(
      'SUMMARY_LIMIT_EXCEEDED',
      `${form}: 80G eligible donations subject to the qualifying limit are ₹${limited}, above 10% of adjusted GTI ₹${toRupees(limit)} - reduce the eligible amount before filing.`,
    );
  }
};

/**
 * Rounds each part to the rupee so the parts add up to `totalPaise`, which the rest of the file
 * already states. Rounding each part on its own can miss the total by a rupee — ₹1,00,001 at 20%
 * plus ₹3 at 12.5% is the case that found it. The rupee goes to the parts with the largest
 * remaining paise, so no part moves by more than a rupee and the smallest move wins.
 */
function allocateRupees(totalPaise: number, parts: number[]): number[] {
  const base = parts.map((part) => Math.floor(part / 100) * 100);
  const missing = (totalPaise - base.reduce((sum, part) => sum + part, 0)) / 100;
  if (!Number.isInteger(missing) || missing < 0 || missing > parts.length) {
    throw new SummaryError(
      'SUMMARY_MISMATCH',
      'ScheduleSI rows cannot be made to add up to the tax the return states.',
    );
  }
  const out = [...base];
  const order = parts
    .map((part, index) => ({ index, paise: part - base[index] }))
    .sort((a, b) => b.paise - a.paise || a.index - b.index);
  for (let given = 0; given < missing; given += 1) out[order[given].index] += 100;
  return out;
}

/**
 * Write the shared computed blocks. `formRoot` is the plugin target (the ITR
 * envelope child), not the outer `{ ITR: { … } }` wrapper. The input is
 * cloned; the caller gets the populated copy.
 */
export function applySummaries(
  form: FormName,
  sectionTotals: SectionTotals[],
  engine: SummaryEngine,
  formRoot: object,
): object {
  const root = structuredClone(formRoot) as AnyRec;
  const totals = new Map<string, SectionTotals>();
  for (const item of sectionTotals) {
    const head = item.head;
    if (typeof head !== 'string' || head === '') {
      throw new SummaryError('SUMMARY_MISMATCH', 'A section total has no head name.');
    }
    if (totals.has(head)) {
      throw new SummaryError('SUMMARY_MISMATCH', `Duplicate section totals for "${head}".`);
    }
    assertMoney(item.grossThisSection, `sectionTotals.${head}.grossThisSection`, true);
    totals.set(head, item);
  }

  const total = (head: string, required = true, allowNegative = false): number => {
    const item = totals.get(head);
    if (!item) {
      if (required) {
        throw new SummaryError('SUMMARY_MISMATCH', `Missing "${head}" section totals.`);
      }
      return 0;
    }
    const value = item.grossThisSection;
    assertMoney(value, `sectionTotals.${head}.grossThisSection`, allowNegative);
    return value;
  };
  const extra = (head: string, key: string, allowNegative = false): number => {
    const value = totals.get(head)?.[key];
    if (value === undefined) return 0;
    assertMoney(value, `sectionTotals.${head}.${key}`, allowNegative);
    return value;
  };

  const salary = total('salary');
  const houseProperty = total('houseProperty', true, true);
  const otherSources = total('otherSources');
  const capGains = total('capGains');
  const deductions = total('deductions');
  const tdsTcs = total('tdsTcs');
  const taxPayments = total('taxes');
  const business = form === 'ITR-4'
    ? total('businessPresumptive')
    : form === 'ITR-3'
      ? total('businessPresumptive') + total('businessBooks', false)
      : 0;

  const itr1Family = form === 'ITR-1' || form === 'ITR-4';
  const itr23 = form === 'ITR-2' || form === 'ITR-3';
  const incomeBlock = form === 'ITR-1'
    ? requireBlock(root, 'ITR1_IncomeDeductions')
    : form === 'ITR-4'
      ? requireBlock(root, 'IncomeDeductions')
      : undefined;
  const partBTI = itr23 ? requireBlock(root, 'PartB-TI') : undefined;
  const partBTTI = itr23 ? requireBlock(root, 'PartB_TTI') : undefined;
  const taxBlock = form === 'ITR-1'
    ? requireBlock(root, 'ITR1_TaxComputation')
    : form === 'ITR-4'
      ? requireBlock(root, 'TaxComputation')
      : requireBlock(root, 'PartB_TTI.ComputationOfTaxLiability');
  const taxPaid = itr1Family ? requireBlock(root, 'TaxPaid') : requireBlock(root, 'PartB_TTI.TaxPaid');
  const refundBlock = itr1Family ? requireBlock(root, 'Refund') : requireBlock(root, 'PartB_TTI.Refund');

  // --- section totals vs the blocks the plugins wrote -----------------------
  if (itr1Family && incomeBlock) {
    assertEq(`${form}.IncomeFromSal`, incomeBlock.IncomeFromSal ?? 0, toRupees(salary));
    assertEq(
      `${form}.IncomeOthSrc - DeductionUs57iia`,
      (incomeBlock.IncomeOthSrc ?? 0) - (incomeBlock.DeductionUs57iia ?? 0),
      toRupees(otherSources),
    );
    assertEq(
      `${form}.LTCG112A.LongCap112A`,
      requireBlock(root, 'LTCG112A').LongCap112A ?? 0,
      toRupees(capGains),
    );
    assertEq(
      `${form}.DeductUndChapVIA.TotalChapVIADeductions`,
      incomeBlock.DeductUndChapVIA?.TotalChapVIADeductions ?? 0,
      toRupees(deductions),
    );
    if (form === 'ITR-4') {
      incomeBlock.IncomeFromBusinessProf = toRupees(business);
    }
  } else if (itr23 && partBTI) {
    assertEq(
      `${form}.ScheduleS.TotIncUnderHeadSalaries`,
      requireBlock(root, 'ScheduleS').TotIncUnderHeadSalaries ?? 0,
      toRupees(salary),
    );
    assertEq(
      `${form}.ScheduleHP.TotalIncomeChargeableUnHP`,
      requireBlock(root, 'ScheduleHP').TotalIncomeChargeableUnHP ?? 0,
      toRupees(houseProperty),
    );
    assertEq(
      `${form}.ScheduleOS.IncChargeable`,
      requireBlock(root, 'ScheduleOS').IncChargeable ?? 0,
      toRupees(otherSources),
    );
    assertEq(
      `${form}.ScheduleCGFor23.SumOfCGIncm`,
      requireBlock(root, 'ScheduleCGFor23').SumOfCGIncm ?? 0,
      toRupees(capGains),
    );
    assertEq(
      `${form}.ScheduleVIA.DeductUndChapVIA.TotalChapVIADeductions`,
      requireBlock(root, 'ScheduleVIA').DeductUndChapVIA?.TotalChapVIADeductions ?? 0,
      toRupees(deductions),
    );
  }

  // --- head totals and Part B-TI / income-deductions -----------------------
  let totalIncomePaise = 0;
  let currentYearLossPaise = 0;
  let gtiBeforeViaPaise = 0;
  if (itr1Family && incomeBlock) {
    // ITR-1/4 have no CYLA/BFLA: a negative HP head flows straight into GTI.
    const grossWithout112A = salary + houseProperty + otherSources + business;
    const grossWith112A = grossWithout112A + capGains;
    incomeBlock.GrossTotIncome = toRupees(grossWithout112A);
    incomeBlock.GrossTotIncomeIncLTCG112A = toRupees(grossWith112A);
    incomeBlock.TotalIncomeChargeableUnHP = toRupees(houseProperty);
    gtiBeforeViaPaise = grossWith112A;
    // Form rule 24: the exact GTI − deductions figure; s.288A is tied below.
    totalIncomePaise = pos(grossWith112A - deductions);
    incomeBlock.TotalIncome = toRupees(totalIncomePaise);
  } else if (itr23 && partBTI) {
    // HP loss is not carried in the negative in Part B-TI: the schedule shows
    // it, CYLA shows the absorbed amount, CFL carries the rest.
    if (houseProperty < 0 && engine.hpCurLossSetOff === undefined) {
      throw new SummaryError(
        'SUMMARY_CONTEXT_REQUIRED',
        'A current-year house-property loss needs the engine set-off result - pass hpCurLossSetOff; never guess the Part B-TI loss line.',
      );
    }
    currentYearLossPaise = houseProperty < 0 ? engine.hpCurLossSetOff ?? 0 : 0;
    assertMoney(currentYearLossPaise, 'engine.hpCurLossSetOff');
    const hpPositive = pos(houseProperty);
    const totalTiPaise = salary + hpPositive + business + capGains + otherSources;
    if (currentYearLossPaise > totalTiPaise) {
      throw new SummaryError(
        'SUMMARY_MISMATCH',
        `CYLA set-off ${currentYearLossPaise} paise exceeds the heads' ${totalTiPaise} paise.`,
      );
    }
    const balancePaise = totalTiPaise - currentYearLossPaise;
    const bfRupees = engine.lossSetOff?.totalRupees ?? 0;
    assertMoney(bfRupees, 'engine.lossSetOff.totalRupees');
    const bfPaise = bfRupees * 100;
    if (bfPaise > balancePaise) {
      throw new SummaryError(
        'SUMMARY_MISMATCH',
        `BFLA set-off ${bfPaise} paise exceeds the balance ${balancePaise} paise after CYLA.`,
      );
    }
    const grossTotalPaise = balancePaise - bfPaise;
    gtiBeforeViaPaise = grossTotalPaise;
    const totalIncome = pos(grossTotalPaise - deductions);
    totalIncomePaise = totalIncome;

    partBTI.Salaries = toRupees(salary);
    partBTI.IncomeFromHP = toRupees(hpPositive);
    if (form === 'ITR-3') {
      const businessRupees = toRupees(business);
      // Schema: ProfBusGain is an object with every required component. v1
      // business is presumptive (non-speculative) only, so it all lands in
      // ProfGainNoSpecBus; a loss is not carried here (the schedules own it).
      partBTI.ProfBusGain = {
        ProfGainNoSpecBus: businessRupees,
        ProfGainSpecBus: 0,
        ProfGainSpecifiedBus: 0,
        ProfIncome115BBF: 0,
        TotProfBusGain: businessRupees,
      };
      // The utility flag follows the computed head, not the chosen form: an
      // ITR-3 with a business loss (or no business income) must not bar 80GGA.
      requireBlock(root, 'PartA_GEN1.FilingStatus').IncFrmBusOrProf = businessRupees > 0 ? 'Y' : 'N';
    }
    // PartB-TI's CapGain/IncFromOS are objects, not scalars (schema shape).
    const cgBuckets = totals.get('capGains')?.buckets as
      | { stcg111a?: number; ltcg112a?: number; ltcg112?: number }
      | undefined;
    const stcg20 = toRupees(cgBuckets?.stcg111a ?? 0);
    const ltcg12_5 = toRupees((cgBuckets?.ltcg112a ?? 0) + (cgBuckets?.ltcg112 ?? 0));
    if (stcg20 + ltcg12_5 !== toRupees(capGains)) {
      throw new SummaryError(
        'SUMMARY_MISMATCH',
        `${form}.PartB-TI.CapGain (${stcg20 + ltcg12_5}) does not tie to the capGains total ${toRupees(capGains)} - the writer must supply its buckets.`,
      );
    }
    partBTI.CapGain = {
      ShortTerm: {
        ShortTerm20Per: stcg20,
        ShortTerm30Per: 0,
        ShortTermAppRate: 0,
        ShortTermSplRateDTAA: 0,
        TotalShortTerm: stcg20,
      },
      LongTerm: {
        LongTerm12_5Per: ltcg12_5,
        LongTermSplRateDTAA: 0,
        TotalLongTerm: ltcg12_5,
      },
      ShortTermLongTermTotal: stcg20 + ltcg12_5,
      CapGains30Per115BBH: 0,
      TotalCapGains: stcg20 + ltcg12_5,
    };
    partBTI.IncFromOS = {
      OtherSrcThanOwnRaceHorse: toRupees(otherSources),
      IncChargblSplRate: 0,
      FromOwnRaceHorse: 0,
      TotIncFromOS: toRupees(otherSources),
    };
    partBTI.TotalTI = toRupees(totalTiPaise);
    partBTI.CurrentYearLoss = toRupees(currentYearLossPaise);
    partBTI.BalanceAfterSetoffLosses = toRupees(balancePaise);
    partBTI.BroughtFwdLossesSetoff = bfRupees;
    partBTI.GrossTotalIncome = toRupees(grossTotalPaise);
    if (form === 'ITR-2') partBTI.DeductionsUnderScheduleVIA = toRupees(deductions);
    else {
      partBTI.DeductionsUndSchVIADtl = {
        PartBchapterVIA: toRupees(deductions),
        PartCchapterVIA: 0,
        TotDeductUndSchVIA: toRupees(deductions),
      };
      partBTI.DeductionsUnder10Aor10AA = 0;
    }
    partBTI.TotalIncome = toRupees(totalIncome);

    // Loss schedules must be the same numbers the engine set off.
    assertEq(
      `${form}.ScheduleBFLA.TotalBFLossSetOff`,
      requireBlock(root, 'ScheduleBFLA').TotalBFLossSetOff?.TotBFLossSetoff ?? 0,
      bfRupees,
    );
    assertEq(
      `${form}.ScheduleCYLA.TotalLossSetOff`,
      sumNumeric(requireBlock(root, 'ScheduleCYLA').TotalLossSetOff),
      toRupees(currentYearLossPaise),
    );
    const carriedForward = sumNumeric(
      requireBlock(root, 'ScheduleCFL').CurrentAYloss?.LossSummaryDetail,
    );
    partBTI.LossesOfCurrentYearCarriedFwd = carriedForward;
    // The ₹2L s.71(3A) cap hides the loss above it; the pre-clamp net is the
    // true carry-forward base when the orchestrator supplies it.
    const currentLossPaise = engine.hpPreClampNet !== undefined
      ? pos(-engine.hpPreClampNet)
      : pos(engine.hpCurLoss ?? 0);
    assertEq(
      `${form}.ScheduleCFL.CurrentAYloss`,
      carriedForward,
      toRupees(pos(currentLossPaise - (engine.hpCurLossSetOff ?? 0))),
    );
    partBTI.DeemedIncomeUs115JC = 0;

    const special = engine.tax.special;
    const cgSpecial = special['111a'] + special['112a'] + special['112'];
    partBTI.IncChargeTaxSplRate111A112 = toRupees(cgSpecial);
    // shortcut: CGResult carries only 111A/112A/112; add VDA/winnings here
    // when their schedules are written by a plugin.
    partBTI.IncChargeableTaxSplRates = toRupees(cgSpecial);
    const agriculture = requireBlock(root, 'ScheduleEI').NetAgriIncOrOthrIncRule7 ?? 0;
    assertMoney(agriculture, 'ScheduleEI.NetAgriIncOrOthrIncRule7');
    partBTI.NetAgricultureIncomeOrOtherIncomeForRate = agriculture;
    partBTI.AggregateIncome = toRupees(
      pos(totalIncome - cgSpecial + agriculture * 100),
    );
  }
  const section80g = itr1Family
    ? incomeBlock?.DeductUndChapVIA?.Section80G ?? 0
    : requireBlock(root, 'ScheduleVIA').DeductUndChapVIA?.Section80G ?? 0;
  check80gLimit(form, root, gtiBeforeViaPaise, deductions, section80g, engine.tax.special);
  assertRound10(`${form}.TotalIncome`, totalIncomePaise, engine.tax.taxableTotal);

  // --- tax paid credits ----------------------------------------------------
  const salaryTds = itr1Family
    ? requireBlock(root, 'TDSonSalaries').TotalTDSonSalaries ?? 0
    : requireBlock(root, 'ScheduleTDS1').TotalTDSonSalaries ?? 0;
  const otherTdsPaise = extra('tdsTcs', 'tds');
  const tcsPaise = extra('tdsTcs', 'tcs');
  assertEq('sectionTotals.tdsTcs split', otherTdsPaise + tcsPaise, tdsTcs);
  const otherTds = toRupees(otherTdsPaise);
  const tcs = toRupees(tcsPaise);
  assertEq(
    `${form}.other TDS schedule total`,
    itr1Family
      ? requireBlock(root, 'TDSonOthThanSals').TotalTDSonOthThanSals ?? 0
      : requireBlock(root, 'ScheduleTDS2').TotalTDSonOthThanSals ?? 0,
    otherTds,
  );
  assertEq(
    `${form}.ScheduleTCS.TotalSchTCS`,
    requireBlock(root, 'ScheduleTCS').TotalSchTCS ?? 0,
    tcs,
  );

  const advancePaise = extra('taxes', 'advance');
  const selfAssessmentPaise = extra('taxes', 'selfAssessment');
  assertEq('sectionTotals.taxes split', advancePaise + selfAssessmentPaise, taxPayments);
  const advance = toRupees(advancePaise);
  const selfAssessment = toRupees(selfAssessmentPaise);
  const paymentsBlock = form === 'ITR-1' ? requireBlock(root, 'TaxPayments') : requireBlock(root, 'ScheduleIT');
  assertEq(
    `${form}.tax payments total`,
    paymentsBlock.TotalTaxPayments ?? 0,
    advance + selfAssessment,
  );
  const tds = (salaryTds as number) + otherTds;
  const totalPaid = tds + tcs + advance + selfAssessment;

  // --- tax computation -----------------------------------------------------
  const totalTaxPayable = toRupees(engine.tax.slabTax) + toRupees(engine.tax.specialTaxTotal);
  const rebate = toRupees(engine.tax.rebate87a);
  if (rebate > totalTaxPayable) {
    throw new SummaryError('SUMMARY_MISMATCH', `s.87A rebate ${rebate} exceeds the tax ${totalTaxPayable}.`);
  }
  const afterRebate = totalTaxPayable - rebate;
  const surcharge = toRupees(engine.tax.surcharge);
  const cess = toRupees(engine.tax.cess);
  const relief = toRupees(engine.tax.relief89);
  const a234 = toRupees(engine.interest.a234);
  const b234 = toRupees(engine.interest.b234);
  const c234 = toRupees(engine.interest.c234);
  const f234 = toRupees(engine.interest.f234);
  const i234 = toRupees(engine.interest.i234);
  for (const [label, value] of [['a234', a234], ['b234', b234], ['c234', c234], ['f234', f234], ['i234', i234]] as const) {
    if (value < 0) throw new SummaryError('SUMMARY_MISMATCH', `${label} cannot be negative.`);
  }
  const totalInterest = a234 + b234 + c234 + f234 + i234;

  if (itr1Family) {
    // ITR-1/4 cannot carry a surcharge (the ₹50L gate keeps them below it).
    if (surcharge !== 0) {
      throw new SummaryError(
        'SUMMARY_UNSUPPORTED',
        `${form} cannot carry surcharge ${surcharge}; the return belongs on ITR-2/3.`,
      );
    }
    const gross = afterRebate + cess;
    // The engine's relief is rupee-rounded and capped at the RAW pre-relief
    // tax; the form's gross is the sum of rounded stations. A full relief can
    // sit one rupee above the form gross - clamp it, and refuse real drift.
    if (relief - gross > 9) {
      throw new SummaryError('SUMMARY_MISMATCH', `s.89 relief ${relief} exceeds the gross tax ${gross} beyond the rounding band.`);
    }
    const reliefApplied = Math.min(relief, gross);
    const net = gross - reliefApplied;
    assertNetTaxTie(`${form}.NetTaxLiability`, net, engine.tax.total);

    taxBlock.TotalTaxPayable = totalTaxPayable;
    taxBlock.Rebate87A = rebate;
    taxBlock.TaxPayableOnRebate = afterRebate;
    taxBlock.EducationCess = cess;
    taxBlock.GrossTaxLiability = gross;
    taxBlock.Section89 = reliefApplied;
    taxBlock.NetTaxLiability = net;
    const interestBlock = taxBlock.IntrstPay;
    interestBlock.IntrstPayUs234A = a234;
    interestBlock.IntrstPayUs234B = b234;
    interestBlock.IntrstPayUs234C = c234;
    interestBlock.LateFilingFee234F = f234;
    interestBlock.FeeFurnish234I = i234;
    if (form === 'ITR-1') taxBlock.TotalIntrstPay = totalInterest;
    const totalTaxInterest = net + totalInterest;
    taxBlock.TotTaxPlusIntrstPay = totalTaxInterest;

    taxPaid.TaxesPaid = {
      AdvanceTax: advance,
      TDS: tds,
      TCS: tcs,
      SelfAssessmentTax: selfAssessment,
      TotalTaxesPaid: totalPaid,
    };
    taxPaid.BalTaxPayable = pos(totalTaxInterest - totalPaid);
    refundBlock.RefundDue = pos(totalPaid - totalTaxInterest);
  } else {
    const gross = afterRebate + surcharge + cess;
    // Same s.89 station-rounding clamp as the ITR-1/4 branch.
    if (relief - gross > 9) {
      throw new SummaryError('SUMMARY_MISMATCH', `s.89 relief ${relief} exceeds the gross tax ${gross} beyond the rounding band.`);
    }
    const reliefApplied = Math.min(relief, gross);
    const net = gross - reliefApplied;
    assertNetTaxTie(`${form}.NetTaxLiability`, net, engine.tax.total);
    const computation = taxBlock;
    computation.TaxPayableOnTI = {
      TaxAtNormalRatesOnAggrInc: toRupees(engine.tax.slabTax),
      TaxAtSpecialRates: toRupees(engine.tax.specialTaxTotal),
      RebateOnAgriInc: 0,
      TaxPayableOnTotInc: totalTaxPayable,
    };
    if (form === 'ITR-3') {
      // ITR-3 requires the tax block's own fields to repeat inside
      // TaxPayableOnTI (ITR-2 requires only the four above).
      Object.assign(computation.TaxPayableOnTI, {
        Rebate87A: rebate,
        TaxPayableOnRebate: afterRebate,
        Surcharge25ofSI: 0,
        SurchargeOnAboveCrore: surcharge,
        Surcharge25ofSIBeforeMarginal: 0,
        SurchargeOnAboveCroreBeforeMarginal: surcharge,
        TotalSurcharge: surcharge,
        EducationCess: cess,
        GrossTaxLiability: gross,
      });
    }
    // ITR-2 carries the tax stations at the computation level; ITR-3's schema
    // keeps them inside TaxPayableOnTI only (writing both is invalid).
    if (form === 'ITR-2') {
      computation.Rebate87A = rebate;
      computation.TaxPayableOnRebate = afterRebate;
      computation.Surcharge25ofSI = 0;
      computation.SurchargeOnAboveCrore = surcharge;
      // shortcut: the engine exposes only the net surcharge; fill the before-
      // marginal pair from the same net until the marginal split is exposed.
      computation.Surcharge25ofSIBeforeMarginal = 0;
      computation.SurchargeOnAboveCroreBeforeMarginal = surcharge;
      computation.TotalSurcharge = surcharge;
      computation.EducationCess = cess;
      computation.GrossTaxLiability = gross;
    }
    computation.GrossTaxPayable = gross;
    computation.CreditUS115JD = 0;
    computation.TaxPayAfterCreditUs115JD = gross;
    computation.TaxRelief = {
      Section89: reliefApplied,
      Section90: 0,
      Section91: 0,
      TotTaxRelief: reliefApplied,
    };
    computation.NetTaxLiability = net;
    computation.IntrstPay = {
      IntrstPayUs234A: a234,
      IntrstPayUs234B: b234,
      IntrstPayUs234C: c234,
      LateFilingFee234F: f234,
      FeeFurnish234I: i234,
      TotalIntrstPay: totalInterest,
    };
    computation.AggregateTaxInterestLiability = net + totalInterest;
    if (form === 'ITR-2') {
      partBTTI!.TaxPayDeemedTotIncUs115JC = 0;
      partBTTI!.Surcharge = 0;
      partBTTI!.HealthEduCess = 0;
      partBTTI!.TotalTaxPayablDeemedTotInc = 0;
    }

    const totalTaxInterest = net + totalInterest;
    taxPaid.TaxesPaid = {
      AdvanceTax: advance,
      TDS: tds,
      TCS: tcs,
      SelfAssessmentTax: selfAssessment,
      TotalTaxesPaid: totalPaid,
    };
    taxPaid.BalTaxPayable = pos(totalTaxInterest - totalPaid);
    refundBlock.RefundDue = pos(totalPaid - totalTaxInterest);
  }

  // --- Table F: written quarters vs the one core-owned set-off map ----------
  if (itr23) {
    const tableF = totals.get('capGains')?.tableF as
      | { stcg20?: number; ltcg12_5?: number }
      | undefined;
    if (tableF) {
      assertMoney(tableF.stcg20 ?? 0, 'sectionTotals.capGains.tableF.stcg20');
      assertMoney(tableF.ltcg12_5 ?? 0, 'sectionTotals.capGains.tableF.ltcg12_5');
      const bf = (head: string): number =>
        (engine.lossSetOff?.byHead ?? [])
          .filter((row) => row.head === head)
          .reduce((sum, row) => sum + row.amount, 0);
      const hp = engine.hpCurLossSetOffByHead;
      const expectedStcg = bf('STCG20Per') + (hp?.stcg111a ?? 0);
      const expectedLtcg = bf('LTCG12_5Per') + (hp?.ltcg112a ?? 0) + (hp?.ltcg112 ?? 0);
      assertEq(`${form}.Table F STCG20 set-off`, tableF.stcg20 ?? 0, expectedStcg);
      assertEq(`${form}.Table F LTCG12.5 set-off`, tableF.ltcg12_5 ?? 0, expectedLtcg);

      const cg = requireBlock(root, 'ScheduleCGFor23');
      const quarters = (range: AnyRec | undefined): number => sumNumeric(range);
      const stcgQuarters = quarters(cg.AccruOrRecOfCG?.ShortTermUnder20Per?.DateRange);
      const ltcgQuarters = quarters(cg.AccruOrRecOfCG?.LongTermUnder12_5Per?.DateRange);
      assertEq(
        `${form}.ScheduleCGFor23 STCG quarters + set-off`,
        stcgQuarters + toRupees(tableF.stcg20 ?? 0),
        cg.ShortTermCapGainFor23?.TotalSTCG ?? 0,
      );
      assertEq(
        `${form}.ScheduleCGFor23 LTCG quarters + set-off`,
        ltcgQuarters + toRupees(tableF.ltcg12_5 ?? 0),
        cg.LongTermCapGain23?.TotalLTCG ?? 0,
      );
    }
  }

  // Schedule SI: which section each special-rate figure was taxed under (E3). The engine's own
  // buckets are the source. The schedule is optional at the root, which is why its absence passed
  // L1, so every return with special-rate income gets one written here.
  if (form === 'ITR-2' || form === 'ITR-3') {
    const rows = (engine.specialRows ?? []).filter((row) => row.income > 0);
    if (rows.length > 0) {
      const amounts = allocateRupees(engine.tax.specialTaxTotal, rows.map((row) => row.tax));
      const SEC_CODE: Record<string, string> = {
        '111a': '1A',
        '112a': '2A',
        '112': '21',
        vda: '5BBH',
        winnings: '5BB',
      };
      root.ScheduleSI = {
        SplCodeRateTax: rows.map((row, index) => {
          const code = SEC_CODE[row.key];
          if (code === undefined) {
            throw new SummaryError('SUMMARY_MISMATCH', `ScheduleSI has no section code for "${row.key}".`);
          }
          return {
            SecCode: code,
            SplRatePercent: row.rateBp / 100,
            SplRateInc: toRupees(row.income),
            SplRateIncTax: toRupees(amounts[index]),
          };
        }),
        TotSplRateInc: toRupees(rows.reduce((sum, row) => sum + row.income, 0)),
        TotSplRateIncTax: toRupees(engine.tax.specialTaxTotal),
      };
    }
  }

  return root;
}
