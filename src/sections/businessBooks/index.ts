// Task 19: books-business plugin (ITR-3 only). Actual F&O/intraday business
// income is unsupported in v1 (D17: no contract field, no oracle math), so
// this plugin maps turnover only and leaves every income cell loud-manual.
import { toPaise, toRupees } from '../../modules/money/money';
import type { BrokerRow } from '../../modules/types';
import type { SectionPlugin } from '../_contract';

type AnyRec = Record<string, any>;

const businessRows = (rows: BrokerRow[]): BrokerRow[] =>
  rows.filter((row) => row.segment === 'FNO' || row.segment === 'EQ_INTRADAY');

export const businessBooks: SectionPlugin = {
  id: 'businessBooks',
  forms: ['ITR-3'],
  schemaRef: {
    'ITR-3': ['ITR3ScheduleBP', 'PARTA_PL', 'PARTA_OI'],
  },
  map(_form, income, into, ctx) {
    const leftovers: string[] = [];
    const sectionTotals = { head: 'businessBooks', grossThisSection: 0 };
    const broker = (income.fragments as { broker?: BrokerRow[] }).broker ?? [];
    const turnover = ctx.businessTurnover;
    if (turnover === undefined) {
      if (businessRows(broker).length > 0) {
        leftovers.push('Business turnover was not supplied by the orchestrator - Part A-P&L was not written.');
      }
      return { sectionTotals, leftovers };
    }
    const { fno, intraday } = turnover;
    if (fno === 0 && intraday === 0) return { sectionTotals, leftovers };

    const pl = (into as AnyRec).PARTA_PL;
    if (intraday > 0) pl.TurnverFrmSpecActivity = toRupees(intraday);
    if (fno > 0) {
      pl.NoBooksOfAccPL.GrossReceipt = toRupees(fno);
      leftovers.push(
        'F&O turnover is booked as Part A-P&L gross receipts using the broker buy+sell convention - confirm it against the utility before filing.',
      );
    }

    const businessPnl = businessRows(broker).reduce((total, row) => total + toPaise(row.pnl), 0);
    if (businessPnl !== 0) {
      leftovers.push(
        'F&O/intraday business income is not supported in v1 (D17) - Schedule BP income was not written; manual review needed.',
      );
    }

    return { sectionTotals, leftovers };
  },
};
