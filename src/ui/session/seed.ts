import type { BrokerRow, Form16Summary } from '../../modules/types';
import type { Statement26asResult } from '../../modules/parsers/statement26as';
import type { PaymentRow as StatementPaymentRow } from '../../modules/parsers/statement26as';
import type { TdsRow as StatementTdsRow } from '../../modules/parsers/statement26as';
import type { ProofResult } from '../../modules/parsers/deductionProof';
import type { Form12BBSummary } from '../../modules/parsers/form12bb';
import { mapPrefill } from '../../modules/parsers/prefill';
import { formatRupees } from '../components/MoneyFig/format';
import { copy } from './copy';
import {
  FILING_FY,
  bankRowsFromFlat,
  challanRowsFromFlat,
  otherRowsFromFlat,
  salaryRowsFromFlat,
  type BankRowAnswer,
  type ChallanAnswer,
  type ManualAnswers,
  type OtherIncomeRowAnswer,
  type SalaryRowAnswer,
  type ShareSaleAnswer,
  type TcsRowAnswer,
  type TdsRowAnswer,
} from './answers';
import type { DocumentSlots } from './record';
import { lookupSecurity } from './securities';
import { stateName } from './states';
import type { AnswerProposal, AnswerSource } from './store';

export interface SeedResult {
  answers: ManualAnswers;
  sources: Record<string, AnswerSource>;
  proposals: AnswerProposal[];
  /** Paper values that have no field yet; shown on the receipt, never dropped. */
  warnings: string[];
}

function blank(value: unknown): boolean {
  return (
    value === undefined
    || value === null
    || (typeof value === 'string' && value.trim() === '')
    || (Array.isArray(value) && value.length === 0)
  );
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Write a top-level answer only when it is empty; a different value becomes a proposal. */
function putTop(
  answers: ManualAnswers,
  sources: Record<string, AnswerSource>,
  proposals: AnswerProposal[],
  key: keyof ManualAnswers,
  value: unknown,
  source: AnswerSource,
): void {
  if (value === undefined) return;
  const current = answers[key];
  if (blank(current)) {
    (answers as Record<string, unknown>)[key] = value;
    sources[key] = source;
  } else if (!same(current, value)) {
    proposals.push({ path: key, value, source });
  }
}

/** The same rule for one field of a repeating row. */
function putRow<T extends object>(
  row: T,
  sources: Record<string, AnswerSource>,
  proposals: AnswerProposal[],
  path: string,
  field: keyof T,
  value: unknown,
  source: AnswerSource,
): void {
  if (value === undefined) return;
  const current = row[field];
  if (blank(current)) {
    (row as Record<string, unknown>)[String(field)] = value;
    sources[path] = source;
  } else if (!same(current, value)) {
    proposals.push({ path, value, source });
  }
}

/** A no-home deduction, by the plain name a person reads. */
const NO_FIELD_DEDUCTION: Record<string, string> = {
  '80ee': '80EE home-loan interest',
  '80eea': '80EEA home-loan interest',
  '80eeb': '80EEB electric-vehicle loan interest',
  '80gga': '80GGA research donations',
  '80ggc': '80GGC political donations',
  other: 'another Chapter VI-A deduction',
};

/**
 * A Form 16 seeds the visible answers. It fills only empty fields; a field the person has already
 * answered becomes a proposal, and a PAN mismatch is a refusal. It does not write anything to the
 * session; the caller decides when to save the result.
 */
export function seedFromForm16(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.form16 ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  const summaries = slots.map((slot) => slot.summary as Form16Summary);
  for (const summary of summaries) {
    if (summary.fy !== FILING_FY) {
      throw new Error(`Form 16 belongs to ${summary.fy}; this return is ${FILING_FY}.`);
    }
  }

  const firstPan = summaries[0].pan;
  if (answers.pan !== undefined && answers.pan !== firstPan) {
    throw new Error(`The Form 16 carries PAN ${firstPan}; Your details has ${answers.pan}.`);
  }
  if (answers.pan === undefined && firstPan !== undefined) {
    next.pan = firstPan;
    sources.pan = 'form16';
  }

  const rows = [...salaryRowsFromFlat(answers)];

  /**
   * Which row belongs to this certificate. Matching on position put a second employer's figures into
   * the first employer's row, and re-reading one certificate could overwrite another's.
   *
   * The TAN is the employer's identity: the printed name varies across years ("Acme Systems",
   * "ACME SYSTEMS PVT LTD"), and two employers can share a name. So the TAN decides when both sides
   * carry one; otherwise the name decides, compared case- and punctuation-blind. A row that is
   * entirely empty is reused, so a certificate does not add a blank row above the one it fills.
   */
  const rowFor = (name: string | undefined, tan: string | undefined): number => {
    const clean = (value: string | undefined): string =>
      (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const wantedName = clean(name);
    const wantedTan = clean(tan);

    if (wantedTan !== '') {
      const byTan = rows.findIndex((row) => clean(row.employerTan) === wantedTan);
      if (byTan >= 0) return byTan;
    }
    if (wantedName !== '') {
      const byName = rows.findIndex((row) => clean(row.employerName) === wantedName);
      if (byName >= 0) return byName;
    }
    const empty = rows.findIndex(
      (row) => row.employerName === undefined && row.employerTan === undefined && row.grossSalary === undefined,
    );
    if (empty >= 0) return empty;
    rows.push({});
    return rows.length - 1;
  };

  summaries.forEach((summary) => {
    const index = rowFor(summary.employerName, summary.employerTan);
    const row: SalaryRowAnswer = rows[index] === undefined ? {} : { ...rows[index] };
    const fields: Partial<SalaryRowAnswer> = {
      employerName: summary.employerName,
      employerTan: summary.employerTan,
      grossSalary: summary.grossSalary,
      tds: summary.tds,
      salary17_1: summary.salary17_1,
      basicSalary: summary.basicSalary,
      perquisites17_2: summary.perquisites17_2,
      profits17_3: summary.profits17_3,
      exemptions: summary.exemptTotal,
      retirementExemptions: summary.exemptRetirement,
      professionalTax: summary.professionalTax,
      entertainmentAllowance: summary.entertainmentAllowance,
      employerNps: summary.employerNps,
      employerAddress: summary.employerAddress?.addrDetail,
      employerCity: summary.employerAddress?.cityOrTownOrDistrict,
      employerState:
        summary.employerAddress === undefined
          ? undefined
          : stateName(summary.employerAddress.stateCode),
      natureOfEmployment: summary.natureOfEmployment,
      section10Items: summary.section10Items,
    };
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      const path = `salaryRows.${index}.${key}`;
      putRow(
        row,
        sources,
        proposals,
        path,
        key as keyof SalaryRowAnswer,
        value,
        'form16',
      );
    }
    rows[index] = row;
    if ((summary.employerNps ?? 0) > 0) {
      warnings.push(copy('seed.form16.employerNps'));
    }
  });
  if (rows.length > 0) next.salaryRows = rows;

  const setTop = (key: keyof ManualAnswers, value: unknown): void => {
    putTop(next, sources, proposals, key, value, 'form16');
  };

  const deductions: Record<string, number> = {};
  for (const summary of summaries) {
    for (const [key, value] of Object.entries(summary.deductionsOld ?? {})) {
      if (value !== undefined) deductions[key] = (deductions[key] ?? 0) + value;
    }
  }
  setTop('savings80C', deductions['80c']);
  setTop('savings80Ccd1b', deductions['80ccd_1b']);
  setTop('savingsInterest', deductions['80tta_ttb']);
  setTop('nps', deductions['80ccd_1']);
  setTop('savings80D', deductions['80d']);
  setTop('savings80DdbAmount', deductions['80ddb']);
  setTop('savings80DD', deductions['80dd']);
  setTop('savings80U', deductions['80u']);
  setTop('savings80E', deductions['80e']);
  const gate = (key: keyof ManualAnswers, open: boolean): void => {
    if (open) putTop(next, sources, proposals, key, 'yes', 'form16');
  };
  gate('savingsHasInvestments',
    next.savings80C !== undefined || next.savings80Ccd1b !== undefined || next.nps !== undefined);
  gate('savingsHasInterest', next.savingsInterest !== undefined);
  gate('savingsHas80D', next.savings80D !== undefined);
  gate('savingsHas80DDB', next.savings80DdbAmount !== undefined);
  gate('savingsHas80E', next.savings80E !== undefined);
  gate('savingsHasDisability', next.savings80DD !== undefined || next.savings80U !== undefined);
  if ((deductions['80g'] ?? 0) > 0) {
    gate('savingsHasDonations', true);
    warnings.push(
      copy('seed.form16.donations', { amount: formatRupees(deductions['80g'] as number) }),
    );
  }
  if ((deductions['80ccd_1'] ?? 0) > 0 && answers.basicPlusDa === undefined) {
    warnings.push(copy('seed.form16.personalNps'));
  }
  for (const [key, value] of Object.entries(deductions)) {
    if (value === undefined || value === 0) continue;
    if (
      key === '80c'
      || key === '80ccd_1'
      || key === '80ccd_1b'
      || key === '80tta_ttb'
      || key === '80d'
      || key === '80dd'
      || key === '80ddb'
      || key === '80g'
      || key === '80u'
      || key === '80e'
    ) {
      continue;
    }
    warnings.push(
      copy('seed.form16.noField', {
        what: NO_FIELD_DEDUCTION[key] ?? key,
        amount: formatRupees(value),
      }),
    );
  }

  return { answers: next, sources, proposals, warnings };
}

function emptyRow(row: object): boolean {
  return Object.values(row).every((value) => blank(value));
}

/** A broker's rupee string as integer paise. The parser already validated the shape. */
function moneyPaise(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const amount = Number(value.replace(/,/g, ''));
  return Number.isFinite(amount) ? Math.round(amount * 100) : undefined;
}

/**
 * A portal prefill seeds the same visible answers as a Form 16. It writes only empty fields; a
 * value that would change an answer becomes a proposal. A TDS row with no section code is offered
 * whole, because the person must choose the section before it can be written.
 */
export function seedFromPrefill(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slot = documents.prefill;
  if (slot === undefined) return { answers: next, sources, proposals, warnings };

  const parsed = mapPrefill(slot.raw);
  const identity = parsed.fragments.identity;
  const fill = (key: keyof ManualAnswers, value: unknown): void => {
    putTop(next, sources, proposals, key, value, 'prefill');
  };

  if (identity !== undefined) {
    fill('pan', identity.pan);
    fill('firstName', identity.name?.first);
    fill('middleName', identity.name?.middle);
    fill('lastName', identity.name?.last);
    fill('dob', identity.dob);
    fill('email', identity.email);
    fill('mobile', identity.mobile);
    fill('residenceNo', identity.address?.residenceNo);
    fill('localityOrArea', identity.address?.localityOrArea);
    fill('cityOrTownOrDistrict', identity.address?.cityOrTownOrDistrict);
    fill('pinCode', identity.address?.pinCode);
    const code = identity.address?.stateCode;
    if (code !== undefined) {
      const name = stateName(code);
      if (name === undefined) {
        warnings.push(copy('seed.prefill.state', { code }));
      } else {
        fill('state', name);
      }
    }
    const lines = [identity.address?.residenceName, identity.address?.roadOrStreet].filter(
      (line): line is string => line !== undefined && line.trim() !== '',
    );
    if (lines.length > 0) {
      warnings.push(copy('seed.prefill.address', { lines: lines.join(', ') }));
    }
    const country = identity.address?.countryCode;
    if (country !== undefined && country !== '91') {
      warnings.push(copy('seed.prefill.country', { code: country }));
    }
  }

  const bankRows: BankRowAnswer[] = bankRowsFromFlat(answers).map((row) => ({ ...row }));
  for (const bank of identity?.banks ?? []) {
    let index = bankRows.findIndex((row) => row.accountNumber === bank.accountNumber);
    if (index < 0) index = bankRows.findIndex((row) => emptyRow(row));
    if (index < 0) {
      bankRows.push({});
      index = bankRows.length - 1;
    }
    const row = { ...bankRows[index] };
    putRow(row, sources, proposals, `bankRows.${index}.bankName`, 'bankName', bank.bankName, 'prefill');
    putRow(row, sources, proposals, `bankRows.${index}.accountNumber`, 'accountNumber', bank.accountNumber, 'prefill');
    putRow(row, sources, proposals, `bankRows.${index}.ifsc`, 'ifsc', bank.ifsc, 'prefill');
    putRow(row, sources, proposals, `bankRows.${index}.accountType`, 'accountType', bank.accountType, 'prefill');
    bankRows[index] = row;
  }
  if (bankRows.length > 0) next.bankRows = bankRows;

  const payments = parsed.fragments.taxPayments?.rows ?? [];
  const seedChallans = (
    field: 'advanceRows' | 'selfAssessmentRows',
    kind: 'advance' | 'selfAssessment',
  ): void => {
    const rows: ChallanAnswer[] = challanRowsFromFlat(answers, kind).map((row) => ({ ...row }));
    for (const payment of payments.filter((row) => row.kind === kind)) {
      let index = rows.findIndex(
        (row) =>
          (payment.bsrCode !== undefined
            && row.bsrCode === payment.bsrCode
            && row.serial === payment.serial)
          || (row.date === payment.date && row.amount === payment.amount),
      );
      if (index < 0) index = rows.findIndex((row) => emptyRow(row));
      if (index < 0) {
        rows.push({});
        index = rows.length - 1;
      }
      const row = { ...rows[index] };
      putRow(row, sources, proposals, `${field}.${index}.amount`, 'amount', payment.amount, 'prefill');
      putRow(row, sources, proposals, `${field}.${index}.bsrCode`, 'bsrCode', payment.bsrCode, 'prefill');
      putRow(row, sources, proposals, `${field}.${index}.serial`, 'serial', payment.serial, 'prefill');
      putRow(row, sources, proposals, `${field}.${index}.date`, 'date', payment.date, 'prefill');
      rows[index] = row;
    }
    if (rows.length === 0) return;
    if (field === 'advanceRows') next.advanceRows = rows;
    else next.selfAssessmentRows = rows;
  };
  seedChallans('advanceRows', 'advance');
  seedChallans('selfAssessmentRows', 'selfAssessment');

  const credits = parsed.fragments.tdsTcs?.rows ?? [];
  const salaryRows: SalaryRowAnswer[] = salaryRowsFromFlat(answers).map((row) => ({ ...row }));
  for (const credit of credits.filter((row) => row.kind === 'tds' && row.head === 'salary')) {
    const tan = credit.deductorTan?.toUpperCase();
    const name = credit.deductorName?.toUpperCase();
    let index = salaryRows.findIndex(
      (row) =>
        (tan !== undefined && row.employerTan?.toUpperCase() === tan)
        || (name !== undefined && row.employerName?.toUpperCase() === name),
    );
    if (index < 0) {
      index = salaryRows.findIndex(
        (row) => emptyRow(row),
      );
    }
    if (index < 0) {
      salaryRows.push({});
      index = salaryRows.length - 1;
    }
    const row = { ...salaryRows[index] };
    putRow(row, sources, proposals, `salaryRows.${index}.employerName`, 'employerName', credit.deductorName, 'prefill');
    putRow(row, sources, proposals, `salaryRows.${index}.employerTan`, 'employerTan', credit.deductorTan, 'prefill');
    putRow(row, sources, proposals, `salaryRows.${index}.grossSalary`, 'grossSalary', credit.grossAmount, 'prefill');
    putRow(row, sources, proposals, `salaryRows.${index}.tds`, 'tds', credit.amount, 'prefill');
    salaryRows[index] = row;
  }
  if (salaryRows.length > 0) next.salaryRows = salaryRows;

  const deductions: Record<string, number> = parsed.mapped.deductionsOld ?? {};
  const positive = (value: number | undefined): number | undefined =>
    value === undefined || value <= 0 ? undefined : value;
  fill('savings80C', positive(deductions['80c']));
  fill('savings80Ccd1b', positive(deductions['80ccd_1b']));
  fill('savings80D', positive(deductions['80d']));
  fill('savings80E', positive(deductions['80e']));
  fill('savingsInterest', positive(deductions['80tta_ttb']));
  const gate = (key: keyof ManualAnswers, open: boolean): void => {
    if (open) putTop(next, sources, proposals, key, 'yes', 'prefill');
  };
  gate('savingsHasInvestments',
    next.savings80C !== undefined || next.savings80Ccd1b !== undefined);
  gate('savingsHasInterest', next.savingsInterest !== undefined);
  gate('savingsHas80D', next.savings80D !== undefined);
  gate('savingsHas80E', next.savings80E !== undefined);
  const donations = positive(deductions['80g']);
  if (donations !== undefined) {
    gate('savingsHasDonations', true);
    warnings.push(copy('seed.prefill.donations', { amount: formatRupees(donations) }));
  }

  const interest = positive(parsed.mapped.otherIncome);
  const otherRows: OtherIncomeRowAnswer[] = otherRowsFromFlat(answers).map((row) => ({ ...row }));
  const addOther = (kind: NonNullable<OtherIncomeRowAnswer['kind']>, amount: number | undefined): void => {
    if (amount === undefined) return;
    let index = otherRows.findIndex((row) => row.kind === kind);
    if (index < 0) {
      otherRows.push({ kind });
      index = otherRows.length - 1;
    }
    const row = { ...otherRows[index] };
    putRow(row, sources, proposals, `otherRows.${index}.amount`, 'amount', amount, 'prefill');
    otherRows[index] = row;
  };
  addOther('fd', interest);
  addOther('dividend', positive(parsed.mapped.dividend));
  if (otherRows.length > 0) next.otherRows = otherRows;
  if (interest !== undefined) {
    warnings.push(copy('seed.prefill.combinedInterest', { amount: formatRupees(interest) }));
  }

  const tcsRows: TcsRowAnswer[] = (answers.tcsRows ?? []).map((row) => ({ ...row }));
  for (const credit of credits.filter((row) => row.kind === 'tcs')) {
    const tan = credit.deductorTan?.toUpperCase();
    let index = tcsRows.findIndex(
      (row) => tan !== undefined && row.collectorTan?.toUpperCase() === tan,
    );
    if (index < 0) index = tcsRows.findIndex((row) => emptyRow(row));
    if (index < 0) {
      tcsRows.push({});
      index = tcsRows.length - 1;
    }
    const row = { ...tcsRows[index] };
    putRow(row, sources, proposals, `tcsRows.${index}.collectorName`, 'collectorName', credit.deductorName, 'prefill');
    putRow(row, sources, proposals, `tcsRows.${index}.collectorTan`, 'collectorTan', credit.deductorTan, 'prefill');
    putRow(row, sources, proposals, `tcsRows.${index}.grossAmount`, 'grossAmount', credit.grossAmount, 'prefill');
    putRow(row, sources, proposals, `tcsRows.${index}.tcsAmount`, 'tcsAmount', credit.amount, 'prefill');
    putRow(row, sources, proposals, `tcsRows.${index}.year`, 'year', FILING_FY, 'prefill');
    tcsRows[index] = row;
  }
  if (tcsRows.length > 0) next.tcsRows = tcsRows;

  const existingTds = answers.tdsRows ?? [];
  const missingTds = credits.filter(
    (credit) =>
      credit.kind === 'tds'
      && credit.head === 'other'
      && !existingTds.some(
        (row) =>
          credit.deductorTan !== undefined
          && row.deductorTan?.toUpperCase() === credit.deductorTan.toUpperCase(),
      ),
  );
  if (missingTds.length > 0) {
    const offered: TdsRowAnswer[] = missingTds.map((credit) => {
      const row: TdsRowAnswer = { year: FILING_FY };
      if (credit.deductorName !== undefined) row.deductorName = credit.deductorName;
      if (credit.deductorTan !== undefined) row.deductorTan = credit.deductorTan;
      if (credit.grossAmount !== undefined) row.grossAmount = credit.grossAmount;
      row.tdsAmount = credit.amount;
      return row;
    });
    const amount = missingTds.reduce((sum, credit) => sum + credit.amount, 0);
    const tans = missingTds
      .map((credit) => credit.deductorTan)
      .filter((tan): tan is string => tan !== undefined)
      .join(', ');
    proposals.push({
      path: 'tdsRows',
      value: [...existingTds.map((row) => ({ ...row })), ...offered],
      source: 'prefill',
      note: copy('seed.prefill.tds', { amount: formatRupees(amount), tan: tans }),
    });
  }

  if (parsed.unknownKeys.length > 0) {
    warnings.push(
      copy('seed.prefill.unknown', {
        count: parsed.unknownKeys.length,
        examples: parsed.unknownKeys.slice(0, 3).join(', '),
      }),
    );
  }

  return { answers: next, sources, proposals, warnings };
}

/**
 * A broker file seeds the share rows. The visible fields are the sale; ISIN, segment, taxes, STT
 * and the 31-Jan-2018 FMV ride along unseen because the engine needs them to classify the sale.
 */
export function seedFromBroker(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.broker ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  const keyOf = (row: ShareSaleAnswer): string =>
    `${(row.isin ?? row.name ?? '').toUpperCase()}|${row.buyDate ?? ''}|${row.sellDate ?? ''}|${row.qty ?? ''}`;
  const rows: ShareSaleAnswer[] = (answers.shareSales ?? []).map((row) => ({ ...row }));

  for (const slot of slots) {
    for (const source of slot.rows as BrokerRow[]) {
      const security = lookupSecurity(source.isin ?? source.symbol) ?? lookupSecurity(source.symbol);
      const key = `${(source.isin ?? source.symbol).toUpperCase()}|${source.buyDate ?? ''}|${source.sellDate ?? ''}|${source.qty}`;
      let index = rows.findIndex((row) => keyOf(row) === key);
      if (index < 0) index = rows.findIndex((row) => emptyRow(row));
      if (index < 0) {
        rows.push({});
        index = rows.length - 1;
      }
      const row = { ...rows[index] };
      const name = security?.name ?? source.symbol;
      putRow(row, sources, proposals, `shareSales.${index}.name`, 'name', name, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.qty`, 'qty', source.qty, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.buyDate`, 'buyDate', source.buyDate, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.sellDate`, 'sellDate', source.sellDate, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.buyValue`, 'buyValue', moneyPaise(source.buy_value), 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.sellValue`, 'sellValue', moneyPaise(source.sell_value), 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.charges`, 'charges', moneyPaise(source.brokerage), 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.isin`, 'isin', source.isin, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.segment`, 'segment', source.segment, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.assetClass`, 'assetClass', source.assetClass, 'broker');
      putRow(row, sources, proposals, `shareSales.${index}.taxes`, 'taxes', moneyPaise(source.taxes), 'broker');
      putRow(
        row,
        sources,
        proposals,
        `shareSales.${index}.stt`,
        'stt',
        source.stt === undefined ? undefined : moneyPaise(source.stt),
        'broker',
      );
      putRow(
        row,
        sources,
        proposals,
        `shareSales.${index}.fmv31Jan2018`,
        'fmv31Jan2018',
        source.fmv31Jan2018,
        'broker',
      );
      rows[index] = row;

      if (source.segment === 'OTHER' && source.assetClass === undefined) {
        warnings.push(copy('seed.broker.other', { name }));
      }
      if (source.stt === undefined && (moneyPaise(source.taxes) ?? 0) > 0) {
        warnings.push(copy('seed.broker.taxes', { name }));
      }
    }
  }

  if (rows.length > 0) next.shareSales = rows;
  return { answers: next, sources, proposals, warnings };
}

/** The plain name a person reads, for each nature the AIS classifier can return. */
const OTHER_KIND: Record<string, NonNullable<OtherIncomeRowAnswer['kind']>> = {
  SAV: 'savings',
  IFD: 'fd',
  DIV: 'dividend',
  FAP: 'familyPension',
  TAX: 'taxRefund',
  OTH: 'other',
};

/**
 * An AIS seeds the other-income rows. The rows are what matters: `buildManualInputs` derives both the
 * head's scalar and its schedule rows from `otherRows` (answers.ts:866-884), so writing the scalar
 * here as well would count the same income twice.
 */
export function seedFromAis(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slot = documents.ais;
  if (slot === undefined) return { answers: next, sources, proposals, warnings };

  const rows: OtherIncomeRowAnswer[] = (answers.otherRows ?? []).map((row) => ({ ...row }));
  const read = slot.rows as Array<{ nature: string; amount: number; description?: string; receivedOn?: string }>;

  for (const source of read) {
    const kind = OTHER_KIND[source.nature];
    if (kind === undefined) {
      // Nothing is silent: a nature we cannot place is named, and the row is kept as other income.
      warnings.push(copy('seed.ais.unknown', { nature: source.nature }));
    }
    const mapped = kind ?? 'other';

    // One row per kind. Matching on the amount as well appended a second savings row whenever the
    // paper disagreed with what the person typed, instead of proposing the paper's figure against
    // the row they already have. `putRow` is what decides to keep theirs and propose the paper's.
    let index = rows.findIndex((row) => row.kind === mapped);
    if (index < 0) {
      rows.push({});
      index = rows.length - 1;
    }
    const row = { ...rows[index] };
    putRow(row, sources, proposals, `otherRows.${index}.kind`, 'kind', mapped, 'ais');
    putRow(row, sources, proposals, `otherRows.${index}.amount`, 'amount', source.amount, 'ais');
    // Only dividend rows show and carry a receipt date (the Sl.No.10 quarterly breakup).
    if (mapped === 'dividend' && source.receivedOn !== undefined) {
      putRow(row, sources, proposals, `otherRows.${index}.receivedOn`, 'receivedOn', source.receivedOn, 'ais');
    }
    rows[index] = row;
  }

  if (rows.length > 0) next.otherRows = rows;
  return { answers: next, sources, proposals, warnings };
}

/**
 * A 26AS seeds the tax already paid: TDS credits, TCS credits, advance tax and self-assessment tax.
 *
 * A row missing any field the engine demands is **not written**. `buildManualInputs` throws on an
 * incomplete row (answers.ts:1224-1240, 1197-1205), so writing one would fail the whole return. It
 * becomes a warning naming the field instead, and the person fills that one field.
 */
export function seedFrom26as(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slot = documents['26as'];
  if (slot === undefined) return { answers: next, sources, proposals, warnings };

  const result = slot.result as Statement26asResult;
  const tdsRows: TdsRowAnswer[] = (answers.tdsRows ?? []).map((row) => ({ ...row }));
  const tcsRows: TcsRowAnswer[] = (answers.tcsRows ?? []).map((row) => ({ ...row }));
  const advanceRows: ChallanAnswer[] = (answers.advanceRows ?? []).map((row) => ({ ...row }));
  const selfRows: ChallanAnswer[] = (answers.selfAssessmentRows ?? []).map((row) => ({ ...row }));

  /**
   * An employer's tax is salary TDS and belongs on ScheduleTDS1, beside the Form 16's figure for the
   * same employer, so the two can be compared. Marking it `other` put it on a different path, where
   * the engine could not compare it with the certificate and added it to the total as well -- the
   * same tax counted twice while both schedules disagreed with the certificate.
   */
  const addCredit = (rows: StatementTdsRow[], head: 'salary' | 'other'): void => {
    for (const row of rows) {
      const missing: string[] = [];
      if (row.deductorName === '') missing.push('deductor name');
      if (row.tan === '') missing.push('TAN');
      if (row.year === '') missing.push('year');
      if (missing.length > 0) {
        warnings.push(copy('seed.26as.incomplete', { what: missing.join(', ') }));
        continue;
      }
      const index = tdsRows.length;
      tdsRows.push({
        head,
        deductorName: row.deductorName,
        deductorTan: row.tan,
        section: row.section,
        grossAmount: row.grossAmount,
        tdsAmount: row.amount,
        year: row.year,
      });
      sources[`tdsRows.${index}.tdsAmount`] = '26as';
    }
  };
  addCredit(result.salaryTds, 'salary');
  addCredit(result.otherTds, 'other');

  for (const row of result.tcs) {
    const index = tcsRows.length;
    tcsRows.push({
      collectorName: row.collectorName,
      collectorTan: row.tan,
      grossAmount: row.grossAmount,
      tcsAmount: row.amount,
      year: row.year,
    });
    sources[`tcsRows.${index}.tcsAmount`] = '26as';
  }

  /** A payment is a challan: the engine refuses it without a BSR code as well as the serial and date. */
  const challan = (rows: StatementPaymentRow[], into: ChallanAnswer[], path: string): void => {
    for (const row of rows) {
      if (row.bsrCode === '') {
        warnings.push(copy('seed.26as.noBsr', { serial: row.serial }));
        continue;
      }
      const index = into.length;
      into.push({ amount: row.amount, bsrCode: row.bsrCode, serial: row.serial, date: row.date });
      sources[`${path}.${index}.amount`] = '26as';
    }
  };
  challan(result.advance, advanceRows, 'advanceRows');
  challan(result.selfAssessment, selfRows, 'selfAssessmentRows');

  if (tdsRows.length > 0) next.tdsRows = tdsRows;
  if (tcsRows.length > 0) next.tcsRows = tcsRows;
  if (advanceRows.length > 0) next.advanceRows = advanceRows;
  if (selfRows.length > 0) next.selfAssessmentRows = selfRows;
  return { answers: next, sources, proposals, warnings };
}

/**
 * 80C and 80D receipts seed one figure per section, because that is what the engine takes
 * (`deductionsOld['80c']`, `deductionsOld['80d']` — answers.ts:959-983).
 *
 * The reader refuses to sum on its own, so this sums **only the receipts it could read** and names
 * every one it could not. The receipt is shown with those warnings and the person presses Continue
 * before anything is stored, which is the confirm step in this app: nothing is written behind their
 * back, and a figure they never saw never changes their tax.
 */
export function seedFromDeductions(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.deductions ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  const totals: Record<'80C' | '80D' | '80CCD', number> = { '80C': 0, '80D': 0, '80CCD': 0 };

  for (const slot of slots) {
    for (const proof of slot.proofs as ProofResult[]) {
      for (const warning of proof.warnings) warnings.push(warning);
      if (proof.section === 'unknown' || proof.amount === undefined) continue;
      totals[proof.section] += proof.amount;
    }
  }

  // A section with nothing readable is left alone: writing 0 would claim the person claimed nothing.
  if (totals['80C'] > 0) {
    putTop(next, sources, proposals, 'savings80C', totals['80C'], 'deductions');
    putTop(next, sources, proposals, 'savingsHasInvestments', 'yes', 'deductions');
  }
  if (totals['80D'] > 0) {
    putTop(next, sources, proposals, 'savings80D', totals['80D'], 'deductions');
    putTop(next, sources, proposals, 'savingsHas80D', 'yes', 'deductions');
    // The 80D cap depends on age, which a receipt does not state. It is asked on the savings screen.
    warnings.push(copy('seed.deductions.80dAge'));
  }
  if (totals['80CCD'] > 0) {
    putTop(next, sources, proposals, 'savings80Ccd1b', totals['80CCD'], 'deductions');
    putTop(next, sources, proposals, 'savingsHasInvestments', 'yes', 'deductions');
  }

  return { answers: next, sources, proposals, warnings };
}

/**
 * A bank interest certificate seeds the same other-income rows the AIS does, but keeps savings and
 * fixed deposit apart: they carry different reporting and, in places, different treatment. Several
 * certificates are pooled, so two banks do not replace each other.
 */
export function seedFromBankInterest(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.bankInterest ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  const rows: OtherIncomeRowAnswer[] = (answers.otherRows ?? []).map((row) => ({ ...row }));

  for (const slot of slots) {
    for (const warning of slot.warnings) warnings.push(warning);
    for (const source of slot.rows as Array<{ nature: string; amount: number }>) {
      const kind = OTHER_KIND[source.nature] ?? 'other';
      // One row per kind, for the same reason as the AIS: a second bank certificate that disagrees
      // must propose its figure, not add a duplicate row.
      let index = rows.findIndex((row) => row.kind === kind);
      if (index < 0) {
        rows.push({});
        index = rows.length - 1;
      }
      const row = { ...rows[index] };
      putRow(row, sources, proposals, `otherRows.${index}.kind`, 'kind', kind, 'bankInterest');
      putRow(row, sources, proposals, `otherRows.${index}.amount`, 'amount', source.amount, 'bankInterest');
      rows[index] = row;
    }
  }

  if (rows.length > 0) next.otherRows = rows;
  return { answers: next, sources, proposals, warnings };
}

/**
 * Form 12BB seeds the two figures it declares: the rent paid, which is the HRA starting point, and
 * the home-loan interest, which belongs on the first house row rather than a top-level answer. Both
 * are proposals when the person has already typed a figure, because a declaration is the employer's
 * copy, not the final word.
 */
export function seedFromForm12bb(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.form12bb ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  for (const slot of slots) {
    for (const warning of slot.warnings) warnings.push(warning);
    const summary = slot.summary as Form12BBSummary;
    putTop(next, sources, proposals, 'hraRent', summary.rentPaid, 'form12bb');

    if (summary.homeLoanInterest === undefined) continue;
    // Interest belongs to a property. Assigning every declaration to row 1 can put it on the wrong
    // home, so only an unambiguous single-property return is seeded automatically.
    if ((answers.house?.length ?? 0) !== 1) {
      warnings.push('Form 12BB has home-loan interest, but the app cannot tell which property it belongs to. Add it on Your house for the correct property.');
      continue;
    }
    const house = (answers.house ?? []).map((row) => ({ ...row }));
    const row = { ...house[0] };
    putRow(row, sources, proposals, 'house.0.interestPaid', 'interestPaid', summary.homeLoanInterest, 'form12bb');
    house[0] = row;
    next.house = house;
  }

  return { answers: next, sources, proposals, warnings };
}
