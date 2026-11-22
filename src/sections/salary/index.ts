// Task 14A: salary plugin. Consumes the confirmed Form 16 set (one row per
// employer, combined totals), writes the salary block for the regime side and
// the employer-wise TDS rows. Anything a certificate did not give us is a
// leftover: never a guessed TAN, address, composition or exemption code.
import type { Form16Summary, HraFrag } from '../../modules/types';
import { STD_DED_NEW, STD_DED_OLD } from '../../modules/engine/constants';
import { toRupees } from '../../modules/money/money';
import { aggregateForm16 } from '../../core/form16Set';
import { IncomeError } from '../../core/income';
import { normalizeHra } from '../../core/hra';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';
const RETIREMENT_CODES = new Set(['10(10)', '10(10A)', '10(10AA)']);

const detailsFor = (items: Form16Summary['section10Items'], ctx: PluginContext): Array<{ code: string; amount: number }> =>
  (items ?? []).filter((item) => ctx.regime === 'old' || RETIREMENT_CODES.has(item.code));

const writeDetails = (target: AnyRec, items: Array<{ code: string; amount: number }>): void => {
  const list = target.AllwncExemptUs10.AllwncExemptUs10Dtls as AnyRec[];
  list.length = 0;
  for (const item of items) {
    list.push({ SalNatureDesc: item.code, SalOthAmount: toRupees(item.amount) });
  }
};

export const salary: SectionPlugin = {
  id: 'salary',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': [
      'ITR1_IncomeDeductions.GrossSalary',
      'ITR1_IncomeDeductions.Salary',
      'ITR1_IncomeDeductions.PerquisitesValue',
      'ITR1_IncomeDeductions.ProfitsInSalary',
      'ITR1_IncomeDeductions.AllwncExemptUs10',
      'ITR1_IncomeDeductions.NetSalary',
      'ITR1_IncomeDeductions.DeductionUs16',
      'ITR1_IncomeDeductions.DeductionUs16ia',
      'ITR1_IncomeDeductions.EntertainmentAlw16ii',
      'ITR1_IncomeDeductions.ProfessionalTaxUs16iii',
      'ITR1_IncomeDeductions.IncomeFromSal',
      'TDSonSalaries',
      'ScheduleEA10_13A',
    ],
    'ITR-4': [
      'IncomeDeductions.GrossSalary',
      'IncomeDeductions.Salary',
      'IncomeDeductions.PerquisitesValue',
      'IncomeDeductions.ProfitsInSalary',
      'IncomeDeductions.AllwncExemptUs10',
      'IncomeDeductions.NetSalary',
      'IncomeDeductions.DeductionUs16',
      'IncomeDeductions.DeductionUs16ia',
      'IncomeDeductions.EntertainmntalwncUs16ii',
      'IncomeDeductions.ProfessionalTaxUs16iii',
      'IncomeDeductions.IncomeFromSal',
      'TDSonSalaries',
      'ScheduleEA10_13A',
    ],
    'ITR-2': ['ScheduleS', 'ScheduleTDS1'],
    'ITR-3': ['ScheduleS', 'ScheduleTDS1'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const form16 = (income.fragments as { form16?: Form16Summary[] }).form16;
    const sectionTotals = { head: 'salary', grossThisSection: 0 };
    if (!form16 || form16.length === 0) {
      if (income.salary !== 0 || (income.salaryExemptAllowances ?? 0) !== 0 || (income.professionalTax ?? 0) !== 0) {
        leftovers.push('Salary income is present but no Form 16 summary was supplied - confirm the certificate(s).');
      }
      return { sectionTotals, leftovers };
    }

    const set = aggregateForm16(form16);
    leftovers.push(...set.warnings);

    const exempt = ctx.regime === 'old'
      ? set.exemptRetirement + set.exemptAllowances
      : set.exemptRetirement;
    const netSalary = set.grossSalary - exempt;
    if (netSalary < 0) {
      throw new IncomeError(
        'FORM16_UNUSABLE',
        `Salary: section-10 exemptions (${exempt}) exceed gross salary (${set.grossSalary}).`,
      );
    }
    const stdDeduction = Math.min(netSalary, ctx.regime === 'old' ? STD_DED_OLD : STD_DED_NEW);
    const professionalTax = ctx.regime === 'old' ? set.professionalTax : 0;
    const entertainmentAllowance = ctx.regime === 'old' ? set.entertainmentAllowance16ii : 0;
    const deduction16 = stdDeduction + professionalTax + entertainmentAllowance;
    const incomeFromSal = netSalary - deduction16;
    if (incomeFromSal < 0) {
      throw new IncomeError(
        'FORM16_UNUSABLE',
        `Salary: section-16 deductions (${deduction16}) exceed net salary (${netSalary}).`,
      );
    }

    const details = detailsFor(set.section10Items, ctx);
    const detailsTotal = details.reduce((sum, item) => sum + item.amount, 0);
    if (detailsTotal !== exempt) {
      leftovers.push(
        `section 10 detail rows cover ${detailsTotal} of ${exempt} paise (an exemption line has no known code) - confirm the certificate.`,
      );
    }

    const hraFrag = (income.fragments as { hra?: HraFrag }).hra;
    if (ctx.regime === 'old') {
      const hraFromForm16 = set.section10Items.find((item) => item.code === '10(13A)')?.amount ?? 0;
      if (hraFrag) {
        const hra = normalizeHra(hraFrag);
        leftovers.push(...hra.warnings);
        const target = itr2Family(form)
          ? (into as AnyRec).ScheduleS.Section10_13A
          : (into as AnyRec).ScheduleEA10_13A;
        target.Placeofwork = hraFrag.placeOfwork;
        target.ActlHRARecv = toRupees(hraFrag.actualHra);
        target.ActlRentPaid = toRupees(hraFrag.rentPaid);
        target.DtlsSalUsSec171 = toRupees(hra.salaryBase);
        if (!itr2Family(form)) {
          target.BasicSalary = toRupees(hraFrag.basic);
          target.DearnessAllwnc = toRupees(hraFrag.da);
        }
        target.ActlRentPaid10Per = toRupees(hra.tenPercent);
        target.Sal40Or50Per = toRupees(hra.percentLimit);
        // D25: Form 16's printed 10(13A) is authoritative; the computed worksheet is a cross-check.
        target.EligbleExmpAllwncUs13A = toRupees(hraFromForm16);
        if (hra.exempt !== hraFromForm16) {
          leftovers.push(
            `HRA worksheet (${hra.exempt} paise) differs from Form 16 10(13A) (${hraFromForm16} paise) - confirm; the Form 16 figure stays authoritative.`,
          );
        }
      } else if (hraFromForm16 > 0) {
        leftovers.push('HRA exemption is claimed but the HRA worksheet details are missing - confirm Form 12BB/rent details.');
      }
    }

    const tdsRows: AnyRec[] = [];
    set.employers.forEach((entry, index) => {
      if (entry.tds === undefined) {
        leftovers.push(`employers[${index}] (${entry.employerName}): TDS unavailable - TDS row not written`);
        return;
      }
      if (entry.tds === 0) return;
      if (!entry.employerTan) {
        leftovers.push(`employers[${index}] (${entry.employerName}): employer TAN missing - TDS row not written`);
        return;
      }
      tdsRows.push({
        EmployerOrDeductorOrCollectDetl: {
          TAN: entry.employerTan,
          EmployerOrDeductorOrCollecterName: entry.employerName,
        },
        IncChrgSal: toRupees(entry.grossSalary),
        TotalTDSSal: toRupees(entry.tds),
      });
    });
    const tdsTotal = tdsRows.reduce((sum, row) => sum + (row.TotalTDSSal as number), 0);

    if (itr2Family(form)) {
      const schedule = into as AnyRec;
      const employers: AnyRec[] = [];
      set.employers.forEach((entry, index) => {
        if (
          entry.salary17_1 === undefined
          || entry.perquisites17_2 === undefined
          || entry.profits17_3 === undefined
        ) {
          leftovers.push(`employers[${index}] (${entry.employerName}): salary composition incomplete - ScheduleS row not written`);
          return;
        }
        if (!entry.employerAddress || !entry.natureOfEmployment) {
          leftovers.push(`employers[${index}] (${entry.employerName}): employer address/nature missing - ScheduleS row not written`);
          return;
        }
        const address: AnyRec = {
          AddrDetail: entry.employerAddress.addrDetail,
          CityOrTownOrDistrict: entry.employerAddress.cityOrTownOrDistrict,
          StateCode: entry.employerAddress.stateCode,
        };
        if (entry.employerAddress.pinCode !== undefined) address.PinCode = entry.employerAddress.pinCode;
        const row: AnyRec = {
          NameOfEmployer: entry.employerName,
          NatureOfEmployment: entry.natureOfEmployment,
          AddressDetail: address,
          Salarys: {
            GrossSalary: toRupees(entry.grossSalary),
            Salary: toRupees(entry.salary17_1),
            ValueOfPerquisites: toRupees(entry.perquisites17_2),
            ProfitsinLieuOfSalary: toRupees(entry.profits17_3),
            IncomeNotified89A: 0,
            IncomeNotifiedOther89A: 0,
          },
        };
        if (entry.employerTan) row.TANofEmployer = entry.employerTan;
        employers.push(row);
      });

      schedule.ScheduleS.Salaries = employers;
      schedule.ScheduleS.TotalGrossSalary = toRupees(set.grossSalary);
      schedule.ScheduleS.AllwncExtentExemptUs10 = toRupees(exempt);
      schedule.ScheduleS.NetSalary = toRupees(netSalary);
      schedule.ScheduleS.DeductionUS16 = toRupees(deduction16);
      schedule.ScheduleS.DeductionUnderSection16ia = toRupees(stdDeduction);
      schedule.ScheduleS.EntertainmntalwncUs16ii = toRupees(entertainmentAllowance);
      schedule.ScheduleS.ProfessionalTaxUs16iii = toRupees(professionalTax);
      schedule.ScheduleS.TotIncUnderHeadSalaries = toRupees(incomeFromSal);
      writeDetails(schedule.ScheduleS, details);
      schedule.ScheduleTDS1.TDSonSalary = tdsRows;
      schedule.ScheduleTDS1.TotalTDSonSalaries = tdsTotal;
    } else {
      const schedule = into as AnyRec;
      const block = form === 'ITR-1' ? schedule.ITR1_IncomeDeductions : schedule.IncomeDeductions;
      block.GrossSalary = toRupees(set.grossSalary);
      if (set.salary17_1 !== undefined) block.Salary = toRupees(set.salary17_1);
      if (set.perquisites17_2 !== undefined) block.PerquisitesValue = toRupees(set.perquisites17_2);
      if (set.profits17_3 !== undefined) block.ProfitsInSalary = toRupees(set.profits17_3);
      block.AllwncExemptUs10.TotalAllwncExemptUs10 = toRupees(exempt);
      block.NetSalary = toRupees(netSalary);
      block.DeductionUs16ia = toRupees(stdDeduction);
      if (form === 'ITR-4') block.EntertainmntalwncUs16ii = toRupees(entertainmentAllowance);
      else block.EntertainmentAlw16ii = toRupees(entertainmentAllowance);
      block.ProfessionalTaxUs16iii = toRupees(professionalTax);
      block.DeductionUs16 = toRupees(deduction16);
      block.IncomeFromSal = toRupees(incomeFromSal);
      writeDetails(block, details);
      schedule.TDSonSalaries.TDSonSalary = tdsRows;
      schedule.TDSonSalaries.TotalTDSonSalaries = tdsTotal;
    }

    sectionTotals.grossThisSection = incomeFromSal;
    return { sectionTotals, leftovers };
  },
  rules,
};
