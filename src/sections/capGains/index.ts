// Task 16: capGains plugin. ITR-1/4 get the aggregate LTCG112A node; ITR-2/3
// get ISIN-wise Schedule 112A + Schedule CG (111A/112). This plugin writes
// form fields only; the tax buckets remain Task 6's computeCG math.
import type { BrokerRow, CGRow, SectionTotals } from '../../modules/types';
import { CG } from '../../modules/engine/constants';
import { toPaise, toRupees } from '../../modules/money/money';
import type { SectionPlugin } from '../_contract';
import { classifyCG } from './classifyCG';

type AnyRec = Record<string, any>;

const net = (row: CGRow): number => row.sale - row.cost - row.expenses;

const sum = (rows: CGRow[], pick: (row: CGRow) => number): number =>
  rows.reduce((total, row) => total + pick(row), 0);

const paise = (rows: CGRow[], kind: CGRow['kind']): number =>
  sum(rows.filter((row) => row.kind === kind), net);

const requireString = (value: string | undefined, label: string): string => {
  if (!value) throw new Error(`capGains: ${label} is missing - the schedule row cannot be written.`);
  return value;
};

const requireQty = (value: string | undefined, label: string): number => {
  if (!value) throw new Error(`capGains: ${label} quantity is missing - the schedule row cannot be written.`);
  const clean = value.replace(/,/g, '');
  // shortcut: whole units only; add decimal quantity parsing when a broker
  // export actually needs fractional units.
  if (!/^\d+$/.test(clean)) {
    throw new Error(`capGains: ${label} quantity "${value}" is not a positive whole number of units.`);
  }
  const qty = parseInt(clean, 10);
  if (!Number.isSafeInteger(qty) || qty <= 0) {
    throw new Error(`capGains: ${label} quantity "${value}" is not a positive number.`);
  }
  return qty;
};

const quarter = (sellDate: string): (typeof CG.QUARTERS_AY26)[number] => {
  const found = CG.QUARTERS_AY26.find((entry) => sellDate >= entry.start && sellDate <= entry.end);
  if (!found) {
    throw new Error(`capGains: sale date ${sellDate} falls outside the AY 2026-27 Table F quarters.`);
  }
  return found;
};

interface Group112A {
  isin: string;
  symbol: string;
  qty: number;
  sale: number;
  cost: number;
  expenses: number;
  gainBeforeLower: number;
  balance: number;
}

function group112A(rows: CGRow[]): Group112A[] {
  const groups = new Map<string, Group112A>();
  for (const row of rows.filter((entry) => entry.kind === '112a')) {
    const isin = requireString(row.isin, `${row.symbol ?? '112A'} ISIN`);
    const symbol = requireString(row.symbol, `${isin} share/unit name`);
    if (row.buyDate && row.buyDate <= CG.LTCG112A_GRANDFATHER_CUTOFF) {
      throw new Error(
        `capGains: ${isin} was acquired on/before ${CG.LTCG112A_GRANDFATHER_CUTOFF}; ` +
          '31-Jan-2018 FMV is required for the 112A grandfathering fields - supply it, never invent it.',
      );
    }
    const qty = requireQty(row.qty, `${isin}`);
    const current = groups.get(isin);
    if (current && current.symbol !== symbol) {
      throw new Error(`capGains: ISIN ${isin} appears with two names (${current.symbol}, ${symbol}).`);
    }
    const next = current ?? { isin, symbol, qty: 0, sale: 0, cost: 0, expenses: 0, gainBeforeLower: 0, balance: 0 };
    next.qty += qty;
    next.sale += row.sale;
    next.cost += row.cost;
    next.expenses += row.expenses;
    next.gainBeforeLower += Math.max(0, row.sale - row.cost);
    next.balance += net(row);
    groups.set(isin, next);
  }
  return [...groups.values()];
}

function writeAggregate(form: AnyRec, rows: CGRow[]): void {
  if (rows.some((row) => row.kind !== '112a')) {
    throw new Error('capGains: ITR-1/4 accepts only 112A rows; 111A/112 must go to ITR-2/3.');
  }
  const gain = paise(rows, '112a');
  if (gain < 0) throw new Error('capGains: a 112A loss cannot be written into ITR-1/4.');
  if (gain > CG.LTCG112A_EXEMPT) {
    throw new Error('capGains: 112A gain exceeds the ₹1,25,000 ITR-1/4 form limit; use ITR-2/3.');
  }
  form.LTCG112A.TotSaleCnsdrn = toRupees(sum(rows, (row) => row.sale));
  // The aggregate node has no expense field; fold transfer expenses into cost
  // so LongCap112A still equals the engine's net.
  form.LTCG112A.TotCstAcqisn = toRupees(sum(rows, (row) => row.cost + row.expenses));
  form.LTCG112A.LongCap112A = toRupees(gain);
}

function writeSchedules(form: AnyRec, rows: CGRow[], formName: 'ITR-2' | 'ITR-3'): void {
  const stcg = rows.filter((row) => row.kind === '111a');
  const ltcg112a = rows.filter((row) => row.kind === '112a');
  const ltcg112 = rows.filter((row) => row.kind === '112');
  const stcgNet = paise(stcg, '111a');
  const ltcg112aNet = paise(ltcg112a, '112a');
  const ltcg112Net = paise(ltcg112, '112');
  const totalNet = stcgNet + ltcg112aNet + ltcg112Net;

  const cg = form.ScheduleCGFor23;
  cg.ShortTermCapGainFor23.EquityMFonSTT = stcg.length === 0 ? [] : [{
    MFSectionCode: '1A',
    EquityMFonSTTDtls: {
      FullConsideration: toRupees(sum(stcg, (row) => row.sale)),
      DeductSec48: {
        AquisitCost: toRupees(sum(stcg, (row) => row.cost)),
        ImproveCost: 0,
        ExpOnTrans: toRupees(sum(stcg, (row) => row.expenses)),
        TotalDedn: toRupees(sum(stcg, (row) => row.cost + row.expenses)),
      },
      BalanceCG: toRupees(stcgNet),
      LossSec94of7Or94of8: 0,
      CapgainonAssets: toRupees(stcgNet),
    },
  }];
  cg.ShortTermCapGainFor23.TotalSTCG = toRupees(stcgNet);

  if (ltcg112a.length > 0) {
    cg.LongTermCapGain23.SaleOfEquityShareUs112A = {
      BalanceCG: toRupees(ltcg112aNet),
      DeductionUs54F: 0,
      CapgainonAssets: toRupees(ltcg112aNet),
    };
  }
  cg.LongTermCapGain23.Proviso112Applicable = [];
  if (ltcg112.length > 0) {
    cg.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA = {
      FullValueConsdRecvUnqshr: 0,
      FairMrktValueUnqshr: 0,
      FullValueConsdSec50CA: 0,
      FullValueConsdOthUnqshr: 0,
      FullConsideration: toRupees(sum(ltcg112, (row) => row.sale)),
      DeductSec48: {
        AquisitCost: toRupees(sum(ltcg112, (row) => row.cost)),
        ImproveCost: 0,
        ExpOnTrans: toRupees(sum(ltcg112, (row) => row.expenses)),
        TotalDedn: toRupees(sum(ltcg112, (row) => row.cost + row.expenses)),
      },
      BalanceCG: toRupees(ltcg112Net),
      DeductionUs54F: 0,
      CapgainonAssets: toRupees(ltcg112Net),
    };
  }
  cg.LongTermCapGain23.TotalLTCG = toRupees(ltcg112aNet + ltcg112Net);
  cg.SumOfCGIncm = toRupees(Math.max(0, totalNet));
  cg.TotScheduleCGFor23 = toRupees(Math.max(0, totalNet));
  cg.IncmFromVDATrnsf = 0;

  const groups = group112A(rows);
  const details = groups.map((group) => {
    const totalDeductions = group.cost + group.expenses;
    return {
      ShareOnOrBefore: 'AE',
      ISINCode: group.isin,
      ShareUnitName: group.symbol,
      NumSharesUnits: group.qty,
      // Price per unit, not a paise amount: keep four decimals for the schema.
      SalePricePerShareUnit: Math.round((group.sale * 100) / group.qty) / 10_000,
      TotSaleValue: toRupees(group.sale),
      CostAcqWithoutIndx: toRupees(group.cost),
      AcquisitionCost: toRupees(group.cost),
      ...(formName === 'ITR-2'
        ? { LTCGBeforelowerB1B2: toRupees(group.gainBeforeLower) }
        : { LTCGBeforelower6and11: toRupees(group.gainBeforeLower) }),
      FairMktValuePerShareunit: 0,
      TotFairMktValueCapAst: 0,
      ExpExclCnctTransfer: toRupees(group.expenses),
      TotalDeductions: toRupees(totalDeductions),
      Balance: toRupees(group.balance),
    };
  });
  const schedule112A = form.Schedule112A;
  schedule112A.Schedule112ADtls = details;
  schedule112A.SaleValue112A = toRupees(sum(ltcg112a, (row) => row.sale));
  schedule112A.CostAcqWithoutIndx112A = toRupees(sum(ltcg112a, (row) => row.cost));
  schedule112A.AcquisitionCost112A = toRupees(sum(ltcg112a, (row) => row.cost));
  schedule112A.LTCGBeforelowerB1B2112A = toRupees(groups.reduce((total, group) => total + group.gainBeforeLower, 0));
  schedule112A.FairMktValueCapAst112A = 0;
  schedule112A.ExpExclCnctTransfer112A = toRupees(sum(ltcg112a, (row) => row.expenses));
  schedule112A.Deductions112A = 0;
  schedule112A.Balance112A = toRupees(ltcg112aNet);
  if (formName === 'ITR-2') schedule112A.TotalBalance112A = toRupees(ltcg112aNet);

  for (const row of rows) {
    const q = quarter(requireString(row.sellDate, `${row.symbol ?? row.kind} sell`));
    const bucket = row.kind === '111a' ? 'ShortTermUnder20Per' : 'LongTermUnder12_5Per';
    const range = cg.AccruOrRecOfCG[bucket].DateRange;
    range[q.key] = (range[q.key] ?? 0) + toRupees(net(row));
  }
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
  map(form, income, into) {
    const leftovers: string[] = [];
    const sectionTotals: SectionTotals = { head: 'capGains', grossThisSection: 0 };
    const broker = (income.fragments as { broker?: BrokerRow[] }).broker ?? [];

    if (broker.length === 0) {
      if (income.specialPlus.stcg111a !== 0 || income.specialPlus.ltcg112a !== 0 || income.specialPlus.ltcg112 !== 0) {
        leftovers.push('Capital-gains tax is present but no broker rows were supplied - the CG schedules were not written.');
      }
      return { sectionTotals, leftovers };
    }

    const rows: CGRow[] = [];
    for (const row of broker) {
      const classified = classifyCG(row);
      if ('business' in classified) continue;
      rows.push(classified);
    }
    if (broker.some((row) => row.stt === undefined && toPaise(row.taxes) > 0)) {
      leftovers.push(
        'Broker taxes were excluded from deductible transfer expenses because the file does not split STT; only brokerage is used. Confirm any deductible exchange/SEBI charges before filing.',
      );
    }

    for (const kind of ['111a', '112a', '112'] as const) {
      const actual = paise(rows, kind);
      const expected = kind === '111a'
        ? income.specialPlus.stcg111a
        : kind === '112a'
          ? income.specialPlus.ltcg112a
          : income.specialPlus.ltcg112;
      if (actual !== expected) {
        throw new Error(
          `capGains: ${kind} broker rows total ${actual} paise but specialPlus has ${expected} - ` +
            'build both from one row set; the schedule must not disagree with the engine.',
        );
      }
    }

    if ((income.specialPlus.vda ?? 0) > 0 || (income.specialPlus.winnings ?? 0) > 0) {
      leftovers.push('VDA/winnings are not mapped by capGains (Schedule VDA is v1-cut); complete that schedule manually.');
    }

    if (rows.length === 0) return { sectionTotals, leftovers };
    if ((form === 'ITR-1' || form === 'ITR-4') && rows.some((row) => row.expenses > 0)) {
      leftovers.push(
        'ITR-1/4 LTCG112A has no transfer-expense column; transfer expenses are folded into TotCstAcqisn so LongCap112A matches the engine net.',
      );
    }
    const total = rows.reduce((value, row) => value + net(row), 0);
    sectionTotals.grossThisSection = total;
    if (rows.some((row) => net(row) < 0)) {
      leftovers.push('Current-year capital loss is present; the loss set-off/carry-forward schedules are not written by capGains.');
    }

    const target = into as AnyRec;
    if (form === 'ITR-1' || form === 'ITR-4') {
      writeAggregate(target, rows);
    } else {
      writeSchedules(target, rows, form);
    }
    return { sectionTotals, leftovers };
  },
};
