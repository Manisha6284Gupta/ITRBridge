// Business: the head total the written form carries, never a recomputed figure.
import type { FormKey } from '../../scenes/_contract';
import type { Chapter } from './context';
import { at, requiredAmount, row } from './read';
import type { ReviewRow } from '../vm';

function read(root: unknown, form: FormKey): ReviewRow[] {
  // ITR-4 keeps the head total in the income block; ITR-3 in Part B-TI.
  const total = form === 'ITR-4'
    ? requiredAmount(at(root, 'IncomeDeductions'), 'IncomeFromBusinessProf')
    : form === 'ITR-3'
      ? requiredAmount(at(root, 'PartB-TI.ProfBusGain'), 'TotProfBusGain')
      : 0;
  return total === 0 ? [] : [row('business.total', 'ledger.businessIncome', total)];
}

export const business: Chapter = {
  head: 'businessPresumptive',
  titleKey: 'chapter.business',
  read,
};
