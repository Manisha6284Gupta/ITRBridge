import type { PipelineInputs } from '../../core/orchestrator';
import type {
  BrokerAssetClass,
  BrokerRow,
  BrokerSegment,
  DeductionsFrag,
  Form16Summary,
  HousePropertyFrag,
} from '../../modules/types';
import { ageFromDob } from '../../core/age';
import type { ProofResult } from '../../modules/parsers/deductionProof';
import { eligible80G, eligible80TtaTtb } from '../../core/deductions';
import { normalizeHra } from '../../core/hra';
import { sectionIssues } from './checks';
import type { SectionId } from './sections';
import { indiaToday } from '../../core/today';
import { BUSINESS_NATURES } from './businessNatures';
import type { DocumentSlots } from './record';
import { lookupSecurity } from './securities';
import { stateCode } from './states';
import { PREVIOUS_YEAR_END } from '../../modules/engine/constants';

/**
 * What the user typed. Money is integer paise; nothing here is inferred, and an unanswered
 * field stays absent rather than defaulting to zero.
 */
export interface HouseAnswer {
  /** Which property: the home lived in, or one let out. */
  type?: 'self_occupied' | 'let_out';
  rent?: number;
  municipalTaxes?: number;
  interestPaid?: number;
  /** The answer to "was the loan for buying or building?" - it decides the ₹2L / ₹30,000 cap. */
  loanPurpose?: 'buy' | 'other';
  addrDetail?: string;
  city?: string;
  state?: string;
  share?: number;
}

/** One other owner; the rows block handles one, two or more. */
export interface HouseCoOwnerAnswer {
  property?: number;
  name?: string;
  pan?: string;
  share?: number;
}

/** One home loan; the rows block handles several accounts. */
export interface HouseLoanAnswer {
  property?: number;
  lenderType?: 'B' | 'I';
  lenderName?: string;
  accountNo?: string;
  date?: string;
  totalLoan?: number;
  outstanding?: number;
  interest?: number;
  qualifiesFor2L?: 'yes' | 'no';
}

/** One sale, hand-typed or seeded from a broker file. The ISIN is looked up from the name, never asked. */
export interface ShareSaleAnswer {
  name?: string;
  qty?: string;
  buyDate?: string;
  sellDate?: string;
  buyValue?: number;
  sellValue?: number;
  charges?: number;
  /** Broker facts carried without asking: the engine needs them to classify the sale. */
  isin?: string;
  segment?: BrokerSegment;
  assetClass?: BrokerAssetClass;
  /** Transfer taxes, paise. Deductible only when `stt` splits out the non-deductible part. */
  taxes?: number;
  stt?: number;
  /** Per-share 31-Jan-2018 FMV, kept at the broker's four-decimal precision. */
  fmv31Jan2018?: string;
}

/** One 80G donation. */
export interface DonationAnswer {
  doneeName?: string;
  doneePan?: string;
  addrDetail?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  category?: '100' | '50_no_appr' | '100_appr' | '50_appr';
  cash?: number;
  other?: number;
}

/** One TDS credit. An employer's is salary TDS; any other deductor is not. */
export interface TdsRowAnswer {
  deductorName?: string;
  deductorTan?: string;
  /**
   * Which schedule the credit belongs to. An employer's deduction is salary TDS and is written to
   * ScheduleTDS1; everything else goes to ScheduleTDS2. `undefined` means non-salary, which is what
   * a person typing a deductor other than their employer expects.
   */
  head?: 'salary' | 'other';
  /** The schema section code, chosen from the plain-word list on the screen. */
  section?: string;
  grossAmount?: number;
  tdsAmount?: number;
  /** The year the tax was deducted, e.g. "2025-26". */
  year?: string;
}

/** One non-salary income entry. Winnings are a stop, never an option here. */
export interface OtherIncomeRowAnswer {
  kind?: 'savings' | 'fd' | 'dividend' | 'familyPension' | 'taxRefund' | 'other';
  amount?: number;
  /** When a dividend actually arrived (ISO); the fallback for missing reader detail. */
  receivedOn?: string;
}

/** One TCS row from a collector other than an employer. */
export interface TcsRowAnswer {
  collectorName?: string;
  collectorTan?: string;
  grossAmount?: number;
  tcsAmount?: number;
  /** The year the tax was collected, e.g. "2025-26". */
  year?: string;
}

/** One carried-forward loss. The head is the engine's own bucket, shown as plain words. */
export interface LossAnswer {
  head?: 'HP' | 'STCG20Per' | 'LTCG12_5Per' | 'BusProfExclSpecProf';
  /** The assessment year the loss was made in, e.g. "2024-25". */
  fromAy?: string;
  /** The amount still left to carry forward, after anything used this year. */
  amount?: number;
  /** The date that year's return was filed; ScheduleCFL demands it. */
  filedOn?: string;
}

/** One employer under the salary rows. The HRA worksheet and basic+DA stay return-level. */
export interface SalaryRowAnswer {
  employerName?: string;
  employerTan?: string;
  grossSalary?: number;
  tds?: number;
  salary17_1?: number;
  basicSalary?: number;
  perquisites17_2?: number;
  profits17_3?: number;
  exemptions?: number;
  retirementExemptions?: number;
  professionalTax?: number;
  entertainmentAllowance?: number;
  employerNps?: number;
  employerAddress?: string;
  employerCity?: string;
  employerState?: string;
  natureOfEmployment?: 'CGOV' | 'SGOV' | 'PSU' | 'PE' | 'PESG' | 'PEPS' | 'PEO' | 'OTH';
  /** Form 16 section-10 items, kept per employer; hidden from the screen. */
  section10Items?: Array<{ code: string; amount: number }>;
}

export interface ChallanAnswer {
  amount?: number;
  bsrCode?: string;
  serial?: string;
  date?: string;
}

export interface BankRowAnswer {
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  accountType?: 'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH';
  /** False after the number changes; the person must type it again before filing. */
  accountConfirmed?: boolean;
}

export interface ManualAnswers {
  pan?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  dob?: string;
  /** The return cannot pass the schema without a postal address and an email. */
  email?: string;
  mobile?: string;
  residenceNo?: string;
  localityOrArea?: string;
  cityOrTownOrDistrict?: string;
  /** The state's name, chosen from the list; the form's own code is looked up, never typed. */
  state?: string;
  pinCode?: string;
  /** The accounts; the old flat fields below stay readable as one row. */
  bankRows?: BankRowAnswer[];
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankAccountType?: 'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH';
  /** D45: the declaration is typed by the user, never mirrored from the PAN block. */
  fatherName?: string;
  capacity?: 'S' | 'R' | 'K' | 'A' | 'P';
  place?: string;
  /** D1: a revised return needs the original acknowledgement and filing date. */
  revised?: 'yes' | 'no';
  originalAckNumber?: string;
  originalFiledDate?: string;
  /** ITR-3 is the only form whose declaration carries a date; other forms ignore this answer. */
  declarationDate?: string;
  tenIea?: 'Y' | 'N' | 'NA';
  /** TAX-11: this year's Form 10-IEA answer, asked only when the earlier-year answer is No. */
  tenIeaCurrAY?: 'Y' | 'N';
  /** 15-digit acknowledgement number of this year's Form 10-IEA (only when tenIeaCurrAY is Y). */
  tenIeaCurrAck?: string;
  /** Date this year's Form 10-IEA was filed, YYYY-MM-DD (only when tenIeaCurrAY is Y). */
  tenIeaCurrDate?: string;
  /** The employers; the old flat fields below stay readable as one row. */
  salaryRows?: SalaryRowAnswer[];
  employerName?: string;
  /** Employer TDS account number, from Form 16 Part A. */
  employerTan?: string;
  /** Salary as per s.17(1): before benefits and profit in lieu. */
  salary17_1?: number;
  /** Part B basic salary; the s.16(ii) 20% limb. */
  basicSalary?: number;
  /** Benefits and perquisites (s.17(2)). */
  perquisites17_2?: number;
  /** Profit in lieu of salary (s.17(3)). */
  profits17_3?: number;
  employerAddress?: string;
  employerCity?: string;
  /** The employer's state name; the form's code is looked up. */
  employerState?: string;
  /** The form's own list; the screen shows the names. */
  natureOfEmployment?: 'CGOV' | 'SGOV' | 'PSU' | 'PE' | 'PESG' | 'PEPS' | 'PEO' | 'OTH';
  grossSalary?: number;
  /** Tax deducted by this employer, from Form 16 Part A. Zero is a real answer. */
  tds?: number;
  /** Section-10 total from the certificate other than HRA; the retirement part is typed. */
  exemptions?: number;
  retirementExemptions?: number;
  /** One HRA worksheet for the return; the fields are hidden until the gate is yes. */
  hraReceived?: 'yes' | 'no';
  hraActual?: number;
  hraRent?: number;
  hraPlace?: '1' | '2';
  hraCommission?: number;
  /** Old-regime s.16(iii). */
  professionalTax?: number;
  /** Old-regime s.16(ii), government/PSU only. */
  entertainmentAllowance?: number;
  /** Employer NPS 80CCD(2). */
  employerNps?: number;
  /** A seeded Form 16's section-10 items; hidden from the screen. */
  section10Items?: Array<{ code: string; amount: number }>;
  otherIncome?: number;
  dividend?: number;
  /** The kinds of other income; the old two boxes below remain readable as rows. */
  otherRows?: OtherIncomeRowAnswer[];
  nps?: number;
  basicPlusDa?: number;
  advanceRows?: ChallanAnswer[];
  selfAssessmentRows?: ChallanAnswer[];
  advanceTax?: number;
  /** A typed challan needs all three, or the payment cannot be written (the writer skips it). */
  advanceTaxBsr?: string;
  advanceTaxSerial?: string;
  advanceTaxDate?: string;
  selfAssessmentTax?: number;
  selfAssessmentTaxBsr?: string;
  selfAssessmentTaxSerial?: string;
  selfAssessmentTaxDate?: string;
  otherTds?: number;
  /** TDS from deductor other than an employer; one entry per Form 16A. */
  tdsRows?: TdsRowAnswer[];
  /** TCS from a collector; one entry per Form 27D. */
  tcsRows?: TcsRowAnswer[];
  tcs?: number;
  /** The old-regime savings the engine caps today: 80C, 80CCD(1B), 80TTA/80TTB. */
  savings80C?: number;
  savings80Ccd1b?: number;
  savingsInterest?: number;
  /** The seven "does this apply?" gates; stored for a resume, never sent to the engine. */
  savingsHasInvestments?: 'yes' | 'no';
  savingsHasInterest?: 'yes' | 'no';
  savingsHas80D?: 'yes' | 'no';
  savingsHas80DDB?: 'yes' | 'no';
  savingsHas80E?: 'yes' | 'no';
  savingsHasDisability?: 'yes' | 'no';
  savingsHasDonations?: 'yes' | 'no';
  /** 80DDB: the specified disease and its amount, for the tax and the schedule. */
  savings80DdbUserType?: '1' | '2';
  savings80DdbDisease?: 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm' | 'n';
  savings80DdbAmount?: number;
  /** 80D: self/family premium, parents premium, and the senior flags that set the caps. */
  savings80D?: number;
  savings80DSenior?: 'Y' | 'N';
  savings80DParents?: number;
  savings80DParentsSenior?: 'Y' | 'N';
  /** 80DD: dependent with disability. */
  savings80DD?: number;
  savings80DDSeverity?: '1' | '2';
  savings80DDType?: '1' | '2';
  savings80DDRelation?: '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
  savings80DDPan?: string;
  savings80DDUdid?: string;
  /** 80U: the person's own disability. */
  savings80U?: number;
  savings80USeverity?: '1' | '2';
  savings80UType?: '1' | '2';
  savings80UUdid?: string;
  /** 80E: education-loan interest. */
  savings80E?: number;
  savings80ELender?: string;
  savings80EAccount?: string;
  savings80EDate?: string;
  savings80ETotal?: number;
  savings80EOutstanding?: number;
  savings80EType?: 'B' | 'I';
  /** 80G: one entry per donation. */
  donations?: DonationAnswer[];
  /** 44AD/44ADA presumptive business; `books` is refused in plain words. */
  businessKind?: '44AD' | '44ADA' | 'books';
  /** The trade name and the official nature-of-business code (shown as a description). */
  businessName?: string;
  businessNature?: string;
  businessTurnover?: number;
  businessCash?: number;
  businessProfit?: number;
  /** ITR-3 no-accounts balance sheet, typed by hand until the balance-sheet reader exists. */
  noBooksSundryDebtors?: number;
  noBooksSundryCreditors?: number;
  noBooksStockInTrade?: number;
  noBooksCashBalance?: number;
  /** One carried-forward loss from an earlier year. */
  losses?: LossAnswer[];
  /** One entry per property; the rows replace the count as the source of truth. */
  house?: HouseAnswer[];
  /** The other owners of each property; an empty list means 100% yours. */
  houseCoOwners?: HouseCoOwnerAnswer[];
  /** Loan-wise detail for the house properties. */
  houseLoans?: HouseLoanAnswer[];
  /** One entry per sale; the code is looked up from the name. */
  shareSales?: ShareSaleAnswer[];
  houseProperties?: number;
}

/**
 * Every answer name at runtime, so a data file cannot invent one that nothing stores. The Record
 * makes the list exhaustive: a new answer missing here, or a name here that is not an answer,
 * fails the compile.
 */
const ANSWER_KEY_SET: Record<keyof ManualAnswers, true> = {
  pan: true,
  firstName: true,
  middleName: true,
  lastName: true,
  dob: true,
  email: true,
  mobile: true,
  residenceNo: true,
  localityOrArea: true,
  cityOrTownOrDistrict: true,
  state: true,
  pinCode: true,
  bankRows: true,
  bankName: true,
  bankAccountNumber: true,
  bankIfsc: true,
  bankAccountType: true,
  fatherName: true,
  capacity: true,
  place: true,
  revised: true,
  originalAckNumber: true,
  originalFiledDate: true,
  declarationDate: true,
  tenIea: true,
  tenIeaCurrAY: true,
  tenIeaCurrAck: true,
  tenIeaCurrDate: true,
  salaryRows: true,
  employerName: true,
  employerTan: true,
  salary17_1: true,
  basicSalary: true,
  perquisites17_2: true,
  profits17_3: true,
  employerAddress: true,
  employerCity: true,
  employerState: true,
  natureOfEmployment: true,
  grossSalary: true,
  tds: true,
  exemptions: true,
  retirementExemptions: true,
  hraReceived: true,
  hraActual: true,
  hraRent: true,
  hraPlace: true,
  hraCommission: true,
  professionalTax: true,
  entertainmentAllowance: true,
  employerNps: true,
  section10Items: true,
  otherIncome: true,
  dividend: true,
  otherRows: true,
  nps: true,
  basicPlusDa: true,
  advanceRows: true,
  selfAssessmentRows: true,
  advanceTax: true,
  advanceTaxBsr: true,
  advanceTaxSerial: true,
  advanceTaxDate: true,
  selfAssessmentTax: true,
  selfAssessmentTaxBsr: true,
  selfAssessmentTaxSerial: true,
  selfAssessmentTaxDate: true,
  otherTds: true,
  tdsRows: true,
  tcsRows: true,
  tcs: true,
  savings80C: true,
  savings80Ccd1b: true,
  savingsInterest: true,
  savingsHasInvestments: true,
  savingsHasInterest: true,
  savingsHas80D: true,
  savingsHas80DDB: true,
  savingsHas80E: true,
  savingsHasDisability: true,
  savingsHasDonations: true,
  savings80DdbUserType: true,
  savings80DdbDisease: true,
  savings80DdbAmount: true,
  savings80D: true,
  savings80DSenior: true,
  savings80DParents: true,
  savings80DParentsSenior: true,
  savings80DD: true,
  savings80DDSeverity: true,
  savings80DDType: true,
  savings80DDRelation: true,
  savings80DDPan: true,
  savings80DDUdid: true,
  savings80U: true,
  savings80USeverity: true,
  savings80UType: true,
  savings80UUdid: true,
  savings80E: true,
  savings80ELender: true,
  savings80EAccount: true,
  savings80EDate: true,
  savings80ETotal: true,
  savings80EOutstanding: true,
  savings80EType: true,
  donations: true,
  businessKind: true,
  businessName: true,
  businessNature: true,
  businessTurnover: true,
  businessCash: true,
  businessProfit: true,
  noBooksSundryDebtors: true,
  noBooksSundryCreditors: true,
  noBooksStockInTrade: true,
  noBooksCashBalance: true,
  losses: true,
  house: true,
  houseCoOwners: true,
  houseLoans: true,
  shareSales: true,
  houseProperties: true,
};

export const ANSWER_KEYS = Object.keys(ANSWER_KEY_SET) as Array<keyof ManualAnswers>;

export const FILING_FY = '2025-26';

/**
 * The facts the pipeline cannot do without on the manual path: identity, the typed declaration,
 * and the hand-typed certificate. Below this line a compile can only refuse, so the runner does
 * not start one — a half-typed form must never be thrown at the error scene.
 */
const REQUIRED: Array<keyof ManualAnswers> = [
  'pan',
  'firstName',
  'lastName',
  'dob',
  'email',
  'mobile',
  'residenceNo',
  'localityOrArea',
  'cityOrTownOrDistrict',
  'state',
  'pinCode',
  'fatherName',
  'capacity',
  'place',
  'employerName',
  'grossSalary',
];

/** The employer rows, or the old flat salary as one row. An explicit empty list wins. */
export function salaryRowsFromFlat(answers: ManualAnswers): SalaryRowAnswer[] {
  if (answers.salaryRows !== undefined) return answers.salaryRows;
  if (answers.employerName === undefined && answers.grossSalary === undefined) return [];
  return [{
    employerName: answers.employerName,
    employerTan: answers.employerTan,
    grossSalary: answers.grossSalary,
    tds: answers.tds,
    salary17_1: answers.salary17_1,
    basicSalary: answers.basicSalary,
    perquisites17_2: answers.perquisites17_2,
    profits17_3: answers.profits17_3,
    exemptions: answers.exemptions,
    retirementExemptions: answers.retirementExemptions,
    professionalTax: answers.professionalTax,
    entertainmentAllowance: answers.entertainmentAllowance,
    employerNps: answers.employerNps,
    employerAddress: answers.employerAddress,
    employerCity: answers.employerCity,
    employerState: answers.employerState,
    natureOfEmployment: answers.natureOfEmployment,
  }];
}

/** The bank rows, or the old flat bank as one row. An explicit empty list wins. */
export function bankRowsFromFlat(answers: ManualAnswers): BankRowAnswer[] {
  if (answers.bankRows !== undefined) return answers.bankRows;
  if (
    answers.bankName === undefined
    && answers.bankAccountNumber === undefined
    && answers.bankIfsc === undefined
    && answers.bankAccountType === undefined
  ) {
    return [];
  }
  return [{
    bankName: answers.bankName,
    accountNumber: answers.bankAccountNumber,
    ifsc: answers.bankIfsc,
    accountType: answers.bankAccountType,
    accountConfirmed: true,
  }];
}

/** Two rows cannot point to the same account. */
export function bankRowsHaveDuplicates(rows: readonly BankRowAnswer[]): boolean {
  const seen = new Set<string>();
  for (const row of rows) {
    const number = row.accountNumber?.trim();
    if (number === undefined || number === '') continue;
    if (seen.has(number)) return true;
    seen.add(number);
  }
  return false;
}

/** The account-number pattern used by the official CBDT bank schema. */
export function validBankAccountNumber(value: string): boolean {
  return (
    !/^0+$/.test(value) &&
    /^[a-zA-Z0-9]([\/-]?(((\d*[1-9]\d*)*[a-zA-Z\/-])|(\d*[1-9]\d*[a-zA-Z]*))+)*[0-9]*$/.test(value)
  );
}

/** Keep the property total in sync when loan rows are edited. */
export function syncHouseInterestTotals(answers: ManualAnswers): ManualAnswers {
  const loans = answers.houseLoans ?? [];
  if (loans.length === 0 || answers.house === undefined) return answers;
  return {
    ...answers,
    house: answers.house.map((row, index) => ({
      ...row,
      interestPaid: loans
        .filter((loan) => loan.property === index + 1)
        .reduce((sum, loan) => sum + (loan.interest ?? 0), 0),
    })),
  };
}

/**
 * The current-year Form 10-IEA answers belong only beside an earlier-year No (TAX-11).
 * When that answer changes away from No, drop them so their fields cannot stay required
 * on screen for a question that is no longer asked.
 */
export function clearCurrentYearTenIea(answers: ManualAnswers): ManualAnswers {
  if (answers.tenIea === 'N') return answers;
  if (answers.tenIeaCurrAY === undefined && answers.tenIeaCurrAck === undefined && answers.tenIeaCurrDate === undefined) {
    return answers;
  }
  const next = { ...answers };
  delete next.tenIeaCurrAY;
  delete next.tenIeaCurrAck;
  delete next.tenIeaCurrDate;
  return next;
}

/** The About count is the number of cards; drop rows and references beyond it. */
export function trimHouseRows(answers: ManualAnswers, count: number): ManualAnswers {
  const keep = Math.max(0, Math.trunc(count));
  return {
    ...answers,
    house: answers.house?.slice(0, keep),
    houseCoOwners: answers.houseCoOwners?.filter((row) => Number(row.property) <= keep),
    houseLoans: answers.houseLoans?.filter((row) => Number(row.property) <= keep),
  };
}

/** Removing a property shifts later property numbers; invalid old references stay loud. */
export function remapHouseReferences(
  previous: ManualAnswers['house'],
  next: ManualAnswers['house'],
  answers: ManualAnswers,
): ManualAnswers {
  if (previous === undefined || next === undefined || next.length >= previous.length) return answers;
  const removed = previous.findIndex((row) => !next.includes(row));
  if (removed < 0) return answers;
  const remap = (property: number | undefined): number | undefined =>
    property === undefined || property <= removed + 1 ? property : property - 1;
  return {
    ...answers,
    houseCoOwners: answers.houseCoOwners?.map((row) => ({ ...row, property: remap(row.property) })),
    houseLoans: answers.houseLoans?.map((row) => ({ ...row, property: remap(row.property) })),
  };
}

/** The challan rows, or the old flat payment as one row. An explicit empty list wins. */
export function challanRowsFromFlat(
  answers: ManualAnswers,
  kind: 'advance' | 'selfAssessment',
): ChallanAnswer[] {
  const rows = kind === 'advance' ? answers.advanceRows : answers.selfAssessmentRows;
  if (rows !== undefined) return rows;
  const amount = kind === 'advance' ? answers.advanceTax : answers.selfAssessmentTax;
  const bsrCode = kind === 'advance' ? answers.advanceTaxBsr : answers.selfAssessmentTaxBsr;
  const serial = kind === 'advance' ? answers.advanceTaxSerial : answers.selfAssessmentTaxSerial;
  const date = kind === 'advance' ? answers.advanceTaxDate : answers.selfAssessmentTaxDate;
  if (amount === undefined && bsrCode === undefined && serial === undefined && date === undefined) {
    return [];
  }
  return [{ amount, bsrCode, serial, date }];
}

/** The other-income rows, or the old two boxes as rows. An explicit empty list wins. */
export function otherRowsFromFlat(answers: ManualAnswers): OtherIncomeRowAnswer[] {
  if (answers.otherRows !== undefined) return answers.otherRows;
  const rows: OtherIncomeRowAnswer[] = [];
  if (answers.otherIncome !== undefined && answers.otherIncome > 0) {
    rows.push({ kind: 'other', amount: answers.otherIncome });
  }
  if (answers.dividend !== undefined && answers.dividend > 0) {
    rows.push({ kind: 'dividend', amount: answers.dividend });
  }
  return rows;
}

export function readyToCompile(answers: ManualAnswers): boolean {
  if (answers.revised === 'yes') {
    if (answers.originalAckNumber === undefined || !/^\d{15}$/.test(answers.originalAckNumber)) return false;
    if (answers.originalFiledDate === undefined || answers.originalFiledDate.trim() === '') return false;
  }
  return REQUIRED.every((field) => {
    const value = answers[field];
    if (value === undefined || value === null) return false;
    return typeof value !== 'string' || value.trim() !== '';
  });
}

function positive(value: number | undefined): number | undefined {
  return value === undefined ? undefined : value;
}

/** The compile-time guard: the same list the section screen shows, so the two cannot drift. */
function firstIssue(id: SectionId, answers: ManualAnswers): void {
  const issue = sectionIssues(id, answers)[0];
  if (issue !== undefined) throw new Error(issue.message);
}

function mapHouseProperty(answers: ManualAnswers): HousePropertyFrag {
  firstIssue('house', answers);
  const house = answers.house ?? [];
  const coByProperty = new Map<number, HouseCoOwnerAnswer[]>();
  (answers.houseCoOwners ?? []).forEach((row) => {
    coByProperty.set(row.property as number, [...(coByProperty.get(row.property as number) ?? []), row]);
  });
  const loansByProperty = new Map<number, HouseLoanAnswer[]>();
  (answers.houseLoans ?? []).forEach((row) => {
    loansByProperty.set(row.property as number, [...(loansByProperty.get(row.property as number) ?? []), row]);
  });

  return {
    properties: house.map((row, index) => {
      const number = index + 1;
      const coRows = coByProperty.get(number) ?? [];
      const coOwners = coRows.map((co) => {
        const name = co.name!.trim();
        const pan = co.pan?.trim().toUpperCase();
        return {
          name,
          ...(pan === undefined || pan === '' ? {} : { pan }),
          sharePercent: co.share as number,
        };
      });

      const sharePercent = row.share ?? 100;

      const loanRows = loansByProperty.get(number) ?? [];
      const loans = loanRows.map((loan) => {
        return {
          lenderType: loan.lenderType as 'B' | 'I',
          lenderName: loan.lenderName!.trim(),
          accountNo: loan.accountNo!.trim(),
          date: loan.date!,
          totalLoan: loan.totalLoan as number,
          outstanding: loan.outstanding as number,
          interest: loan.interest as number,
          ...(loan.qualifiesFor2L === undefined
            ? {}
            : { qualifiesFor2L: loan.qualifiesFor2L === 'yes' }),
        };
      });
      const loanInterest = loans.reduce((sum, loan) => sum + loan.interest, 0);

      return {
        type: row.type as 'self_occupied' | 'let_out',
        address: {
          addrDetail: row.addrDetail ?? '',
          cityOrTownOrDistrict: row.city ?? '',
          stateCode: row.state === undefined ? '' : stateCode(row.state),
          countryCode: '91',
        },
        owner: 'SE',
        sharePercent,
        ...(coOwners.length === 0 ? {} : { coOwners }),
        ...(loans.length === 0 ? {} : { loans }),
        rentReceived: row.rent ?? 0,
        municipalTaxes: row.municipalTaxes ?? 0,
        interestPaid: loans.length > 0 ? loanInterest : (row.interestPaid ?? 0),
        ...(row.type === 'self_occupied' && loans.length === 0 && row.loanPurpose !== undefined
          ? { loanPurpose: row.loanPurpose }
          : {}),
      };
    }),
  };
}

/**
 * Answers → pipeline inputs. The manual path is a first-class filing route, so it carries the
 * same facts a document would: identity, a hand-typed certificate, deduction facts with their
 * base, credit rows and the declaration the schema demands.
 */export function buildManualInputs(
  answers: ManualAnswers,
  today: string = indiaToday(),
  documents?: DocumentSlots,
): PipelineInputs {
  const inputs: PipelineInputs = { today };

  if (documents?.form16 !== undefined && documents.form16.length > 0) {
    inputs.form16 = documents.form16.map((slot) => slot.summary as Form16Summary);
  }
  if (documents?.broker !== undefined && documents.broker.length > 0) {
    inputs.brokerRows = documents.broker.flatMap((slot) => slot.rows as BrokerRow[]);
  }
  if (documents?.prefill !== undefined) inputs.prefill = documents.prefill.raw as object;

  firstIssue('details', answers);
  const identity: NonNullable<PipelineInputs['manualIdentity']> = {};
  if (answers.pan !== undefined) identity.pan = answers.pan;
  if (answers.dob !== undefined) identity.dob = answers.dob;
  if (answers.firstName !== undefined && answers.lastName !== undefined) {
    identity.name = {
      first: answers.firstName,
      ...(answers.middleName === undefined ? {} : { middle: answers.middleName }),
      last: answers.lastName,
    };
  }
  if (answers.email !== undefined) identity.email = answers.email;
  if (answers.mobile !== undefined) identity.mobile = answers.mobile;
  const address: NonNullable<NonNullable<PipelineInputs['manualIdentity']>['address']> = {};
  if (answers.residenceNo !== undefined) address.residenceNo = answers.residenceNo;
  if (answers.localityOrArea !== undefined) address.localityOrArea = answers.localityOrArea;
  if (answers.cityOrTownOrDistrict !== undefined) {
    address.cityOrTownOrDistrict = answers.cityOrTownOrDistrict;
  }
  if (answers.state !== undefined) address.stateCode = stateCode(answers.state);
  if (answers.pinCode !== undefined) address.pinCode = answers.pinCode;
  if (Object.keys(address).length > 0) {
    // v1 is resident-only (IdentityFrag), so the country is not a question anyone has to answer.
    identity.address = { ...address, countryCode: address.countryCode ?? '91' };
  }
  const bankRows = bankRowsFromFlat(answers);
  if (bankRows.length > 0) {
    identity.banks = bankRows.map((row, index) => ({
      bankName: row.bankName!,
      accountNumber: row.accountNumber!,
      ifsc: row.ifsc!,
      accountType: row.accountType!,
      useForRefund: index === 0,
    }));
  }
  if (Object.keys(identity).length > 0) inputs.manualIdentity = identity;

  if (answers.revised === 'yes') {
    inputs.revisedReturn = {
      originalAckNumber: answers.originalAckNumber!,
      originalFiledOn: answers.originalFiledDate!,
    };
  }

  if (answers.fatherName !== undefined && answers.capacity !== undefined && answers.place !== undefined) {
    inputs.verification = {
      fatherName: answers.fatherName,
      capacity: answers.capacity,
      place: answers.place,
      ...(answers.declarationDate === undefined ? {} : { date: answers.declarationDate }),
    };
  }

  if (answers.tenIea !== undefined) {
    inputs.regimeAnswer = {
      form10IeaEarlierAYOldRegime: answers.tenIea,
      // TAX-11: the current-year facts belong beside an earlier-year No only; anything
      // typed for another answer is never carried into the return.
      ...(answers.tenIea === 'N' && answers.tenIeaCurrAY !== undefined
        ? {
            form10IeaCurrAYOldRegime: answers.tenIeaCurrAY,
            ...(answers.tenIeaCurrAY === 'Y' && answers.tenIeaCurrAck !== undefined
              ? { form10IeaCurrAckNumber: answers.tenIeaCurrAck }
              : {}),
            ...(answers.tenIeaCurrAY === 'Y' && answers.tenIeaCurrDate !== undefined
              ? { form10IeaCurrDate: answers.tenIeaCurrDate }
              : {}),
          }
        : {}),
    };
  }

  const salaryRows = salaryRowsFromFlat(answers);
  if (salaryRows.length > 0) {
    firstIssue('salary', answers);
    const pan = answers.pan!;
    const hra = answers.hraReceived === 'yes'
      ? {
          placeOfwork: answers.hraPlace ?? '2',
          actualHra: answers.hraActual ?? 0,
          rentPaid: answers.hraRent ?? 0,
          basic: answers.basicPlusDa ?? 0,
          da: 0 as const,
          ...(answers.hraCommission === undefined ? {} : { commission: answers.hraCommission }),
        }
      : undefined;
    const hraExempt = hra === undefined ? 0 : normalizeHra(hra).exempt;
    const certificates = salaryRows.map((row, index) => {
      const hraPart = index === 0 ? hraExempt : 0;
      const exemptTotal = (row.exemptions ?? 0) + hraPart;
      const exemptRetirement = row.retirementExemptions ?? 0;
      const seeded = row.section10Items
        ?? (index === 0 ? answers.section10Items ?? [] : []);
      const section10Items = [
        ...seeded.filter((item) => !(hraPart > 0 && item.code === '10(13A)')),
        ...(hraPart > 0 ? [{ code: '10(13A)', amount: hraPart }] : []),
      ];
      return {
        employerName: row.employerName!,
        pan,
        fy: FILING_FY,
        grossSalary: row.grossSalary!,
        ...(row.employerTan === undefined ? {} : { employerTan: row.employerTan }),
        ...(row.tds === undefined ? {} : { tds: row.tds }),
        ...(row.salary17_1 === undefined ? {} : { salary17_1: row.salary17_1 }),
        ...(row.basicSalary === undefined ? {} : { basicSalary: row.basicSalary }),
        ...(row.perquisites17_2 === undefined ? {} : { perquisites17_2: row.perquisites17_2 }),
        ...(row.profits17_3 === undefined ? {} : { profits17_3: row.profits17_3 }),
        ...(row.employerAddress !== undefined
        && row.employerCity !== undefined
        && row.employerState !== undefined
          ? {
              employerAddress: {
                addrDetail: row.employerAddress,
                cityOrTownOrDistrict: row.employerCity,
                stateCode: stateCode(row.employerState),
              },
            }
          : {}),
        ...(row.natureOfEmployment === undefined
          ? {}
          : { natureOfEmployment: row.natureOfEmployment }),
        ...(row.professionalTax === undefined ? {} : { professionalTax: row.professionalTax }),
        ...(row.entertainmentAllowance === undefined
          ? {}
          : { entertainmentAllowance: row.entertainmentAllowance }),
        ...(row.employerNps === undefined ? {} : { employerNps: row.employerNps }),
        ...(section10Items.length === 0 ? {} : { section10Items }),
        // The split decides old-regime deductibility, so the retirement part is the user's answer
        // and the remainder is allowance — never all one bucket.
        exemptTotal,
        exemptRetirement,
        exemptAllowances: exemptTotal - exemptRetirement,
        stdDedCalculated: 0,
        deductionsOld: {},
        salaryByQuarter: [],
        warnings: [],
      } satisfies Form16Summary;
    });
    inputs.manualCertificate = certificates.length === 1 ? certificates[0] : certificates;
    if (hra !== undefined) inputs.hra = hra;
  }

  const manual: NonNullable<PipelineInputs['manual']> = {};
  firstIssue('other', answers);
  const otherRows = otherRowsFromFlat(answers);
  const natureOf: Record<
    NonNullable<OtherIncomeRowAnswer['kind']>,
    NonNullable<PipelineInputs['otherSources']>['rows'][number]['nature']
  > = {
    savings: 'SAV',
    fd: 'IFD',
    dividend: 'DIV',
    familyPension: 'FAP',
    taxRefund: 'TAX',
    other: 'OTH',
  };
  let otherIncome = 0;
  let dividend = 0;
  let familyPension = 0;
  const sourceRows: NonNullable<PipelineInputs['otherSources']>['rows'] = [];
  for (const row of otherRows) {
    const amount = positive(row.amount);
    if (row.kind === undefined || amount === undefined) continue;
    if (row.kind === 'dividend') dividend += amount;
    else if (row.kind === 'familyPension') familyPension += amount;
    else otherIncome += amount;
    sourceRows.push({
      nature: natureOf[row.kind],
      amount,
      source: 'manual',
      ...(row.kind === 'dividend' && row.receivedOn !== undefined ? { receivedOn: row.receivedOn } : {}),
    });
  }
  if (otherIncome > 0) manual.otherIncome = otherIncome;
  if (dividend > 0) manual.dividend = dividend;
  if (familyPension > 0) manual.familyPension = familyPension;

  // The engine taxes the head from the scalar and writes the schedule from the rows, so the two
  // must come from the same answers. Rows alone are invisible; a scalar alone refuses (R2).
  if (sourceRows.length > 0) inputs.otherSources = { rows: sourceRows };

  if (answers.shareSales !== undefined && answers.shareSales.length > 0) {
    const manualRows = answers.shareSales.map((row) => {
      const name = row.name!.trim();
      const security = lookupSecurity(row.isin ?? name) ?? lookupSecurity(name);
      const symbol = security?.symbol ?? name;
      // The schedule needs a code, the app may not ask for one; the section check refuses a name
      // that cannot be looked up, so a guess never reaches the writer.
      const isin = security?.isin ?? row.isin!;
      const rupees = (paise: number): string => (paise / 100).toFixed(2);
      const buy = row.buyValue ?? 0;
      const sell = row.sellValue ?? 0;
      const charges = row.charges ?? 0;
      return {
        symbol,
        segment: row.segment ?? ('EQ_DELIVERY' as const),
        ...(row.assetClass === undefined ? {} : { assetClass: row.assetClass }),
        qty: row.qty ?? '0',
        buy_value: rupees(buy),
        sell_value: rupees(sell),
        brokerage: rupees(charges),
        taxes: rupees(row.taxes ?? 0),
        ...(row.stt === undefined ? {} : { stt: rupees(row.stt) }),
        pnl: rupees(sell - buy - charges),
        isin,
        ...(row.fmv31Jan2018 === undefined ? {} : { fmv31Jan2018: row.fmv31Jan2018 }),
        ...(row.buyDate === undefined ? {} : { buyDate: row.buyDate }),
        ...(row.sellDate === undefined ? {} : { sellDate: row.sellDate }),
      };
    });
    inputs.brokerRows = [...(inputs.brokerRows ?? []), ...manualRows];
  }
  const nps = positive(answers.nps);
  const basicPlusDa = positive(answers.basicPlusDa);
  const deductionsOld: Record<string, number> = {};
  if (basicPlusDa !== undefined) manual.basicPlusDa = basicPlusDa;
  const npsRows = salaryRows.filter((row) => (row.employerNps ?? 0) > 0);
  if (npsRows.length > 0) {
    // Unknown must stay undefined: the old-regime engine then applies the 10% fallback with its
    // loud "category unknown" warning. False would silence it.
    const unknownNature = npsRows.some((row) => row.natureOfEmployment === undefined);
    if (!unknownNature) {
      manual.employerNpsGovernment = npsRows.every(
        (row) => row.natureOfEmployment === 'CGOV' || row.natureOfEmployment === 'SGOV',
      );
    }
  }
  if (nps !== undefined) deductionsOld['80ccd_1'] = nps;
  const savings80C = positive(answers.savings80C);
  if (savings80C !== undefined) deductionsOld['80c'] = savings80C;
  const savings80Ccd1b = positive(answers.savings80Ccd1b);
  if (savings80Ccd1b !== undefined) deductionsOld['80ccd_1b'] = savings80Ccd1b;
  const savingsInterest = positive(answers.savingsInterest);
  if (savingsInterest !== undefined && answers.dob !== undefined) {
    // P2.1-FIX-01: the engine sees the eligible amount, not the raw answer — the
    // form writer caps the same claim by age, and the raw figure breaks the totals
    // tie. Age band at the previous-year end, the same band the engine slabs use.
    deductionsOld['80tta_ttb'] = eligible80TtaTtb(
      savingsInterest,
      ageFromDob(answers.dob, PREVIOUS_YEAR_END),
    );
  }

  firstIssue('savings', answers);
  const detail: DeductionsFrag = {};

  const d80 = positive(answers.savings80D) ?? 0;
  const d80Parents = positive(answers.savings80DParents) ?? 0;
  if (answers.savings80D !== undefined || answers.savings80DParents !== undefined) {
    const selfCap = answers.savings80DSenior === 'Y' ? 5_000_000 : 2_500_000;
    const parentsCap = answers.savings80DParentsSenior === 'Y' ? 5_000_000 : 2_500_000;
    const eligible80D = Math.min(d80, selfCap) + Math.min(d80Parents, parentsCap);
    // The tax math and the schedule use one number: the tier-capped eligible amount.
    deductionsOld['80d'] = eligible80D;
    detail.section80D = {
      seniorSelfFamily: answers.savings80DSenior ?? 'N',
      parentsSenior: answers.savings80DParentsSenior ?? 'N',
      eligibleAmount: eligible80D,
      ...(answers.savings80D === undefined ? {} : { selfFamilyPremium: d80 }),
      ...(answers.savings80DParents === undefined ? {} : { parentsPremium: d80Parents }),
    };
  }

  // Reader-first detail: rows are composed only from what the dropped papers printed. A proof
  // without its printed number contributes nothing, and an insurer row is placed only where the
  // person's own tier answers put it — never guessed.
  const readProofs = (documents?.deductions ?? []).flatMap((slot) => slot.proofs) as unknown as ProofResult[];
  const read80C = readProofs
    .filter((proof) => proof.section === '80C' && proof.identificationNo && proof.amount !== undefined)
    .map((proof) => ({ identificationNo: proof.identificationNo!, amount: proof.amount! }));
  if (read80C.length > 0) detail.section80C = read80C;

  if (detail.section80D) {
    const selfAnswered = answers.savings80D !== undefined;
    const parentsAnswered = answers.savings80DParents !== undefined;
    const insurers: NonNullable<NonNullable<DeductionsFrag['section80D']>['insurers']> = [];
    for (const proof of readProofs) {
      if (
        proof.section !== '80D' || proof.insurerName === undefined
        || proof.policyNo === undefined || proof.amount === undefined
      ) {
        continue;
      }
      // Only a single answered tier places the row: with both answered the paper does not say
      // which tier it belongs to, so composing nothing lets the writer block loudly instead.
      let tier: 'selfFamily' | 'parents' | undefined;
      if (selfAnswered && !parentsAnswered) tier = 'selfFamily';
      else if (parentsAnswered && !selfAnswered) tier = 'parents';
      if (tier === undefined) continue;
      insurers.push({
        tier,
        senior: tier === 'selfFamily'
          ? answers.savings80DSenior === 'Y'
          : answers.savings80DParentsSenior === 'Y',
        insurerName: proof.insurerName,
        policyNo: proof.policyNo,
        amount: proof.amount,
      });
    }
    if (insurers.length > 0) detail.section80D.insurers = insurers;
  }

  if (answers.savings80DdbAmount !== undefined) {
    deductionsOld['80ddb'] = answers.savings80DdbAmount;
    detail.section80DDB = {
      usrType: answers.savings80DdbUserType!,
      disease: answers.savings80DdbDisease!,
      amount: answers.savings80DdbAmount,
    };
  }

  if (answers.savings80DD !== undefined) {
    deductionsOld['80dd'] = answers.savings80DD;
    if (
      answers.savings80DDSeverity !== undefined
      && answers.savings80DDType !== undefined
      && answers.savings80DDRelation !== undefined
    ) {
      detail.section80DD = {
        nature: answers.savings80DDSeverity,
        type: answers.savings80DDType,
        dependentType: answers.savings80DDRelation,
        ...(answers.savings80DDPan === undefined ? {} : { dependentPan: answers.savings80DDPan }),
        ...(answers.savings80DDUdid === undefined ? {} : { udid: answers.savings80DDUdid }),
      };
    }
  }

  if (answers.savings80U !== undefined) {
    deductionsOld['80u'] = answers.savings80U;
    if (answers.savings80USeverity !== undefined && answers.savings80UType !== undefined) {
      detail.section80U = {
        nature: answers.savings80USeverity,
        type: answers.savings80UType,
        ...(answers.savings80UUdid === undefined ? {} : { udid: answers.savings80UUdid }),
      };
    }
  }

  if (answers.savings80E !== undefined) {
    deductionsOld['80e'] = answers.savings80E;
    if (
      answers.savings80ELender !== undefined
      && answers.savings80EAccount !== undefined
      && answers.savings80EDate !== undefined
      && answers.savings80ETotal !== undefined
      && answers.savings80EOutstanding !== undefined
    ) {
      detail.section80E = [
        {
          lenderType: answers.savings80EType ?? 'B',
          lenderName: answers.savings80ELender,
          accountNo: answers.savings80EAccount,
          date: answers.savings80EDate,
          totalLoan: answers.savings80ETotal,
          outstanding: answers.savings80EOutstanding,
          interest: answers.savings80E,
        },
      ];
    }
  }

  if (answers.donations !== undefined && answers.donations.length > 0) {
    const gifts = answers.donations.filter(
      (row) => (row.cash ?? 0) + (row.other ?? 0) > 0,
    );
    if (gifts.length > 0) {
      detail.section80G = gifts.map((row) => ({
        doneeName: row.doneeName!,
        doneePan: row.doneePan!,
        address: {
          addrDetail: row.addrDetail!,
          cityOrTownOrDistrict: row.city!,
          stateCode: stateCode(row.state!),
          pinCode: Number(row.pinCode),
        },
        category: row.category!,
        donationCash: row.cash ?? 0,
        donationOther: row.other ?? 0,
      }));
      // The tax math and the schedule use one number: the eligible donation after the cash cap.
      deductionsOld['80g'] = eligible80G(detail.section80G).total;
    }
  }

  if (answers.businessKind !== undefined) {
    firstIssue('business', answers);
    const cash = answers.businessCash ?? 0;
    const name = answers.businessName!.trim();
    const nature = BUSINESS_NATURES.find((row) => row.code === answers.businessNature)!;
    manual.presumptive = {
      applicable: true,
      section: answers.businessKind as '44AD' | '44ADA',
      turnover: answers.businessTurnover!,
      profit: answers.businessProfit!,
      cashShare: cash,
      businessName: name,
      businessNatureCode: nature.code,
      noBooksSundryDebtors: answers.noBooksSundryDebtors,
      noBooksSundryCreditors: answers.noBooksSundryCreditors,
      noBooksStockInTrade: answers.noBooksStockInTrade,
      noBooksCashBalance: answers.noBooksCashBalance,
    };
  }

  if (Object.keys(deductionsOld).length > 0) manual.deductionsOld = deductionsOld;
  if (Object.keys(detail).length > 0) inputs.deductionsDetail = detail;

  if (Object.keys(manual).length > 0) inputs.manual = manual;

  if (answers.losses !== undefined && answers.losses.length > 0) {
    firstIssue('losses', answers);
    const rows = answers.losses.map((row) => {
      return {
        head: row.head!,
        fromAY: row.fromAy!,
        amount: row.amount!,
        dateOfFiling: row.filedOn!,
      };
    });
    inputs.loss = { cylaBuckets: [], bfla: [], cfl: rows };
  }

  firstIssue('paid', answers);
  const payments: NonNullable<NonNullable<PipelineInputs>['taxPayments']>['rows'] = [];
  const payment = (kind: 'advance' | 'selfAssessment', rows: ChallanAnswer[]): void => {
    rows.forEach((row) => {
      payments.push({
        kind,
        date: row.date!,
        amount: row.amount!,
        bsrCode: row.bsrCode!,
        serial: row.serial!,
        source: 'manual',
      });
    });
  };
  payment('advance', challanRowsFromFlat(answers, 'advance'));
  payment('selfAssessment', challanRowsFromFlat(answers, 'selfAssessment'));
  if (payments.length > 0) inputs.taxPayments = { rows: payments };

  const credits: NonNullable<NonNullable<PipelineInputs>['tdsTcs']>['rows'] = [];
  (answers.tdsRows ?? []).forEach((row) => {
    const { deductorName, deductorTan, head, section, grossAmount, tdsAmount, year } = row;
    credits.push({
      kind: 'tds',
      // An employer's credit is salary TDS and belongs on ScheduleTDS1. Writing it as `other` put
      // the same tax on ScheduleTDS2 as well, so the two schedules contradicted the certificates.
      head: head === 'salary' ? 'salary' : 'other',
      deductorTan: deductorTan!,
      deductorName: deductorName!,
      grossAmount: grossAmount!,
      amount: tdsAmount!,
      tdsSection: section!,
      deductedYear: year!.slice(0, 4),
      source: 'manual',
    });
  });
  (answers.tcsRows ?? []).forEach((row) => {
    const { collectorName, collectorTan, grossAmount, tcsAmount, year } = row;
    credits.push({
      kind: 'tcs',
      head: 'other',
      deductorTan: collectorTan!,
      deductorName: collectorName!,
      grossAmount: grossAmount!,
      amount: tcsAmount!,
      collectedYear: year!.slice(0, 4),
      source: 'manual',
    });
  });
  if (credits.length > 0) inputs.tdsTcs = { rows: credits };

  if (answers.house !== undefined && answers.house.length > 0) {
    inputs.houseProperty = mapHouseProperty(answers);
    // The rows are the source of truth once they exist; the facts-screen count cannot disagree.
    inputs.hpCount = answers.house.length;
  } else if (answers.houseProperties !== undefined) {
    inputs.hpCount = answers.houseProperties;
  }

  return inputs;
}
