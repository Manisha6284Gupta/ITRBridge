// Task 15: deduction caps for the engine-supported Chapter VI-A keys.
// Aggregate claims only: itemized 80C/80D/80E/80G schedules and unsupported
// sections (80DD/80U/80GGC/80GGA/80EE/EEA/EEB) have no contract/oracle fields
// yet (D32/D33) — they are refused/warned, never fabricated.
import {
  CAP_80C,
  CAP_80CCD_1B,
  CAP_80CCD_1_BP,
  CAP_80CCD_1_GTI_BP,
  CAP_80D,
  CAP_80DD,
  CAP_80DDB,
  CAP_80EE,
  CAP_80EEA,
  CAP_80EEB,
  CAP_80G_CASH,
  CAP_80TTA,
  CAP_80TTB,
  CAP_80U,
  CAP_57IIA,
  DEDUCTION_80D,
  NPS_80CCD2_BP,
  RATE_80G_BP,
} from '../modules/engine/constants';
import { EngineError } from '../modules/engine/errors';
import { assertMoney } from '../modules/money/money';
import type { DeductionsFrag, NormalizedIncome } from '../modules/types';

export type DeductionRegime = 'old' | 'new';

export interface DeductionFieldSet {
  Section80C: number;
  Section80CCD1B: number;
  Section80CCDEmployeeOrSE: number;
  Section80CCDEmployer: number;
  Section80D: number;
  Section80DD: number;
  Section80DDB: number;
  Section80E: number;
  Section80EE: number;
  Section80EEA: number;
  Section80EEB: number;
  Section80G: number;
  Section80GGA: number;
  Section80GGC: number;
  Section80U: number;
  Section80TTA: number;
  Section80TTB: number;
  TotalChapVIADeductions: number;
}

export interface DeductionComputation {
  /** User claims, in form field names (paise). */
  claims: DeductionFieldSet;
  /** Capped / regime-allowed amounts, in form field names (paise). */
  allowed: DeductionFieldSet;
  warnings: string[];
}

const sum = (fields: DeductionFieldSet): number =>
  fields.Section80C
  + fields.Section80CCD1B
  + fields.Section80CCDEmployeeOrSE
  + fields.Section80CCDEmployer
  + fields.Section80D
  + fields.Section80DD
  + fields.Section80DDB
  + fields.Section80E
  + fields.Section80EE
  + fields.Section80EEA
  + fields.Section80EEB
  + fields.Section80G
  + fields.Section80GGA
  + fields.Section80GGC
  + fields.Section80U
  + fields.Section80TTA
  + fields.Section80TTB;

const emptyFields = (): DeductionFieldSet => ({
  Section80C: 0,
  Section80CCD1B: 0,
  Section80CCDEmployeeOrSE: 0,
  Section80CCDEmployer: 0,
  Section80D: 0,
  Section80DD: 0,
  Section80DDB: 0,
  Section80E: 0,
  Section80EE: 0,
  Section80EEA: 0,
  Section80EEB: 0,
  Section80G: 0,
  Section80GGA: 0,
  Section80GGC: 0,
  Section80U: 0,
  Section80TTA: 0,
  Section80TTB: 0,
  TotalChapVIADeductions: 0,
});

const knownKeys = new Set([
  '80c', '80ccd_1', '80ccd_1b', '80d', '80dd', '80ddb', '80e', '80ee', '80eea', '80eeb',
  '80g', '80gga', '80ggc', '80tta_ttb', '80u', 'other',
]);

const pos = (value: number): number => Math.max(0, value);
const bpOf = (amount: number, bp: number): number => Math.round((amount * bp) / 10_000);

export interface Eligible80GRow {
  eligible: number;
  valid: boolean;
}

/**
 * One 80G derivation for the tax math and the schedule writer. The first ₹2,000 of cash per donee
 * PAN is eligible; the rest is not. The eligible donation is then 100% or 50% by category.
 * Rows with no donee identity are not counted, so a missing PAN cannot reduce the tax.
 */
export function eligible80G(
  rows: NonNullable<DeductionsFrag['section80G']>,
): { rows: Eligible80GRow[]; total: number } {
  const cashByPan = new Map<string, number>();
  const out = rows.map((row) => {
    const valid = Boolean(
      row.doneeName
      && row.doneePan
      && row.address?.addrDetail
      && row.address?.cityOrTownOrDistrict
      && row.address?.stateCode
      && row.address?.pinCode !== undefined,
    );
    if (!valid) return { eligible: 0, valid: false };
    const left = cashByPan.get(row.doneePan) ?? CAP_80G_CASH;
    const cashEligible = Math.max(0, Math.min(row.donationCash, left));
    cashByPan.set(row.doneePan, Math.max(0, left - cashEligible));
    const rateBp = RATE_80G_BP[row.category];
    return {
      eligible: Math.round(((cashEligible + row.donationOther) * rateBp) / 10_000),
      valid: true,
    };
  });
  return { rows: out, total: out.reduce((sum, row) => sum + row.eligible, 0) };
}

/** 80CCD(1) cap: 10% of basic+DA, or 20% of gross total income when there is no salary. */
function ccd1Cap(income: NormalizedIncome, engineAllowed?: number): number {
  // The engine owns the tax base (it sees the post-BF-set-off income); when it
  // supplies the allowed amount, the form writes that, never a second cap.
  if (engineAllowed !== undefined) return engineAllowed;
  if (income.salary > 0) {
    const basic = income.basicPlusDa ?? 0;
    if (basic <= 0) {
      throw new EngineError(
        'CCD1_BASIC_DA_REQUIRED',
        'Personal NPS (s.80CCD(1)) is claimed against salary but basic+DA is missing/zero - the 10% sub-cap cannot be tested; supply basic+DA.',
      );
    }
    return bpOf(basic, CAP_80CCD_1_BP);
  }
  const fp = income.familyPension ?? 0;
  const fpDed = fp > 0 ? Math.min(Math.round(fp / 3), CAP_57IIA.old) : 0;
  const special = income.specialPlus;
  const gti = pos(
    income.houseProperty
    + income.otherIncome
    + income.dividend
    + (income.stcgSlab ?? 0)
    + income.presumptive.profit
    + fp - fpDed
    + special.stcg111a + special.ltcg112a + special.ltcg112
    + (special.vda ?? 0) + (special.winnings ?? 0),
  );
  return bpOf(gti, CAP_80CCD_1_GTI_BP);
}

/**
 * The eligible s.80TTA/80TTB deduction for a savings-interest claim: the claim
 * capped by the age band (non-senior ₹10,000; 60+ ₹50,000). One owner for the
 * rule — the manual-input boundary calls it before the engine sees the claim,
 * and the form writer derives the same figure inside `normalizeDeductions`.
 */
export function eligible80TtaTtb(claim: number, age: 18 | 60 | 80): number {
  const capped = Math.min(claim, age >= 60 ? CAP_80TTB : CAP_80TTA);
  return Math.max(0, capped);
}

export function normalizeDeductions(
  income: NormalizedIncome,
  regime: DeductionRegime,
  age?: 18 | 60 | 80,
  engineCcd1Allowed?: number,
): DeductionComputation {
  const warnings: string[] = [];
  const claims = emptyFields();
  const allowed = emptyFields();

  const npsClaim = income.employerNps ?? 0;
  assertMoney(npsClaim, 'employerNps');
  const basic = income.basicPlusDa ?? 0;
  assertMoney(basic, 'basicPlusDa');
  if (npsClaim > 0 && basic <= 0) {
    throw new EngineError(
      'NPS_BASIC_DA_REQUIRED',
      'Employer NPS (s.80CCD(2)) is claimed but basic+DA is missing/zero - the statutory cap cannot be tested; supply basic+DA.',
    );
  }
  let npsAllowed = npsClaim;
  if (npsClaim > 0) {
    const npsBp = regime === 'new'
      ? NPS_80CCD2_BP.new
      : income.employerNpsGovernment === true
        ? NPS_80CCD2_BP.oldGovernment
        : NPS_80CCD2_BP.old;
    if (regime === 'old' && income.employerNpsGovernment === undefined) {
      warnings.push(
        'Employer NPS (s.80CCD(2)): employer category is unknown - 10% cap applied; confirm whether the employer is CGOV/SGOV (14%).',
      );
    }
    const cap = bpOf(basic, npsBp);
    if (npsClaim > cap) {
      warnings.push(`Employer NPS (${npsClaim} paise) capped at ${cap} paise (${npsBp / 100}% of basic+DA).`);
    }
    npsAllowed = Math.min(npsClaim, cap);
  }
  claims.Section80CCDEmployer = npsClaim;
  allowed.Section80CCDEmployer = npsAllowed;

  if (regime === 'old') {
    for (const [key, value] of Object.entries(income.deductionsOld)) {
      assertMoney(value, `deductionsOld.${key}`);
      if (!knownKeys.has(key)) {
        warnings.push(`Deduction key "${key}" is not supported by the engine/form mapping - not written.`);
      }
    }
    const c = income.deductionsOld['80c'] ?? 0;
    claims.Section80C = c;
    const allowedC = Math.min(c, CAP_80C);
    allowed.Section80C = allowedC;

    const ccd1 = income.deductionsOld['80ccd_1'] ?? 0;
    claims.Section80CCDEmployeeOrSE = ccd1;
    if (ccd1 > 0) {
      const cap = ccd1Cap(income, engineCcd1Allowed);
      const sub = Math.min(ccd1, cap);
      if (ccd1 > cap) {
        warnings.push(
          engineCcd1Allowed === undefined
            ? `Personal NPS (80CCD(1)) capped at ${cap} paise (${income.salary > 0 ? '10% of basic+DA' : '20% of GTI'}).`
            : `Personal NPS (80CCD(1)) capped at ${cap} paise by the engine's allowed amount.`,
        );
      }
      const aggregateRoom = pos(CAP_80C - allowedC);
      const final = Math.min(sub, aggregateRoom);
      if (sub > final) {
        warnings.push('Chapter VI-A 80C/80CCC/80CCD(1) aggregate capped at 1,50,000.');
      }
      allowed.Section80CCDEmployeeOrSE = final;
    }

    const ccd1b = income.deductionsOld['80ccd_1b'] ?? 0;
    claims.Section80CCD1B = ccd1b;
    allowed.Section80CCD1B = Math.min(ccd1b, CAP_80CCD_1B);

    const d = income.deductionsOld['80d'] ?? 0;
    const dDetail = income.fragments?.deductions?.section80D;
    if (dDetail) {
      const selfCap = dDetail.seniorSelfFamily === 'Y'
        ? DEDUCTION_80D.selfSenior
        : DEDUCTION_80D.selfNormal;
      const parentsCap = dDetail.parentsSenior === 'Y'
        ? DEDUCTION_80D.parentsSenior
        : DEDUCTION_80D.parentsNormal;
      const selfAmount = (dDetail.selfFamilyPremium ?? dDetail.selfFamilyEligible ?? 0)
        + (dDetail.selfFamilyPreventive ?? 0);
      const parentsAmount = (dDetail.parentsPremium ?? dDetail.parentsEligible ?? 0)
        + (dDetail.parentsPreventive ?? 0);
      const derived = Math.min(selfAmount, selfCap) + Math.min(parentsAmount, parentsCap);
      claims.Section80D = derived;
      allowed.Section80D = Math.min(derived, DEDUCTION_80D.eligibleCap);
      if (d !== derived) {
        warnings.push(
          `80D claim ${d} paise differs from the tier detail ${derived} paise - the tier-capped amount is used.`,
        );
      }
    } else {
      claims.Section80D = d;
      allowed.Section80D = Math.min(d, CAP_80D);
      if (d > 0) {
        warnings.push(
          '80D is claimed but the self/parents tier detail is missing - the aggregate is capped at ₹1,00,000; confirm the tiers.',
        );
      }
    }

    const dd = income.deductionsOld['80dd'] ?? 0;
    claims.Section80DD = dd;
    allowed.Section80DD = Math.min(dd, CAP_80DD);

    const ddb = income.deductionsOld['80ddb'] ?? 0;
    claims.Section80DDB = ddb;
    allowed.Section80DDB = Math.min(ddb, CAP_80DDB);

    const u = income.deductionsOld['80u'] ?? 0;
    claims.Section80U = u;
    allowed.Section80U = Math.min(u, CAP_80U);

    const ee = income.deductionsOld['80ee'] ?? 0;
    claims.Section80EE = ee;
    allowed.Section80EE = Math.min(ee, CAP_80EE);

    const eea = income.deductionsOld['80eea'] ?? 0;
    claims.Section80EEA = eea;
    allowed.Section80EEA = Math.min(eea, CAP_80EEA);

    const eeb = income.deductionsOld['80eeb'] ?? 0;
    claims.Section80EEB = eeb;
    allowed.Section80EEB = Math.min(eeb, CAP_80EEB);

    claims.Section80GGC = income.deductionsOld['80ggc'] ?? 0;
    allowed.Section80GGC = claims.Section80GGC;
    claims.Section80GGA = income.deductionsOld['80gga'] ?? 0;
    allowed.Section80GGA = claims.Section80GGA;

    claims.Section80E = income.deductionsOld['80e'] ?? 0;
    allowed.Section80E = claims.Section80E;
    const g = income.deductionsOld['80g'] ?? 0;
    const gDetail = income.fragments?.deductions?.section80G;
    if (gDetail && gDetail.length > 0) {
      const derived = eligible80G(gDetail);
      claims.Section80G = derived.total;
      allowed.Section80G = derived.total;
      if (g !== derived.total) {
        warnings.push(
          `80G claim ${g} paise differs from the eligible donee detail ${derived.total} paise - the eligible amount is used.`,
        );
      }
      if (derived.rows.some((row) => !row.valid)) {
        warnings.push('80G detail has a row with missing donee details - that row is not counted.');
      }
    } else {
      claims.Section80G = g;
      allowed.Section80G = g;
      if (g > 0) {
        warnings.push(
          '80G is claimed but the donee detail is missing - the aggregate is used as entered; add the donee rows before filing.',
        );
      }
    }

    const ttaTtb = income.deductionsOld['80tta_ttb'] ?? 0;
    if (ttaTtb > 0) {
      if (age === undefined) {
        throw new Error('Deductions: age 18/60/80 is required for the 80TTA/80TTB split.');
      }
      if (age >= 60) {
        claims.Section80TTB = ttaTtb;
        allowed.Section80TTB = eligible80TtaTtb(ttaTtb, age);
      } else {
        claims.Section80TTA = ttaTtb;
        allowed.Section80TTA = eligible80TtaTtb(ttaTtb, age);
      }
    }
    if ((income.deductionsOld['other'] ?? 0) > 0) {
      warnings.push('Generic "other" Chapter VI-A claim has no specific form field - not written; confirm the section.');
    }
  }

  claims.TotalChapVIADeductions = sum(claims);
  allowed.TotalChapVIADeductions = sum(allowed);
  return { claims, allowed, warnings };
}
