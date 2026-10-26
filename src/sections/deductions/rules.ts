// Task 15: Chapter VI-A rules — statutory caps, total reconciliation, and
// allowed <= claimed. Uses the aggregate block only (detail schedules D32).
import type { Rule } from '../_contract';
import { toRupees } from '../../modules/money/money';
import {
  CAP_80C,
  CAP_80CCD_1B,
  CAP_80D,
  CAP_80DD,
  CAP_80DDB,
  CAP_80EE,
  CAP_80EEA,
  CAP_80EEB,
  CAP_80GG,
  CAP_80TTA,
  CAP_80TTB,
  CAP_80U,
  DEDUCTION_80D,
  DEDUCTION_LOAN_LIMITS,
  DEDUCTION_TIERS,
} from '../../modules/engine/constants';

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
  Section80C: toRupees(CAP_80C),
  Section80CCC: toRupees(CAP_80C),
  Section80CCDEmployeeOrSE: toRupees(CAP_80C),
  Section80CCD1B: toRupees(CAP_80CCD_1B),
  Section80D: toRupees(CAP_80D),
  Section80DD: toRupees(CAP_80DD),
  Section80DDB: toRupees(CAP_80DDB),
  Section80EE: toRupees(CAP_80EE),
  Section80EEA: toRupees(CAP_80EEA),
  Section80EEB: toRupees(CAP_80EEB),
  Section80GG: toRupees(CAP_80GG),
  Section80U: toRupees(CAP_80U),
  Section80TTA: toRupees(CAP_80TTA),
  Section80TTB: toRupees(CAP_80TTB),
};

const rowFor = (json: object): AnyRec | null => {
  const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
  const form = envelope ? (Object.values(envelope)[0] as AnyRec | undefined) : undefined;
  if (!form) return null;
  if (form.ScheduleVIA) return form.ScheduleVIA;
  return form.ITR1_IncomeDeductions ?? form.IncomeDeductions ?? null;
};

const formFor = (json: object): AnyRec | null => {
  const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
  return envelope ? (Object.values(envelope)[0] as AnyRec | undefined) ?? null : null;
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

export const rules: Rule[] = [
  capsAndTotal,
  allowedNotAboveClaim,
  {
    id: 'deductions.tier-amounts',
    check(json) {
      const form = formFor(json);
      if (!form) return 'Deductions: the form object is missing.';
      for (const [scheduleName, prefix] of [['Schedule80DD', '80DD'], ['Schedule80U', '80U']] as const) {
        const schedule = form[scheduleName] as AnyRec | undefined;
        if (!schedule) continue;
        const nature = schedule.NatureOfDisability;
        const amount = schedule.DeductionAmount;
        const expected = toRupees(
          nature === '2' ? DEDUCTION_TIERS[prefix === '80DD' ? '80dd' : '80u'].severe : DEDUCTION_TIERS[prefix === '80DD' ? '80dd' : '80u'].normal,
        );
        if (nature !== '1' && nature !== '2') {
          return `Deductions: ${prefix} NatureOfDisability must be 1 or 2.`;
        }
        if (amount !== expected) {
          return `Deductions: ${prefix} DeductionAmount must be ${expected} for disability type ${nature}.`;
        }
      }
      const block = rowFor(json);
      const usr = block?.UsrDeductUndChapVIA as AnyRec | undefined;
      if (usr && (usr.Section80DDB ?? 0) > 0) {
        if (usr.Section80DDBUsrType !== '1' && usr.Section80DDBUsrType !== '2') {
          return 'Deductions: 80DDB Section80DDBUsrType must be 1 or 2.';
        }
        const cap = toRupees(
          usr.Section80DDBUsrType === '2' ? DEDUCTION_TIERS['80ddb'].senior : DEDUCTION_TIERS['80ddb'].normal,
        );
        const allowed = block?.DeductUndChapVIA?.Section80DDB ?? 0;
        if (allowed !== Math.min(usr.Section80DDB, cap)) {
          return `Deductions: 80DDB allowed (${allowed}) must equal min(claim, ₹${cap}).`;
        }
      }
      return null;
    },
  },
  {
    id: 'deductions.80ee-windows',
    check(json) {
      const form = formFor(json);
      if (!form) return 'Deductions: the form object is missing.';
      const ee = form.Schedule80EE?.Schedule80EEDtls as AnyRec[] | undefined;
      const eea = form.Schedule80EEA?.Schedule80EEADtls as AnyRec[] | undefined;
      const eeb = form.Schedule80EEB?.Schedule80EEBDtls as AnyRec[] | undefined;
      if (ee && ee.length > 0 && eea && eea.length > 0) {
        return 'Deductions: 80EE and 80EEA cannot both be claimed.';
      }
      for (const [label, rows, start, end, cap] of [
        ['80EE', ee, DEDUCTION_LOAN_LIMITS['80ee'].start, DEDUCTION_LOAN_LIMITS['80ee'].end, DEDUCTION_LOAN_LIMITS['80ee'].loanCap],
        ['80EEA', eea, DEDUCTION_LOAN_LIMITS['80eea'].start, DEDUCTION_LOAN_LIMITS['80eea'].end, null],
        ['80EEB', eeb, DEDUCTION_LOAN_LIMITS['80eeb'].start, DEDUCTION_LOAN_LIMITS['80eeb'].end, null],
      ] as const) {
        for (const row of rows ?? []) {
          if (typeof row.DateofLoan !== 'string' || row.DateofLoan < start || row.DateofLoan > end) {
            return `Deductions: ${label} loan date ${String(row.DateofLoan)} is outside ${start}..${end}.`;
          }
          if (cap !== null && (row.TotalLoanAmt ?? 0) > cap) {
            return `Deductions: ${label} loan amount exceeds the ₹${cap} cap.`;
          }
        }
      }
      const stamp = form.Schedule80EEA?.PropStmpDtyVal;
      // DEDUCTION_LOAN_LIMITS holds form-grid rupees, so compare directly.
      if (typeof stamp === 'number' && stamp > DEDUCTION_LOAN_LIMITS['80eea'].stampCap) {
        return 'Deductions: 80EEA stamp-duty value exceeds ₹45,00,000.';
      }
      return null;
    },
  },
  {
    id: 'deductions.80ggc-cash',
    check(json) {
      const form = formFor(json);
      const rows = form?.Schedule80GGC?.Schedule80GGCDetails as AnyRec[] | undefined;
      const cash = (rows ?? []).reduce((sum, row) => sum + (row.DonationAmtCash ?? 0), 0);
      return cash > 0 ? 'Deductions: 80GGC cash donations are never eligible.' : null;
    },
  },
  {
    id: 'deductions.80gga-business',
    check(json) {
      const form = formFor(json);
      if (!form) return null;
      const block = rowFor(json);
      if ((block?.DeductUndChapVIA?.Section80GGA ?? 0) === 0) return null;
      const filing = form.FilingStatus ?? form.PartA_GEN1?.FilingStatus;
      return filing?.IncFrmBusOrProf === 'Y'
        ? 'Deductions: 80GGA is not available when total income includes business/profession income.'
        : null;
    },
  },
  {
    id: 'deductions.80gga-cash',
    check(json) {
      const form = formFor(json);
      const rows = form?.Schedule80GGA?.DonationDtlsSciRsrchRuralDev as AnyRec[] | undefined;
      for (const row of rows ?? []) {
        if ((row.EligibleDonationAmt ?? 0) > (row.DonationAmtOtherMode ?? 0)) {
          return 'Deductions: 80GGA eligible amount cannot include cash; cap it to the non-cash donation.';
        }
      }
      return null;
    },
  },
  {
    id: 'deductions.80d-tiers',
    check(json) {
      const form = formFor(json);
      const health = form?.Schedule80D?.Sec80DSelfFamSrCtznHealth as AnyRec | undefined;
      if (!health) return null;
      const checks: Array<[string, number]> = [
        ['SelfAndFamily', toRupees(DEDUCTION_80D.selfNormal)],
        ['SelfAndFamilySeniorCitizen', toRupees(DEDUCTION_80D.selfSenior)],
        ['PrevHlthChckUpSlfFam', toRupees(DEDUCTION_80D.preventive)],
        ['PrevHlthChckUpSlfFamSrCtzn', toRupees(DEDUCTION_80D.preventive)],
        ['Parents', toRupees(DEDUCTION_80D.parentsNormal)],
        ['ParentsSeniorCitizen', toRupees(DEDUCTION_80D.parentsSenior)],
        ['PrevHlthChckUpParents', toRupees(DEDUCTION_80D.preventive)],
        ['PrevHlthChckUpParentsSrCtzn', toRupees(DEDUCTION_80D.preventive)],
        ['EligibleAmountOfDedn', toRupees(DEDUCTION_80D.eligibleCap)],
      ];
      for (const [field, cap] of checks) {
        if (typeof health[field] === 'number' && health[field] > cap) {
          return `Deductions: 80D ${field} exceeds its ₹${cap} cap.`;
        }
      }
      return null;
    },
  },
];
