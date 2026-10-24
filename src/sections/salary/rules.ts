// Task 14A: salary rules — the employer TDS rows must agree with their printed
// total and (ITR-2/3) with an employer row in the salary schedule.
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

const sumTds = (rows: AnyRec[]): number =>
  rows.reduce((sum, row) => sum + (typeof row.TotalTDSSal === 'number' ? row.TotalTDSSal : 0), 0);

const tdsRowsConsistent: Rule = {
  id: 'salary.tds-rows-consistent',
  check(json) {
    const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
    if (!envelope) return 'Salary: the ITR envelope is missing.';
    const form = Object.values(envelope)[0] as AnyRec | undefined;
    if (!form) return 'Salary: the form object is missing.';

    if (form.ScheduleS) {
      const rows = (form.ScheduleTDS1?.TDSonSalary ?? []) as AnyRec[];
      const total = form.ScheduleTDS1?.TotalTDSonSalaries ?? 0;
      const sum = sumTds(rows);
      if (sum !== total) {
        return `Salary: TDS rows (${sum} paise) do not match TotalTDSonSalaries (${total} paise).`;
      }
      const tans = new Set(
        ((form.ScheduleS.Salaries ?? []) as AnyRec[])
          .map((row) => row.TANofEmployer)
          .filter((tan): tan is string => typeof tan === 'string'),
      );
      const orphan = rows.find((row) => {
        const tan = row.EmployerOrDeductorOrCollectDetl?.TAN;
        return typeof tan === 'string' && !tans.has(tan);
      });
      if (orphan) return 'Salary: a TDS row names an employer that is not in the salary schedule.';
      return null;
    }

    const rows = (form.TDSonSalaries?.TDSonSalary ?? []) as AnyRec[];
    const total = form.TDSonSalaries?.TotalTDSonSalaries ?? 0;
    const sum = sumTds(rows);
    if (sum !== total) {
      return `Salary: TDS rows (${sum} paise) do not match TotalTDSonSalaries (${total} paise).`;
    }
    return null;
  },
};

export const rules: Rule[] = [
  tdsRowsConsistent,
  {
    id: 'salary.rows-present',
    check(json) {
      const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
      const form = envelope ? (Object.values(envelope)[0] as AnyRec | undefined) : undefined;
      if (!form?.ScheduleS) return null;
      const gross = form.ScheduleS.TotalGrossSalary ?? 0;
      const rows = Array.isArray(form.ScheduleS.Salaries) ? form.ScheduleS.Salaries.length : 0;
      if (gross > 0 && rows === 0) {
        return 'Salary: the salary total is non-zero but no employer row is present - confirm the employer address/nature.';
      }
      return null;
    },
  },
];
