// Task 16: capGains plugin. ITR-1/4 get the aggregate LTCG112A node; ITR-2/3
// get ISIN-wise Schedule 112A + Schedule CG (111A/112). This plugin writes
// form fields only; the tax buckets remain Task 6's computeCG math.
import type { BrokerRow, CGRow, SectionTotals } from '../../modules/types';
import { CG } from '../../modules/engine/constants';
import { tableFSetOff } from '../../core/tableF';
import { toPaise, toRupees } from '../../modules/money/money';
import type { SectionPlugin } from '../_contract';
import { classifyCG } from '../../modules/engine/classifyCG';

type AnyRec = Record<string, any>;

export class CapGainsError extends Error {
  constructor(
    public code:
      | 'CG_CURRENT_YEAR_LOSS_UNSUPPORTED'
      | 'CG_112A_GRANDFATHER_MISSING'
      | 'CG_QTY_INVALID'
      | 'CG_ISIN_NAME_CONFLICT'
      | 'CG_INVALID',
    message: string,
  ) {
    super(message);
    this.name = 'CapGainsError';
  }
}

const net = (row: CGRow): number => row.sale - row.cost - row.expenses;

const sum = (rows: CGRow[], pick: (row: CGRow) => number): number =>
  rows.reduce((total, row) => total + pick(row), 0);

const paise = (rows: CGRow[], kind: CGRow['kind']): number =>
  sum(rows.filter((row) => row.kind === kind), net);

const requireString = (value: string | undefined, label: string): string => {
  if (!value) throw new CapGainsError('CG_INVALID', `capGains: ${label} is missing - the schedule row cannot be written.`);
  return value;
};

const QTY_SCALE = 10_000;

const requireQtyScaled = (value: string | undefined, label: string): number => {
  if (!value) throw new CapGainsError('CG_QTY_INVALID', `capGains: ${label} quantity is missing - the schedule row cannot be written.`);
  const clean = value.replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,4})?$/.test(clean)) {
    throw new CapGainsError('CG_QTY_INVALID', `capGains: ${label} quantity "${value}" is not a positive number with ≤4 decimals.`);
  }
  const [whole, fraction = ''] = clean.split('.');
  const qty = parseInt(whole, 10) * QTY_SCALE + parseInt(fraction.padEnd(4, '0'), 10);
  if (!Number.isSafeInteger(qty) || qty <= 0) {
    throw new CapGainsError('CG_QTY_INVALID', `capGains: ${label} quantity "${value}" is not a positive number.`);
  }
  return qty;
};

const quarter = (sellDate: string): (typeof CG.QUARTERS_AY26)[number] => {
  const found = CG.QUARTERS_AY26.find((entry) => sellDate >= entry.start && sellDate <= entry.end);
  if (!found) {
    throw new CapGainsError('CG_INVALID', `capGains: sale date ${sellDate} falls outside the AY 2026-27 Table F quarters.`);
  }
  return found;
};

interface Group112A {
  isin: string;
  symbol: string;
  /** Acquired on/before 31-Jan-2018 (grandfathered; the form's BE flag). */
  before: boolean;
  /** Units × 10,000; keeps fractional quantities exact until the form boundary. */
  qtyScaled: number;
  sale: number;
  cost: number;
  actualCost: number;
  fmvTotal: number;
  expenses: number;
  balance: number;
}

// One form row per ISIN AND acquisition period: the BE/AE flag and the FMV
// columns cannot represent a mixed lot in a single row.
function group112A(rows: CGRow[]): Group112A[] {
  const groups = new Map<string, Group112A>();
  const names = new Map<string, string>();
  for (const row of rows.filter((entry) => entry.kind === '112a')) {
    const isin = requireString(row.isin, `${row.symbol ?? '112A'} ISIN`);
    const symbol = requireString(row.symbol, `${isin} share/unit name`);
    const before = row.buyDate !== undefined && row.buyDate <= CG.LTCG112A_GRANDFATHER_CUTOFF;
    if (before && row.fmv31Jan2018 === undefined) {
      throw new CapGainsError('CG_112A_GRANDFATHER_MISSING',
        `capGains: ${isin} was acquired on/before ${CG.LTCG112A_GRANDFATHER_CUTOFF}; ` +
          '31-Jan-2018 FMV is required for the 112A grandfathering fields - supply it, never invent it.',
      );
    }
    const qtyScaled = requireQtyScaled(row.qty, `${isin}`);
    const known = names.get(isin);
    if (known !== undefined && known !== symbol) {
      throw new CapGainsError('CG_ISIN_NAME_CONFLICT', `capGains: ISIN ${isin} appears with two names (${known}, ${symbol}).`);
    }
    names.set(isin, symbol);
    const key = `${isin}|${before ? 'BE' : 'AE'}`;
    const next = groups.get(key) ?? {
      isin,
      symbol,
      before,
      qtyScaled: 0,
      sale: 0,
      cost: 0,
      actualCost: 0,
      fmvTotal: 0,
      expenses: 0,
      balance: 0,
    };
    next.qtyScaled += qtyScaled;
    next.sale += row.sale;
    next.cost += row.cost;
    next.actualCost += row.actualCost ?? row.cost;
    next.fmvTotal += row.fmvTotal ?? 0;
    next.expenses += row.expenses;
    next.balance += net(row);
    groups.set(key, next);
  }
  return [...groups.values()];
}

function writeAggregate(form: AnyRec, rows: CGRow[]): void {
  if (rows.some((row) => row.kind !== '112a')) {
    throw new CapGainsError('CG_INVALID', 'capGains: ITR-1/4 accepts only 112A rows; 111A/112 must go to ITR-2/3.');
  }
  if (rows.some((row) => !row.buyDate)) {
    throw new CapGainsError(
      'CG_112A_GRANDFATHER_MISSING',
      'capGains: a 112A row has no acquisition date; the aggregate cannot apply grandfathering.',
    );
  }
  if (rows.some((row) => row.buyDate! <= CG.LTCG112A_GRANDFATHER_CUTOFF && row.fmv31Jan2018 === undefined)) {
    throw new CapGainsError(
      'CG_112A_GRANDFATHER_MISSING',
      'capGains: a 112A row was acquired on/before 31-Jan-2018 without FMV; supply the per-share FMV, never invent it.',
    );
  }
  const gain = paise(rows, '112a');
  if (gain < 0) throw new CapGainsError('CG_CURRENT_YEAR_LOSS_UNSUPPORTED', 'capGains: a 112A loss cannot be written into ITR-1/4.');
  if (gain > CG.LTCG112A_EXEMPT) {
    throw new CapGainsError('CG_INVALID', 'capGains: 112A gain exceeds the ₹1,25,000 ITR-1/4 form limit; use ITR-2/3.');
  }
  form.LTCG112A.TotSaleCnsdrn = toRupees(sum(rows, (row) => row.sale));
  // The aggregate node has no expense field; fold transfer expenses into cost
  // so LongCap112A still equals the engine's net.
  form.LTCG112A.TotCstAcqisn = toRupees(sum(rows, (row) => row.cost + row.expenses));
  form.LTCG112A.LongCap112A = form.LTCG112A.TotSaleCnsdrn - form.LTCG112A.TotCstAcqisn;
}

const QUARTER_KEYS = ['Upto15Of6', 'Upto15Of9', 'Up16Of9To15Of12', 'Up16Of12To15Of3', 'Up16Of3To31Of3'] as const;

/** Consume the set-off from the earliest quarters, in paise; a negative schedule is a loud refusal. */
const applyQuarterSetOffPaise = (buckets: number[], amount: number): void => {
  let remaining = amount;
  for (let index = 0; index < buckets.length; index += 1) {
    if (remaining <= 0) return;
    const take = Math.min(remaining, buckets[index]);
    buckets[index] -= take;
    remaining -= take;
  }
  if (remaining > 0) {
    throw new CapGainsError(
      'CG_INVALID',
      `Table F set-off ${remaining} exceeds the quarterly gain; the schedule cannot be negative.`,
    );
  }
};

/** Round on the running total so the quarters always sum to the schedule total (no ₹1 drift). */
const writeQuarters = (range: AnyRec, buckets: number[]): void => {
  let cumulative = 0;
  let written = 0;
  buckets.forEach((amount, index) => {
    cumulative += amount;
    const rounded = toRupees(cumulative);
    const value = rounded - written;
    if (value !== 0) range[QUARTER_KEYS[index]] = value;
    written = rounded;
  });
};

function writeSchedules(
  form: AnyRec,
  rows: CGRow[],
  formName: 'ITR-2' | 'ITR-3',
  setOff: { stcg20: number; ltcg12_5: number },
): void {
  const stcg = rows.filter((row) => row.kind === '111a');
  const ltcg112a = rows.filter((row) => row.kind === '112a');
  const ltcg112 = rows.filter((row) => row.kind === '112');
  const groups = group112A(rows);
  const groupBalanceRupees = (group: Group112A): number =>
    toRupees(group.sale) - toRupees(group.cost) - toRupees(group.expenses);
  const ltcg112aRupees = groups.reduce((total, group) => total + groupBalanceRupees(group), 0);
  const stcgFull = toRupees(sum(stcg, (row) => row.sale));
  const stcgCost = toRupees(sum(stcg, (row) => row.cost));
  const stcgExpenses = toRupees(sum(stcg, (row) => row.expenses));
  const stcgRupees = stcgFull - stcgCost - stcgExpenses;

  const cg = form.ScheduleCGFor23;
  cg.ShortTermCapGainFor23.EquityMFonSTT = stcg.length === 0 ? [] : [{
    MFSectionCode: '1A',
    EquityMFonSTTDtls: {
      FullConsideration: stcgFull,
      DeductSec48: {
        AquisitCost: stcgCost,
        ImproveCost: 0,
        ExpOnTrans: stcgExpenses,
        TotalDedn: stcgCost + stcgExpenses,
      },
      BalanceCG: stcgRupees,
      LossSec94of7Or94of8: 0,
      CapgainonAssets: stcgRupees,
    },
  }];
  cg.ShortTermCapGainFor23.TotalSTCG = stcgRupees;

  if (ltcg112a.length > 0) {
    cg.LongTermCapGain23.SaleOfEquityShareUs112A = {
      BalanceCG: ltcg112aRupees,
      DeductionUs54F: 0,
      CapgainonAssets: ltcg112aRupees,
    };
  }
  cg.LongTermCapGain23.Proviso112Applicable = [];
  let ltcg112RupeeBalance = 0;
  if (ltcg112.length > 0) {
    const cost = toRupees(sum(ltcg112, (row) => row.cost));
    const expenses = toRupees(sum(ltcg112, (row) => row.expenses));
    ltcg112RupeeBalance = toRupees(sum(ltcg112, (row) => row.sale)) - cost - expenses;
    cg.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA = {
      FullValueConsdRecvUnqshr: 0,
      FairMrktValueUnqshr: 0,
      FullValueConsdSec50CA: 0,
      FullValueConsdOthUnqshr: 0,
      FullConsideration: toRupees(sum(ltcg112, (row) => row.sale)),
      DeductSec48: {
        AquisitCost: cost,
        ImproveCost: 0,
        ExpOnTrans: expenses,
        TotalDedn: cost + expenses,
      },
      BalanceCG: ltcg112RupeeBalance,
      DeductionUs54F: 0,
      CapgainonAssets: ltcg112RupeeBalance,
    };
  }
  cg.LongTermCapGain23.TotalLTCG = ltcg112aRupees + ltcg112RupeeBalance;
  cg.SumOfCGIncm = stcgRupees + ltcg112aRupees + ltcg112RupeeBalance;
  cg.TotScheduleCGFor23 = cg.SumOfCGIncm;

  // Official Schedule 112A columns: 7 CostAcqWithoutIndx = higher of (8, 9);
  // 8 AcquisitionCost = actual cost; 9 = lower of sale (6) and total FMV (11)
  // for BE rows; 13 TotalDeductions = 7 + 12; 14 Balance = 6 − 13.
  const details = groups.map((group) => {
    const deemedCost = toRupees(group.cost);
    const actualCost = toRupees(group.actualCost);
    const expenses = toRupees(group.expenses);
    const sale = toRupees(group.sale);
    const lowerOfSaleAndFmv = group.before ? toRupees(Math.min(group.sale, group.fmvTotal)) : 0;
    const totalDeductions = deemedCost + expenses;
    return {
      ShareOnOrBefore: group.before ? 'BE' : 'AE',
      ISINCode: group.isin,
      ShareUnitName: group.symbol,
      NumSharesUnits: group.qtyScaled / QTY_SCALE,
      // Price per unit, not a paise amount: keep four decimals for the schema.
      SalePricePerShareUnit: Math.round((group.sale * 100 * QTY_SCALE) / group.qtyScaled) / 10_000,
      TotSaleValue: sale,
      CostAcqWithoutIndx: deemedCost,
      AcquisitionCost: actualCost,
      ...(formName === 'ITR-2'
        ? { LTCGBeforelowerB1B2: lowerOfSaleAndFmv }
        : { LTCGBeforelower6and11: lowerOfSaleAndFmv }),
      FairMktValuePerShareunit: group.fmvTotal === 0
        ? 0
        : Math.round((group.fmvTotal * 100 * QTY_SCALE) / group.qtyScaled) / 10_000,
      TotFairMktValueCapAst: toRupees(group.fmvTotal),
      ExpExclCnctTransfer: expenses,
      TotalDeductions: totalDeductions,
      Balance: sale - totalDeductions,
    };
  });
  const schedule112A = form.Schedule112A;
  schedule112A.Schedule112ADtls = details;
  schedule112A.SaleValue112A = details.reduce((total, row) => total + row.TotSaleValue, 0);
  schedule112A.CostAcqWithoutIndx112A = details.reduce((total, row) => total + row.CostAcqWithoutIndx, 0);
  schedule112A.AcquisitionCost112A = details.reduce((total, row) => total + row.AcquisitionCost, 0);
  // Same written value as the detail rows; the ITR-2/3 field name differs, so
  // the total is accumulated alongside the row build instead of re-read.
  schedule112A.LTCGBeforelowerB1B2112A = groups.reduce((total, group) =>
    total + (group.before ? toRupees(Math.min(group.sale, group.fmvTotal)) : 0), 0);
  schedule112A.FairMktValueCapAst112A = details.reduce((total, row) => total + row.TotFairMktValueCapAst, 0);
  schedule112A.ExpExclCnctTransfer112A = details.reduce((total, row) => total + row.ExpExclCnctTransfer, 0);
  schedule112A.Deductions112A = 0;
  const balance112A = details.reduce((total, row) => total + row.Balance, 0);
  schedule112A.Balance112A = balance112A;
  if (formName === 'ITR-2') schedule112A.TotalBalance112A = balance112A;

  // Table F: quarter buckets in paise, then the core-owned set-off, then one
  // cumulative rounding pass so the quarters tie to the schedule total.
  const stcgBuckets = [0, 0, 0, 0, 0];
  const ltcgBuckets = [0, 0, 0, 0, 0];
  for (const row of rows) {
    const q = quarter(requireString(row.sellDate, `${row.symbol ?? row.kind} sell`));
    const index = QUARTER_KEYS.indexOf(q.key as (typeof QUARTER_KEYS)[number]);
    (row.kind === '111a' ? stcgBuckets : ltcgBuckets)[index] += net(row);
  }
  applyQuarterSetOffPaise(stcgBuckets, setOff.stcg20);
  applyQuarterSetOffPaise(ltcgBuckets, setOff.ltcg12_5);
  writeQuarters(cg.AccruOrRecOfCG.ShortTermUnder20Per.DateRange, stcgBuckets);
  writeQuarters(cg.AccruOrRecOfCG.LongTermUnder12_5Per.DateRange, ltcgBuckets);
}

export const capGains: SectionPlugin = {
  id: 'capGains',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['LTCG112A'],
    'ITR-2': ['Schedule112A', 'ScheduleCGFor23'],
    'ITR-3': ['Schedule112A', 'ScheduleCGFor23'],
    'ITR-4': ['LTCG112A'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const sectionTotals: SectionTotals = { head: 'capGains', grossThisSection: 0 };
    const broker = (income.fragments as { broker?: BrokerRow[] }).broker ?? [];
    const addUnsupportedIncomeLeftovers = (): void => {
      if ((income.stcgSlab ?? 0) !== 0) {
        leftovers.push('Slab-rate STCG is present; capGains has no SaleOnOtherAssets writer - use the manual CG path.');
      }
      if ((income.specialPlus.vda ?? 0) > 0) {
        leftovers.push('VDA income is present; Schedule VDA is v1-cut and was not written.');
      }
      if ((income.specialPlus.winnings ?? 0) > 0) {
        leftovers.push('Lottery/game-show winnings are present; capGains does not map them - use the manual path.');
      }
    };

    if (broker.length === 0) {
      if (income.specialPlus.stcg111a !== 0 || income.specialPlus.ltcg112a !== 0 || income.specialPlus.ltcg112 !== 0) {
        leftovers.push('Capital-gains tax is present but no broker rows were supplied - the CG schedules were not written.');
      }
      addUnsupportedIncomeLeftovers();
      return { sectionTotals, leftovers };
    }

    const rows: CGRow[] = [];
    for (const row of broker) {
      const classified = classifyCG(row);
      if ('business' in classified) continue;
      rows.push(classified);
    }
    if (rows.some((row) => net(row) < 0)) {
      throw new CapGainsError(
        'CG_CURRENT_YEAR_LOSS_UNSUPPORTED',
        'capGains: current-year capital losses are not supported by the v1 form/tax contract; use the manual capital-gains path.',
      );
    }
    if (broker.some((row) => row.stt === undefined && toPaise(row.taxes) > 0)) {
      leftovers.push(
        'Broker taxes were excluded from deductible transfer expenses because the file does not split STT; only brokerage is used. Confirm any deductible exchange/SEBI charges before filing.',
      );
    }

    // Pre-set-off head split for Part B-TI (its CapGain object must show the
    // head total, not the post-CYLA amount the engine taxes).
    sectionTotals.buckets = {
      stcg111a: paise(rows, '111a'),
      ltcg112a: paise(rows, '112a'),
      ltcg112: paise(rows, '112'),
    };
    for (const kind of ['111a', '112a', '112'] as const) {
      const actual = paise(rows, kind);
      const expected = kind === '111a'
        ? income.specialPlus.stcg111a
        : kind === '112a'
          ? income.specialPlus.ltcg112a
          : income.specialPlus.ltcg112;
      if (actual !== expected) {
        throw new CapGainsError('CG_INVALID',
          `capGains: ${kind} broker rows total ${actual} paise but specialPlus has ${expected} - ` +
            'build both from one row set; the schedule must not disagree with the engine.',
        );
      }
    }

    addUnsupportedIncomeLeftovers();

    if (rows.length === 0) return { sectionTotals, leftovers };
    if ((form === 'ITR-1' || form === 'ITR-4') && rows.some((row) => row.expenses > 0)) {
      leftovers.push(
        'ITR-1/4 LTCG112A has no transfer-expense column; transfer expenses are folded into TotCstAcqisn so LongCap112A matches the engine net.',
      );
    }
    const target = into as AnyRec;
    if (form === 'ITR-1' || form === 'ITR-4') {
      writeAggregate(target, rows);
      sectionTotals.grossThisSection = target.LTCG112A.LongCap112A * 100;
    } else {
      // Cross-schedule set-off amounts are core-owned (src/core/tableF.ts);
      // this plugin only applies them to its own quarter fields.
      const setOff = tableFSetOff(ctx.loss, ctx.engine?.hpCurLossSetOffByHead?.[ctx.regime]);
      sectionTotals.tableF = setOff;
      writeSchedules(target, rows, form, setOff);
      sectionTotals.grossThisSection = target.ScheduleCGFor23.SumOfCGIncm * 100;
    }
    return { sectionTotals, leftovers };
  },
};
