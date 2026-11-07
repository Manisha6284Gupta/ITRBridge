// AY 2026-27 (FY 2025-26) rate card for resident individuals. Every yearly
// number lives here; engine code consumes these values and never hardcodes
// them. Money is integer paise; rates are integer basis-points (10,000 = 100%).
// Verified against itr-wala references/rates-fy2025-26.md — the oracle wins on
// any disagreement. A future year is a new card plus new data/cbdt/ schemas,
// never a fork of the engine logic.

export type Slab = { upto: number | null; rateBp: number };
export type OldRegimeAge = 18 | 60 | 80;

export const NEW_REGIME_SLABS_AY26: Slab[] = [
  { upto: 40_000_000, rateBp: 0 },
  { upto: 80_000_000, rateBp: 500 },
  { upto: 120_000_000, rateBp: 1000 },
  { upto: 160_000_000, rateBp: 1500 },
  { upto: 200_000_000, rateBp: 2000 },
  { upto: 240_000_000, rateBp: 2500 },
  { upto: null, rateBp: 3000 },
];

export const OLD_REGIME_SLABS: Record<OldRegimeAge, Slab[]> = {
  18: [
    { upto: 25_000_000, rateBp: 0 },
    { upto: 50_000_000, rateBp: 500 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
  60: [
    { upto: 30_000_000, rateBp: 0 },
    { upto: 50_000_000, rateBp: 500 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
  80: [
    { upto: 50_000_000, rateBp: 0 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
};

export const STD_DED_NEW = 7_500_000;
export const STD_DED_OLD = 5_000_000;

export const REBATE87A_NEW = { incomeLe: 120_000_000, max: 6_000_000 } as const;
export const REBATE87A_OLD = { incomeLe: 50_000_000, max: 1_250_000 } as const;

// Thresholds test total income (10%/15%) or total income excluding
// dividend/CG (25%/37%) per First Schedule clauses (c)/(d); the engine
// applies that split in Task 5.
export const SURCHARGE_NEW: [thresholdPaise: number, rateBp: number][] = [
  [500_000_000, 1000],
  [1_000_000_000, 1500],
  [2_000_000_000, 2500],
];

export const SURCHARGE_OLD: [thresholdPaise: number, rateBp: number][] = [
  ...SURCHARGE_NEW,
  [5_000_000_000, 3700],
];

export const CESS_BP = 400;

// Special-rate incomes (oracle tax_engine.py L71-77). CG 111A/112A/112 above;
// VDA and winnings deny basic-exemption absorption and the 87A rebate.
export const RATE_VDA_BP = 3000;
export const RATE_WINNINGS_BP = 3000;
/** First Schedule: tax on dividend/111A/112/112A income is never surcharged above 15%. */
export const SURCHARGE_CAP_SPECIAL_BP = 1500;

// Chapter VI-A / s.57 caps (paise).
export const CAP_80C = 15_000_000;
export const CAP_80CCD_1B = 5_000_000;
/** 80CCD(1) sub-cap: 10% of salary, or 20% of GTI when there is no salary. */
export const CAP_80CCD_1_BP = 1000;
export const CAP_80CCD_1_GTI_BP = 2000;
/** s.16(ii): ₹5,000 or 20% of 17(1) salary, whichever is lower. */
export const CAP_16II = 500_000;
export const RATE_16II_BP = 2000;
/** 80CCD(2) cap as bp of basic+DA; applies in BOTH regimes (old government keeps the 14% cap). */
export const NPS_80CCD2_BP = { new: 1400, old: 1000, oldGovernment: 1400 } as const;
/** s.57(iia) family-pension deduction cap, paise. */
export const CAP_57IIA = { new: 2_500_000, old: 1_500_000 } as const;
/** s.80TTA / s.80TTB caps, paise (old regime only). */
export const CAP_80TTA = 1_000_000;
export const CAP_80TTB = 5_000_000;
/** 80D aggregate maximum in the filing schema (₹1,00,000). Tier caps need itemized inputs (D32). */
export const CAP_80D = 10_000_000;
export const CAP_80GG = 6_000_000;
/** s.80G: cash donations above ₹2,000 per donee PAN are not eligible. */
export const CAP_80G_CASH = 200_000;
/** s.80G deduction rate as basis points of the eligible donation. */
export const RATE_80G_BP = { '100': 10_000, '50_no_appr': 5_000, '100_appr': 10_000, '50_appr': 5_000 } as const;
/** s.80G(4): limited donations are capped at 10% of adjusted GTI. */
export const QUALIFYING_LIMIT_80G_BP = 1_000;
/** 80DD/80U statutory maxima; the tier amount (75k/1.25L) is derived from the confirmed severity. */
export const CAP_80DD = 12_500_000;
export const CAP_80U = 12_500_000;
/** 80DDB statutory maximum; the tier amount (40k/1L) is derived from the patient's seniority. */
export const CAP_80DDB = 10_000_000;
export const CAP_80EE = 5_000_000;
export const CAP_80EEA = 15_000_000;
export const CAP_80EEB = 15_000_000;

// Chapter VI-A detail data (Task 15B). Statutory amounts/windows live here,
// never inline in plugin/rules logic.
export const DEDUCTION_TIERS = {
  '80dd': { normal: 7_500_000, severe: 12_500_000 },
  '80u': { normal: 7_500_000, severe: 12_500_000 },
  '80ddb': { normal: 4_000_000, senior: 10_000_000 },
} as const;

export const DEDUCTION_80D = {
  selfNormal: 2_500_000,
  selfSenior: 5_000_000,
  parentsNormal: 2_500_000,
  parentsSenior: 5_000_000,
  preventive: 500_000,
  eligibleCap: 10_000_000,
} as const;

/**
 * Form-grid rupee values (the utility's loan/stamp fields are whole rupees,
 * not paise) — the suffix is part of the contract.
 */
export const DEDUCTION_LOAN_LIMITS = {
  '80ee': { start: '2016-04-01', end: '2017-03-31', loanCapRupees: 3_500_000 },
  '80eea': { start: '2019-04-01', end: '2022-03-31', stampCapRupees: 4_500_000 },
  '80eeb': { start: '2019-04-01', end: '2023-03-31' },
} as const;

export const CG = {
  LTCG112A_EXEMPT: 12_500_000,
  LTCG112A_BP: 1250,
  STCG111A_BP: 2000,
  LTCG112_BP: 1250,
  /** Listed equity is long-term only after more than 12 months. */
  LISTED_EQUITY_LONG_TERM_MONTHS: 12,
  /** Unlisted shares use the 24-month s.2(42A) test. */
  UNLISTED_SHARES_LONG_TERM_MONTHS: 24,
  /** Shares bought on/before this date need 31-Jan-2018 FMV grandfathering. */
  LTCG112A_GRANDFATHER_CUTOFF: '2018-01-31',
  /** Schedule CG Table F quarter windows for AY 2026-27 (FY 2025-26). */
  QUARTERS_AY26: [
    { key: 'Upto15Of6', start: '2025-04-01', end: '2025-06-15' },
    { key: 'Upto15Of9', start: '2025-06-16', end: '2025-09-15' },
    { key: 'Up16Of9To15Of12', start: '2025-09-16', end: '2025-12-15' },
    { key: 'Up16Of12To15Of3', start: '2025-12-16', end: '2026-03-15' },
    { key: 'Up16Of3To31Of3', start: '2026-03-16', end: '2026-03-31' },
  ],
} as const;

/**
 * ScheduleCFL AY columns for AY 2026-27. Carry-forward is capped at eight
 * years; the schema still carries older/pre-2023 column names. ITR-3 uses its
 * newer `CurrentAssmntYear…` block for AY 2019-20 onward.
 */
export const LOSS_CF = {
  currentAyStart: 2026,
  maxYears: 8,
  itr2Columns: {
    8: 'LossCFFromPrev8thYearFromAY',
    7: 'LossCFFromPrev7thYearFromAY',
    6: 'LossCFFromPrev6thYearFromAY',
    5: 'LossCFFromPrev5thYearFromAY',
    4: 'LossCFFromPrev4thYearFromAY',
    3: 'LossCFFromPrev3rdYearFromAY',
    2: 'LossCFFromPrev2ndYearFromAY',
    1: 'LossCFFromPrevYrToAY',
  } as Record<number, string>,
  itr3Columns: {
    8: 'LossCFFromPrevYrToAY',
    7: 'LossCFCurrentAssmntYear',
    6: 'LossCFCurrentAssmntYear2021',
    5: 'LossCFCurrentAssmntYear2022',
    4: 'LossCFCurrentAssmntYear2023',
    3: 'LossCFCurrentAssmntYear2024',
    2: 'LossCFCurrentAssmntYear2025',
    1: 'LossCFCurrentAssmntYear2026',
  } as Record<number, string>,
} as const;

/**
 * Statutory section labels embedded in the oracle's FY 2025-26 warning texts,
 * verbatim from itr-wala tax_years.py REFERENCES. Data only — the warning
 * templates in code stay label-free (data and code separate).
 */
export const SECTION_LABELS_FY26 = {
  professionalTax: 's.16(iii)',
  homeLoanCap: 's.24(b)',
  homeLoan: 's.24(b)',
  hpLossCap: 's.71(3A)',
  lossSetoff: 's.71',
  familyPension: 's.57(iia)',
  employerNps: 's.80CCD(2)',
  savings: 's.80C',
  propertyCap: 's.112(1)(a), second proviso',
  stcg: 's.111A',
  otherLtcg: 's.112',
  rebate: 's.87A',
  belated: 's.139(4)',
  regimeElection: 's.115BAC(6)',
  onTimeReturn: 's.139(1)',
  defermentInterest: 's.234C',
  advanceInterest: 's.234B',
  advanceCredits: 's.209',
  advanceTax: 's.211',
  seniorExemption: 's.207(2)',
  salaryRelief: 's.89',
} as const;

/** Form-gate limits (paise), AY 2026-27: ITR-1/4 income cap, audit threshold, agri carve-out. */
export const GATE_LIMITS = {
  income50L: 500_000_000,
  auditTurnover1Cr: 1_000_000_000,
  agriItrLimit: 500_000,
} as const;

/** Presumptive turnover caps for ITR-4 eligibility (paise): 44AD ₹3Cr (cash ≤5%) / ₹2Cr; 44ADA ₹75L (cash ≤5%) / ₹50L. */
export const PRESUMPTIVE_CAPS = {
  ad3cr: 3_000_000_000,
  ad2cr: 2_000_000_000,
  ada75l: 750_000_000,
  ada50l: 500_000_000,
} as const;

/** Presumptive minimum profit (basis-points of turnover): 44AD 8% cash / 6% digital, 44ADA 50%. */
export const PRESUMPTIVE_MIN_BP = { ad44Cash: 800, ad44Digital: 600, ada44: 5_000 } as const;

/** s.71(3A) house-property loss set-off cap (paise) — the normalizer clamps the net pair. */
export const CAP_HP_LOSS_SETOFF = 20_000_000;

/** Cash receipts ≤5% of turnover keep the ₹3Cr 44AD cap — stored in basis-points. */
export const CASH_SHARE_MAX_BP = 500;

/**
 * Interest 234A/B/C card (paise, basis-points) — rule 119A floor, 1%/month,
 * the 15/45/75/100 instalment schedule with 12%/36% Q1/Q2 safe harbours, and
 * the single 15-Mar instalment for eligible 44AD/44ADA filers. Instalment
 * months are charged once per missed checkpoint; `yearOffset` is against the
 * income year's start year (checkpoints run inside FY 2025-26).
 */
export const INTEREST_234 = {
  rateBpPerMonth: 100,
  rule119aStep: 10_000,
  advanceTaxMin: 1_000_000,
  advanceRatioBp: 9_000,
  /** The engine's rate card covers FY 2025-26 only; due dates fall in this year. */
  dueYear: 2026,
  fyLabel: '2025-26',
  instalments: [
    { yearOffset: 0, month: 5, day: 15, bp: 1_500, months: 3, safeBp: 1_200 },
    { yearOffset: 0, month: 8, day: 15, bp: 4_500, months: 3, safeBp: 3_600 },
    { yearOffset: 0, month: 11, day: 15, bp: 7_500, months: 3, safeBp: null },
    { yearOffset: 1, month: 2, day: 15, bp: 10_000, months: 1, safeBp: null },
  ],
  presumptiveInstalment: { yearOffset: 1, month: 2, day: 15, bp: 10_000, months: 1, safeBp: null },
  /** s.234F late-filing fee: ₹5,000, or ₹1,000 when total income ≤ ₹5,00,000. */
  fee234f: { high: 500_000, low: 100_000, incomeCutoff: 50_000_000 },
  /**
   * s.234-I revised-return fee for AY 2026-27: 1 Jan – 31 Mar 2027.
   * CBDT AY 2026-27 validation rules (ITR-1 324/328, ITR-2 694/695, ITR-3 990/991,
   * ITR-4 392/397): ₹1,000 if total income is up to ₹5L, else ₹5,000, when the
   * return is filed after 31/12/2026 under s.139(5). The ITD FAQ sets 1 Jan 2027.
   */
  fee234i: { windowStart: '2027-01-01', windowEnd: '2027-03-31', low: 100_000, high: 500_000, incomeCutoff: 50_000_000 },
} as const;

export const PREVIOUS_YEAR_END = '2026-03-31';

// House property / HRA statutory numbers (Task 14B). Rates are basis points;
// money is paise. These are AY data, not engine logic.
export const HP_SELF_OCCUPIED_INTEREST_CAP = 20_000_000; // s.24(b): ₹2,00,000
export const HP_SELF_OCCUPIED_INTEREST_CAP_30K = 3_000_000; // s.24(b): ₹30,000 repair/pre-1999/over-5-years
export const HP_LOSS_CLAMP = 20_000_000; // s.71(3A): ₹2,00,000
export const HP_STANDARD_DEDUCTION_BP = 3_000; // 30% of NAV
export const HRA_RENT_BASE_BP = 1_000; // 10% of basic+DA
export const HRA_METRO_BP = 5_000; // 50%
export const HRA_NON_METRO_BP = 4_000; // 40%

// Static form envelope + CreationInfo defaults (identity). The ITD utility
// re-stamps CreationInfo; these valid placeholders keep L1 type/pattern checks
// happy until the orchestrator writes the pinned creation date/due date.
export const FORM_META = {
  'ITR-1': { FormName: 'ITR-1', Description: 'ITR-1', AssessmentYear: '2026', SchemaVer: 'Ver1.0', FormVer: 'Ver1.0' },
  'ITR-2': { FormName: 'ITR-2', Description: 'ITR-2', AssessmentYear: '2026', SchemaVer: 'Ver1.0', FormVer: 'Ver1.0' },
  'ITR-3': { FormName: 'ITR-3', Description: 'ITR-3', AssessmentYear: '2026', SchemaVer: 'Ver1.0', FormVer: 'Ver1.0' },
  'ITR-4': { FormName: 'ITR-4', Description: 'ITR-4', AssessmentYear: '2026', SchemaVer: 'Ver1.0', FormVer: 'Ver1.0' },
} as const;

export const CREATION_INFO_DEFAULTS = {
  SWVersionNo: '1.0',
  SWCreatedBy: 'SW00000000',
  JSONCreatedBy: 'SW00000000',
  JSONCreationDate: '2026-10-23',
  IntermediaryCity: 'Delhi',
  Digest: '-',
} as const;
