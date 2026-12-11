// Task 24: the end-to-end pipeline. One call takes the confirmed sources to a
// compiled return per regime side, in the locked order: prefill -> Form 16 ->
// reconcile -> engine -> gates -> form/due date -> interest -> plugins ->
// summaries -> sanitize -> L1 -> L2 -> L3. Every validation channel reaches the
// caller; hard failures are typed `manual_review_needed` exceptions, never a
// silently partial return. L3 runs against the AY-2026 map extracted from the
// official 1.2.5 utility (D46).
import type { WorkBook } from 'xlsx';
import itr1Schema from '../../data/cbdt/ITR-1_2026_Main_V1.1.json';
import itr2Schema from '../../data/cbdt/ITR-2_2026_Main_V1.2.json';
import itr3Schema from '../../data/cbdt/ITR-3_2026_Main_V1.1.json';
import itr4Schema from '../../data/cbdt/ITR-4_2026_Main_V1.1.json';
import template1 from '../../data/cbdt/templates/uploaditr1_2026.json';
import template2 from '../../data/cbdt/templates/uploaditr2_2026.json';
import template3 from '../../data/cbdt/templates/uploaditr3_2026.json';
import template4 from '../../data/cbdt/templates/uploaditr4_2026.json';
import { assembleIncome, IncomeError } from './income';
import { normalizeHouseProperty } from './houseProperty';
import { leftOutSchedules, type CheckReport } from './checks';
import { ageFromDob } from './age';
import { indiaToday } from './today';
import { brokerRowsFromWorkbook } from './brokerWorkbook';
import { PipelineError } from './pipelineError';
import { mapForm16Set, type Form16Income } from './form16Income';
import { aggregateForm16 } from './form16Set';
import { applySummaries } from './summaries';
import { readTotals, type FormTotals } from './readTotals';
import { explainSide } from './explain';
import { sanitizeForUtility } from './asciiSanitizer';
import { validateSchemaL1 } from './validateSchemaL1';
import { runL2 } from './L2';
import { validateTemplateL3 } from './validateTemplateL3';
import { registerPlugins } from './registry';
import {
  reconcileSources,
  type SourceAlert,
  type SourceName,
  type SourceValue,
} from './sourceReconciliation';
import { buildSkeleton } from './skeleton';
import { mapPrefill } from '../modules/parsers/prefill';
import { toRupees } from '../modules/money/money';
import { parseForm16 } from '../modules/parsers/form16';
import { deriveTurnover } from '../modules/parsers/broker';
import { computeBothRegimes } from '../modules/engine/compute';
import { computeCG } from '../modules/engine/capitalGains';
import { classifyCG } from '../modules/engine/classifyCG';
import { selectForm } from '../modules/engine/gates';
import type { FormReasonCode } from '../modules/engine/gates';
import { computeInterest } from '../modules/engine/interest';
import {
  GATE_LIMITS,
  NEW_REGIME_SLABS_AY26,
  OLD_REGIME_SLABS,
  PREVIOUS_YEAR_END,
  STD_DED_NEW,
  STD_DED_OLD,
} from '../modules/engine/constants';
import type {
  BrokerRow,
  CGRow,
  DeductionsFrag,
  ExplanationRef,
  Form16Summary,
  Fragments,
  HousePropertyFrag,
  HraFrag,
  IdentityFrag,
  LossFrag,
  NormalizedIncome,
  OtherSourcesFrag,
  RegimeFrag,
  RevisedReturnFrag,
  TaxPaymentsFrag,
  TaxResult,
  TdsTcsFrag,
} from '../modules/types';
import { isRealDate } from '../modules/validation/patterns';
import type { FormKey, SectionPlugin } from '../sections/_contract';

type AnyRec = Record<string, any>;

export const FILING_FY = '2025-26';
const DUE_DATE: Record<FormKey, string> = {
  'ITR-1': '2026-07-31',
  'ITR-2': '2026-07-31',
  // The ITR-3/4 schemas pin the business due date at 2026-08-31.
  'ITR-3': '2026-08-31',
  'ITR-4': '2026-08-31',
};

const SCHEMAS: Record<FormKey, object> = {
  'ITR-1': itr1Schema,
  'ITR-2': itr2Schema,
  'ITR-3': itr3Schema,
  'ITR-4': itr4Schema,
};
const TEMPLATES: Record<FormKey, object> = {
  'ITR-1': template1,
  'ITR-2': template2,
  'ITR-3': template3,
  'ITR-4': template4,
};

export { PipelineError } from './pipelineError';

export interface LayerResult {
  pass: boolean;
  errors: string[];
}

export interface RegimeSide {
  regime: 'old' | 'new';
  form: FormKey;
  json: object;
  /** Why this form, as stable codes; the screen turns each into a sentence (`form.reason.*`). */
  reasons: FormReasonCode[];
  totals: TaxResult;
  runs: { L1: LayerResult; L2: LayerResult; L3: LayerResult };
  warnings: string[];
  /** The six headline figures with their semantic inputs (Task 10). */
  explain?: ExplanationRef[];
  /** The return's own paid/refund totals, read back from the written form. */
  paid?: FormTotals;
}

export interface PipelineResult {
  forms: { old: RegimeSide; new: RegimeSide };
  /** What ran and what was written then dropped, so the file screen can state it (§6.5). */
  checks: CheckReport;
  recommended: { regime: 'old' | 'new'; reasonCode: string };
  warnings: string[];
  alerts: SourceAlert[];
  prefill: { unknownKeys: string[]; errors: string[] };
}

export interface PipelineInputs {
  /** One confirmed certificate, a list, or one/more raw Form 16 PDFs. */
  form16?: ArrayBuffer | Form16Summary[];
  /**
   * A certificate the user transcribed by hand (no PDF). Reconciles as `manual`,
   * never as `form16`, so D12 cannot report user-entered pay as certificate data.
   */
  manualCertificate?: Form16Summary | Form16Summary[];
  broker?: WorkBook;
  /** Already-parsed broker rows (manual capital-gains rows use the same shape). */
  brokerRows?: BrokerRow[];
  prefill?: object;
  manual?: Partial<NormalizedIncome>;
  /** Confirmed detail fragments the section writers consume. */
  houseProperty?: HousePropertyFrag;
  hra?: HraFrag;
  otherSources?: OtherSourcesFrag;
  deductionsDetail?: DeductionsFrag;
  /** Confirmed credit/challan rows (manual entries use the same carriers). */
  taxPayments?: TaxPaymentsFrag;
  tdsTcs?: TdsTcsFrag;
  loss?: LossFrag;
  manualIdentity?: IdentityFrag;
  /** Original-return facts when this filing revises an earlier return (s.139(5)). */
  revisedReturn?: RevisedReturnFrag;
  disqualifiers?: string[];
  /** Declaration facts are user-supplied; the tool never fills them itself. */
  verification?: { fatherName: string; capacity: string; place: string; date?: string };
  regimeAnswer?: RegimeFrag;
  hpCount?: number;
  /** Pinned filing date (ISO) under test; defaults to today. */
  today?: string;
}

const ZERO_INCOME: Partial<NormalizedIncome> = {
  salary: 0,
  dividend: 0,
  otherIncome: 0,
  houseProperty: 0,
  housePropertyNew: 0,
  deductionsOld: {},
  specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
  presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  agricultural: 0,
  bflLoss: 0,
  capitalLossBf: 0,
};

const SCALAR_PATHS = [
  'salary',
  'salaryExemptAllowances',
  'professionalTax',
  'entertainmentAllowance16ii',
  'employerNps',
  'basicPlusDa',
  'dividend',
  'otherIncome',
  'stcgSlab',
  'houseProperty',
  'housePropertyNew',
  'familyPension',
  'relief89',
  'agricultural',
  'bflLoss',
  'capitalLossBf',
] as const;

const isRecord = (value: unknown): value is AnyRec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Typed errors that mean "the user must review", never a programming bug. */
const TYPED_ERRORS = new Set([
  'IncomeError',
  'EngineError',
  'SummaryError',
  'PluginPermitError',
  'AsciiSanitizeError',
  'CGClassifyError',
  'CapGainsError',
  'NormalizeError',
  'MoneyError',
  'ParseAmountError',
  'L2TypeError',
  'FormTotalsError',
]);

/** Keeps the last value per (path, source) — only used where one source may legitimately repeat. */
function keepLastPerSource(values: SourceValue[]): SourceValue[] {
  const last = new Map<string, number>();
  values.forEach((entry, index) => last.set(`${entry.path}|${entry.source}`, index));
  return values.filter((entry, index) => last.get(`${entry.path}|${entry.source}`) === index);
}

function flattenIncome(
  income: Partial<NormalizedIncome> | undefined,
  source: SourceValue['source'],
  out: SourceValue[],
  includeSpecialPlus: boolean,
): void {
  if (!income) return;
  for (const path of SCALAR_PATHS) {
    const value = income[path];
    if (value !== undefined) out.push({ path, source, value });
  }
  for (const [key, value] of Object.entries(income.deductionsOld ?? {})) {
    if (value !== undefined) out.push({ path: `deductionsOld.${key}`, source, value });
  }
  if (includeSpecialPlus) {
    for (const [key, value] of Object.entries(income.specialPlus ?? {})) {
      if (value !== undefined) out.push({ path: `specialPlus.${key}`, source, value });
    }
  }
}

function flattenIdentity(
  identity: IdentityFrag | undefined,
  source: SourceValue['source'],
  out: SourceValue[],
): void {
  if (!identity) return;
  if (identity.pan !== undefined) out.push({ path: 'identity.pan', source, value: identity.pan });
  if (identity.status !== undefined) out.push({ path: 'identity.status', source, value: identity.status });
  if (identity.residentialStatus !== undefined) {
    out.push({ path: 'identity.residentialStatus', source, value: identity.residentialStatus });
  }
  if (identity.seventhProvisio139 !== undefined) {
    out.push({ path: 'identity.seventhProvisio139', source, value: identity.seventhProvisio139 });
  }
  if (identity.dob !== undefined) out.push({ path: 'identity.dob', source, value: identity.dob });
  if (identity.email !== undefined) out.push({ path: 'identity.email', source, value: identity.email });
  if (identity.mobile !== undefined) out.push({ path: 'identity.mobile', source, value: identity.mobile });
  for (const part of ['first', 'middle', 'last'] as const) {
    const value = identity.name?.[part];
    if (value !== undefined) out.push({ path: `identity.name.${part}`, source, value });
  }
  for (const [key, value] of Object.entries(identity.address ?? {})) {
    if (value !== undefined) out.push({ path: `identity.address.${key}`, source, value });
  }
  if (identity.banks !== undefined) {
    out.push({
      path: 'identity.banks',
      source,
      value: JSON.stringify(
        [...identity.banks].sort((a, b) => (a.accountNumber < b.accountNumber ? -1 : 1)),
      ),
    });
  }
}

function identityFromUse(
  use: Array<{ path: string; value: string | number }>,
  fallback: IdentityFrag | undefined,
): IdentityFrag | undefined {
  const get = (path: string): string | undefined => {
    const value = use.find((entry) => entry.path === path)?.value;
    return value === undefined ? undefined : String(value);
  };
  const pan = get('identity.pan');
  const first = get('identity.name.first');
  const last = get('identity.name.last');
  if (!pan && !first && !last) return fallback;
  const identity: IdentityFrag = {};
  if (pan) identity.pan = pan;
  const status = get('identity.status');
  if (status === 'I' || status === 'H') identity.status = status;
  const residentialStatus = get('identity.residentialStatus');
  if (residentialStatus === 'RES' || residentialStatus === 'NRI' || residentialStatus === 'NOR') {
    identity.residentialStatus = residentialStatus;
  }
  const seventh = get('identity.seventhProvisio139');
  if (seventh === 'Y' || seventh === 'N') identity.seventhProvisio139 = seventh;
  const dob = get('identity.dob');
  if (dob) identity.dob = dob;
  const email = get('identity.email');
  if (email) identity.email = email;
  const mobile = get('identity.mobile');
  if (mobile) identity.mobile = mobile;
  if (first && last) {
    const middle = get('identity.name.middle');
    identity.name = middle ? { first, middle, last } : { first, last };
  }
  const address: NonNullable<IdentityFrag['address']> = {};
  for (const key of [
    'residenceNo',
    'residenceName',
    'roadOrStreet',
    'localityOrArea',
    'cityOrTownOrDistrict',
    'stateCode',
    'countryCode',
    'pinCode',
  ] as const) {
    const value = get(`identity.address.${key}`);
    if (value !== undefined) address[key] = value;
  }
  if (Object.keys(address).length > 0) identity.address = address;
  const banks = use.find((entry) => entry.path === 'identity.banks')?.value;
  if (typeof banks === 'string' && banks !== '') {
    identity.banks = JSON.parse(banks) as NonNullable<IdentityFrag['banks']>;
  }
  return identity;
}

/** Broker rows -> engine specialPlus and schedule rows; v1 refuses business rows. */
const CG_BUCKET = {
  '111a': 'stcg111a',
  '112a': 'ltcg112a',
  '112': 'ltcg112',
} as const;

function capitalGainsFromRows(rows: BrokerRow[]): { specialPlus: NormalizedIncome['specialPlus']; cgRows: CGRow[] } {
  const specialPlus = { stcg111a: 0, ltcg112a: 0, ltcg112: 0 };
  const cgRows: CGRow[] = [];
  for (const row of rows) {
    const classified = classifyCG(row);
    if ('business' in classified) {
      throw new PipelineError('manual_review_needed', [
        `${row.symbol}: ${classified.business} business income is not supported by the v1 contract - this return needs manual review.`,
      ]);
    }
    const net = classified.sale - classified.cost - classified.expenses;
    if (net < 0) {
      throw new PipelineError('manual_review_needed', [
        `${row.symbol}: a current-year capital loss is not supported by the v1 contract - use the manual review path.`,
      ]);
    }
    specialPlus[CG_BUCKET[classified.kind]] += net;
    cgRows.push(classified);
  }
  return { specialPlus, cgRows };
}

export { brokerReadFromWorkbook, brokerRowsFromWorkbook } from './brokerWorkbook';

function lossTotals(loss: LossFrag | undefined): {
  bflLoss: number;
  capitalLossBf: number;
  carriedForward: number;
} {
  if (!loss) return { bflLoss: 0, capitalLossBf: 0, carriedForward: 0 };
  const capital = new Set(['STCG20Per', 'STCG30Per', 'STCGAppRate', 'LTCG12_5Per']);
  return {
    bflLoss: loss.bfla.reduce((sum, row) => sum + row.amount, 0),
    capitalLossBf: loss.bfla
      .filter((row) => capital.has(row.head))
      .reduce((sum, row) => sum + row.amount, 0),
    // Losses of earlier years still being carried forward. ITR-1 has no ScheduleCFL, so these
    // have to reach the form rule even when no `bfla` row accompanies them (E5).
    carriedForward: loss.cfl.reduce((sum, row) => sum + row.amount, 0),
  };
}

const deepEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function resolveSchema(node: any, root: any): any {
  while (node?.$ref) {
    let target = root;
    for (const part of String(node.$ref).slice(2).split('/')) target = target?.[part];
    node = target;
  }
  return node;
}

function requiredAt(node: any, root: any): Set<string> {
  const resolved = resolveSchema(node, root);
  const required = new Set<string>(resolved?.required ?? []);
  for (const sub of resolved?.allOf ?? []) {
    for (const key of requiredAt(sub, root)) required.add(key);
  }
  return required;
}

function propertySchema(node: any, key: string, root: any): any {
  const resolved = resolveSchema(node, root);
  if (resolved?.properties?.[key] !== undefined) return resolved.properties[key];
  for (const sub of resolved?.allOf ?? []) {
    const found = propertySchema(sub, key, root);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * D45: the walker instantiates every optional block; an untouched one carries
 * skeleton placeholders that the utility schema rejects (`minItems: 1`, empty
 * enums, patterns). Drop optional nodes that are still byte-identical to the
 * skeleton. Required nodes stay and keep their plugin-written values.
 */
export function pruneUnused(
  value: unknown,
  pristine: unknown,
  schemaNode: unknown,
  schema: object,
  keepKeys?: ReadonlySet<string>,
): unknown {
  if (!isRecord(value) || !isRecord(pristine)) return value;
  const required = requiredAt(schemaNode, schema);
  for (const key of Object.keys(pristine)) {
    if (!(key in value)) continue;
    // A deliberately written value that happens to equal the skeleton seed (an optional
    // Y/N field written as 'N') is kept when the caller names it (TAX-11).
    if (!required.has(key) && keepKeys?.has(key) !== true && deepEqual(value[key], pristine[key])) {
      delete value[key];
      continue;
    }
    pruneUnused(value[key], pristine[key], propertySchema(schemaNode, key, schema), schema, keepKeys);
  }
  return value;
}

const layerOfL1 = (errors: Array<{ path: string; message: string }>): LayerResult => ({
  pass: errors.length === 0,
  errors: errors.map((error) => `${error.path}: ${error.message}`),
});

const layerOfL2 = (errors: Array<{ path: string; message: string }>): LayerResult => ({
  pass: errors.length === 0,
  errors: errors.map((error) => `${error.path}: ${error.message}`),
});

const layerOfL3 = (errors: Array<{ path: string; message: string }>): LayerResult => ({
  pass: errors.length === 0,
  errors: errors.map((error) => `${error.path}: ${error.message}`),
});

export async function compilePipeline(
  inputs: PipelineInputs,
  plugins: SectionPlugin[],
): Promise<PipelineResult> {
  try {
    const prefill = inputs.prefill === undefined
      ? { mapped: {}, fragments: {}, unknownKeys: [], errors: [], ok: true }
      : mapPrefill(inputs.prefill);

    const summaries = inputs.form16 === undefined
      ? []
      : Array.isArray(inputs.form16)
        ? inputs.form16
        : [await parseForm16(inputs.form16)];
    const manualInput = inputs.manualCertificate === undefined
      ? []
      : Array.isArray(inputs.manualCertificate)
        ? inputs.manualCertificate
        : [inputs.manualCertificate];
    if (summaries.length > 0 && manualInput.length > 0) {
      throw new PipelineError('manual_review_needed', [
        'Supply either a Form 16 PDF or the transcribed certificate, not both — two certificates would double-count the salary.',
      ]);
    }
    summaries.push(...manualInput);
    const manualOnly = manualInput.length > 0 && inputs.form16 === undefined;
    // A transcribed certificate is the user's own data: D12 must label it `manual`.
    const certificateSource: SourceName = summaries.length > 0 && !manualOnly
      ? 'form16'
      : 'manual';
    if (summaries.length > 0 && summaries.some((summary) => summary.fy !== FILING_FY)) {
      throw new PipelineError('manual_review_needed', [
        `Form 16 belongs to ${summaries.map((summary) => summary.fy).join(', ')}; this return is ${FILING_FY}.`,
      ]);
    }
    const form16Set = summaries.length > 0 ? aggregateForm16(summaries) : undefined;
    const bridge: Form16Income | undefined = form16Set ? mapForm16Set(form16Set) : undefined;

    const brokerRows = inputs.brokerRows ?? (inputs.broker ? brokerRowsFromWorkbook(inputs.broker) : []);
    const { specialPlus, cgRows } = capitalGainsFromRows(brokerRows);
    const turnover = deriveTurnover(brokerRows);

    // --- reconcile every overlapping field --------------------------------
    // Scalar salary/credit overrides have no schedule writer: a manual edit
    // must correct the certificate/row set, not just the engine inputs.
    const salaryOverrides = ['salary', 'salaryExemptAllowances', 'professionalTax', 'entertainmentAllowance16ii', 'employerNps']
      .filter((field) => inputs.manual?.[field as keyof NormalizedIncome] !== undefined);
    if (salaryOverrides.length > 0) {
      throw new PipelineError('manual_review_needed', [
        `Salary fields (${salaryOverrides.join(', ')}) come from the Form 16 certificate; correct the certificate instead of overriding them.`,
      ]);
    }
    if (inputs.manual?.tds !== undefined || inputs.manual?.tcs !== undefined) {
      throw new PipelineError('manual_review_needed', [
        'TDS/TCS must be supplied as credit rows (taxPayments/tdsTcs or prefill), not as a scalar.',
      ]);
    }

    const values: SourceValue[] = [];
    flattenIdentity(prefill.fragments.identity, 'prefill', values);
    flattenIdentity(inputs.manualIdentity, 'manual', values);
    flattenIncome(prefill.mapped, 'prefill', values, true);
    flattenIncome(bridge?.income, certificateSource, values, false);
    // `flattenIncome` below deliberately skips manual `specialPlus`, because manual capital gains
    // are a cross-check against the broker rows. Crypto and winnings have no row source at all, so
    // without this refusal the amount vanishes while L1 and L2 pass on a return that omits income
    // the person has (E4). Refuse; building it silently is the one thing that may never happen.
    const manualSpecial = inputs.manual?.specialPlus;
    if ((manualSpecial?.vda ?? 0) !== 0) {
      throw new PipelineError('manual_review_needed', [
        'A crypto or virtual-asset figure was entered by hand. This version cannot write the schedule that records it, so the return is not built rather than built without it.',
      ]);
    }
    if ((manualSpecial?.winnings ?? 0) !== 0) {
      throw new PipelineError('manual_review_needed', [
        'A lottery or game-show winnings figure was entered by hand. This version cannot write the schedule that records it, so the return is not built rather than built without it.',
      ]);
    }
    // When loss rows are supplied they own the totals; a scalar alongside them
    // is a duplicate source, not a second opinion.
    const manualForSources = inputs.loss
      ? { ...inputs.manual, bflLoss: undefined, capitalLossBf: undefined }
      : inputs.manual;
    flattenIncome(manualForSources, 'manual', values, false);
    // The broker row set is the schedule's row set; manual CG is a cross-check.
    for (const [key, amount] of Object.entries(specialPlus)) {
      values.push({ path: `specialPlus.${key}`, source: 'broker', value: amount });
    }
    if (bridge) {
      values.push({ path: 'reported.houseProperty', source: certificateSource, value: bridge.reported.houseProperty ?? 0 });
      values.push({ path: 'reported.otherSources', source: certificateSource, value: bridge.reported.otherSources ?? 0 });
      if (inputs.manual?.houseProperty !== undefined) {
        values.push({ path: 'reported.houseProperty', source: 'manual', value: inputs.manual.houseProperty });
      }
      const manualOther = (inputs.manual?.otherIncome ?? 0) + (inputs.manual?.dividend ?? 0);
      if (inputs.manual?.otherIncome !== undefined || inputs.manual?.dividend !== undefined) {
        values.push({ path: 'reported.otherSources', source: 'manual', value: manualOther });
      }
    }

    const creditRows = (inputs.tdsTcs ?? prefill.fragments.tdsTcs)?.rows ?? [];
    // A salary credit is written to ScheduleTDS1/TDSonSalaries from a certificate alone (the
    // row needs the income chargeable under salaries, which a credit row does not carry), so a
    // credit with no certificate for its employer would vanish from taxes paid while the return
    // still builds. Refuse instead of inventing that income. A row carrying neither TAN nor
    // name is an aggregate comparison row only: it matches any certificate by total, and with
    // no certificate it is unmatched like any other.
    const cleanIdentity = (value: string | undefined): string =>
      (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const unmatchedSalaryCredits = creditRows.filter((row) => {
      if (row.kind !== 'tds' || row.head !== 'salary' || row.amount === 0) return false;
      const tan = cleanIdentity(row.deductorTan);
      const name = cleanIdentity(row.deductorName);
      if (tan === '' && name === '') return summaries.length === 0;
      return !summaries.some((summary) => {
        const certTan = cleanIdentity(summary.employerTan);
        // The TAN is the employer's identity; when both sides carry one it decides, so a
        // matching name cannot rescue a different TAN. Without both TANs, the cleaned name does.
        if (tan !== '' && certTan !== '') return tan === certTan;
        const certName = cleanIdentity(summary.employerName);
        return name !== '' && certName !== '' && name === certName;
      });
    });
    if (unmatchedSalaryCredits.length > 0) {
      throw new PipelineError('manual_review_needed', unmatchedSalaryCredits.map((row) =>
        `Salary tax deducted at source of ₹${toRupees(row.amount).toLocaleString('en-IN')} from ${row.deductorName?.trim() || 'an unknown deductor'} (TAN ${row.deductorTan?.trim() || 'unknown'}) has no matching Form 16 or manual employer certificate in this return. Upload the Form 16 for this employer, or confirm the employer and salary details on the salary section. The credit was not claimed and no return was built.`));
    }
    const creditTotals = new Map<string, { path: string; source: SourceValue['source']; total: number }>();
    for (const row of creditRows) {
      const path = row.kind === 'tcs' ? 'tcs' : row.head === 'salary' ? 'tds.salary' : 'tds.other';
      const key = `${path}|${row.source}`;
      const current = creditTotals.get(key) ?? { path, source: row.source, total: 0 };
      current.total += row.amount;
      creditTotals.set(key, current);
    }
    if (form16Set) values.push({ path: 'tds.salary', source: certificateSource, value: form16Set.tds });
    for (const entry of creditTotals.values()) {
      values.push({ path: entry.path, source: entry.source, value: entry.total });
    }

    const paymentAlerts: SourceAlert[] = [];
    if (inputs.taxPayments && (prefill.fragments.taxPayments?.rows.length ?? 0) > 0) {
      const total = (rows: TaxPaymentsFrag['rows'], kind: 'advance' | 'selfAssessment'): number =>
        rows.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.amount, 0);
      for (const kind of ['advance', 'selfAssessment'] as const) {
        const manual = total(inputs.taxPayments.rows, kind);
        const fromPrefill = total(prefill.fragments.taxPayments!.rows, kind);
        if (manual !== fromPrefill) {
          paymentAlerts.push({
            path: `taxPayments.${kind}`,
            used: { source: 'manual', value: manual },
            other: { source: 'prefill', value: fromPrefill },
          });
        }
      }
    }

    const prefillLoss = prefill.fragments.loss;
    if (prefillLoss) {
      const totals = lossTotals(prefillLoss);
      values.push({ path: 'bflLoss', source: 'prefill', value: totals.bflLoss });
      values.push({ path: 'capitalLossBf', source: 'prefill', value: totals.capitalLossBf });
    }
    if (inputs.loss) {
      const totals = lossTotals(inputs.loss);
      values.push({ path: 'bflLoss', source: 'manual', value: totals.bflLoss });
      values.push({ path: 'capitalLossBf', source: 'manual', value: totals.capitalLossBf });
    }

    // A transcribed certificate IS `manual` data, so an explicit manual value for
    // the same path is an edit of it, not a second opinion. Keep the later one.
    // With a parsed PDF the two sources differ and reconciliation still compares.
    const reconciled = manualOnly ? keepLastPerSource(values) : values;
    const { alerts, use } = reconcileSources(reconciled);
    const useMap = new Map(use.map((entry) => [entry.path, entry.value]));

    const manualCgChecks: SourceAlert[] = [];
    for (const key of ['stcg111a', 'ltcg112a', 'ltcg112'] as const) {
      const manual = inputs.manual?.specialPlus?.[key];
      if (manual === undefined) continue;
      const fromBroker = specialPlus[key];
      if (manual !== fromBroker) {
        manualCgChecks.push({
          path: `specialPlus.${key}`,
          used: { source: 'broker', value: fromBroker },
          other: { source: 'manual', value: manual },
        });
      }
    }

    // --- resolved raw material --------------------------------------------
    const resolved: AnyRec = structuredClone(ZERO_INCOME) as AnyRec;
    resolved.specialPlus = { ...specialPlus };
    for (const [path, value] of useMap) {
      if (path.startsWith('identity.')) continue;
      if (path.startsWith('tds.') || path === 'tcs') continue;
      if (path.startsWith('deductionsOld.')) {
        resolved.deductionsOld[path.slice('deductionsOld.'.length)] = value;
      } else if (path.startsWith('specialPlus.')) {
        resolved.specialPlus[path.slice('specialPlus.'.length)] = value;
      } else if ((SCALAR_PATHS as readonly string[]).includes(path)) {
        resolved[path] = value;
      }
    }
    const numberAt = (path: string): number => {
      const value = useMap.get(path);
      return typeof value === 'number' ? value : 0;
    };
    resolved.tds = numberAt('tds.salary') + numberAt('tds.other');
    resolved.tcs = numberAt('tcs');
    if (inputs.manual?.presumptive) resolved.presumptive = inputs.manual.presumptive;

    const resolvedLoss = inputs.loss ?? prefillLoss;
    // One input, one figure (R7): the property rows own the house-property net for both regimes,
    // and the pre-clamp figure for the carry-forward (E6). A typed scalar that disagrees is refused
    // by name -- the old tie error pointed at TotalIncome and never at house property.
    if (inputs.houseProperty !== undefined) {
      const computed = normalizeHouseProperty(inputs.houseProperty);
      for (const [key, value] of [
        ['houseProperty', computed.old],
        ['housePropertyNew', computed.new],
      ] as const) {
        const typed = useMap.get(key);
        if (typeof typed === 'number' && typed !== value) {
          throw new PipelineError('manual_review_needed', [
            `House-property figures disagree: the property rows give ${value} paise for ${key} but the typed total says ${typed} - one of the two is wrong.`,
          ]);
        }
        resolved[key] = value;
      }
      if (resolved.hpPreClampNet === undefined) resolved.hpPreClampNet = computed.preClampOld;
    }
    const income = assembleIncome(resolved as Partial<NormalizedIncome>);
    const resolvedIdentity = identityFromUse(use, inputs.manualIdentity ?? prefill.fragments.identity);
    if (resolvedIdentity?.status !== undefined && resolvedIdentity.status !== 'I') {
      throw new PipelineError('manual_review_needed', ['Only individual taxpayers are supported (status HUF is out of scope).']);
    }
    if (resolvedIdentity?.residentialStatus !== undefined && resolvedIdentity.residentialStatus !== 'RES') {
      throw new PipelineError('manual_review_needed', ['Only resident taxpayers are supported (NRI/NOR is out of scope).']);
    }
    if (resolvedIdentity?.seventhProvisio139 === 'Y') {
      throw new PipelineError('manual_review_needed', ['Foreign-asset/foreign-income disclosures are out of scope for v1.']);
    }

    // Every non-zero head needs the detail rows its writer consumes; a scalar
    // without rows would silently leave the schedule out (a wrong return).
    const otherHead = Math.abs(income.dividend) + Math.abs(income.otherIncome)
      + Math.abs(income.familyPension ?? 0);
    if (otherHead > 0 && inputs.otherSources === undefined) {
      throw new PipelineError('manual_review_needed', [
        'Other-sources income is present but no detail rows were supplied; pass `otherSources` (AIS/certificate rows).',
      ]);
    }
    if ((income.houseProperty !== 0 || income.housePropertyNew !== 0) && inputs.houseProperty === undefined) {
      throw new PipelineError('manual_review_needed', [
        'House-property income is present but no property rows were supplied; pass `houseProperty`.',
      ]);
    }
    if ((income.stcgSlab ?? 0) !== 0) {
      throw new PipelineError('manual_review_needed', [
        'Slab-rate short-term capital gains (debt funds etc.) have no schedule writer in v1 - manual review.',
      ]);
    }

    // --- engine + gates ----------------------------------------------------
    const resolvedDob = resolvedIdentity?.dob;
    if (!resolvedDob) {
      throw new PipelineError('manual_review_needed', [
        'Age band cannot be derived: identity.dob is missing - confirm the date of birth (drives the old-regime slabs and the 80TTA/80TTB split).',
      ]);
    }
    let age: 18 | 60 | 80;
    try {
      age = ageFromDob(resolvedDob, PREVIOUS_YEAR_END);
    } catch (error) {
      throw new PipelineError('manual_review_needed', [(error as Error).message]);
    }
    const business = income.presumptive.applicable || turnover.fno > 0 || turnover.intraday > 0;
    const lossForm: 'ITR-2' | 'ITR-3' = business ? 'ITR-3' : 'ITR-2';
    const lossOptions = resolvedLoss && (income.bflLoss > 0 || income.capitalLossBf > 0)
      ? { loss: resolvedLoss, form: lossForm }
      : {};
    const outcome = computeBothRegimes(income, { age, ...lossOptions });
    // Schedule AL is required above ₹50 lakh and this version asks no asset questions, so a file
    // at that level cannot be completed. Refuse before building one the utility would reject (E2).
    if (outcome.old.taxableTotal > GATE_LIMITS.income50L || outcome.new.taxableTotal > GATE_LIMITS.income50L) {
      throw new PipelineError('manual_review_needed', [
        'Total income above ₹50,00,000 needs a statement of assets and liabilities, and this version does not ask for one. Nothing was built.',
      ]);
    }
    const selected = outcome[outcome.selected];
    const choice = selectForm({
      ...income,
      fnoTurnover: turnover.fno,
      intradayTurnover: turnover.intraday,
      capitalGains: computeCG(cgRows),
      hpCount: inputs.hpCount ?? 0,
      totalIncome: selected.taxableTotal,
      // E5: every `cfl` row is a loss this return must carry forward, whatever `bfla` says.
      carriedForward: lossTotals(resolvedLoss).carriedForward,
      // E6: the part of this year's house-property loss that no head absorbed. The clamped net is
      // all the engine taxes, so the remainder comes from the pre-clamp figure. The new regime
      // never carries a house-property loss, so the old-regime set-off is the one that matters.
      hpCurrentLoss: Math.max(
        0,
        -(income.hpPreClampNet ?? income.houseProperty) - (outcome.hpCurLossSetOff?.old ?? 0),
      ),
      disqualifiers: inputs.disqualifiers,
    });
    if ('error' in choice) throw new PipelineError('manual_review_needed', choice.error);
    const form = choice.form;
    if (form === 'ITR-4' && inputs.regimeAnswer?.form10IeaEarlierAYOldRegime === undefined) {
      throw new PipelineError('manual_review_needed', [
        'ITR-4 requires the Form 10-IEA answer (whether the old regime was opted in an earlier AY) - it is a user fact (D23).',
      ]);
    }
    const dueDate = DUE_DATE[form];
    const today = inputs.today ?? indiaToday();
    const filingDate = new Date(`${today}T00:00:00Z`);
    const revision = inputs.revisedReturn;
    if (revision) {
      if (!/^\d{15}$/.test(revision.originalAckNumber)) {
        throw new PipelineError('manual_review_needed', [
          'revisedReturn.originalAckNumber must be the 15-digit acknowledgement number of the original return.',
        ]);
      }
      if (!isRealDate(revision.originalFiledOn)) {
        throw new PipelineError('manual_review_needed', [
          `revisedReturn.originalFiledOn "${revision.originalFiledOn}" is not a real ISO date.`,
        ]);
      }
      if (new Date(`${revision.originalFiledOn}T00:00:00Z`).getTime() > filingDate.getTime()) {
        throw new PipelineError('manual_review_needed', [
          'revisedReturn.originalFiledOn is after the revised filing date - confirm the two dates.',
        ]);
      }
      if (filingDate.getTime() > new Date('2027-03-31T00:00:00Z').getTime()) {
        throw new PipelineError('manual_review_needed', [
          'A revised return cannot be filed after 31 Mar 2027 for AY 2026-27.',
        ]);
      }
    }
    const originalFilingDate = revision
      ? new Date(`${revision.originalFiledOn}T00:00:00Z`)
      : filingDate;
    // s.115BAC(6): a belated return cannot opt out of the new regime.
    const filedLate = originalFilingDate.getTime() > new Date(`${dueDate}T00:00:00Z`).getTime();
    const finalOutcome = filedLate
      ? computeBothRegimes(income, { age, filedLate: true, ...lossOptions })
      : outcome;

    const taxPayments = inputs.taxPayments ?? prefill.fragments.taxPayments;
    const fragments: Fragments = {
      ...prefill.fragments,
      ...(inputs.taxPayments ? { taxPayments: inputs.taxPayments } : {}),
      ...(inputs.tdsTcs ? { tdsTcs: inputs.tdsTcs } : {}),
      ...(inputs.houseProperty ? { houseProperty: inputs.houseProperty } : {}),
      ...(inputs.hra ? { hra: inputs.hra } : {}),
      ...(inputs.otherSources ? { otherSources: inputs.otherSources } : {}),
      ...(inputs.deductionsDetail ? { deductions: inputs.deductionsDetail } : {}),
      ...(resolvedIdentity ? { identity: resolvedIdentity } : {}),
      ...(summaries.length > 0 ? { form16: summaries } : {}),
      ...(brokerRows.length > 0 ? { broker: brokerRows } : {}),
      ...(resolvedLoss ? { loss: resolvedLoss } : {}),
      ...(inputs.regimeAnswer ? { regime: inputs.regimeAnswer } : {}),
    };
    const withFragments = { ...income, fragments };

    const registry = registerPlugins(plugins);
    const basicExemption = (regime: 'old' | 'new'): number => {
      const slab = regime === 'new' ? NEW_REGIME_SLABS_AY26[0] : OLD_REGIME_SLABS[age][0];
      if (slab.upto === null) throw new Error('orchestrator: the basic-exemption slab has no upper bound.');
      return slab.upto;
    };

    // Schedules that had content before pruning and are gone from the written file, across both
    // sides. §6.5: the screen may say nothing was left out only if the return can prove it.
    const dropped = new Set<string>();

    const buildSide = (regime: 'old' | 'new'): RegimeSide => {
      const skeleton = buildSkeleton(SCHEMAS[form] as Record<string, unknown>, form);
      const skeletonKey = form.replace('-', '');
      const root = (skeleton as AnyRec).ITR[skeletonKey] as AnyRec;
      const pristine = structuredClone(root);
      const taxes = computeInterest({
        dueDate: new Date(`${dueDate}T00:00:00Z`),
        filingDate,
        taxDue: finalOutcome[regime].total,
        totalIncome: finalOutcome[regime].taxableTotal,
        basicExemption: basicExemption(regime),
        tds: (income.tds ?? 0) + (income.tcs ?? 0),
        advanceTax: (taxPayments?.rows ?? [])
          .filter((row) => row.kind === 'advance')
          .map((row) => ({ date: new Date(`${row.date}T00:00:00Z`), amount: row.amount })),
        selfAssess: (taxPayments?.rows ?? [])
          .filter((row) => row.kind === 'selfAssessment')
          .map((row) => ({ date: new Date(`${row.date}T00:00:00Z`), amount: row.amount })),
        age,
        presumptive: income.presumptive.applicable,
        hasBusinessIncome: business,
        originalFilingDate,
        revisedReturn: !!revision,
      });

      const ctx = {
        regime,
        age,
        loss: resolvedLoss,
        revisedReturn: revision,
        businessTurnover: turnover,
        engine: {
          hpBfLossSetOff: finalOutcome.hpBfLossSetOff,
          hpCurLossSetOff: finalOutcome.hpCurLossSetOff,
          hpCurLossSetOffByHead: finalOutcome.hpCurLossSetOffByHead,
          ccd1Allowed: finalOutcome[regime].ccd1Allowed,
        },
      };
      const sections = [];
      const warnings: string[] = [...(bridge?.warnings ?? [])];
      for (const id of registry.manifestFor(form)) {
        const result = registry.apply(id, form, withFragments, root, ctx);
        sections.push(result.sectionTotals);
        warnings.push(...result.leftovers);
      }

      // Lifecycle facts owned by the orchestrator (D31/D45).
      const filing = (form === 'ITR-2' || form === 'ITR-3'
        ? root.PartA_GEN1.FilingStatus
        : root.FilingStatus) as AnyRec;
      filing.ItrFilingDueDate = dueDate;
      root.CreationInfo.JSONCreationDate = today;
      if (form === 'ITR-3') {
        // The gate keeps the return below the s.44AB turnover thresholds, so
        // no audit applies; these are required negative confirmations.
        const audit = root.PartA_GEN2?.AuditInfo as AnyRec | undefined;
        if (audit) {
          audit.LiableSec44AAflg = 'N';
          audit.IncDclrdUs = 'N';
          audit.LiableSec44ABflg = 'N';
          audit.LiableSec92Eflg = 'N';
          audit.AccountAuditFlag = 'N';
        }
      }
      if (form === 'ITR-1' || form === 'ITR-4') {
        // Derived from the certificate's employer category; 'NA' only when the
        // certificate did not print it.
        const nature = form16Set?.employers[0]?.natureOfEmployment;
        root.PersonalInfo.EmployerCategory = nature ?? 'NA';
      }
      // A hand-typed certificate has no printed form to compare; the engine's own standard
      // deduction is the only one. A parsed Form 16 keeps the cross-check.
      if (form16Set && !manualOnly) {
        const netSalary = form16Set.grossSalary
          - (regime === 'old'
            ? form16Set.exemptRetirement + form16Set.exemptAllowances
            : form16Set.exemptRetirement);
        const engineStd = Math.min(netSalary, regime === 'old' ? STD_DED_OLD : STD_DED_NEW);
        const printedStd = summaries.reduce((sum, entry) => sum + entry.stdDedCalculated, 0);
        if (printedStd !== engineStd) {
          warnings.push(
            `Form 16 prints a standard deduction of ₹${Math.round(printedStd / 100)} but the ${regime} regime applies ₹${Math.round(engineStd / 100)} - confirm the certificate.`,
          );
        }
      }
      if (inputs.verification) {
        const declaration = root.Verification.Declaration as AnyRec;
        const name = resolvedIdentity?.name;
        if (name) declaration.AssesseeVerName = [name.first, name.middle, name.last].filter(Boolean).join(' ');
        declaration.FatherName = inputs.verification.fatherName;
        if (resolvedIdentity?.pan) declaration.AssesseeVerPAN = resolvedIdentity.pan;
        root.Verification.Capacity = inputs.verification.capacity;
        root.Verification.Place = inputs.verification.place;
        // ITR-1/2/4 Verification has no Date property (only ITR-3 does).
        if (form === 'ITR-3') root.Verification.Date = inputs.verification.date ?? today;
      }

      const summarized = applySummaries(form, sections, {
        tax: { ...finalOutcome[regime], ...computeCG([]) },
        interest: { a234: taxes.a234, b234: taxes.b234, c234: taxes.c234, f234: taxes.f234, i234: taxes.i234 },
        lossSetOff: finalOutcome.lossSetOff,
        hpCurLoss: finalOutcome.hpCurLoss?.[regime],
        // The pre-clamp figure is an old-regime fact: under the new regime a house-property loss
        // lapses, so the clamped figure is the whole story and must not borrow old's number (E6).
        hpPreClampNet: regime === 'old' ? income.hpPreClampNet : undefined,
        hpCurLossSetOff: finalOutcome.hpCurLossSetOff?.[regime],
        hpCurLossSetOffByHead: finalOutcome.hpCurLossSetOffByHead?.[regime],
        specialRows: finalOutcome.specialRows?.[regime],
      }, root) as AnyRec;
      warnings.push(...finalOutcome[regime].warnings, ...taxes.assumptions);

      // TAX-11: the ITR-4 current-year 10-IEA answer (B) is optional in the schema, so a
      // written 'N' equals the skeleton seed and would be pruned; keep it exactly when the
      // identity plugin writes it (new side always at A23 = N, old side only when collected).
      const keepB = form === 'ITR-4'
        && inputs.regimeAnswer?.form10IeaEarlierAYOldRegime === 'N'
        && (regime === 'new' || inputs.regimeAnswer.form10IeaCurrAYOldRegime !== undefined);
      const keep = new Set<string>();
      if (keepB) keep.add('F10IEACurrAYOldRegime');
      // TAX-06: the no-accounts balance sheet is written by hand on an ITR-3
      // presumptive return. A typed 0 equals the skeleton seed, so the block and
      // every figure must survive D45; each name is unique in the ITR-3 schema.
      if (form === 'ITR-3' && income.presumptive.section !== undefined) {
        for (const key of [
          'NoBooksOfAccBS', 'TotSundryDbtAmt', 'TotSundryCrdAmt', 'TotStkInTradAmt', 'CashBalAmt',
        ]) {
          keep.add(key);
        }
      }
      const pruned = pruneUnused(
        structuredClone(summarized),
        pristine,
        (SCHEMAS[form] as AnyRec).definitions?.[skeletonKey],
        SCHEMAS[form],
        keep.size > 0 ? keep : undefined,
      );
      for (const key of leftOutSchedules(summarized, pruned as object, pristine)) dropped.add(key);
      const compiled = sanitizeForUtility({ ITR: { [skeletonKey]: pruned } });
      const l1 = validateSchemaL1(compiled, SCHEMAS[form]);
      const l2 = runL2(form, compiled, registry.pluginsFor(form));
      const l3 = validateTemplateL3(compiled, TEMPLATES[form]);

      // Read the totals back from the written form, not from `root`: applySummaries
      // returns the completed tree, and recomputing here would drift from the file.
      const paid = readTotals(form, summarized);
      const explain = explainSide({
        tax: finalOutcome[regime],
        paid,
        tdsSource: form16Set ? certificateSource : 'manual',
      });

      return {
        regime,
        form,
        json: compiled,
        reasons: choice.reasons,
        totals: finalOutcome[regime],
        runs: {
          L1: layerOfL1(l1.errors),
          L2: layerOfL2(l2.violations),
          L3: layerOfL3(l3.errors),
        },
        warnings,
        explain,
        paid,
      };
    };

    const oldSide = buildSide('old');
    const newSide = buildSide('new');
    const warnings = [...new Set([...oldSide.warnings, ...newSide.warnings])];

    return {
      forms: { old: oldSide, new: newSide },
      checks: {
        ran: (['L1', 'L2', 'L3'] as const).filter(
          (layer) => oldSide.runs[layer] !== undefined && newSide.runs[layer] !== undefined,
        ),
        leftOut: [...dropped].sort(),
      },
      recommended: { regime: finalOutcome.selected, reasonCode: finalOutcome.reasonCode },
      warnings,
      alerts: [...alerts, ...paymentAlerts, ...manualCgChecks],
      prefill: { unknownKeys: prefill.unknownKeys, errors: prefill.errors },
    };
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    if (error instanceof Error && TYPED_ERRORS.has(error.name)) {
      throw new PipelineError('manual_review_needed', [error.message]);
    }
    throw error;
  }
}
