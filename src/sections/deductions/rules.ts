// Task 15: Chapter VI-A rules — statutory caps, total reconciliation, and
// allowed <= claimed. Uses the aggregate block only (detail schedules D32).
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

const SECTION_FIELDS = [
  'Section80C',
  'Section80CCC',
  'Section80CCDEmployeeOrSE',
  'Section80CCD1B',
  'Section80CCDEmployer',
  'Section80D',
  'Section80DD',
  'Section80DDB',
  'Section80E',
  'Section80EE',
  'Section80EEA',
  'Section80EEB',
  'Section80G',
  'Section80GG',
  'Section80GGA',
  'Section80GGC',
  'Section80U',
  'Section80TTA',
  'Section80TTB',
  'AnyOthSec80CCH',
] as const;

const CAPS: Partial<Record<(typeof SECTION_FIELDS)[number], number>> = {
  Section80C: 150_000,
  Section80CCC: 150_000,
  Section80CCDEmployeeOrSE: 150_000,
  Section80CCD1B: 50_000,
  Section80D: 100_000,
  Section80DD: 125_000,
  Section80DDB: 100_000,
  Section80EE: 50_000,
  Section80EEA: 150_000,
  Section80EEB: 150_000,
  Section80GG: 60_000,
  Section80U: 125_000,
  Section80TTA: 10_000,
  Section80TTB: 50_000,
  AnyOthSec80CCH: 288_000,
};

const rowFor = (json: object): AnyRec | null => {
  const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
  const form = envelope ? (Object.values(envelope)[0] as AnyRec | undefined) : undefined;
  if (!form) return null;
  if (form.ScheduleVIA) return form.ScheduleVIA;
  return form.ITR1_IncomeDeductions ?? form.IncomeDeductions ?? null;
};

const capsAndTotal: Rule = {
  id: 'deductions.caps-and-total',
  check(json) {
    const block = rowFor(json);
    if (!block) return 'Deductions: the income block is missing.';
    const allowed = block.DeductUndChapVIA as AnyRec | undefined;
    if (!allowed) return 'Deductions: DeductUndChapVIA is missing.';
    for (const [field, cap] of Object.entries(CAPS)) {
      const value = allowed[field];
      if (typeof value === 'number' && value > cap) {
        return `Deductions: ${field} (${value}) exceeds its cap (${cap}).`;
      }
    }
    const total = SECTION_FIELDS.reduce((sum, field) => sum + (typeof allowed[field] === 'number' ? allowed[field] : 0), 0);
    if (allowed.TotalChapVIADeductions !== total) {
      return `Deductions: TotalChapVIADeductions (${allowed.TotalChapVIADeductions}) does not equal the section sum (${total}).`;
    }
    return null;
  },
};

const allowedNotAboveClaim: Rule = {
  id: 'deductions.allowed-not-above-claim',
  check(json) {
    const block = rowFor(json);
    if (!block) return 'Deductions: the income block is missing.';
    const claimed = block.UsrDeductUndChapVIA as AnyRec | undefined;
    const allowed = block.DeductUndChapVIA as AnyRec | undefined;
    if (!claimed || !allowed) return 'Deductions: UsrDeductUndChapVIA/DeductUndChapVIA is missing.';
    for (const field of SECTION_FIELDS) {
      if ((allowed[field] ?? 0) > (claimed[field] ?? 0)) {
        return `Deductions: ${field} allowed (${allowed[field]}) exceeds the claim (${claimed[field]}).`;
      }
    }
    return null;
  },
};

export const rules: Rule[] = [capsAndTotal, allowedNotAboveClaim];
