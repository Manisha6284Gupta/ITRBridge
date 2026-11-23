import { formatRupees } from '../components/MoneyFig/format';
import {
  bankRowsFromFlat,
  challanRowsFromFlat,
  otherRowsFromFlat,
  salaryRowsFromFlat,
  type ManualAnswers,
} from './answers';
import type { SectionId } from './sections';
import type { SessionState } from './store';

const total = (values: Array<number | undefined>): number =>
  values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

/** One plain line for a finished section, or nothing when the section has no answers yet. */
export function sectionSummary(session: SessionState, id: SectionId): string | undefined {
  const answers = session.answers as ManualAnswers;
  switch (id) {
    case 'details': {
      if (answers.firstName === undefined && answers.lastName === undefined) return undefined;
      const name = [answers.firstName, answers.lastName].filter(Boolean).join(' ');
      const pan = answers.pan === undefined ? '' : ` · ${answers.pan}`;
      const banks = bankRowsFromFlat(answers).length;
      const accounts = banks === 0 ? '' : ` · ${banks} ${banks === 1 ? 'account' : 'accounts'}`;
      return `${name}${pan}${accounts}`;
    }
    case 'salary': {
      const rows = salaryRowsFromFlat(answers);
      if (rows.length === 0) return undefined;
      const gross = total(rows.map((row) => row.grossSalary));
      if (rows.length > 1) return `${rows.length} employers · ${formatRupees(gross)}`;
      return `${rows[0].employerName ?? 'Employer'} · ${formatRupees(gross)}`;
    }
    case 'house': {
      const rows = answers.house ?? [];
      if (rows.length === 0) return undefined;
      return `${rows.length} ${rows.length === 1 ? 'property' : 'properties'}`;
    }
    case 'other': {
      const rows = otherRowsFromFlat(answers);
      const amount = total(rows.map((row) => row.amount));
      return amount === 0 ? undefined : formatRupees(amount);
    }
    case 'shares': {
      const rows = answers.shareSales ?? [];
      if (rows.length === 0) return undefined;
      return `${rows.length} ${rows.length === 1 ? 'sale' : 'sales'} · ${formatRupees(
        total(rows.map((row) => row.sellValue)),
      )}`;
    }
    case 'savings': {
      const amount = total([
        answers.savings80C,
        answers.savings80Ccd1b,
        answers.savingsInterest,
        answers.nps,
        answers.savings80D,
        answers.savings80DParents,
        answers.savings80DdbAmount,
        answers.savings80DD,
        answers.savings80U,
        answers.savings80E,
      ]);
      return amount === 0 ? undefined : formatRupees(amount);
    }
    case 'paid': {
      const amount = total([
        ...challanRowsFromFlat(answers, 'advance').map((row) => row.amount),
        ...challanRowsFromFlat(answers, 'selfAssessment').map((row) => row.amount),
        ...(answers.tdsRows ?? []).map((row) => row.tdsAmount),
        ...(answers.tcsRows ?? []).map((row) => row.tcsAmount),
      ]);
      return amount === 0 ? undefined : formatRupees(amount);
    }
    case 'business': {
      if (answers.businessName === undefined) return undefined;
      return `${answers.businessName} · ${formatRupees(answers.businessTurnover ?? 0)}`;
    }
    case 'losses': {
      const rows = answers.losses ?? [];
      return rows.length === 0
        ? undefined
        : `${rows.length} ${rows.length === 1 ? 'loss' : 'losses'}`;
    }
    default:
      return undefined;
  }
}
