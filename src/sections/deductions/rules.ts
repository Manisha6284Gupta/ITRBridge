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
        const expected = nature === '2' ? 125_000 : 75_000;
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
        const expected = usr.Section80DDBUsrType === '2' ? 100_000 : 40_000;
        if (usr.Section80DDBUsrType !== '1' && usr.Section80DDBUsrType !== '2') {
          return 'Deductions: 80DDB Section80DDBUsrType must be 1 or 2.';
        }
        if (usr.Section80DDB !== expected) {
          return `Deductions: 80DDB must be ${expected} for patient type ${usr.Section80DDBUsrType}.`;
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
        ['80EE', ee, '2016-04-01', '2017-03-31', 3_500_000],
        ['80EEA', eea, '2019-04-01', '2022-03-31', null],
        ['80EEB', eeb, '2019-04-01', '2023-03-31', null],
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
      if (typeof stamp === 'number' && stamp > 4_500_000) {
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
    id: 'deductions.80dd-u-exclusive',
    check(json) {
      const block = rowFor(json);
      const usr = block?.UsrDeductUndChapVIA as AnyRec | undefined;
      if (!usr) return null;
      return (usr.Section80DD ?? 0) > 0 && (usr.Section80U ?? 0) > 0
        ? 'Deductions: 80DD and 80U cannot both be claimed for the same person.'
        : null;
    },
  },
  {
    id: 'deductions.80d-tiers',
    check(json) {
      const form = formFor(json);
      const health = form?.Schedule80D?.Sec80DSelfFamSrCtznHealth as AnyRec | undefined;
      if (!health) return null;
      const checks: Array<[string, number]> = [
        ['SelfAndFamily', 25_000],
        ['SelfAndFamilySeniorCitizen', 50_000],
        ['PrevHlthChckUpSlfFam', 5_000],
        ['PrevHlthChckUpSlfFamSrCtzn', 5_000],
        ['Parents', 25_000],
        ['ParentsSeniorCitizen', 50_000],
        ['PrevHlthChckUpParents', 5_000],
        ['PrevHlthChckUpParentsSrCtzn', 5_000],
        ['EligibleAmountOfDedn', 100_000],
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
