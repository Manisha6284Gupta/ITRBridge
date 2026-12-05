// Salary: the totals every form writes, and one block per employer where the form carries them.
import type { FormKey } from '../../scenes/_contract';
import type { Chapter } from './context';
import { amount, at, list, record, requiredAmount, row, text } from './read';
import type { ReviewRow } from '../vm';

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const deductions = (root: unknown, form: FormKey): unknown => {
  const path = itr2Family(form)
    ? 'ScheduleVIA.DeductUndChapVIA'
    : form === 'ITR-1'
      ? 'ITR1_IncomeDeductions.DeductUndChapVIA'
      : 'IncomeDeductions.DeductUndChapVIA';
  return at(root, path);
};

function read(root: unknown, form: FormKey): ReviewRow[] {
  const rows: ReviewRow[] = [];

  if (itr2Family(form)) {
    // ScheduleS is optional at the ITR-2/ITR-3 root, so a salary-less return whose all-zero
    // ScheduleS was pruned has no block: the same case as the gross===0 no-salary read below.
    const present = at(root, 'ScheduleS');
    if (present === undefined || present === null) return [];
    const schedule = record(present, 'ScheduleS');
    list(schedule, 'Salaries').forEach((employer, index) => {
      const name = text(employer, 'NameOfEmployer');
      if (name !== undefined) {
        rows.push(row(`salary.employer.${index}.name`, 'ledger.employer', undefined, { text: name }));
      }
      const gross = amount(employer, 'Salarys.GrossSalary');
      if (gross !== undefined) {
        rows.push(row(`salary.employer.${index}.gross`, 'ledger.grossSalary', gross));
      }
    });

    const gross = requiredAmount(schedule, 'TotalGrossSalary');
    if (gross === 0 && rows.length === 0) return [];
    rows.push(row('salary.gross', 'ledger.grossSalary', gross));

    const exempt = amount(schedule, 'AllwncExtentExemptUs10') ?? 0;
    if (exempt > 0) rows.push(row('salary.exempt', 'ledger.exemptions', exempt));
    const standard = amount(schedule, 'DeductionUnderSection16ia') ?? 0;
    if (standard > 0) rows.push(row('salary.standard', 'ledger.standardDeduction', standard));
    const professional = amount(schedule, 'ProfessionalTaxUs16iii') ?? 0;
    if (professional > 0) {
      rows.push(row('salary.professional', 'ledger.professionalTax', professional));
    }
  } else {
    const blockPath = form === 'ITR-1' ? 'ITR1_IncomeDeductions' : 'IncomeDeductions';
    const block = record(at(root, blockPath), blockPath);
    const gross = requiredAmount(block, 'GrossSalary');
    if (gross === 0) return [];

    list(root, 'TDSonSalaries.TDSonSalary').forEach((employer, index) => {
      const name = text(
        employer,
        'EmployerOrDeductorOrCollectDetl.EmployerOrDeductorOrCollecterName',
      );
      if (name !== undefined) {
        rows.push(row(`salary.employer.${index}.name`, 'ledger.employer', undefined, { text: name }));
      }
    });

    rows.push(row('salary.gross', 'ledger.grossSalary', gross));
    const exempt = amount(block, 'AllwncExemptUs10.TotalAllwncExemptUs10') ?? 0;
    if (exempt > 0) rows.push(row('salary.exempt', 'ledger.exemptions', exempt));
    const standard = amount(block, 'DeductionUs16ia') ?? 0;
    if (standard > 0) rows.push(row('salary.standard', 'ledger.standardDeduction', standard));
    const professional = amount(block, 'ProfessionalTaxUs16iii') ?? 0;
    if (professional > 0) {
      rows.push(row('salary.professional', 'ledger.professionalTax', professional));
    }
  }

  const employerNps = amount(deductions(root, form), 'Section80CCDEmployer') ?? 0;
  if (employerNps > 0) rows.push(row('salary.employerNps', 'ledger.employerNps', employerNps));

  const net = itr2Family(form)
    ? requiredAmount(record(at(root, 'ScheduleS'), 'ScheduleS'), 'TotIncUnderHeadSalaries')
    : requiredAmount(
      record(
        at(root, form === 'ITR-1' ? 'ITR1_IncomeDeductions' : 'IncomeDeductions'),
        form === 'ITR-1' ? 'ITR1_IncomeDeductions' : 'IncomeDeductions',
      ),
      'IncomeFromSal',
    );
  rows.push(row('salary.net', 'ledger.incomeFromSalary', net));
  return rows;
}

export const salary: Chapter = { head: 'salary', titleKey: 'chapter.salary', read };
