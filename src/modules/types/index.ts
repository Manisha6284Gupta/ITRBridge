// Contract-layer types (arch §3 home). NormalizedIncome + TaxResult are the Task 5 engine
// contract (amended 2026-10-23; see plan Task 5 for the oracle-ported field semantics).
// Fragments/SectionTotals are Task 11/13 placeholders; Task 13 refines the plugin contract.
// Engine-internal types (rates helpers, errors) stay in modules/engine.

/** All money fields are integer paise except where noted; rates are integers elsewhere. */
export interface PresumptiveIncome {
  applicable: boolean;
  /** Business section; 44AE is unsupported (no oracle backing). */
  section?: '44AD' | '44ADA';
  /** Credit+cash turnover, paise (drives the Task 8 44AD cap, never the engine math). */
  turnover: number;
  /** Declared presumptive profit, paise — enters slab income. */
  profit: number;
  /** Cash receipts, paise; >5% of turnover drops the 44AD cap ₹3Cr → ₹2Cr in Task 8. */
  cashShare: number;
  /** Trade name for the utility's nature-of-business block. */
  businessName?: string;
  /** The official 5-digit nature-of-business code; the screen shows its description. */
  businessNatureCode?: string;
  /**
   * No-accounts balance-sheet particulars (ITR-3 PARTA_BS.NoBooksOfAccBS), paise.
   * Manual fallback until a balance-sheet reader exists; a real zero is a real answer.
   */
  noBooksSundryDebtors?: number;
  noBooksSundryCreditors?: number;
  noBooksStockInTrade?: number;
  noBooksCashBalance?: number;
}

export interface NormalizedIncome {
  // --- salary head (gross minus both-regime-exempt retirement amounts) ---
  salary: number;
  /** s.16 exempt allowances (HRA/LTA…): old-regime-only deduction; taxable again under the new. */
  salaryExemptAllowances?: number;
  /** s.16(iii) professional tax: old-regime-only deduction. */
  professionalTax?: number;
  /** s.16(ii) entertainment allowance (allowed amount): old-regime-only deduction. */
  entertainmentAllowance16ii?: number;

  // --- other slab-rate income ---
  /** Slab-rate income; excluded from the 25%/37% surcharge-tier measures. */
  dividend: number;
  /** Net other-sources income (savings+FD+other gross; s.57(iia) NOT netted — see familyPension). */
  otherIncome: number;
  /** Slab-rate short-term CG (debt MFs etc.) — ordinary slab income, never special-rated. */
  stcgSlab?: number;
  /** ONE house-property head. Net under OLD rules (self-occ ₹2L cap, 30% NAV, loss clamp). */
  houseProperty: number;
  /** Same head under NEW rules (self-occ = 0, loss → 0). Required pair — no single number feeds both. */
  housePropertyNew: number;

  // --- deductions ---
  /** Gross family pension; engine applies s.57(iia) one-third, capped ₹25k (new) / ₹15k (old). */
  familyPension?: number;
  /** Employer NPS 80CCD(2): claimed in BOTH regimes, capped 14%/10% of basicPlusDa (a claim without it is refused). */
  employerNps?: number;
  /** Cap base for employerNps (basic + DA). */
  basicPlusDa?: number;
  /** True when the employer is CGOV/SGOV (old-regime 80CCD(2) cap is 14%, not 10%). */
  employerNpsGovernment?: boolean;
  /**
   * Old-regime Chapter VI-A claims. Engine caps `80c` ₹1.5L and `80ccd_1b` ₹50k; `80d`,
   * `80e` (education-loan interest, uncapped), `80g`, `80tta_ttb` pass through uncapped. `80tta_ttb`
   * MUST be pre-derived here by the normalizer (owns the savings/FD split; silent omission would
   * understate the old regime). Unknown non-zero keys are a typed error.
   */
  deductionsOld: Record<string, number>;

  // --- special-rate buckets (non-negative gross amounts, pre-set-off) ---
  // Current-year capital losses are refused by capGains v1; never put a
  // negative net into these fields (use the manual capital-gains path).
  specialPlus: {
    stcg111a: number;
    ltcg112a: number;
    ltcg112: number;
    /** s.115BBH crypto/VDA — no basic-exemption absorption, never rebateable. */
    vda?: number;
    /** s.115BB/115BBJ lottery/game-show winnings — same denials. */
    winnings?: number;
  };

  // --- regime-agnostic extras ---
  /** Exempt net agricultural income; must be ≤ ₹5,000 (no partial integration). */
  agricultural: number;
  /** Gross agricultural receipts, when the user supplied the ScheduleEI split. */
  agriculturalGross?: number;
  /** Agricultural expenses, when the user supplied the ScheduleEI split. */
  agriculturalExpenses?: number;
  /** TDS/TCS credits — mixed-presumptive warning condition only (Task 11 TaxPaymentsFrag later). */
  tds?: number;
  tcs?: number;
  /** Raw self-occupied home-loan interest (paise) — drives the HP warning notes; never math. */
  hpSelfOccInterest?: number;
  /** Old-regime house-property total before the s.71(3A) ₹2L clamp (paise) — warning flag only. */
  hpPreClampNet?: number;
  /** Carry-forward business loss — form gate; a non-zero value requires LossFrag for tax set-off. */
  bflLoss: number;
  /** Carry-forward capital loss — form gate; a non-zero value requires LossFrag for tax set-off. */
  capitalLossBf: number;
  /** s.89(1) relief transcribed from Form 10E, paise — user-confirmed, never auto-computed. */
  relief89?: number;

  presumptive: PresumptiveIncome;

  /** The confirmed source rows that produced this income; core reads 80D/80G details from here. */
  fragments?: Fragments;
}

export interface TaxResult {
  /** Total income (golden `total_income`): full 112A amount, VDA/winnings included, s.288A-rounded. */
  taxableTotal: number;
  slabTax: number;
  specialTaxTotal: number;
  /** 87A relief + marginal relief combined (golden: `rebate_87a + marginal_relief_87a`). */
  rebate87a: number;
  /** Surcharge NET of its marginal relief. */
  surcharge: number;
  cess: number;
  /** s.288B: nearest ₹10, half-up (= 1,000 paise). */
  total: number;
  /** s.89 relief actually applied, paise on the rupee display grid (0 when none). */
  relief89: number;
  /**
   * Income left in the 111A/112A/112 buckets AFTER the current-year HP-loss
   * set-off (paise). Part B-TI and the 80G limit read these, never the
   * pre-set-off CG rows.
   */
  special: { '111a': number; '112a': number; '112': number };
  /** Allowed s.80CCD(1) after the 10%/20% sub-cap and the ₹1.5L aggregate, paise. */
  ccd1Allowed: number;
  /** Oracle warnings for this regime, verbatim and in emission order (never silently dropped). */
  warnings: string[];
}

/** Where a figure came from; never prose (the engine stays language-dumb). */
export type ExplainSource = 'engine' | 'form16' | 'prefill' | 'manual' | 'broker' | 'summary';

export interface ExplainInput {
  /** Semantic key, e.g. `tds` or `taxableTotal` — the UI maps it to copy. */
  key: string;
  valuePaise: number;
  source: ExplainSource;
}

/** Why a displayed figure is what it is. `flags` carries machine identifiers only. */
export interface ExplanationRef {
  ruleId: string;
  inputs: ExplainInput[];
  flags?: string[];
}

export interface LossSetOffSummary {
  /** Raw paise total (pre-row-rounding). */
  total: number;
  /** Form-grid rupee total, so Task 20 can compare it with Schedule BFLA. */
  totalRupees: number;
  byHead: Array<{ head: LossCylaHead; amount: number }>;
}

export interface HpLossSetOffByHead {
  /** Slab heads absorb first (Schedule CYLA row order); the split is presentational — the tax is identical. */
  salary: number;
  business: number;
  stcgSlab: number;
  otherSources: number;
  /** s.71 special-rate CG heads, in the engine's absorption order. */
  stcg111a: number;
  ltcg112a: number;
  ltcg112: number;
}

/** One Schedule SI line: the section, the income it taxed, the rate, and the exact tax in paise. */
export interface SpecialRateRow {
  key: '111a' | '112a' | '112' | 'vda' | 'winnings';
  income: number;
  rateBp: number;
  /** Exact paise, before the rupee-grid rounding the written form applies. */
  tax: number;
}

export type RegimeOutcome = {
  old: TaxResult;
  new: TaxResult;
  selected: 'old' | 'new';
  /** 'belated_locked' | 'lower_total' | 'tie_default_new' — selection only; never asserted vs golden. */
  reasonCode: string;
  /** One line per special-rate section the engine taxed, per regime; Schedule SI is its reader. */
  specialRows: { old: SpecialRateRow[]; new: SpecialRateRow[] };
  /** BF set-off actually fed into the tax computation; Task 20 reconciles it. */
  lossSetOff?: LossSetOffSummary;
  /** BF house-property loss set off against current-year HP income (Schedule BFLA), per regime. */
  hpBfLossSetOff?: { old: number; new: number };
  /** Current-year house-property loss set off against all heads (Schedule CYLA total), per regime. */
  hpCurLossSetOff?: { old: number; new: number };
  /** Current-year house-property loss before set-off, per regime (Schedule CFL input). */
  hpCurLoss?: { old: number; new: number };
  hpCurLossSetOffByHead?: {
    old: HpLossSetOffByHead;
    new: HpLossSetOffByHead;
  };
};

/** Schedule-view capital-gains row (Task 6). Integer paise; `net` goes negative for losses. */
export interface CGRow {
  kind: '111a' | '112a' | '112';
  sale: number;
  /** Deemed cost after 112A grandfathering when FMV is supplied. */
  cost: number;
  /** Actual broker cost before grandfathering (112A form column). */
  actualCost?: number;
  /** Per-share 31-Jan-2018 FMV in 1/10000 rupees (the form allows four decimals); total in paise. */
  fmv31Jan2018?: number;
  fmvTotal?: number;
  expenses: number;
  /** Broker detail used by the Schedule 112A / Table F writers; optional for engine-only rows. */
  isin?: string;
  symbol?: string;
  qty?: string;
  buyDate?: string;
  sellDate?: string;
}

export interface CGResult {
  stcg111aTax: number;
  ltcg112aTax: number;
  ltcg112Tax: number;
  /** The input rows with their net value; losses stay negative (Schedule CFL input). */
  breakup: Array<CGRow & { net: number }>;
}

/** Broker P&L row (Task 9 copy). Money fields are decimal strings, paise-exact at the boundary. */
export type BrokerSegment = 'EQ_DELIVERY' | 'EQ_INTRADAY' | 'FNO' | 'OTHER';
/** Required to classify an OTHER row; broker files do not carry it by default. */
export type BrokerAssetClass = 'UNLISTED_SHARES' | 'DEBT_FUND';

export interface BrokerRow {
  symbol: string;
  segment: BrokerSegment;
  /** Optional manual classification for OTHER rows; absent means refuse, never guess. */
  assetClass?: BrokerAssetClass;
  /** Per-share FMV on 31-Jan-2018, required for pre-2018 112A rows. */
  fmv31Jan2018?: string;
  qty: string;
  buy_value: string;
  sell_value: string;
  brokerage: string;
  taxes: string;
  /** Non-deductible STT portion when the broker/profile supplies it; optional. */
  stt?: string;
  pnl: string;
  /** Extended in Task 9: undefined when the file has no such column (never null). */
  isin?: string;
  buyDate?: string;
  sellDate?: string;
}

/** Form 16 summary (Task 10). All money is integer paise; warnings are loud, never guesses. */
export interface Form16Summary {
  employerName: string;
  /** Employer TDS account number (printed in Part A; absent in a Part-B-only file). Never guessed. */
  employerTan?: string;
  /** Employer address exactly as printed (raw); the confirmation step maps it to city/state. */
  employerAddressText?: string;
  /** Part B 1(e): salary reported from other employer(s), paise. */
  otherEmployerSalary?: number;
  /** Employer address as confirmed by the user (ScheduleS needs city/state). */
  employerAddress?: {
    addrDetail: string;
    cityOrTownOrDistrict: string;
    stateCode: string;
    pinCode?: number;
  };
  /** Employer category as confirmed by the user (not reliably printed on Form 16). */
  natureOfEmployment?: 'CGOV' | 'SGOV' | 'PSU' | 'PE' | 'PESG' | 'PEPS' | 'PEO' | 'OTH';
  /** Employee (deductee) PAN. */
  pan: string;
  /** Financial year derived from the certificate's Assessment Year (AY 2022-23 → '2021-22'). */
  fy: string;
  /** Part B 1(d): gross salary total. */
  grossSalary: number;
  /** Part B 1(a): salary as per section 17(1). */
  salary17_1?: number;
  /** Part B basic salary (s.16(ii) 20% base; excludes allowances, benefits and perquisites). */
  basicSalary?: number;
  /** Part B 1(b): perquisites under section 17(2). */
  perquisites17_2?: number;
  /** Part B 1(c): profits in lieu of salary under section 17(3). */
  profits17_3?: number;
  /** Known section-10 line items with their statutory code; code-less 2(f)/2(g) stays out. */
  section10Items?: Array<{ code: string; amount: number }>;
  /** Part B 2(h): total exemption claimed under section 10 (printed total). */
  exemptTotal: number;
  /** Part B 2(b)+2(c)+2(d): gratuity + commuted pension + leave encashment — exempt in BOTH regimes. */
  exemptRetirement?: number;
  /** Part B 2(a)+2(e)+2(g): LTA + HRA + other allowances — old-regime-only deductions. */
  exemptAllowances?: number;
  /** Part B 16(ii): entertainment allowance claimed (deductible only for CGOV/SGOV/PSU, old regime). */
  entertainmentAllowance?: number;
  /** Part B 16(iii): professional tax (old-regime deduction). */
  professionalTax?: number;
  /** Part B 16(ia): the standard deduction printed on the certificate (informational; the engine applies its own). */
  stdDedCalculated: number;
  /** Part B 10(f): employer NPS 80CCD(2) deductible amount (both regimes, engine caps). */
  employerNps?: number;
  /** Part B Chapter VI-A deductible amounts that the engine consumes (old regime). */
  deductionsOld: {
    '80c'?: number;
    '80ccd_1'?: number;
    '80ccd_1b'?: number;
    '80d'?: number;
    '80dd'?: number;
    '80ddb'?: number;
    '80e'?: number;
    '80ee'?: number;
    '80eea'?: number;
    '80eeb'?: number;
    '80g'?: number;
    '80gga'?: number;
    '80ggc'?: number;
    '80tta_ttb'?: number;
    '80u'?: number;
    other?: number;
  };
  /** Part B 7(a): house-property income already offered for TDS (assembly decides treatment). */
  reportedHouseProperty?: number;
  /** Part B 7(b): other-sources income already offered for TDS (assembly decides treatment). */
  reportedOtherSources?: number;
  /** Part A tax-deducted total; undefined when the document carries no Part A. */
  tds?: number;
  /** Part A amount paid/credited per quarter (Q1..Q4), paise; [] without Part A. */
  salaryByQuarter: number[];
  /** Non-fatal findings (missing Part A, unreadable lines, cross-check drift). Never a guessed total. */
  warnings: string[];
}

/**
 * House-property input as confirmed from the user/Form 12BB. The oracle model is
 * still one type/rent/municipal/interest row; the person's share and the loan
 * rows are applied before those values reach the oracle.
 */
export interface HouseLoanFrag {
  lenderType: 'B' | 'I';
  lenderName: string;
  accountNo: string;
  date: string;
  totalLoan: number;
  outstanding: number;
  interest: number;
  /**
   * Self-occupied only: true = purchase/construction loan (₹2L aggregate
   * cap), false = repair/pre-1999/construction over 5 years (₹30k).
   * Missing with self-occupied interest > 0 is refused, never defaulted.
   */
  qualifiesFor2L?: boolean;
}

export interface HouseCoOwnerFrag {
  name: string;
  /** Optional in the form; when present it must match the PAN pattern. */
  pan?: string;
  sharePercent: number;
}

export interface HousePropertyFrag {
  properties: Array<{
    type: 'self_occupied' | 'let_out' | 'deemed';
    address: {
      addrDetail: string;
      cityOrTownOrDistrict: string;
      stateCode: string;
      countryCode: string;
      pinCode?: number;
    };
    owner: 'SE' | 'MI' | 'SP' | 'OT';
    /** The person's share. The other shares live in `coOwners` and must add to 100. */
    sharePercent: number;
    /** The user's answer to "was the loan for buying or building?" — decides ₹2L or ₹30,000. */
    loanPurpose?: 'buy' | 'other';
    rentReceived: number;
    municipalTaxes: number;
    interestPaid: number;
    /** Not in the oracle model: v1 refuses a non-zero value (D24). */
    rentNotRealized?: number;
    /** Not in the oracle model: v1 refuses a non-zero value (D24). */
    arrears?: number;
    /** The other owners and their shares; the tax math only uses `sharePercent`. */
    coOwners?: HouseCoOwnerFrag[];
    /** Loan-wise detail; the tax math uses the sum of `interest`. */
    loans?: HouseLoanFrag[];
    /** Form 16/prefill single loan; kept for the existing path. */
    loan?: HouseLoanFrag;
  }>;
}

/** HRA worksheet facts (Form 12BB rent + user-confirmed HRA/basic+DA). */
export interface HraFrag {
  placeOfwork: '1' | '2';
  actualHra: number;
  rentPaid: number;
  basic: number;
  da: number;
  /**
   * Commission (paise). Counts in the salary base only when it is a fixed
   * percentage of turnover per the terms of employment (Rule 2A) - the
   * normalizer cannot verify that, so it includes the amount and warns.
   * Omitted = 0. `da` stays required: no undefined-DA branch exists.
   */
  commission?: number;
}

/** Nature codes used by the ITR other-sources schedule. */
export type OtherSourcesNature = 'SAV' | 'IFD' | 'TAX' | 'FAP' | 'DIV' | 'OTH';

/** One confirmed other-income row (AIS / bank certificate / manual). */
export interface OtherSourcesRow {
  nature: OtherSourcesNature;
  amount: number;
  description?: string;
  /**
   * The date the dividend actually reached the person (ISO), when a reader or
   * the person supplied it. Only dividends need it: the Schedule OS Sl.No.10
   * quarterly breakup is checked against the components from real dates.
   */
  receivedOn?: string;
  source: 'ais' | 'bank' | 'manual';
}

export interface OtherSourcesFrag {
  rows: OtherSourcesRow[];
}

/** Itemized Chapter VI-A details for the schedules the engine supports (D32). */
export interface DeductionsFrag {
  section80C?: Array<{ identificationNo: string; amount: number }>;
  section80D?: {
    seniorSelfFamily: 'Y' | 'N' | 'S';
    parentsSenior: 'Y' | 'N' | 'P';
    eligibleAmount: number;
    selfFamilyPremium?: number;
    selfFamilyEligible?: number;
    selfFamilyPreventive?: number;
    parentsPremium?: number;
    parentsEligible?: number;
    parentsPreventive?: number;
    /** Insurer rows read from certificates; each row's amount is paise and must tie to its tier premium. */
    insurers?: Array<{
      tier: 'selfFamily' | 'parents';
      senior: boolean;
      insurerName: string;
      policyNo: string;
      amount: number;
    }>;
  };
  section80E?: Array<{
    lenderType: 'B' | 'I';
    lenderName: string;
    accountNo: string;
    date: string;
    totalLoan: number;
    outstanding: number;
    interest: number;
  }>;
  section80G?: Array<{
    doneeName: string;
    doneePan: string;
    arn?: string;
    address: {
      addrDetail: string;
      cityOrTownOrDistrict: string;
      stateCode: string;
      pinCode: number;
    };
    category: '100' | '50_no_appr' | '100_appr' | '50_appr';
    donationCash: number;
    donationOther: number;
    eligible?: number;
  }>;
  section80DD?: {
    nature: '1' | '2';
    type: '1' | '2';
    dependentType: '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
    dependentPan?: string;
    dependentAadhaar?: string;
    form10IaAck?: string;
    udid?: string;
  };
  section80U?: {
    nature: '1' | '2';
    type: '1' | '2';
    form10IaAck?: string;
    udid?: string;
  };
  section80DDB?: {
    usrType: '1' | '2';
    disease: 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm' | 'n';
    amount: number;
  };
  section80EE?: Array<{
    lenderType: 'B' | 'I';
    lenderName: string;
    accountNo: string;
    date: string;
    totalLoan: number;
    outstanding: number;
    interest: number;
  }>;
  section80EEA?: {
    propertyStampDutyValue: number;
    loans: Array<{
      lenderType: 'B' | 'I';
      lenderName: string;
      accountNo: string;
      date: string;
      totalLoan: number;
      outstanding: number;
      interest: number;
    }>;
  };
  section80EEB?: Array<{
    lenderType: 'B' | 'I';
    lenderName: string;
    accountNo: string;
    date: string;
    totalLoan: number;
    outstanding: number;
    interest: number;
    vehicleRegNo: string;
  }>;
  section80GGC?: Array<{
    donationDate: string;
    donationCash: number;
    donationOther: number;
    eligible: number;
    partyName?: string;
    partyPan?: string;
    refNo?: string;
    ifsc?: string;
  }>;
  section80GGA?: Array<{
    relevantClause: '80GGA2a' | '80GGA2aa' | '80GGA2b' | '80GGA2bb' | '80GGA2c' | '80GGA2cc' | '80GGA2d' | '80GGA2e';
    doneeName: string;
    doneePan: string;
    address: {
      addrDetail: string;
      cityOrTownOrDistrict: string;
      stateCode: string;
      pinCode: number;
    };
    donationCash: number;
    donationOther: number;
    eligible: number;
  }>;
}

/**
 * Regime declaration facts that cannot be derived from the engine's selection.
 * ITR-4 requires `form10IeaEarlierAYOldRegime` (Y/N/NA); ITR-3's IEA fields are optional.
 * When the earlier-year answer is No, ITR-4 also needs the current-year answer (TAX-11):
 * the new-regime side derives it as N, the old-regime side writes these facts.
 */
export interface RegimeFrag {
  form10IeaEarlierAYOldRegime?: 'Y' | 'N' | 'NA';
  /** Current-year Form 10-IEA answer for opting into the old regime (ITR-4, A23 = No only). */
  form10IeaCurrAYOldRegime?: 'Y' | 'N';
  /** 15-digit acknowledgement number of this year's Form 10-IEA; required only when the answer above is Y. */
  form10IeaCurrAckNumber?: string;
  /** Date (YYYY-MM-DD) this year's Form 10-IEA was filed; required only when the answer above is Y. */
  form10IeaCurrDate?: string;
}

/** Identity fields carried by prefill/manual input (Task 11; filled into ITR PersonalInfo by Task 13). */
export interface IdentityFrag {
  pan?: string;
  /** v1 supports resident individuals only; other values are refused. */
  status?: 'I' | 'H';
  residentialStatus?: 'RES' | 'NRI' | 'NOR';
  seventhProvisio139?: 'Y' | 'N';
  name?: { first: string; middle?: string; last: string };
  dob?: string;
  email?: string;
  mobile?: string;
  address?: {
    residenceNo?: string;
    residenceName?: string;
    roadOrStreet?: string;
    localityOrArea?: string;
    cityOrTownOrDistrict?: string;
    stateCode?: string;
    countryCode?: string;
    pinCode?: string;
  };
  banks?: Array<{
    bankName?: string;
    accountNumber: string;
    ifsc: string;
    /** BankDetailType requires it; no default exists, so omission is a loud leftover. */
    accountType?: 'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH';
    useForRefund?: boolean;
  }>;
}

export interface RevisedReturnFrag {
  /** Original return's 15-digit acknowledgement number. */
  originalAckNumber: string;
  /** ISO date the original return was filed (must be <= the revised filing date). */
  originalFiledOn: string;
}

/**
 * Tax payments carried by prefill/manual input (Task 11 → taxes plugin, Task 17).
 * The filing schema's TaxPayment requires bsrCode/date/amount/serial; rows missing
 * bsrCode/serial are display-only and Task 17 must never fabricate them.
 */
export interface TaxPaymentsFrag {
  rows: Array<{
    kind: 'advance' | 'selfAssessment';
    date: string;
    amount: number;
    bsrCode?: string;
    serial?: string;
    source: 'prefill' | 'manual';
  }>;
}

/**
 * Non-salary TDS/TCS rows from prefill (Task 11). Salary TDS is comparison-only
 * (head 'salary'; Task 14 owns TDSonSalaries/ScheduleTDS1 from Form16Summary) —
 * Task 17 writes only head 'other' rows into ScheduleTDS2/ScheduleTCS.
 */
export interface TdsTcsFrag {
  rows: Array<{
    kind: 'tds' | 'tcs';
    head: 'salary' | 'other';
    deductorTan?: string;
    deductorName?: string;
    /** Amount the deductor reported as income (gross basis), paise. */
    grossAmount?: number;
    /** Amount deducted by the deductor, paise. */
    deductedAmount?: number;
    amount: number;
    /** TDS section code from Form 16A/user — required by the TDS schedules (D19). */
    tdsSection?: string;
    /** Financial-year start of the year the tax was deducted (e.g. "2025" for 2025-26). */
    deductedYear?: string;
    /** Financial-year start of the year the tax was collected (e.g. "2025" for 2025-26). */
    collectedYear?: string;
    source: 'prefill' | 'manual';
  }>;
}

/** ScheduleCYLA property names; DTAA and racehorse buckets are v1-cut. */
export type LossCylaHead =
  | 'Salary'
  | 'HP'
  | 'STCG20Per'
  | 'STCG30Per'
  | 'STCGAppRate'
  | 'LTCG12_5Per'
  | 'OthSrcExclRaceHorse'
  | 'BusProfExclSpecProf'
  | 'SpeculativeInc'
  | 'SpecifiedInc';

/** Heads that can carry into ScheduleCFL's summary columns. */
export type LossCflHead =
  | 'HP'
  | 'STCG20Per'
  | 'STCG30Per'
  | 'STCGAppRate'
  | 'LTCG12_5Per'
  | 'BusProfExclSpecProf'
  | 'SpeculativeInc'
  | 'SpecifiedInc';

/** Loss buckets (Task 11 carrier; shape finalized in Task 18). */
export interface LossFrag {
  /** Current-year income under each head, before brought-forward set-off. */
  cylaBuckets: Array<{ head: LossCylaHead; currentYear: number }>;
  /** Brought-forward loss set off under the same head this year. */
  bfla: Array<{ head: LossCylaHead; amount: number }>;
  /** Loss remaining to carry forward, by originating AY. */
  cfl: Array<{ head: LossCflHead; fromAY: string; amount: number; dateOfFiling?: string }>;
  /** ScheduleCFL's required DateOfFiling; Task 24 supplies the pinned filing date. */
  dateOfFiling?: string;
}

export interface Fragments {
  [key: string]: unknown;
  /** Confirmed employer certificates (Task 14A); one entry per employer. */
  form16?: Form16Summary[];
  /** Regime declaration facts that the user must answer (D23). */
  regime?: RegimeFrag;
  /** Raw/confirmed house-property rows (Task 14B). */
  houseProperty?: HousePropertyFrag;
  /** HRA worksheet facts (Task 14B). */
  hra?: HraFrag;
  /** Confirmed other-income rows (Task 14C). */
  otherSources?: OtherSourcesFrag;
  /** Broker P&L rows (Task 9); capGains classifies them, never re-parses money. */
  broker?: BrokerRow[];
  /** Advance/self-assessment tax payment rows (Task 11 → Task 17). */
  taxPayments?: TaxPaymentsFrag;
  /** Non-salary TDS/TCS rows (Task 11 → Task 17). */
  tdsTcs?: TdsTcsFrag;
  /** Current-year / brought-forward / carry-forward loss buckets (Task 18). */
  loss?: LossFrag;
  /** Itemized Chapter VI-A schedules (Task 15A/D32). */
  deductions?: DeductionsFrag;
}

export interface SectionTotals {
  [key: string]: unknown;
}
