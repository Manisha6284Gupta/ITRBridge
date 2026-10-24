// Task 15: deductions plugin. Writes the aggregate Chapter VI-A block for
// the engine-supported keys, both regime sides. Itemized 80* schedules and
// unsupported sections are D32/D33: loud leftovers, never fabricated rows.
import { normalizeDeductions } from '../../core/deductions';
import { toRupees } from '../../modules/money/money';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const writeFields = (target: AnyRec, fields: ReturnType<typeof normalizeDeductions>['claims']): void => {
  target.Section80C = toRupees(fields.Section80C);
  target.Section80CCD1B = toRupees(fields.Section80CCD1B);
  target.Section80CCDEmployer = toRupees(fields.Section80CCDEmployer);
  target.Section80D = toRupees(fields.Section80D);
  target.Section80E = toRupees(fields.Section80E);
  target.Section80G = toRupees(fields.Section80G);
  target.Section80TTA = toRupees(fields.Section80TTA);
  target.Section80TTB = toRupees(fields.Section80TTB);
  target.TotalChapVIADeductions = toRupees(fields.TotalChapVIADeductions);
};

export const deductions: SectionPlugin = {
  id: 'deductions',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['ITR1_IncomeDeductions.UsrDeductUndChapVIA', 'ITR1_IncomeDeductions.DeductUndChapVIA'],
    'ITR-4': ['IncomeDeductions.UsrDeductUndChapVIA', 'IncomeDeductions.DeductUndChapVIA'],
    'ITR-2': ['ScheduleVIA'],
    'ITR-3': ['ScheduleVIA'],
  },
  map(form, income, into, ctx: PluginContext) {
    const leftovers: string[] = [];
    const computed = normalizeDeductions(income, ctx.regime, ctx.age);
    leftovers.push(...computed.warnings);

    const hasOldClaims = computed.claims.Section80C > 0
      || computed.claims.Section80CCD1B > 0
      || computed.claims.Section80D > 0
      || computed.claims.Section80E > 0
      || computed.claims.Section80G > 0;
    if (hasOldClaims) {
      leftovers.push(
        'Deduction detail schedules are not populated in v1 - aggregate claims only; confirm itemized 80C/80D/80E/80G details.',
      );
    }

    const formObject = into as AnyRec;
    if (itr2Family(form)) {
      const via = formObject.ScheduleVIA;
      writeFields(via.UsrDeductUndChapVIA, computed.claims);
      writeFields(via.DeductUndChapVIA, computed.allowed);
    } else {
      const block = form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.IncomeDeductions;
      writeFields(block.UsrDeductUndChapVIA, computed.claims);
      writeFields(block.DeductUndChapVIA, computed.allowed);
    }

    return {
      sectionTotals: { head: 'deductions', grossThisSection: computed.allowed.TotalChapVIADeductions },
      leftovers,
    };
  },
  rules,
};
