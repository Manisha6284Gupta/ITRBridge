// Tax already paid: the credits and the total, read once from the written form's own block.
import type { Chapter } from './context';
import { row } from './read';

export const paid: Chapter = {
  head: 'tdsTcs',
  titleKey: 'chapter.paid',
  read(_root, _form, ctx) {
    return [
      row('paid.tds', 'ledger.tds', ctx.totals.tds, { explanation: ctx.refFor('tdsCredit') }),
      row('paid.tcs', 'ledger.tcs', ctx.totals.tcs),
      row('paid.advance', 'ledger.advance', ctx.totals.advance),
      row('paid.selfAssessment', 'ledger.selfAssessment', ctx.totals.selfAssessment),
      row('paid.total', 'ledger.totalPaid', ctx.totals.totalPaid),
    ];
  },
};
