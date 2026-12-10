// Task 19: presumptive-business plugin (ITR-3/4). The engine owns the tax on
// `presumptive.profit`; this plugin fills the 44AD/44ADA working columns, the
// ITR-3 Schedule BP presumptive totals, and the Schedule BP current-year
// set-off block. The 44AE block stays cut (the engine refuses 44AE).
import { toRupees } from '../../modules/money/money';
import { PipelineError } from '../../core/pipelineError';
import { CASH_SHARE_MAX_BP, PRESUMPTIVE_CAPS, PRESUMPTIVE_MIN_BP } from '../../modules/engine/constants';
import { EngineError } from '../../modules/engine/errors';
import type { PresumptiveIncome } from '../../modules/types';
import type { SectionPlugin } from '../_contract';

type AnyRec = Record<string, any>;

const capFor = (p: PresumptiveIncome): { paise: number; label: string } => {
  const cashShareOk = p.cashShare * 10_000 <= p.turnover * CASH_SHARE_MAX_BP;
  if (p.section === '44ADA') {
    // s.44ADA proviso: ₹75L only when cash receipts are within 5%; otherwise ₹50L.
    return cashShareOk
      ? { paise: PRESUMPTIVE_CAPS.ada75l, label: '75,00,000' }
      : { paise: PRESUMPTIVE_CAPS.ada50l, label: '50,00,000' };
  }
  return cashShareOk
    ? { paise: PRESUMPTIVE_CAPS.ad3cr, label: '3,00,00,000' }
    : { paise: PRESUMPTIVE_CAPS.ad2cr, label: '2,00,00,000' };
};

/** 6% of non-cash receipts and 8% of cash receipts, in paise (6%/8% basis points). */
const minimumSplit = (p: PresumptiveIncome): { sixPer: number; eightPer: number } => {
  const cash = p.cashShare;
  const nonCash = p.turnover - cash;
  const sixPer = (nonCash * PRESUMPTIVE_MIN_BP.ad44Digital) / 10_000;
  const eightPer = (cash * PRESUMPTIVE_MIN_BP.ad44Cash) / 10_000;
  return { sixPer, eightPer };
};

const assertFormLimits = (p: PresumptiveIncome): void => {
  if (p.section === undefined) return;
  const cap = capFor(p);
  if (p.turnover > cap.paise) {
    throw new EngineError(
      'PRESUMPTIVE_TURNOVER_OVER_FORM_CAP',
      `Presumptive turnover ${toRupees(p.turnover)} rupees exceeds the ${p.section} maximum of ${cap.label} rupees.`,
    );
  }
  if (p.cashShare > p.turnover) {
    throw new EngineError(
      'PRESUMPTIVE_CASH_OVER_TURNOVER',
      `Presumptive cash receipts ${p.cashShare} paise exceed turnover ${p.turnover} paise.`,
    );
  }
  // Income u/s 44AD/44ADA cannot exceed the receipts it is a percentage of
  // (ITR-3 rules 102/103, ITR-4 rules 8/13). Equal is allowed.
  if (p.profit > p.turnover) {
    throw new EngineError(
      'PRESUMPTIVE_PROFIT_OVER_TURNOVER',
      `Presumptive profit ${toRupees(p.profit)} rupees cannot be more than turnover ${toRupees(p.turnover)} rupees.`,
    );
  }
  // Below the statutory floor the filer is not a valid presumptive filer; the
  // gate routes that return to ITR-3, so the plugin must refuse the block.
  const minProfitOk = p.section === '44AD'
    ? p.profit * 10_000 >= p.cashShare * PRESUMPTIVE_MIN_BP.ad44Cash
      + (p.turnover - p.cashShare) * PRESUMPTIVE_MIN_BP.ad44Digital
    : p.profit * 10_000 >= p.turnover * PRESUMPTIVE_MIN_BP.ada44;
  if (!minProfitOk) {
    throw new EngineError(
      'PRESUMPTIVE_BELOW_MIN_PROFIT',
      p.section === '44AD'
        ? `44AD profit ${toRupees(p.profit)} rupees is below the statutory floor (8% of cash + 6% of other receipts).`
        : `44ADA profit ${toRupees(p.profit)} rupees is below 50% of turnover.`,
    );
  }
};

const write44AD = (block: AnyRec, p: PresumptiveIncome, itr3: boolean): boolean => {
  const { eightPer } = minimumSplit(p);
  const nonCash = p.turnover - p.cashShare;
  block[itr3 ? 'GrsTrnOverOrReceipt' : 'GrsTotalTrnOver'] = toRupees(p.turnover);
  block.GrsTrnOverBank = toRupees(nonCash);
  block.GrsTotalTrnOverInCash = toRupees(p.cashShare);
  block.GrsTrnOverAnyOthMode = 0;
  block.TotPersumptiveInc44AD = toRupees(p.profit);

  // Founder policy: the 8% cash component stays at its statutory minimum and
  // the remainder of the declared profit goes to the 6% component, so an
  // above-minimum profit still splits exactly (760000/40000 for P3.1).
  const sixPer = p.profit - eightPer;
  const wholeRupees = Number.isInteger(eightPer) && eightPer % 100 === 0
    && Number.isInteger(sixPer) && sixPer % 100 === 0;
  const meetsDigitalMinimum = sixPer * 10_000 >= nonCash * PRESUMPTIVE_MIN_BP.ad44Digital;
  if (!wholeRupees || !meetsDigitalMinimum) return false;
  block.PersumptiveInc44AD6Per = toRupees(sixPer);
  block.PersumptiveInc44AD8Per = toRupees(eightPer);
  return true;
};

const write44ADA = (block: AnyRec, p: PresumptiveIncome): void => {
  block.GrsReceipt = toRupees(p.turnover);
  block.GrsTrnOverBank44ADA = toRupees(p.turnover - p.cashShare);
  block.GrsTotalTrnOverInCash44ADA = toRupees(p.cashShare);
  block.GrsTrnOverAnyOthMode44ADA = 0;
  block.TotPersumptiveInc44ADA = toRupees(p.profit);
};

// ITR-3 rule 283: when BP 35(i)/(ii) is greater than 0, balance-sheet
// particulars for regular books or the no-accounts case are mandatory. The
// balance-sheet reader does not exist yet, so the four no-accounts figures are
// typed by hand; a blank figure refuses the return instead of writing a zero.
const NO_BOOKS_FIELDS: Array<[
  'noBooksSundryDebtors' | 'noBooksSundryCreditors' | 'noBooksStockInTrade' | 'noBooksCashBalance',
  string,
  string,
]> = [
  ['noBooksSundryDebtors', 'TotSundryDbtAmt', 'sundry debtors'],
  ['noBooksSundryCreditors', 'TotSundryCrdAmt', 'sundry creditors'],
  ['noBooksStockInTrade', 'TotStkInTradAmt', 'stock in trade'],
  ['noBooksCashBalance', 'CashBalAmt', 'cash balance'],
];

const writeNoBooksBalanceSheet = (target: AnyRec, p: PresumptiveIncome): void => {
  const missing = NO_BOOKS_FIELDS.filter(([key]) => p[key] === undefined).map(([, , label]) => label);
  if (missing.length > 0) {
    throw new PipelineError('manual_review_needed', [
      `The no-accounts balance sheet is missing: ${missing.join(', ')}. The balance-sheet reader is not built yet, so enter all four figures in the business section (0 is a real answer). The return was not built.`,
    ]);
  }
  for (const [key, jsonKey] of NO_BOOKS_FIELDS) {
    target.PARTA_BS.NoBooksOfAccBS[jsonKey] = toRupees(p[key] as number);
  }
};

// ITR-3 Schedule BP chain for a presumptive-only business (all other BP inputs
// stay zero, so each total below is the declared profit counted exactly once:
// 35(i)/(ii) deemed profit, the A37 chargeable split via IncomeOtherThanRule,
// and the top-level chargeable total the Part B-TI figure must agree with).
const writeScheduleBP = (target: AnyRec, p: PresumptiveIncome): void => {
  const rupees = toRupees(p.profit);
  const scheduleBP = target.ITR3ScheduleBP;
  const bp = scheduleBP.BusinessIncOthThanSpec;
  bp.ProfBfrTaxPL = rupees;
  bp.ProfitLossInclRefrdSec[p.section === '44AD' ? 'ProfitLossUs44AD' : 'ProfitLossUs44ADA'] = rupees;
  const deemed = bp.DeemedProfitBusUs;
  deemed[p.section === '44AD' ? 'Section44AD' : 'Section44ADA'] = rupees;
  deemed.TotDeemedProfitBusUs = rupees;
  bp.NetPLAftAdjBusOthThanSpec = rupees;
  bp.IncomeOtherThanRule = rupees;
  scheduleBP.IncChrgUnHdProftGain = rupees;
};

export const businessPresumptive: SectionPlugin = {
  id: 'businessPresumptive',
  forms: ['ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-3': ['PARTA_PL', 'PARTA_BS', 'ITR3ScheduleBP', 'PartA_GEN2'],
    'ITR-4': ['ScheduleBP'],
  },
  map(form, income, into, _ctx) {
    const leftovers: string[] = [];
    const p = income.presumptive;
    const sectionTotals = { head: 'businessPresumptive', grossThisSection: 0 };

    if (p.section === undefined) {
      if (p.profit !== 0 || p.turnover !== 0) {
        leftovers.push(
          'Presumptive income is present but no section (44AD/44ADA) was supplied - the Schedule BP block was not written.',
        );
      }
      return { sectionTotals, leftovers };
    }

    assertFormLimits(p);
    const target = into as AnyRec;
    const itr3 = form === 'ITR-3';
    const block = itr3 ? target.PARTA_PL : target.ScheduleBP;
    let splitWritten = true;
    if (p.section === '44AD') {
      splitWritten = write44AD(block.PersumptiveInc44AD, p, itr3);
    } else {
      write44ADA(block.PersumptiveInc44ADA, p);
    }

    const businessName = p.businessName?.trim();
    const businessCode = p.businessNatureCode;
    if (businessName && businessCode) {
      const listKey = p.section === '44AD' ? 'NatOfBus44AD' : 'NatOfBus44ADA';
      const codeKey = p.section === '44AD' ? 'CodeAD' : 'CodeADA';
      block[listKey] = [{ NameOfBusiness: businessName, [codeKey]: businessCode }];
      if (itr3) {
        target.PartA_GEN2.NatOfBus.NatureOfBusiness = [
          { Code: businessCode, TradeName1: businessName },
        ];
      }
    } else {
      leftovers.push(
        'Business name and nature-of-business code are missing - the utility needs both before it will accept the return.',
      );
    }

    if (itr3) {
      writeNoBooksBalanceSheet(target, p);
      const setOff = target.ITR3ScheduleBP.BusSetoffCurrYr;
      setOff.LossSetOffOnBusLoss = 0;
      setOff.TotLossSetOffOnBus = 0;
      setOff.LossRemainSetOffOnBus = 0;
      // No BP totals when the 44AD split could not be written whole: the
      // split leftover below stays the loud signal instead of a tied chain.
      if (splitWritten) writeScheduleBP(target, p);
    }

    if (p.section === '44AD' && !splitWritten) {
      leftovers.push(
        'The declared 44AD profit is not the exact 6% non-cash / 8% cash split - only the total was written; confirm the split before filing.',
      );
    }
    if (p.turnover > p.cashShare) {
      leftovers.push(
        'Non-cash presumptive receipts are booked as bank receipts - confirm any other-mode receipts before filing.',
      );
    }
    if (p.turnover === 0 && p.profit > 0) {
      leftovers.push('Presumptive turnover is zero - confirm the business receipts before filing.');
    }

    sectionTotals.grossThisSection = p.profit;
    return { sectionTotals, leftovers };
  },
};
