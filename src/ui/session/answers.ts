import type { PipelineInputs } from '../../core/orchestrator';
import type { BrokerRow, Form16Summary } from '../../modules/types';
import type { DocumentSlots } from './record';
import { lookupSecurity } from './securities';
import { stateCode } from './states';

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
  /** The answer to "was the loan for buying or building?" — it decides the ₹2L / ₹30,000 cap. */
  loanPurpose?: 'buy' | 'other';
  addrDetail?: string;
  city?: string;
  state?: string;
  share?: number;
}

/** One sale, hand-typed. The ISIN is looked up from the name, never asked. */
export interface ShareSaleAnswer {
  name?: string;
  qty?: string;
  buyDate?: string;
  sellDate?: string;
  buyValue?: number;
  sellValue?: number;
  charges?: number;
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
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankAccountType?: 'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH';
  /** D45: the declaration is typed by the user, never mirrored from the PAN block. */
  fatherName?: string;
  capacity?: 'S' | 'R' | 'K' | 'A' | 'P';
  place?: string;
  tenIea?: 'Y' | 'N' | 'NA';
  employerName?: string;
  /** Salary as per s.17(1): before benefits and profit in lieu. */
  salary17_1?: number;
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
  /** Section-10 total from the certificate; the retirement part is typed, the rest is allowance. */
  exemptions?: number;
  retirementExemptions?: number;
  otherIncome?: number;
  dividend?: number;
  nps?: number;
  basicPlusDa?: number;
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
  tcs?: number;
  /** The old-regime savings the engine caps today: 80C, 80CCD(1B), 80TTA/80TTB. */
  savings80C?: number;
  savings80Ccd1b?: number;
  savingsInterest?: number;
  /** One entry per property; the rows replace the count as the source of truth. */
  house?: HouseAnswer[];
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
  bankName: true,
  bankAccountNumber: true,
  bankIfsc: true,
  bankAccountType: true,
  fatherName: true,
  capacity: true,
  place: true,
  tenIea: true,
  employerName: true,
  salary17_1: true,
  perquisites17_2: true,
  profits17_3: true,
  employerAddress: true,
  employerCity: true,
  employerState: true,
  natureOfEmployment: true,
  grossSalary: true,
  exemptions: true,
  retirementExemptions: true,
  otherIncome: true,
  dividend: true,
  nps: true,
  basicPlusDa: true,
  advanceTax: true,
  advanceTaxBsr: true,
  advanceTaxSerial: true,
  advanceTaxDate: true,
  selfAssessmentTax: true,
  selfAssessmentTaxBsr: true,
  selfAssessmentTaxSerial: true,
  selfAssessmentTaxDate: true,
  otherTds: true,
  tcs: true,
  savings80C: true,
  savings80Ccd1b: true,
  savingsInterest: true,
  house: true,
  shareSales: true,
  houseProperties: true,
};

export const ANSWER_KEYS = Object.keys(ANSWER_KEY_SET) as Array<keyof ManualAnswers>;

const FILING_FY = '2025-26';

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

export function readyToCompile(answers: ManualAnswers): boolean {
  return REQUIRED.every((field) => {
    const value = answers[field];
    if (value === undefined || value === null) return false;
    return typeof value !== 'string' || value.trim() !== '';
  });
}

function positive(value: number | undefined): number | undefined {
  return value === undefined ? undefined : value;
}

/**
 * Answers → pipeline inputs. The manual path is a first-class filing route, so it carries the
 * same facts a document would: identity, a hand-typed certificate, deduction facts with their
 * base, credit rows and the declaration the schema demands.
 */export function buildManualInputs(
  answers: ManualAnswers,
  today: string = new Date().toISOString().slice(0, 10),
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
  if (answers.bankAccountNumber !== undefined && answers.bankIfsc !== undefined) {
    identity.banks = [
      {
        accountNumber: answers.bankAccountNumber,
        ifsc: answers.bankIfsc,
        ...(answers.bankName === undefined ? {} : { bankName: answers.bankName }),
        ...(answers.bankAccountType === undefined
          ? {}
          : { accountType: answers.bankAccountType }),
        useForRefund: true,
      },
    ];
  }
  if (Object.keys(identity).length > 0) inputs.manualIdentity = identity;

  if (answers.fatherName !== undefined && answers.capacity !== undefined && answers.place !== undefined) {
    inputs.verification = {
      fatherName: answers.fatherName,
      capacity: answers.capacity,
      place: answers.place,
    };
  }

  if (answers.tenIea !== undefined) {
    inputs.regimeAnswer = { form10IeaEarlierAYOldRegime: answers.tenIea };
  }

  if (answers.employerName !== undefined && answers.grossSalary !== undefined && answers.pan !== undefined) {
    const exemptTotal = answers.exemptions ?? 0;
    const exemptRetirement = answers.retirementExemptions ?? 0;
    if (exemptRetirement > exemptTotal) {
      throw new Error('Retirement exemptions cannot exceed the section-10 total.');
    }
    const certificate: Form16Summary = {
      employerName: answers.employerName,
      pan: answers.pan,
      fy: FILING_FY,
      grossSalary: answers.grossSalary,
      ...(answers.salary17_1 === undefined ? {} : { salary17_1: answers.salary17_1 }),
      ...(answers.perquisites17_2 === undefined
        ? {}
        : { perquisites17_2: answers.perquisites17_2 }),
      ...(answers.profits17_3 === undefined ? {} : { profits17_3: answers.profits17_3 }),
      ...(answers.employerAddress !== undefined
      && answers.employerCity !== undefined
      && answers.employerState !== undefined
        ? {
            employerAddress: {
              addrDetail: answers.employerAddress,
              cityOrTownOrDistrict: answers.employerCity,
              stateCode: stateCode(answers.employerState),
            },
          }
        : {}),
      ...(answers.natureOfEmployment === undefined
        ? {}
        : { natureOfEmployment: answers.natureOfEmployment }),
      // The split decides old-regime deductibility, so the retirement part is the user's answer
      // and the remainder is allowance — never all one bucket.
      exemptTotal,
      exemptRetirement,
      exemptAllowances: exemptTotal - exemptRetirement,
      stdDedCalculated: 0,
      deductionsOld: {},
      salaryByQuarter: [],
      warnings: [],
    };
    inputs.manualCertificate = certificate;
  }

  const manual: NonNullable<PipelineInputs['manual']> = {};
  const otherIncome = positive(answers.otherIncome);
  const dividend = positive(answers.dividend);
  if (otherIncome !== undefined) manual.otherIncome = otherIncome;
  if (dividend !== undefined) manual.dividend = dividend;

  // The engine taxes the head from the scalar and writes the schedule from the rows, so the two
  // must come from the same answers. Rows alone are invisible; a scalar alone refuses (R2).
  const otherRows: NonNullable<PipelineInputs['otherSources']>['rows'] = [];
  if (otherIncome !== undefined && otherIncome !== 0) {
    otherRows.push({ nature: 'OTH', amount: otherIncome, source: 'manual' });
  }
  if (dividend !== undefined && dividend !== 0) {
    otherRows.push({ nature: 'DIV', amount: dividend, source: 'manual' });
  }
  if (otherRows.length > 0) inputs.otherSources = { rows: otherRows };

  if (answers.shareSales !== undefined && answers.shareSales.length > 0) {
    const manualRows = answers.shareSales.map((row, index) => {
      const name = row.name?.trim();
      if (name === undefined || name === '') {
        throw new Error(`Share sale ${index + 1} needs the share or fund name.`);
      }
      const security = lookupSecurity(name);
      if (security === undefined) {
        // The schedule needs a code, the app may not ask for one, and a guess would be worse
        // than a refusal: name the row and stop.
        throw new Error(
          `Share sale ${index + 1}: "${name}" is not in the securities list, so its ISIN cannot be looked up. Correct the name or remove the row.`,
        );
      }
      const rupees = (paise: number): string => (paise / 100).toFixed(2);
      const buy = row.buyValue ?? 0;
      const sell = row.sellValue ?? 0;
      const charges = row.charges ?? 0;
      return {
        symbol: security.symbol,
        segment: 'EQ_DELIVERY' as const,
        qty: row.qty ?? '0',
        buy_value: rupees(buy),
        sell_value: rupees(sell),
        brokerage: rupees(charges),
        taxes: '0.00',
        pnl: rupees(sell - buy - charges),
        isin: security.isin,
        ...(row.buyDate === undefined ? {} : { buyDate: row.buyDate }),
        ...(row.sellDate === undefined ? {} : { sellDate: row.sellDate }),
      };
    });
    inputs.brokerRows = [...(inputs.brokerRows ?? []), ...manualRows];
  }
  const nps = positive(answers.nps);
  const basicPlusDa = positive(answers.basicPlusDa);
  const deductionsOld: Record<string, number> = {};
  if (nps !== undefined) {
    if (basicPlusDa === undefined) {
      // The engine caps 80CCD(1) at a share of basic+DA; without the base it refuses loudly.
      throw new Error('NPS answered without basicPlusDa: the engine needs the base to cap it.');
    }
    deductionsOld['80ccd_1'] = nps;
    manual.basicPlusDa = basicPlusDa;
  }
  const savings80C = positive(answers.savings80C);
  if (savings80C !== undefined) deductionsOld['80c'] = savings80C;
  const savings80Ccd1b = positive(answers.savings80Ccd1b);
  if (savings80Ccd1b !== undefined) deductionsOld['80ccd_1b'] = savings80Ccd1b;
  const savingsInterest = positive(answers.savingsInterest);
  if (savingsInterest !== undefined) deductionsOld['80tta_ttb'] = savingsInterest;
  if (Object.keys(deductionsOld).length > 0) manual.deductionsOld = deductionsOld;

  if (Object.keys(manual).length > 0) inputs.manual = manual;

  const payments: NonNullable<NonNullable<PipelineInputs>['taxPayments']>['rows'] = [];
  /** A typed payment is a challan: without its three identifiers it cannot be written. */
  const payment = (
    kind: 'advance' | 'selfAssessment',
    amount: number | undefined,
    bsrCode: string | undefined,
    serial: string | undefined,
    date: string | undefined,
  ): void => {
    if (amount === undefined) return;
    if (bsrCode === undefined || serial === undefined || date === undefined) {
      throw new Error(
        `A ${kind === 'advance' ? 'advance tax' : 'self-assessment tax'} payment needs its BSR code, challan serial and payment date.`,
      );
    }
    payments.push({ kind, date, amount, bsrCode, serial, source: 'manual' });
  };
  payment(
    'advance',
    answers.advanceTax,
    answers.advanceTaxBsr,
    answers.advanceTaxSerial,
    answers.advanceTaxDate,
  );
  payment(
    'selfAssessment',
    answers.selfAssessmentTax,
    answers.selfAssessmentTaxBsr,
    answers.selfAssessmentTaxSerial,
    answers.selfAssessmentTaxDate,
  );
  if (payments.length > 0) inputs.taxPayments = { rows: payments };

  const credits: NonNullable<NonNullable<PipelineInputs>['tdsTcs']>['rows'] = [];
  if (answers.otherTds !== undefined) {
    credits.push({ kind: 'tds', head: 'other', amount: answers.otherTds, source: 'manual' });
  }
  if (answers.tcs !== undefined) {
    credits.push({ kind: 'tcs', head: 'other', amount: answers.tcs, source: 'manual' });
  }
  if (credits.length > 0) inputs.tdsTcs = { rows: credits };

  if (answers.house !== undefined && answers.house.length > 0) {
    inputs.houseProperty = {
      properties: answers.house.map((row) => ({
        type: row.type ?? 'let_out',
        address: {
          addrDetail: row.addrDetail ?? '',
          cityOrTownOrDistrict: row.city ?? '',
          stateCode: row.state === undefined ? '' : stateCode(row.state),
          countryCode: '91',
        },
        owner: 'SE',
        sharePercent: row.share ?? 100,
        rentReceived: row.rent ?? 0,
        municipalTaxes: row.municipalTaxes ?? 0,
        interestPaid: row.interestPaid ?? 0,
        ...(row.type === 'self_occupied' && row.loanPurpose !== undefined
          ? { loanPurpose: row.loanPurpose }
          : {}),
      })),
    };
    // The rows are the source of truth once they exist; the facts-screen count cannot disagree.
    inputs.hpCount = answers.house.length;
  } else if (answers.houseProperties !== undefined) {
    inputs.hpCount = answers.houseProperties;
  }

  return inputs;
}
