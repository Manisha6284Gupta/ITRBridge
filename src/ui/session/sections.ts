// The nine input sections, each a list of fields in data. The screen knows nothing about salary or
// shares; it renders the list. Validation happens at load, so a data file that names a field
// nothing stores — or a word the copy deck does not have — is a crash in the tests, not a person
// typing into a field that goes nowhere.
import business from '../../../data/ui/sections/business.en.json';
import details from '../../../data/ui/sections/details.en.json';
import house from '../../../data/ui/sections/house.en.json';
import losses from '../../../data/ui/sections/losses.en.json';
import other from '../../../data/ui/sections/other.en.json';
import paid from '../../../data/ui/sections/paid.en.json';
import salary from '../../../data/ui/sections/salary.en.json';
import savings from '../../../data/ui/sections/savings.en.json';
import shares from '../../../data/ui/sections/shares.en.json';
import type { FormKey } from '../scenes/_contract';
import { ANSWER_KEYS, type ManualAnswers } from './answers';
import { copy } from './copy';
import type { CopyKey } from './copy.types';
import { BUSINESS_NATURE_OPTIONS } from './businessNatures';
import { STATE_OPTIONS } from './states';

export type SectionId =
  | 'details'
  | 'salary'
  | 'house'
  | 'other'
  | 'shares'
  | 'savings'
  | 'paid'
  | 'losses'
  | 'business';

export const SECTION_IDS: readonly SectionId[] = [
  'details',
  'salary',
  'house',
  'other',
  'shares',
  'savings',
  'paid',
  'losses',
  'business',
];

export type SectionFieldKind = 'text' | 'money' | 'number' | 'date' | 'choice' | 'rows';
export type SectionFieldFormat = 'mobile' | 'email' | 'pan' | 'pin' | 'ifsc' | 'tan' | 'bankAccount';
const FORMATS: readonly SectionFieldFormat[] = ['mobile', 'email', 'pan', 'pin', 'ifsc', 'tan', 'bankAccount'];

export interface SectionOption {
  value: string;
  labelKey?: CopyKey;
  /** A word that is itself the data, like a state name — not screen copy. */
  label?: string;
}

export interface SectionField {
  id: keyof ManualAnswers;
  labelKey: CopyKey;
  helpKey?: CopyKey;
  kind: SectionFieldKind;
  options?: SectionOption[];
  /** A list that already exists in data, expanded at load. */
  optionsFrom?: 'states' | 'businessNatures' | 'properties';
  /** For `rows`: the fields of one row. A row cannot contain another row. */
  fields?: SectionField[];
  /** For `rows`: the words on the add button's row, e.g. "another property". */
  rowTitleKey?: CopyKey;
  /** Optional row groups start with an Add button instead of an empty required-looking row. */
  startEmpty?: boolean;
  /** Number fields may use the CBDT two-decimal percentage shape. */
  decimal?: boolean;
  /** For `rows`: if any field in a row has a value, these row fields are required. */
  rowRequired?: string[];
  /** A heading shown above the first field of a group, so a long form is scannable. */
  groupKey?: CopyKey;
  /** A plain format check on blur; the value is kept, never reverted. */
  format?: SectionFieldFormat;
  /** CBDT text limit; blank optional values stay absent. */
  maxLength?: number;
  appliesTo?: FormKey[];
  required?: boolean;
  /** Required only when another answer already on this screen has this value (or one of them). */
  requiredWhen?: { field: keyof ManualAnswers; equals: string | string[] };
  /** Shown only when another answer on this screen has this value (or one of them). */
  visibleWhen?: { field: keyof ManualAnswers; equals: string | string[] };
  /** Required only when another answer on this screen is a number greater than zero. */
  requiredWhenPositive?: keyof ManualAnswers;
}

export interface SectionSpec {
  id: SectionId;
  titleKey: CopyKey;
  appliesTo: FormKey[];
  /** False for the one section every return needs: its required fields are enforced even when empty. */
  canBeEmpty: boolean;
  fields: SectionField[];
}

const FORMS: readonly FormKey[] = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'];
const KINDS: readonly SectionFieldKind[] = ['text', 'money', 'number', 'date', 'choice', 'rows'];

function record(value: unknown, what: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${what} must be an object`);
  }
  return value as Record<string, unknown>;
}

function word(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${what} must be a non-empty word`);
  }
  return value;
}

function copyKey(value: unknown, what: string): CopyKey {
  const key = word(value, what);
  copy(key as CopyKey);
  return key as CopyKey;
}

function formList(value: unknown, what: string): FormKey[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${what} must name at least one form`);
  }
  return value.map((entry) => {
    const form = word(entry, `${what} entry`);
    if (!FORMS.includes(form as FormKey)) throw new Error(`${what} names an unknown form "${form}"`);
    return form as FormKey;
  });
}

/** The field names one row of each repeatable answer may use. Nothing else can be stored. */
const ROW_KEYS: Partial<Record<string, readonly string[]>> = {
  salaryRows: [
    'employerName',
    'employerTan',
    'grossSalary',
    'tds',
    'salary17_1',
    'basicSalary',
    'perquisites17_2',
    'profits17_3',
    'exemptions',
    'retirementExemptions',
    'professionalTax',
    'entertainmentAllowance',
    'employerNps',
    'employerAddress',
    'employerCity',
    'employerState',
    'natureOfEmployment',
  ],
  bankRows: ['bankName', 'accountNumber', 'ifsc', 'accountType'],
  otherRows: ['kind', 'amount', 'receivedOn'],
  advanceRows: ['amount', 'bsrCode', 'serial', 'date'],
  selfAssessmentRows: ['amount', 'bsrCode', 'serial', 'date'],
  house: [
    'type',
    'rent',
    'municipalTaxes',
    'interestPaid',
    'loanPurpose',
    'addrDetail',
    'city',
    'state',
    'share',
  ],
  houseCoOwners: ['property', 'name', 'pan', 'share'],
  houseLoans: [
    'property',
    'lenderType',
    'lenderName',
    'accountNo',
    'date',
    'totalLoan',
    'outstanding',
    'interest',
    'qualifiesFor2L',
  ],
  shareSales: [
    'name',
    'qty',
    'buyDate',
    'sellDate',
    'buyValue',
    'sellValue',
    'charges',
    'isin',
    'segment',
    'assetClass',
    'taxes',
    'stt',
    'fmv31Jan2018',
  ],
  donations: [
    'doneeName',
    'doneePan',
    'addrDetail',
    'city',
    'state',
    'pinCode',
    'category',
    'cash',
    'other',
  ],
  losses: ['head', 'fromAy', 'amount', 'filedOn'],
  tdsRows: ['deductorName', 'deductorTan', 'section', 'grossAmount', 'tdsAmount', 'year'],
  tcsRows: ['collectorName', 'collectorTan', 'grossAmount', 'tcsAmount', 'year'],
};

function parseField(
  raw: unknown,
  section: string,
  seen: Set<string>,
  rowKeys?: readonly string[],
): SectionField {
  const field = record(raw, `${section} field`);
  const id = word(field.id, `${section} field id`);
  const known = rowKeys ?? (ANSWER_KEYS as string[]);
  if (!known.includes(id)) {
    throw new Error(
      rowKeys === undefined
        ? `unknown field "${id}" in section "${section}"`
        : `unknown row field "${id}" in section "${section}"`,
    );
  }
  if (seen.has(id)) throw new Error(`section "${section}" names "${id}" twice`);
  seen.add(id);

  const kind = word(field.kind, `${section}.${id} kind`);
  if (!KINDS.includes(kind as SectionFieldKind)) {
    throw new Error(`${section}.${id} has an unknown kind "${kind}"`);
  }

  let format: SectionFieldFormat | undefined;
  if (field.format !== undefined) {
    const value = word(field.format, `${section}.${id} format`);
    if (!FORMATS.includes(value as SectionFieldFormat)) {
      throw new Error(`${section}.${id} has an unknown format "${value}"`);
    }
    format = value as SectionFieldFormat;
  }

  if (
    field.maxLength !== undefined &&
    (!Number.isInteger(field.maxLength) || (field.maxLength as number) <= 0)
  ) {
    throw new Error(`${section}.${id} maxLength must be a positive whole number`);
  }
  if (field.maxLength !== undefined && kind !== 'text') {
    throw new Error(`${section}.${id} maxLength is only valid for text`);
  }
  const maxLength = field.maxLength as number | undefined;

  let visibleWhen: SectionField['visibleWhen'];
  if (field.visibleWhen !== undefined) {
    const condition = record(field.visibleWhen, `${section}.${id} visibleWhen`);
    const name = word(condition.field, `${section}.${id} visibleWhen field`);
    if (name === id || !seen.has(name)) {
      throw new Error(`${section}.${id} visibleWhen must point to an earlier field`);
    }
    const equals = Array.isArray(condition.equals)
      ? condition.equals.map((entry) => word(entry, `${section}.${id} visibleWhen value`))
      : word(condition.equals, `${section}.${id} visibleWhen value`);
    visibleWhen = { field: name as keyof ManualAnswers, equals };
  }

  if (kind === 'rows') {
    if (rowKeys !== undefined) throw new Error(`${section}.${id}: a row cannot hold rows`);
    const shape = ROW_KEYS[id];
    if (shape === undefined) throw new Error(`${section}.${id} has no row shape`);
    if (!Array.isArray(field.fields) || field.fields.length === 0) {
      throw new Error(`${section}.${id} is a row with no fields`);
    }
    const rowSeen = new Set<string>();
    const nested = (field.fields as unknown[]).map((entry) =>
      parseField(entry, `${section}.${id}`, rowSeen, shape),
    );
    const rowRequired = field.rowRequired === undefined
      ? []
      : (field.rowRequired as unknown[]).map((entry) =>
          word(entry, `${section}.${id} rowRequired`),
        );
    for (const required of rowRequired) {
      if (!nested.some((entry) => String(entry.id) === required)) {
        throw new Error(`${section}.${id} rowRequired names an unknown row field "${required}"`);
      }
    }
    return {
      id: id as keyof ManualAnswers,
      labelKey: copyKey(field.labelKey, `${section}.${id} label`),
      ...(field.helpKey === undefined
        ? {}
        : { helpKey: copyKey(field.helpKey, `${section}.${id} help`) }),
      kind: 'rows',
      rowTitleKey: copyKey(field.rowTitleKey, `${section}.${id} row title`),
      ...(field.startEmpty === undefined ? {} : { startEmpty: field.startEmpty === true }),
      ...(rowRequired.length === 0 ? {} : { rowRequired }),
      ...(field.groupKey === undefined
        ? {}
        : { groupKey: copyKey(field.groupKey, `${section}.${id} group`) }),
      ...(field.appliesTo === undefined
        ? {}
        : { appliesTo: formList(field.appliesTo, `${section}.${id} appliesTo`) }),
      ...(visibleWhen === undefined ? {} : { visibleWhen }),
      fields: nested,
    };
  }
  if (field.fields !== undefined) {
    throw new Error(`${section}.${id} holds row fields but is not a row`);
  }

  const source = field.optionsFrom;
  if (source !== undefined && source !== 'states' && source !== 'businessNatures' && source !== 'properties') {
    throw new Error(`${section}.${id} names an unknown options source "${String(source)}"`);
  }
  const options = source === 'states'
    ? STATE_OPTIONS
    : source === 'businessNatures'
      ? BUSINESS_NATURE_OPTIONS
      : field.options;
  if (kind === 'choice' && source !== 'properties' && (!Array.isArray(options) || options.length === 0)) {
    throw new Error(`${section}.${id} is a choice with no options`);
  }
  if (kind !== 'choice' && (source !== undefined || field.options !== undefined)) {
    throw new Error(`${section}.${id} offers options but is not a choice`);
  }

  let requiredWhen: SectionField['requiredWhen'];
  if (field.requiredWhen !== undefined) {
    const condition = record(field.requiredWhen, `${section}.${id} requiredWhen`);
    const name = word(condition.field, `${section}.${id} requiredWhen field`);
    if (name === id || !seen.has(name)) {
      throw new Error(`${section}.${id} requiredWhen must point to an earlier field`);
    }
    const equals = Array.isArray(condition.equals)
      ? condition.equals.map((entry) => word(entry, `${section}.${id} requiredWhen value`))
      : word(condition.equals, `${section}.${id} requiredWhen value`);
    requiredWhen = { field: name as keyof ManualAnswers, equals };
  }

  let requiredWhenPositive: SectionField['requiredWhenPositive'];
  if (field.requiredWhenPositive !== undefined) {
    const name = word(field.requiredWhenPositive, `${section}.${id} requiredWhenPositive`);
    if (name === id || !seen.has(name)) {
      throw new Error(`${section}.${id} requiredWhenPositive must point to an earlier field`);
    }
    requiredWhenPositive = name as keyof ManualAnswers;
  }

  return {
    id: id as keyof ManualAnswers,
    labelKey: copyKey(field.labelKey, `${section}.${id} label`),
    ...(field.helpKey === undefined
      ? {}
      : { helpKey: copyKey(field.helpKey, `${section}.${id} help`) }),
    kind: kind as SectionFieldKind,
    ...(source === undefined ? {} : { optionsFrom: source }),
    ...(options === undefined
      ? {}
      : {
          options: (options as unknown[]).map((entry) => {
            const option = record(entry, `${section}.${id} option`);
            const value = word(option.value, `${section}.${id} option value`);
            const keyed = option.labelKey !== undefined;
            if (keyed === (option.label !== undefined)) {
              throw new Error(`${section}.${id} option "${value}" needs exactly one label`);
            }
            return keyed
              ? { value, labelKey: copyKey(option.labelKey, `${section}.${id} option label`) }
              : { value, label: word(option.label, `${section}.${id} option label`) };
          }),
        }),
    ...(field.appliesTo === undefined
      ? {}
      : { appliesTo: formList(field.appliesTo, `${section}.${id} appliesTo`) }),
    ...(format === undefined ? {} : { format }),
    ...(maxLength === undefined ? {} : { maxLength }),
    ...(field.startEmpty === undefined ? {} : { startEmpty: field.startEmpty === true }),
    ...(field.decimal === undefined ? {} : { decimal: field.decimal === true }),
    ...(field.groupKey === undefined
      ? {}
      : { groupKey: copyKey(field.groupKey, `${section}.${id} group`) }),
    ...(field.required === undefined ? {} : { required: field.required === true }),
    ...(requiredWhen === undefined ? {} : { requiredWhen }),
    ...(visibleWhen === undefined ? {} : { visibleWhen }),
    ...(requiredWhenPositive === undefined ? {} : { requiredWhenPositive }),
  };
}

export function parseSection(raw: unknown): SectionSpec {
  const section = record(raw, 'section');
  const id = word(section.id, 'section id');
  if (!SECTION_IDS.includes(id as SectionId)) throw new Error(`unknown section "${id}"`);
  if (!Array.isArray(section.fields)) throw new Error(`section "${id}" has no field list`);
  if (typeof section.canBeEmpty !== 'boolean') {
    throw new Error(`section "${id}" must say whether it can be empty`);
  }

  const seen = new Set<string>();
  return {
    id: id as SectionId,
    titleKey: copyKey(section.titleKey, `${id} title`),
    appliesTo: formList(section.appliesTo, `${id} appliesTo`),
    canBeEmpty: section.canBeEmpty,
    fields: section.fields.map((field) => parseField(field, id, seen)),
  };
}

const RAW: Record<SectionId, unknown> = {
  details,
  salary,
  house,
  other,
  shares,
  savings,
  paid,
  losses,
  business,
};

const PARSED = Object.fromEntries(
  SECTION_IDS.map((id) => {
    const spec = parseSection(RAW[id]);
    if (spec.id !== id) throw new Error(`section file "${id}" says it is "${spec.id}"`);
    return [id, spec];
  }),
) as Record<SectionId, SectionSpec>;

export function loadSection(id: SectionId): SectionSpec {
  return PARSED[id];
}
