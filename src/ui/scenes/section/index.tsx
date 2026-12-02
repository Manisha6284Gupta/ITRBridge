import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { CapProgressBar } from '../../components/CapProgressBar';
import { CollapsibleCard } from '../../components/CollapsibleCard';
import { Icon } from '../../components/Icon';
import { IfscStatus } from '../../components/IfscStatus';
import { MoneyField } from '../../components/MoneyField';
import { formatRupees, parseRupeesToPaise, rupeesText } from '../../components/MoneyFig/format';
import { PillSelect } from '../../components/PillSelect';
import {
  bankRowsHaveDuplicates,
  validBankAccountNumber,
  type BankRowAnswer,
  type HouseCoOwnerAnswer,
  type HouseLoanAnswer,
  type ManualAnswers,
} from '../../session/answers';
import { sectionIssues, type SectionIssue } from '../../session/checks';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { cachedIfsc, ifscReady, lookupIfsc, validIfsc, type IfscState } from '../../session/ifsc';
import {
  businessInsight,
  houseInsight,
  salaryInsight,
  savingsInsights,
} from '../../session/sectionInsights';
import { loadSection, type SectionField, type SectionSpec } from '../../session/sections';
import type { AnswerSource } from '../../session/store';
import type { FormKey } from '../_contract';
import type { SectionProps, SectionValue } from './contract';

const STEP_OPEN: readonly string[] = ['open', 'done', 'needsLook'];

const SOURCE_KEY: Record<AnswerSource, CopyKey> = {
  manual: 'seed.source.manual',
  form16: 'seed.source.form16',
  prefill: 'seed.source.prefill',
  broker: 'seed.source.broker',
  ais: 'source.ais',
  '26as': 'source.26as',
  deductions: 'source.deductions',
  bankInterest: 'source.bank',
  form12bb: 'source.form12bb',
  edited: 'seed.source.edited',
};

interface DetailsCard {
  id: string;
  icon: string;
  titleKey: CopyKey;
  noteKey: CopyKey;
  fields: readonly string[];
  badge: boolean;
}

interface IfscEntry {
  code: string;
  state: IfscState;
}

interface IfscAnswer {
  id: string;
  code: string;
  bankIndex?: number;
  fieldId?: string;
  rowIndex?: number;
}

/** The one screen that reads as cards; every other section keeps the plain field stack. */
const DETAILS_CARDS: readonly DetailsCard[] = [
  {
    id: 'pan',
    icon: 'info',
    titleKey: 'section.details.card.pan',
    noteKey: 'section.details.card.panNote',
    fields: ['pan', 'revised', 'originalAckNumber', 'originalFiledDate'],
    badge: true,
  },
  {
    id: 'permanent',
    icon: 'person',
    titleKey: 'section.details.group.you',
    noteKey: 'section.details.card.permanentNote',
    fields: ['firstName', 'middleName', 'lastName', 'dob', 'fatherName'],
    badge: true,
  },
  {
    id: 'contact',
    icon: 'mail',
    titleKey: 'section.details.group.contact',
    noteKey: 'section.details.card.contactNote',
    fields: ['email', 'mobile'],
    badge: true,
  },
  {
    id: 'address',
    icon: 'pin',
    titleKey: 'section.details.group.address',
    noteKey: 'section.details.card.addressNote',
    fields: ['residenceNo', 'localityOrArea', 'cityOrTownOrDistrict', 'state', 'pinCode'],
    badge: true,
  },
  {
    id: 'bank',
    icon: 'bank',
    titleKey: 'section.details.group.bank',
    noteKey: 'section.details.card.bankNote',
    fields: ['bankRows'],
    badge: false,
  },
  {
    id: 'declaration',
    icon: 'flag',
    titleKey: 'section.details.group.declaration',
    noteKey: 'section.details.card.declarationNote',
    fields: ['capacity', 'place', 'declarationDate'],
    badge: true,
  },
];

const NAME_FIELDS: readonly string[] = ['firstName', 'middleName', 'lastName'];

function requiredFor(field: SectionField, scope: Record<string, unknown>): boolean {
  if (field.required === true) return true;
  if (field.requiredWhenPositive !== undefined) {
    const current = scope[field.requiredWhenPositive];
    if (typeof current === 'number' && current > 0) return true;
  }
  if (field.requiredWhen === undefined) return false;
  const current = scope[field.requiredWhen.field];
  return Array.isArray(field.requiredWhen.equals)
    ? field.requiredWhen.equals.includes(String(current ?? ''))
    : current === field.requiredWhen.equals;
}

function visible(field: SectionField, scope: Record<string, unknown>): boolean {
  if (field.visibleWhen === undefined) return true;
  const current = scope[field.visibleWhen.field];
  return Array.isArray(field.visibleWhen.equals)
    ? field.visibleWhen.equals.includes(String(current ?? ''))
    : current === field.visibleWhen.equals;
}

/** A field the likely form does not carry is not rendered, required, or format-checked. */
function applies(field: SectionField, form: FormKey | null | undefined): boolean {
  return form == null || field.appliesTo === undefined || field.appliesTo.includes(form);
}

function houseRowsOf(values: Partial<ManualAnswers>): Array<Record<string, unknown>> {
  return Array.isArray(values.house)
    ? (values.house as Array<Record<string, unknown>>)
    : [];
}

function houseLoansOf(values: Partial<ManualAnswers>): Array<Record<string, unknown>> {
  return Array.isArray(values.houseLoans)
    ? (values.houseLoans as Array<Record<string, unknown>>)
    : [];
}

function hasHouseLoan(values: Partial<ManualAnswers>, propertyIndex: number): boolean {
  return houseLoansOf(values).some((row) => Number(row.property) === propertyIndex + 1);
}

function houseInterestTotal(values: Partial<ManualAnswers>, propertyIndex: number): number {
  return houseLoansOf(values)
    .filter((row) => Number(row.property) === propertyIndex + 1)
    .reduce((sum, row) => sum + numberValue(row.interest), 0);
}

function houseNestedVisible(
  groupId: string,
  field: SectionField,
  values: ManualAnswers,
  rowIndex: number,
  row: Record<string, unknown>,
): boolean {
  if (!visible(field, row)) return false;
  if (groupId === 'house' && (String(field.id) === 'interestPaid' || String(field.id) === 'loanPurpose')) {
    return !hasHouseLoan(values, rowIndex);
  }
  if (groupId === 'houseLoans' && String(field.id) === 'qualifiesFor2L') {
    const property = houseRowsOf(values)[Number(row.property) - 1];
    return property?.type === 'self_occupied';
  }
  return true;
}

function bankRows(values: Partial<ManualAnswers>): Array<Record<string, unknown>> {
  return Array.isArray(values.bankRows)
    ? (values.bankRows as Array<Record<string, unknown>>)
    : [];
}

function bankRowReady(
  row: Record<string, unknown>,
  form: FormKey | null | undefined,
): boolean {
  const field = loadSection('details').fields.find((entry) => entry.id === 'bankRows');
  if (field === undefined || !rowComplete(field, row, form)) return false;
  if (row.accountConfirmed === false) return false;
  return (field.fields ?? []).every((nested) => {
    if (!applies(nested, form) || !visible(nested, row)) return true;
    if (formatMessage(nested, asText(row[nested.id])) !== null) return false;
    return nested.format !== 'ifsc' || ifscReady(asText(row[nested.id]));
  });
}

function bankRowsProblem(
  values: Partial<ManualAnswers>,
  bankRequired: boolean,
): string | null {
  const rows = bankRows(values);
  if (bankRequired && rows.length === 0) return copy('section.details.bankRequired');
  if (bankRowsHaveDuplicates(rows as BankRowAnswer[])) {
    return copy('section.details.duplicateAccount');
  }
  return null;
}

function bankConfirmationProblem(values: Partial<ManualAnswers>): string | null {
  return bankRows(values).some((row) => row.accountConfirmed === false)
    ? copy('section.details.confirmMissing')
    : null;
}

/** Required detail cards only; the bank card joins them when a refund needs it. */
function detailsCardIsComplete(
  card: DetailsCard,
  values: Partial<ManualAnswers>,
  form: FormKey | null | undefined,
  bankRequired: boolean,
): boolean {
  if (card.id === 'bank') {
    const rows = bankRows(values);
    return bankRequired && rows.length > 0 && rows.every((row) => bankRowReady(row, form));
  }
  if (!card.badge) return false;
  const scope = values as Record<string, unknown>;
  const spec = loadSection('details');
  const fields = card.fields
    .map((id) => spec.fields.find((field) => String(field.id) === id))
    .filter((field): field is SectionField => field !== undefined)
    .filter((field) => applies(field, form) && visible(field, scope));
  return (
    fields.length > 0 &&
    fields.every(
      (field) =>
        (!requiredFor(field, scope) || !blank(scope[field.id])) &&
        formatMessage(field, asText(scope[field.id])) === null,
    )
  );
}

export function detailsCardProgress(
  values: Partial<ManualAnswers>,
  form: FormKey | null | undefined,
  bankRequired = false,
): { done: number; total: number } {
  const required = DETAILS_CARDS.filter((card) => card.badge || (card.id === 'bank' && bankRequired));
  const done = required.filter((card) => detailsCardIsComplete(card, values, form, bankRequired)).length;
  return { done, total: required.length };
}

/** Required answers and their formats are valid; an optional bank card may stay empty. */
export function detailsAreComplete(
  values: Partial<ManualAnswers>,
  form: FormKey | null | undefined,
  bankRequired = false,
): boolean {
  const spec = loadSection('details');
  return (
    bankRowsProblem(values, bankRequired) === null &&
    bankConfirmationProblem(values) === null &&
    formatProblem(spec, values, form) === null &&
    missingRequired(spec, values, form).length === 0 &&
    ifscFields(spec, values, form).every(({ code }) => ifscReady(code))
  );
}

/** True once every answer this row needs has been given, so the next row can be offered. */
function rowComplete(
  field: SectionField,
  row: Record<string, unknown>,
  form: FormKey | null | undefined,
  values?: Partial<ManualAnswers>,
  rowIndex = 0,
): boolean {
  for (const nested of field.fields ?? []) {
    if (!applies(nested, form) || !visible(nested, row)) continue;
    if (values !== undefined && !houseNestedVisible(String(field.id), nested, values, rowIndex, row)) continue;
    if (requiredFor(nested, row) && blank(row[nested.id])) return false;
  }
  for (const name of field.rowRequired ?? []) {
    const nested = (field.fields ?? []).find((entry) => String(entry.id) === name);
    if (
      nested !== undefined &&
      applies(nested, form) &&
      visible(nested, row) &&
      blank(row[name])
    ) {
      return false;
    }
  }
  return true;
}

function formatMessage(field: SectionField, value: string): string | null {
  if (value.trim() === '') return null;
  if (field.maxLength !== undefined && value.length > field.maxLength) {
    return copy('section.tooLong', { field: copy(field.labelKey), max: field.maxLength });
  }
  if (field.kind === 'date') {
    const at = Date.parse(value);
    return Number.isFinite(at) && at > Date.now() ? copy('section.futureDate') : null;
  }
  if (field.format === undefined) return null;
  if (field.format === 'mobile' && !/^\d{10}$/.test(value)) return copy('section.badMobile');
  if (field.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return copy('section.badEmail');
  }
  if (field.format === 'pan' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value)) return copy('section.badPan');
  if (field.format === 'pin' && !/^\d{6}$/.test(value)) return copy('section.badPin');
  if (field.format === 'ifsc' && !validIfsc(value)) return copy('section.badIfsc');
  if (field.format === 'bankAccount' && !validBankAccountNumber(value)) return copy('section.badBankAccount');
  if (field.format === 'tan' && !/^[A-Z]{4}\d{5}[A-Z]$/.test(value)) return copy('section.badTan');
  return null;
}

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Stored ISO dates show as DD/MM/YYYY; the form still stores ISO. */
function isoToDateText(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match === null ? '' : `${match[3]}/${match[2]}/${match[1]}`;
}

function dateTextToIso(text: string): string | null {
  const digits = text.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1900 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

function dateTextMask(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

interface DobFieldProps {
  id: string;
  value: unknown;
  label: string;
  required: boolean;
  message: string | null;
  onChange: (iso: string | undefined) => void;
  onBlur: (iso: string) => void;
}

/** A typed DD/MM/YYYY field with the native calendar one click away. */
function DobField({ id, value, label, required, message, onChange, onBlur }: DobFieldProps) {
  const iso = asText(value);
  const [text, setText] = useState(() => isoToDateText(iso));
  const [localError, setLocalError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);
  const shownError = localError ?? message;

  useEffect(() => {
    setText(isoToDateText(iso));
  }, [iso]);

  function edit(raw: string): void {
    const next = dateTextMask(raw);
    setText(next);
    setLocalError(null);
    const digits = next.replace(/\D/g, '');
    if (digits.length !== 8) return;
    const nextIso = dateTextToIso(next);
    if (nextIso === null) {
      setLocalError(copy('section.badDate'));
      return;
    }
    onChange(nextIso);
  }

  function blur(): void {
    const digits = text.replace(/\D/g, '');
    if (digits.length === 0) {
      setText('');
      setLocalError(null);
      onChange(undefined);
      onBlur('');
      return;
    }
    const nextIso = dateTextToIso(text);
    if (nextIso === null) {
      setText('');
      setLocalError(copy('section.badDate'));
      onChange(undefined);
      return;
    }
    setLocalError(null);
    onChange(nextIso);
    onBlur(nextIso);
  }

  return (
    <span className="date-field">
      <span className="date-field__control">
        <input
          id={id}
          className="section__input date-field__input"
          type="text"
          inputMode="numeric"
          placeholder={copy('section.datePlaceholder')}
          value={text}
          aria-label={label}
          aria-required={required}
          aria-invalid={shownError === null ? undefined : true}
          aria-describedby={shownError === null ? undefined : `${id}-format`}
          onChange={(event) => edit(event.target.value)}
          onBlur={blur}
        />
        <button
          type="button"
          className="date-field__pick"
          aria-label={copy('section.chooseDate')}
          onClick={() => {
            const input = picker.current;
            if (input === null) return;
            if (typeof input.showPicker === 'function') input.showPicker();
            else input.click();
          }}
        >
          <Icon name="calendar" />
        </button>
        <input
          ref={picker}
          className="date-field__native"
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={iso}
          onChange={(event) => {
            const next = event.target.value;
            setText(isoToDateText(next));
            setLocalError(null);
            onChange(next === '' ? undefined : next);
          }}
        />
      </span>
      {shownError === null ? null : (
        <span className="section__format" id={`${id}-format`} role="alert">
          {shownError}
        </span>
      )}
    </span>
  );
}

function rowTitleText(field: SectionField, index: number): string {
  const name = copy(field.rowTitleKey ?? field.labelKey);
  return index === 0
    ? name.charAt(0).toUpperCase() + name.slice(1)
    : copy('section.anotherRow', { what: name });
}

function rowSubtotal(field: SectionField, row: Record<string, unknown>): number | null {
  if (field.id === 'salaryRows') return numberValue(row.grossSalary);
  if (field.id === 'house') return numberValue(row.rent);
  if (field.id === 'shareSales') return numberValue(row.sellValue);
  if (field.id === 'donations') return numberValue(row.cash) + numberValue(row.other);
  if (field.id === 'tdsRows') return numberValue(row.tds);
  if (field.id === 'tcsRows') return numberValue(row.tcs);
  if (field.id === 'advanceRows' || field.id === 'selfAssessmentRows') {
    return numberValue(row.amount);
  }
  if (field.id === 'otherRows') return numberValue(row.amount);
  return null;
}

/** Absent, blank or an empty row list: three ways of saying "not answered". */
function blank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** The first filled answer whose shape is wrong, with the id of the input to focus. */
function formatProblem(
  spec: SectionSpec,
  values: SectionProps['values'],
  form: FormKey | null | undefined,
): { field: string; message: string } | null {
  for (const field of spec.fields) {
    if (!applies(field, form) || !visible(field, values)) continue;
    if (field.kind === 'rows') {
      const rows = Array.isArray(values[field.id])
        ? (values[field.id] as Array<Record<string, unknown>>)
        : [];
      for (const [index, row] of rows.entries()) {
        for (const nested of field.fields ?? []) {
          if (!applies(nested, form) || !visible(nested, row)) continue;
          if (!houseNestedVisible(String(field.id), nested, values, index, row)) continue;
          const message = formatMessage(nested, asText(row[nested.id]));
          if (message !== null) {
            return { field: `section-${field.id}-${index}-${nested.id}`, message };
          }
        }
      }
      continue;
    }
    if (field.kind === 'choice') continue;
    const message = formatMessage(field, asText(values[field.id]));
    if (message !== null) return { field: `section-${field.id}`, message };
  }
  return null;
}

/** Every visible IFSC answer, so Continue can check the ones that were looked up. */
function ifscFields(
  spec: SectionSpec,
  values: SectionProps['values'],
  form: FormKey | null | undefined,
): IfscAnswer[] {
  const found: IfscAnswer[] = [];
  for (const field of spec.fields) {
    if (!applies(field, form) || !visible(field, values)) continue;
    if (field.format === 'ifsc') {
      const code = asText(values[field.id]);
      if (validIfsc(code)) found.push({ id: `section-${field.id}`, code, fieldId: String(field.id) });
      continue;
    }
    if (field.kind !== 'rows') continue;
    const rows = Array.isArray(values[field.id])
      ? (values[field.id] as Array<Record<string, unknown>>)
      : [];
    rows.forEach((row, index) => {
      for (const nested of field.fields ?? []) {
        if (nested.format !== 'ifsc') continue;
        if (!applies(nested, form) || !visible(nested, row)) continue;
        if (!houseNestedVisible(String(field.id), nested, values, index, row)) continue;
        const code = asText(row[nested.id]);
        if (validIfsc(code)) {
          found.push({
            id: `section-${field.id}-${index}-${nested.id}`,
            code,
            bankIndex: spec.id === 'details' && field.id === 'bankRows' ? index : undefined,
            fieldId: String(field.id),
            rowIndex: index,
          });
        }
      }
    });
  }
  return found;
}

/** The required answers this screen is still waiting for, with the id of the input to focus. */
function missingRequired(
  spec: SectionSpec,
  values: SectionProps['values'],
  form: FormKey | null | undefined,
): Array<{ id: string; label: string }> {
  const missing = new Map<string, string>();
  for (const field of spec.fields) {
    if (!applies(field, form) || !visible(field, values)) continue;
    if (field.kind === 'rows') {
      const rows = Array.isArray(values[field.id])
        ? (values[field.id] as Array<Record<string, unknown>>)
        : [];
      rows.forEach((row, index) => {
        for (const nested of field.fields ?? []) {
          if (
            applies(nested, form)
            && visible(nested, row)
            && houseNestedVisible(String(field.id), nested, values, index, row)
            && requiredFor(nested, row)
            && blank(row[nested.id])
          ) {
            missing.set(`section-${field.id}-${index}-${nested.id}`, copy(nested.labelKey));
          }
        }
        for (const name of field.rowRequired ?? []) {
          const nested = (field.fields ?? []).find((entry) => String(entry.id) === name);
          if (
            nested !== undefined
            && applies(nested, form)
            && visible(nested, row)
            && houseNestedVisible(String(field.id), nested, values, index, row)
            && blank(row[name])
          ) {
            missing.set(`section-${field.id}-${index}-${name}`, copy(nested.labelKey));
          }
        }
      });
      continue;
    }
    if (requiredFor(field, values) && blank(values[field.id])) {
      missing.set(`section-${field.id}`, copy(field.labelKey));
    }
  }
  return [...missing].map(([id, label]) => ({ id, label }));
}

/** One screen for every section: the fields come from data, the behaviour does not. */
export function Section({
  spec,
  values,
  onChange,
  onNext,
  onBack,
  icon,
  whyKey,
  source,
  steps,
  form,
  sources,
  proposals,
  onUseProposal,
  onDismissProposal,
  focusField,
  intro,
  checkIssues,
  continueDisabled = false,
  continueHint,
  titleKey,
  backLabel,
  continueLabel,
  status,
  bankRequired = false,
  onEditHouses,
}: SectionProps) {
  const [error, setError] = useState<string | null>(null);
  const [formatError, setFormatError] = useState<{ field: string; message: string } | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [issues, setIssues] = useState<SectionIssue[]>([]);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [freshRow, setFreshRow] = useState<string | null>(null);
  const [closedCards, setClosedCards] = useState<string[]>(DETAILS_CARDS.map((card) => card.id));
  const [saved, setSaved] = useState(false);
  const pendingFocus = useRef<string | null>(null);
  const [bankOpen, setBankOpen] = useState<boolean[]>([]);
  const [bankConfirmations, setBankConfirmations] = useState<string[]>([]);
  const [houseOpenRows, setHouseOpenRows] = useState<Record<string, number[]>>({});
  const [ifscStates, setIfscStates] = useState<Record<string, IfscEntry>>({});
  const ifscStatesRef = useRef<Record<string, IfscEntry>>({});
  const ifscCodes = useRef<Record<string, string>>({});
  const mounted = useRef(true);
  const valuesRef = useRef(values);
  valuesRef.current = values;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Clear the messages when an answer really changes, not when the parent merely re-renders with a
  // fresh copy of the same answers after a save.
  const valuesKey = JSON.stringify(values);
  useEffect(() => {
    setIssues([]);
    setFlagged([]);
  }, [valuesKey]);

  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    const input = document.getElementById(id);
    if (input === null) return;
    pendingFocus.current = null;
    input.focus();
    input.scrollIntoView?.({ block: 'center' });
  }, [closedCards]);

  useEffect(() => {
    if (focusField === undefined || focusField === '') return;
    const id = `section-${focusField.split('.').join('-')}`;
    if (spec.id === 'details') {
      revealDetailsField(id);
      return;
    }
    if (typeof requestAnimationFrame !== 'function') return;
    const frame = requestAnimationFrame(() => {
      const element =
        document.getElementById(id) ??
        document.querySelector<HTMLInputElement>(`[data-field="${focusField}"] input`);
      element?.focus();
      element?.scrollIntoView?.({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusField, spec.id]);

  function change(field: SectionField, raw: string, set: (value: SectionValue) => void): void {
    setError(null);
    setFormatError(null);
    if (field.kind === 'text' && ['pan', 'tan', 'ifsc'].includes(field.format ?? '')) {
      raw = raw.toUpperCase();
    }
    if (field.format === 'mobile') {
      const digits = raw.replace(/\D/g, '');
      raw = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    }
    if (field.kind === 'money') {
      if (raw.trim() === '') {
        set(undefined);
        return;
      }
      const paise = parseRupeesToPaise(raw);
      if (paise === undefined) {
        setError(copy('section.badAmount'));
        return;
      }
      set(paise);
      return;
    }
    if (field.kind === 'number') {
      if (raw.trim() === '') {
        set(undefined);
        return;
      }
      const pattern = field.decimal ? /^\d+(\.\d{1,2})?$/ : /^\d+$/;
      if (!pattern.test(raw.trim())) {
        setError(copy('section.badNumber'));
        return;
      }
      set(Number(raw.trim()));
      return;
    }
    set(raw === '' ? undefined : raw);
  }

  function setIfscState(id: string, code: string, state: IfscState): void {
    const next = { ...ifscStatesRef.current, [id]: { code, state } };
    ifscStatesRef.current = next;
    setIfscStates(next);
  }

  function clearIfscState(id: string): void {
    if (ifscStatesRef.current[id] === undefined) return;
    const next = { ...ifscStatesRef.current };
    delete next[id];
    ifscStatesRef.current = next;
    setIfscStates(next);
  }

  /** Fill the bank name from the directory only when the person has not typed one. */
  function applyIfscBank(index: number, bank: string): boolean {
    const current = Array.isArray(valuesRef.current.bankRows)
      ? (valuesRef.current.bankRows as Array<Record<string, unknown>>)
      : [];
    const owner = current[index];
    if (owner === undefined || asText(owner.bankName).trim() !== '') return false;
    const next = current.map((entry, at) =>
      at === index ? { ...entry, bankName: bank } : entry,
    );
    valuesRef.current = { ...valuesRef.current, bankRows: next };
    onChange('bankRows', next, `bankRows.${index}.bankName`);
    return true;
  }

  function checkIfsc(id: string, code: string, onBank?: (bank: string) => void): void {
    ifscCodes.current[id] = code;
    const known = cachedIfsc(code);
    if (known !== undefined) {
      setIfscState(id, code, known);
      if (known.status === 'found') onBank?.(known.bank);
      return;
    }
    const stored = ifscStatesRef.current[id];
    if (stored?.code === code && stored.state.status === 'checking') return;
    setIfscState(id, code, { status: 'checking' });
    void lookupIfsc(code).then((outcome) => {
      if (!mounted.current || ifscCodes.current[id] !== code) return;
      setIfscState(id, code, outcome);
      const checking = ifscFields(spec, valuesRef.current, form).some(({ id: fieldId, code: fieldCode }) => {
        const entry = ifscStatesRef.current[fieldId];
        return entry?.code === fieldCode && entry.state.status === 'checking';
      });
      if (!checking) {
        setError((current) => current === copy('section.details.ifscChecking') ? null : current);
      }
      if (outcome.status === 'found') onBank?.(outcome.bank);
    });
  }

  function renderField(
    field: SectionField,
    value: unknown,
    set: (value: SectionValue) => void,
    prefix: string,
    scope: Record<string, unknown> = values,
    path: string = String(field.id),
    options: {
      compact?: boolean;
      required?: boolean;
      uppercase?: boolean;
      onIfscBank?: (bank: string) => void;
    } = {},
  ): ReactNode {
    const compact = options.compact === true;
    const uppercase = options.uppercase === true;
    const needed = options.required === true || (
      requiredFor(field, scope) ||
      (spec.id === 'house' &&
        String(field.id) === 'loanPurpose' &&
        scope.type === 'self_occupied' &&
        numberValue(scope.interestPaid) > 0)
    );
    const proposal = proposals?.find((entry) => entry.path === path);
    const sourceTag = sources?.[path];
    const proposalText = proposal === undefined
      ? ''
      : proposal.note
        ?? (field.kind === 'money' && typeof proposal.value === 'number'
          ? formatRupees(proposal.value)
          : asText(proposal.value));
    if (spec.id === 'details' && field.kind === 'rows' && field.id === 'bankRows') {
      const bankRows = (Array.isArray(value) ? value : []) as Array<Record<string, unknown>>;
      return (
        <div className="section__bank-cards" data-field="bankRows" key={field.id}>
          {bankRows.map((row, index) => {
            const accountNumber = asText(row.accountNumber);
            const confirmation = bankConfirmations[index] ?? '';
            const needsConfirmation = accountNumber !== '' && row.accountConfirmed === false;
            const ready = bankRowReady(row, form);
            const open = bankOpen[index] ?? !ready;
            const bankId = `${prefix}-${field.id}-${index}`;
            const summary = [
              asText(row.bankName) || `${rowTitleText(field, index)} ${index + 1}`,
              accountNumber === '' ? 'Account number needed' : `••••${accountNumber.slice(-4)}`,
              asText(row.ifsc),
            ].filter(Boolean).join(' · ');
            const setRow = (next: Record<string, unknown>): void => {              const nextNumber = asText(next.accountNumber);
              const duplicate = nextNumber !== '' && bankRows.some(
                (entry, at) => at !== index && asText(entry.accountNumber).trim() === nextNumber.trim(),
              );
              setError(duplicate ? copy('section.details.duplicateAccount') : null);
              if (nextNumber !== accountNumber) {
                next = { ...next, accountConfirmed: false };
                setBankConfirmations((all) => all.map((entry, at) => at === index ? '' : entry));
              }              const nextRows = bankRows.map((entry, at) => (at === index ? next : entry));
              valuesRef.current = { ...valuesRef.current, bankRows: nextRows };
              set(nextRows);
            };
            return (
              <details
                className="section__bank-card"
                data-index={index}
                data-open={open ? 'yes' : 'no'}
                open={open}
                key={index}
              >
                <summary
                  className="section__bank-head"
                  onClick={(event) => {
                    event.preventDefault();
                    setBankOpen((all) => {
                      const next = [...all];
                      next[index] = !open;
                      return next;
                    });
                  }}
                >
                  <span className="section__bank-name">
                    {rowTitleText(field, index)} {index + 1}
                  </span>
                  <span className="section__bank-summary">{summary}</span>
                  {index === 0 ? (
                    <span className="section__bank-badges">
                      <span className="section__badge" data-tone="primary">
                        {copy('section.details.primaryBadge')}
                      </span>
                      <span className="section__badge" data-tone="refund">
                        {copy('section.details.refundBadge')}
                      </span>
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="section__bank-remove"
                    aria-label={copy('section.details.removeAccount')}
                    title={copy('section.details.removeAccount')}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (typeof window !== 'undefined' && !window.confirm(copy('section.details.removeConfirm'))) return;                      setBankOpen((all) => all.filter((_, at) => at !== index));
                      setBankConfirmations((all) => all.filter((_, at) => at !== index));
                      set(bankRows.filter((_, at) => at !== index));
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                  <Icon name="chevron" />
                </summary>
                <div className="section__bank-body">
                  <div className="section__bank-grid">
                    {(field.fields ?? [])
                      .filter((nested) => applies(nested, form) && visible(nested, row))
                      .map((nested) => (
                        <Fragment key={nested.id}>
                          {renderField(
                            nested,
                            row[nested.id],
                            (next) => setRow({ ...row, [nested.id]: next }),
                            bankId,
                            row,
                            `${field.id}.${index}.${nested.id}`,
                            {
                              uppercase:
                                String(nested.id) === 'bankName' || String(nested.id) === 'ifsc',
                              onIfscBank: String(nested.id) === 'ifsc'
                                ? (bank) => applyIfscBank(index, bank)
                                : undefined,
                            },
                          )}
                          {String(nested.id) === 'accountNumber' && needsConfirmation ? (
                            <label className="section__field" data-field="confirmAccountNumber">
                              <span className="section__field-head">
                                <span className="section__label">{copy('section.details.confirmAccountNumber')}</span>
                              </span>
                              <input
                                id={`${bankId}-confirmAccountNumber`}
                                className="section__input"
                                type="text"
                                autoComplete="off"
                                maxLength={20}
                                value={confirmation}
                                aria-invalid={confirmation !== '' && confirmation !== accountNumber ? true : undefined}
                                onChange={(event) => {
                                  const nextConfirmation = event.target.value;
                                  setBankConfirmations((all) =>
                                    all.map((entry, at) => at === index ? nextConfirmation : entry),
                                  );
                                  onChange(field.id, bankRows.map((entry, at) =>
                                    at === index
                                      ? { ...entry, accountConfirmed: nextConfirmation === accountNumber }
                                      : entry,
                                  ), `${field.id}.${index}.accountConfirmed`);
                                }}
                              />
                              {confirmation !== '' && confirmation !== accountNumber ? (
                                <span className="section__format" role="alert">
                                  {copy('section.details.confirmMismatch')}
                                </span>
                              ) : null}
                            </label>
                          ) : null}
                        </Fragment>
                      ))}
                  </div>
                </div>
              </details>
            );
          })}
          <button
            type="button"
            className="section__add"
            onClick={() => {
              setBankConfirmations((all) => [...all, '']);
              set([...bankRows, { accountType: 'SB' }]);
            }}
          >
            {copy(bankRows.length === 0 ? 'section.details.addFirstAccount' : 'section.details.addAccount')}
          </button>
          <p className="section__ifsc-privacy">{copy('section.details.ifscPrivacy')}</p>
        </div>
      );
    }
    if (field.kind === 'rows') {
      const rows = (Array.isArray(value) ? value : []) as Array<Record<string, unknown>>;
      const starter = rows.length === 0;
      const houseLimit = numberValue(values.houseProperties);
      const propertyCount = field.id === 'house'
        ? Math.max(1, houseLimit || rows.length || 1)
        : 0;
      const shownRows = field.id === 'house'
        ? Array.from({ length: propertyCount }, (_, index) => rows[index] ?? {})
        : starter && field.startEmpty !== true ? [{}] : rows;
      const canAdd = shownRows.length > 0 && rowComplete(
        field,
        shownRows[shownRows.length - 1],
        form,
        values,
        shownRows.length - 1,
      );
      const houseOwners = field.id === 'house'
        ? (Array.isArray(values.houseCoOwners) ? values.houseCoOwners : []) as HouseCoOwnerAnswer[]
        : [];
      const houseLoanRows = field.id === 'house'
        ? (Array.isArray(values.houseLoans) ? values.houseLoans : []) as HouseLoanAnswer[]
        : [];
      const houseOwnerField = spec.fields.find((entry) => String(entry.id) === 'houseCoOwners');
      const houseLoanField = spec.fields.find((entry) => String(entry.id) === 'houseLoans');
      const rowHasText = (row: Record<string, unknown>, keys: string[]): boolean =>
        keys.some((key) => String(row[key] ?? '').trim() !== '');
      const rowHasValue = (row: Record<string, unknown>): boolean =>
        Object.values(row).some((entry) => !blank(entry));
      const ownerEntriesFor = (propertyIndex: number): Array<{ row: HouseCoOwnerAnswer; at: number }> =>
        houseOwners
          .map((row, at) => ({ row, at }))
          .filter(({ row }) => Number(row.property) === propertyIndex + 1);
      const loanEntriesFor = (propertyIndex: number): Array<{ row: HouseLoanAnswer; at: number }> =>
        houseLoanRows
          .map((row, at) => ({ row, at }))
          .filter(({ row }) => Number(row.property) === propertyIndex + 1);
      const setOwners = (next: HouseCoOwnerAnswer[], path = 'houseCoOwners'): void => {
        onChange('houseCoOwners', next as Array<Record<string, unknown>>, path);
      };
      const setLoans = (next: HouseLoanAnswer[], path = 'houseLoans'): void => {
        onChange('houseLoans', next as Array<Record<string, unknown>>, path);
      };
      const addOwners = (propertyIndex: number, count = 1): void => {
        setOwners([
          ...houseOwners,
          ...Array.from({ length: count }, () => ({ property: propertyIndex + 1 })),
        ]);
      };
      const setOwnerCount = (propertyIndex: number, count: number): void => {
        const current = ownerEntriesFor(propertyIndex);
        if (count === current.length) return;
        if (count > current.length) {
          addOwners(propertyIndex, count - current.length);
          return;
        }
        const removed = current.slice(count);
        if (removed.some(({ row }) => rowHasText(row as Record<string, unknown>, ['name', 'pan', 'share']))) {
          if (typeof window !== 'undefined' && !window.confirm(copy('section.house.removeOwnersConfirm'))) return;
        }
        const drop = new Set(removed.map(({ at }) => at));
        setOwners(houseOwners.filter((_, at) => !drop.has(at)));
      };
      const removeOwner = (at: number): void => {
        if (rowHasText(houseOwners[at] as Record<string, unknown>, ['name', 'pan', 'share'])) {
          if (typeof window !== 'undefined' && !window.confirm(copy('section.house.removeOwnersConfirm'))) return;
        }
        setOwners(houseOwners.filter((_, position) => position !== at));
      };
      const chooseOwners = (propertyIndex: number, yes: boolean): void => {
        const current = ownerEntriesFor(propertyIndex);
        if (yes) {
          if (current.length === 0) addOwners(propertyIndex);
          return;
        }
        if (current.length === 0) return;
        if (typeof window !== 'undefined' && !window.confirm(copy('section.house.removeOwnersConfirm'))) return;
        const drop = new Set(current.map(({ at }) => at));
        setOwners(houseOwners.filter((_, at) => !drop.has(at)));
      };
      const updateOwner = (at: number, id: SectionField['id'], next: SectionValue): void => {
        setOwners(
          houseOwners.map((row, position) => (
            position === at ? { ...row, [id]: next } : row
          )),
          `houseCoOwners.${at}.${String(id)}`,
        );
      };
      const addLoan = (propertyIndex: number): void => {
        setLoans([...houseLoanRows, { property: propertyIndex + 1 }]);
      };
      const removeLoan = (at: number): void => {
        if (rowHasText(houseLoanRows[at] as Record<string, unknown>, ['lenderName', 'accountNo', 'date', 'totalLoan', 'outstanding', 'interest'])) {
          if (typeof window !== 'undefined' && !window.confirm(copy('section.house.removeLoansConfirm'))) return;
        }
        setLoans(houseLoanRows.filter((_, position) => position !== at));
      };
      const chooseLoans = (propertyIndex: number, yes: boolean): void => {
        const current = loanEntriesFor(propertyIndex);
        if (yes) {
          if (current.length === 0) addLoan(propertyIndex);
          return;
        }
        if (current.length === 0) return;
        if (typeof window !== 'undefined' && !window.confirm(copy('section.house.removeLoansConfirm'))) return;
        const drop = new Set(current.map(({ at }) => at));
        setLoans(houseLoanRows.filter((_, at) => !drop.has(at)));
      };
      const updateLoan = (at: number, id: SectionField['id'], next: SectionValue): void => {
        setLoans(
          houseLoanRows.map((row, position) => (
            position === at ? { ...row, [id]: next } : row
          )),
          `houseLoans.${at}.${String(id)}`,
        );
      };
      return (
        <fieldset className="section__rows" key={field.id} data-field={field.id} data-kind="rows">
          <legend className="section__label">
            {copy(field.labelKey)}{' '}
            {needed ? (
              <span className="section__need" data-required="yes">
                <span aria-hidden="true">*</span>
                <span className="section__visually-hidden">{copy('section.required')}</span>
              </span>
            ) : null}
          </legend>
          {field.helpKey === undefined ? null : (
            <span className="section__help">{copy(field.helpKey)}</span>
          )}
          {shownRows.map((row, index) => {
            const propertyType = row.type === 'self_occupied'
              ? copy('section.house.self')
              : row.type === 'let_out'
                ? copy('section.house.letOut')
                : null;
            const propertyAddress = [asText(row.addrDetail), asText(row.city), asText(row.state)]
              .filter(Boolean)
              .join(', ');
            const propertyHasData = field.id === 'house' && Object.values(row).some(
              (entry) => entry !== undefined && entry !== null && String(entry) !== '',
            );
            const propertyReady = field.id === 'house' &&
              rowComplete(field, row, form, values, index);
            const propertyStatus = field.id !== 'house'
              ? undefined
              : propertyReady
                ? { label: copy('section.house.complete'), tone: 'complete' as const }
                : propertyHasData
                  ? {
                      label: asText(row.addrDetail).trim() === ''
                        ? copy('section.house.needsAddress')
                        : copy('section.house.inProgress'),
                      tone: 'missing' as const,
                    }
                  : { label: copy('section.house.notStarted'), tone: 'idle' as const };
            const rowTitle =
              field.id === 'house'
                ? propertyCount > 1
                  ? copy('section.house.propertyOf', { index: index + 1, count: propertyCount })
                  : copy('section.house.property', { index: index + 1 })
                : field.id === 'salaryRows' && asText(row.employerName) !== ''
                  ? asText(row.employerName)
                  : `${rowTitleText(field, index)} ${index + 1}`;
            const houseSummary = field.id === 'house'
              ? [propertyType, propertyAddress].filter(Boolean).join(' · ') ||
                copy('section.house.noAddress')
              : undefined;
            const ownerEntries = field.id === 'house' ? ownerEntriesFor(index) : [];
            const loanEntries = field.id === 'house' ? loanEntriesFor(index) : [];
            const coOwnerShare = ownerEntries.reduce(
              (sum, entry) => sum + numberValue(entry.row.share),
              0,
            );
            const suggestedShare = Math.max(0, 100 - coOwnerShare);
            const storedShare = numberValue(row.share);
            const houseShareNote = field.id === 'house'
              ? copy('section.house.yourShare', {
                  share: storedShare > 0
                    ? storedShare
                    : ownerEntries.length > 0
                      ? suggestedShare
                      : 100,
                })
              : undefined;
            const controlledHouse = field.id === 'house' || field.id === 'houseCoOwners' || field.id === 'houseLoans';
            const defaultOpen = (field.id === 'house' && index === 0) ||
              (starter && index === 0) ||
              freshRow === `${field.id}:${index}` ||
              focusField?.startsWith(String(field.id)) === true;
            const rowOpen = controlledHouse
              ? houseOpenRows[String(field.id)]?.includes(index) ?? defaultOpen
              : undefined;
            return (
              <div
                className="section__row"
                data-row-field={String(field.id)}
                data-row-index={index}
                key={index}
              >
                <CollapsibleCard
                  title={rowTitle}
                  summary={houseSummary}
                  subtotalPaise={rowSubtotal(field, row)}
                  subtotalNote={houseShareNote}
                  status={propertyStatus}
                  open={rowOpen}
                  onOpenChange={controlledHouse
                    ? (open) => setHouseOpenRows((all) => {
                        const id = String(field.id);
                        const current = all[id] ?? [];
                        return {
                          ...all,
                          [id]: open
                            ? [...new Set([...current, index])]
                            : current.filter((entry) => entry !== index),
                        };
                      })
                    : undefined}
                  defaultOpen={defaultOpen}
                  onRemove={
                    starter || field.id === 'house'
                      ? undefined
                      : () => {
                          if (
                            rowHasValue(row) &&
                            typeof window !== 'undefined' &&
                            !window.confirm(copy('section.removeRowConfirm'))
                          ) {
                            return;
                          }
                          set(rows.filter((_, at) => at !== index));
                        }
                  }
                >
                  <div className="section__row-grid">
                    {(field.fields ?? [])
                      .filter((nested) =>
                        applies(nested, form) &&
                        houseNestedVisible(String(field.id), nested, values, index, row),
                      )
                      .map((nested) =>
                        renderField(
                          nested,
                          row[nested.id],
                          (next) => {
                            if (field.id === 'house' || field.id === 'houseCoOwners' || field.id === 'houseLoans') {
                              setHouseOpenRows((all) =>
                                all[String(field.id)]?.includes(index)
                                  ? all
                                  : {
                                      ...all,
                                      [field.id]: [...new Set([...(all[String(field.id)] ?? []), index])],
                                    },
                              );
                            }
                            const updated = [...rows];
                            while (updated.length <= index) updated.push({});
                            updated[index] = { ...row, [nested.id]: next };
                            onChange(field.id, updated, `${field.id}.${index}.${nested.id}`);
                          },
                          `${prefix}-${field.id}-${index}`,
                          row,
                          `${field.id}.${index}.${nested.id}`,
                          {
                            required:
                              field.id === 'houseLoans' &&
                              String(nested.id) === 'qualifiesFor2L' &&
                              houseRowsOf(values)[Number(row.property) - 1]?.type === 'self_occupied',
                          },
                        ),
                      )}
                  </div>
                  {field.id === 'house' && houseOwnerField !== undefined ? (
                    <section className="house-section" data-field="houseCoOwners">
                      <div className="house-section__head">
                        <h3 className="house-section__title">
                          {copy('section.house.coOwnersTitle')}
                        </h3>
                        {ownerEntries.length === 0 ? null : (
                          <span className="house-section__count">
                            {copy('section.house.coOwnerCount', { count: ownerEntries.length })}
                          </span>
                        )}
                      </div>
                      <span className="section__label">
                        {copy('section.house.coOwnersQuestion')}
                      </span>
                      <PillSelect
                        label={copy('section.house.coOwnersQuestion')}
                        value={ownerEntries.length > 0 ? 'yes' : 'no'}
                        options={[
                          { value: 'yes', label: copy('section.yes') },
                          { value: 'no', label: copy('section.no') },
                        ]}
                        onChange={(next) => chooseOwners(index, next === 'yes')}
                        layoutId={`${prefix}-houseCoOwners-${index}`}
                      />
                      {ownerEntries.length === 0 ? null : (
                        <>
                          <label className="house-count">
                            <span>{copy('section.house.coOwnersNumber')}</span>
                            <input
                              className="section__input house-count__input"
                              type="number"
                              min={1}
                              max={20}
                              step={1}
                              value={ownerEntries.length}
                              onChange={(event) => {
                                const value = Number(event.target.value);
                                if (!Number.isFinite(value)) return;
                                setOwnerCount(index, Math.max(1, Math.min(20, Math.round(value))));
                              }}
                            />
                          </label>
                          <div className="house-list">
                            {ownerEntries.map(({ row: owner, at }, position) => (
                              <div className="house-item" key={at}>
                                <div className="house-item__head">
                                  <span className="house-item__title">
                                    {copy('section.house.coOwner', { index: position + 1 })}
                                  </span>
                                  <button
                                    type="button"
                                    className="house-item__remove"
                                    aria-label={copy('section.house.removeCoOwner')}
                                    title={copy('section.house.removeCoOwner')}
                                    onClick={() => removeOwner(at)}
                                  >
                                    <Icon name="trash" />
                                  </button>
                                </div>
                                <div className="house-item__grid">
                                  {(houseOwnerField.fields ?? [])
                                    .filter((nested) => (
                                      String(nested.id) !== 'property' && applies(nested, form)
                                    ))
                                    .map((nested) => (
                                      <Fragment key={nested.id}>
                                        {renderField(
                                          nested,
                                          (owner as Record<string, unknown>)[nested.id],
                                          (next) => updateOwner(at, nested.id, next),
                                          `${prefix}-houseCoOwners-${at}`,
                                          owner as Record<string, unknown>,
                                          `houseCoOwners.${at}.${nested.id}`,
                                        )}
                                      </Fragment>
                                    ))}
                                </div>
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="section__add"
                            onClick={() => addOwners(index)}
                          >
                            {copy('section.addRow', {
                              what: copy('section.house.anotherCoOwner'),
                            })}
                          </button>
                        </>
                      )}
                    </section>
                  ) : null}
                  {field.id === 'house' && houseLoanField !== undefined ? (
                    <section className="house-section" data-field="houseLoans">
                      <div className="house-section__head">
                        <h3 className="house-section__title">
                          {copy('section.house.homeLoanTitle')}
                        </h3>
                        {loanEntries.length === 0 ? null : (
                          <span className="house-section__count">
                            {copy('section.house.loanCount', { count: loanEntries.length })}
                          </span>
                        )}
                      </div>
                      <span className="section__label">
                        {copy('section.house.homeLoanQuestion')}
                      </span>
                      <PillSelect
                        label={copy('section.house.homeLoanQuestion')}
                        value={loanEntries.length > 0 ? 'yes' : 'no'}
                        options={[
                          { value: 'yes', label: copy('section.yes') },
                          { value: 'no', label: copy('section.no') },
                        ]}
                        onChange={(next) => chooseLoans(index, next === 'yes')}
                        layoutId={`${prefix}-houseLoans-${index}`}
                      />
                      {loanEntries.length === 0 ? null : (
                        <>
                          <div className="house-list">
                            {loanEntries.map(({ row: loan, at }, position) => (
                              <div className="house-item" key={at}>
                                <div className="house-item__head">
                                  <span className="house-item__title">
                                    {copy('section.house.loanNumber', { index: position + 1 })}
                                  </span>
                                  <button
                                    type="button"
                                    className="house-item__remove"
                                    aria-label={copy('section.house.removeLoan')}
                                    title={copy('section.house.removeLoan')}
                                    onClick={() => removeLoan(at)}
                                  >
                                    <Icon name="trash" />
                                  </button>
                                </div>
                                <div className="house-item__grid">
                                  {(houseLoanField.fields ?? [])
                                    .filter((nested) => (
                                      String(nested.id) !== 'property' &&
                                      applies(nested, form) &&
                                      houseNestedVisible('houseLoans', nested, values, index, loan as Record<string, unknown>)
                                    ))
                                    .map((nested) => (
                                      <Fragment key={nested.id}>
                                        {renderField(
                                          nested,
                                          (loan as Record<string, unknown>)[nested.id],
                                          (next) => updateLoan(at, nested.id, next),
                                          `${prefix}-houseLoans-${at}`,
                                          loan as Record<string, unknown>,
                                          `houseLoans.${at}.${nested.id}`,
                                          {
                                            required:
                                              String(nested.id) === 'qualifiesFor2L' &&
                                              row.type === 'self_occupied',
                                          },
                                        )}
                                      </Fragment>
                                    ))}
                                </div>
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="section__add"
                            onClick={() => addLoan(index)}
                          >
                            {copy('section.addRow', { what: copy('section.house.loan') })}
                          </button>
                          <div className="section__field section__house-interest-total">
                            <span className="section__label">{copy('q.interestPaid')}</span>
                            <strong>{formatRupees(houseInterestTotal(values, index))}</strong>
                            <span className="section__help">
                              {copy('section.house.interestFromLoans')}
                            </span>
                          </div>
                        </>
                      )}
                    </section>
                  ) : null}
                  {field.id === 'house' && ownerEntries.length > 0 ? (
                    <p className="house-share-hint">
                      {copy('section.house.yourShareHint', { share: suggestedShare })}
                    </p>
                  ) : null}
                </CollapsibleCard>
              </div>
            );
          })}
          {field.id === 'house' || (starter && field.startEmpty !== true) ? null : (
            <button
              type="button"
              className="section__add"
              onClick={() => {
                if (field.id === 'house' || field.id === 'houseCoOwners' || field.id === 'houseLoans') {
                  setHouseOpenRows((all) => ({
                    ...all,
                    [field.id]: [...new Set([...(all[String(field.id)] ?? []), rows.length])],
                  }));
                } else {
                  setFreshRow(`${field.id}:${rows.length}`);
                }
                set([...rows, {}]);
              }}
              disabled={!starter && !canAdd}
              title={
                starter || canAdd
                  ? undefined
                  : copy('section.completeRowFirst', {
                      what: copy(field.rowTitleKey ?? field.labelKey),
                    })
              }
            >
              {copy(starter ? 'section.addFirstRow' : 'section.addRow', {
                what: copy(field.rowTitleKey ?? field.labelKey),
              })}
            </button>
          )}
        </fieldset>
      );
    }

    const id = `${prefix}-${field.id}`;
    const rawShown =
      field.kind === 'money' && typeof value === 'number' ? rupeesText(value) : asText(value);
    const shown = uppercase ? rawShown.toUpperCase() : rawShown;
    const isDob = field.kind === 'date' && String(field.id) === 'dob';
    const ifscId = `${id}-ifsc`;
    const storedIfsc = ifscStates[id];
    const ifscState = validIfsc(shown)
      ? cachedIfsc(shown) ?? (storedIfsc?.code === shown ? storedIfsc.state : undefined) ?? null
      : null;
    if (field.format === 'ifsc') ifscCodes.current[id] = shown;

    const message =
      formatError?.field === id
        ? formatError.message
        : missing.includes(id)
          ? copy('section.requiredInline')
          : null;
    const describedBy = message === null ? undefined : `${id}-format`;
    const invalid = message !== null || flagged.includes(id);

    /** Re-check a typed value without shouting before the first blur. */
    const checkFormat = (text: string, force = false): void => {
      setFormatError((current) => {
        if (text.trim() === '') return current?.field === id ? null : current;
        const bad = formatMessage(field, text);
        if (bad !== null) {
          return force || current?.field === id ? { field: id, message: bad } : current;
        }
        return current?.field === id ? null : current;
      });
    };

    const checkBlur = (text: string): void => {
      if (text.trim() === '' && needed) {
        setFormatError({ field: id, message: copy('section.requiredInline') });
        return;
      }
      checkFormat(text, true);
    };

    const type =
      field.kind === 'date'
        ? 'date'
        : field.format === 'email'
          ? 'email'
          : field.format === 'mobile'
            ? 'tel'
            : 'text';
    const autoComplete =
      field.format === 'email'
        ? 'email'
        : field.format === 'mobile'
          ? 'tel'
          : field.format === 'pin'
            ? 'postal-code'
            : undefined;
    const inputMode =
      field.kind === 'money' || field.kind === 'number' || field.format === 'pin'
        ? 'numeric'
        : undefined;

    if (field.kind === 'money') {
      return (
        <div
          className="section__field"
          key={field.id}
          data-field={field.id}
          data-kind="money"
        >
          <MoneyField
            id={id}
            label={copy(field.labelKey)}
            value={typeof value === 'number' ? value : null}
            onChange={(next) => {
              setError(null);
              setMissing((ids) => ids.filter((entry) => entry !== id));
              setFormatError((current) => (current?.field === id ? null : current));
              set(next ?? undefined);
            }}
            source={sourceTag}
            proposal={proposal !== undefined && typeof proposal.value === 'number'
              ? { value: proposal.value }
              : undefined}
            onUseProposal={onUseProposal === undefined || proposal === undefined
              ? undefined
              : () => onUseProposal(path, proposal.value)}
            onDismissProposal={onDismissProposal === undefined || proposal === undefined
              ? undefined
              : () => onDismissProposal(path)}
            error={message ?? undefined}
            invalid={flagged.includes(id)}
            required={needed}
            onBlur={() => {
              if (needed && (value === undefined || value === null)) {
                setFormatError({ field: id, message: copy('section.requiredInline') });
              }
            }}
          />
          {field.helpKey === undefined ? null : (
            <span className="section__help">{copy(field.helpKey)}</span>
          )}
        </div>
      );
    }

    const shortChoices = field.optionsFrom === 'properties'
      ? houseRowsOf(values).map((row, index) => ({
          value: String(index + 1),
          label: `Property ${index + 1}${asText(row.addrDetail) ? ` — ${asText(row.addrDetail)}` : ''}`,
        }))
      : field.options ?? [];
    if (
      field.kind === 'choice' &&
      field.optionsFrom === undefined &&
      shortChoices.length > 0 &&
      shortChoices.length <= 4
    ) {
      return (
        <div
          className="section__field"
          key={field.id}
          data-field={field.id}
          data-kind="choice"
          aria-invalid={flagged.includes(id) ? true : undefined}
        >
          {compact ? null : (
            <span className="section__field-head">
              <span className="section__label">
                {copy(field.labelKey)}{' '}
                {needed ? (
                  <span className="section__need" data-required="yes">
                    <span aria-hidden="true">*</span>
                    <span className="section__visually-hidden">{copy('section.required')}</span>
                  </span>
                ) : null}
              </span>
              {field.helpKey === undefined ? null : (
                <span className="section__help">{copy(field.helpKey)}</span>
              )}
            </span>
          )}
          <PillSelect
            label={copy(field.labelKey)}
            value={asText(value) || null}
            options={shortChoices.map((option) => ({
              value: option.value,
              label: option.label ?? ('labelKey' in option && option.labelKey !== undefined ? copy(option.labelKey) : option.value),
            }))}
            onChange={(next) => {
              setError(null);
              setMissing((ids) => ids.filter((entry) => entry !== id));
              setFormatError((current) => (current?.field === id ? null : current));
              set(field.optionsFrom === 'properties' ? Number(next) : next);
            }}
            layoutId={`${spec.id}-${String(field.id)}`}
          />
          {message === null ? null : (
            <span className="section__format" id={`${id}-format`} role="alert">
              {message}
            </span>
          )}
          {proposal === undefined ? null : (
            <span className="section__proposal">
              <span>{proposal.note ?? copy('seed.proposal', {
                source: copy(SOURCE_KEY[proposal.source]),
                value: proposalText,
              })}</span>
              <button type="button" className="section__proposal-use" onClick={() => onUseProposal?.(path, proposal.value)}>
                {copy('seed.use')}
              </button>
              <button type="button" className="section__proposal-keep" onClick={() => onDismissProposal?.(path)}>
                {copy('seed.keep')}
              </button>
            </span>
          )}
        </div>
      );
    }

    return (
      <label
        className="section__field"
        key={field.id}
        htmlFor={id}
        data-field={field.id}
        data-kind={field.kind}
        aria-invalid={flagged.includes(id) ? true : undefined}
      >
        {compact ? null : (
          <span className="section__field-head">
            <span className="section__label">
              {copy(field.labelKey)}{' '}
              {needed ? (
                <span className="section__need" data-required="yes">
                  <span aria-hidden="true">*</span>
                  <span className="section__visually-hidden">{copy('section.required')}</span>
                </span>
              ) : null}
            </span>
            {field.helpKey === undefined ? null : (
              <span className="section__help">{copy(field.helpKey)}</span>
            )}
          </span>
        )}
        {field.kind === 'choice' ? (
          <select
            id={id}
            className="section__input"
            value={asText(value)}
            aria-label={compact ? copy(field.labelKey) : undefined}
            aria-required={needed}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={message === null ? undefined : `${id}-format`}
            onBlur={(event) => {
              if (needed && event.currentTarget.value === '') {
                setFormatError({ field: id, message: copy('section.requiredInline') });
              }
            }}
            onChange={(event) => {
              setMissing((ids) => ids.filter((entry) => entry !== id));
              setFormatError((current) => (current?.field === id ? null : current));
              const next = event.target.value;
              change(field, next, (value) =>
                set(field.optionsFrom === 'properties' ? Number(value) : value),
              );
            }}
          >
            <option value="" />
            {shortChoices.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label ?? ('labelKey' in option && option.labelKey !== undefined ? copy(option.labelKey) : option.value)}
              </option>
            ))}
          </select>
        ) : isDob ? (
          <DobField
            id={id}
            value={value}
            label={copy(field.labelKey)}
            required={needed}
            message={message}
            onChange={(next) => {
              setError(null);
              setMissing((ids) => ids.filter((entry) => entry !== id));
              setFormatError((current) => (current?.field === id ? null : current));
              set(next);
              checkFormat(next ?? '');
            }}
            onBlur={(next) => checkBlur(next)}
          />
        ) : (
          <input
            id={id}
            className="section__input"
            type={type}
            autoComplete={autoComplete}
            inputMode={inputMode}
            maxLength={field.maxLength}
            step={field.decimal ? '0.01' : undefined}
            placeholder={
              compact
                ? String(field.id) === 'middleName'
                  ? copy('section.details.middleNamePlaceholder')
                  : copy(field.labelKey)
                : undefined
            }
            value={shown}
            aria-label={compact || field.format === 'ifsc' ? copy(field.labelKey) : undefined}
            aria-required={needed}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={describedBy}
            onChange={(event) => {
              setMissing((ids) => ids.filter((entry) => entry !== id));
              const next = uppercase ? event.target.value.toUpperCase() : event.target.value;
              change(field, next, set);
              checkFormat(next);
              if (field.format === 'ifsc') {
                ifscCodes.current[id] = next;
                clearIfscState(id);
              }
            }}
            onBlur={() => {
              checkBlur(shown);
              if (field.format === 'ifsc' && validIfsc(shown)) {
                checkIfsc(id, shown, options.onIfscBank);
              }
            }}
          />
        )}
        <IfscStatus id={ifscId} state={ifscState} />
        {message === null || isDob ? null : (
          <span className="section__format" id={`${id}-format`} role="alert">
            {message}
          </span>
        )}
        {sourceTag === undefined ? null : (
          <span className="section__source-tag">{copy(SOURCE_KEY[sourceTag])}</span>
        )}
        {proposal === undefined ? null : (
          <span className="section__proposal">
            <span>
              {proposal.note
                ?? copy('seed.proposal', {
                  source: copy(SOURCE_KEY[proposal.source]),
                  value: proposalText,
                })}
            </span>
            <button
              type="button"
              className="section__proposal-use"
              onClick={() => onUseProposal?.(path, proposal.value)}
            >
              {copy('seed.use')}
            </button>
            <button
              type="button"
              className="section__proposal-keep"
              onClick={() => onDismissProposal?.(path)}
            >
              {copy('seed.keep')}
            </button>
          </span>
        )}
      </label>
    );
  }

  function detailsCardFields(card: DetailsCard): SectionField[] {
    return card.fields
      .map((id) => spec.fields.find((field) => String(field.id) === id))
      .filter((field): field is SectionField => field !== undefined)
      .filter((field) => applies(field, form) && visible(field, values));
  }

  function detailsCardDone(card: DetailsCard): boolean {
    return detailsCardIsComplete(card, values, form, bankRequired);
  }

  function toggleCard(id: string): void {
    setClosedCards((ids) =>
      ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id],
    );
  }

  function revealDetailsField(fieldId: string): void {
    const card = DETAILS_CARDS.find((entry) =>
      entry.fields.some((id) => fieldId === `section-${id}` || fieldId.startsWith(`section-${id}-`)),
    );
    pendingFocus.current = fieldId;
    if (card !== undefined) {
      setClosedCards((ids) => ids.filter((id) => id !== card.id));
    }
  }

  function revealIfscField({ id, bankIndex, fieldId, rowIndex }: IfscAnswer): void {
    if (bankIndex !== undefined) {
      setBankOpen((all) => {
        const next = [...all];
        next[bankIndex] = true;
        return next;
      });
    }
    if (spec.id === 'details') {
      revealDetailsField(id);
      return;
    }
    if (fieldId !== undefined && rowIndex !== undefined) {
      const row = document.querySelector<HTMLElement>(
        `.section__rows[data-field="${fieldId}"] .section__row[data-row-index="${rowIndex}"]`,
      );
      const card = row?.querySelector<HTMLElement>('.collapsible-card');
      if (card?.getAttribute('data-open') === 'false') {
        card.querySelector<HTMLButtonElement>('.collapsible-card__toggle')?.click();
      }
    }
    const focus = (): void => {
      const input = document.getElementById(id);
      input?.focus();
      input?.scrollIntoView?.({ block: 'center' });
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
    else focus();
  }

  /** Open the card holding the first wrong box, then put the cursor in it. */
  function revealIssueField(fieldId: string): void {
    const id = `section-${fieldId.split('.').join('-')}`;
    const bank = /^section-bankRows-(\d+)-/.exec(id);
    if (bank !== null) {
      const card = document.querySelector<HTMLDetailsElement>(
        `.section__bank-card[data-index="${bank[1]}"]`,
      );
      if (card !== null && !card.open) card.querySelector<HTMLElement>('.section__bank-head')?.click();
    }
    if (spec.id === 'details') {
      revealDetailsField(id);
      return;
    }
    const parts = fieldId.split('.');
    let rowField = parts[0];
    let rowIndex = Number(parts[1]);
    if ((rowField === 'houseCoOwners' || rowField === 'houseLoans') && Number.isInteger(rowIndex)) {
      const entry = (rowField === 'houseCoOwners' ? values.houseCoOwners : values.houseLoans)?.[rowIndex];
      rowField = 'house';
      rowIndex = Number(entry?.property ?? 1) - 1;
    }
    if (parts.length > 1 && Number.isInteger(rowIndex)) {
      const row = document.querySelector<HTMLElement>(
        `.section__rows[data-field="${rowField}"] .section__row[data-row-index="${rowIndex}"]`,
      );
      const card = row?.querySelector<HTMLElement>('.collapsible-card');
      if (card?.getAttribute('data-open') === 'false') {
        card.querySelector<HTMLButtonElement>('.collapsible-card__toggle')?.click();
      }
    }
    const focus = (): void => {
      const input = document.getElementById(id)
        ?? document.querySelector<HTMLElement>(
          `[data-field="${fieldId}"] button, [data-field="${fieldId}"] select, [data-field="${fieldId}"] input`,
        );
      input?.focus();
      input?.scrollIntoView?.({ block: 'center' });
    };
    focus();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
  }

  function renderDetailsCard(card: DetailsCard): ReactNode {
    const open = !closedCards.includes(card.id);
    const fields = detailsCardFields(card);
    const done = detailsCardDone(card);
    const state = done
      ? 'complete'
      : card.badge || (card.id === 'bank' && bankRequired)
        ? 'missing'
        : 'optional';
    const nameFields = fields.filter((field) => NAME_FIELDS.includes(String(field.id)));
    const rest = fields.filter((field) => !NAME_FIELDS.includes(String(field.id)));
    const bodyId = `details-card-${card.id}`;
    const hideNote = card.id === 'bank' && bankRows(values).length > 0;
    return (
      <section
        className="details-card"
        data-card={card.id}
        data-open={open ? 'yes' : 'no'}
        data-state={state}
        key={card.id}
      >
        <div className="details-card__head" onClick={() => toggleCard(card.id)}>
          <span className="details-card__icon" aria-hidden="true">
            <Icon name={card.icon} />
          </span>
          <div className="details-card__titles">
            <div className="details-card__title-row">
              <h2 className="details-card__title">
                {copy(card.id === 'bank' && bankRequired ? 'section.details.group.bankRequired' : card.titleKey)}
              </h2>
              <span className="details-card__badge" data-state={state}>
                {done ? <Icon name="check" /> : null}
                {copy(
                  done
                    ? 'section.details.complete'
                    : card.badge || (card.id === 'bank' && bankRequired)
                      ? 'section.details.required'
                      : 'section.details.optional',
                )}
              </span>
            </div>
            {hideNote ? null : (
              <p className="details-card__note">
                {copy(card.id === 'bank' && bankRequired ? 'section.details.card.bankRequiredNote' : card.noteKey)}
              </p>
            )}
          </div>
          <button
            type="button"
            className="details-card__toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            aria-label={
              open
                ? copy('section.details.collapse', { card: copy(card.titleKey) })
                : copy('section.details.expand', { card: copy(card.titleKey) })
            }
          >
            <Icon name="chevron" />
          </button>
        </div>
        <div className="details-card__body" id={bodyId} hidden={!open}>
          {nameFields.length === 0 ? null : (
            <div className="details-card__name-row">
              <div className="details-card__name-head">
                <span className="section__label">
                  {copy('section.details.nameRow')}{' '}
                  <span className="section__need" data-required="yes">
                    <span aria-hidden="true">*</span>
                    <span className="section__visually-hidden">{copy('section.required')}</span>
                  </span>
                </span>
                <span className="section__help">{copy('section.details.nameHint')}</span>
              </div>
              <div className="details-card__name-fields">
                {nameFields.map((field) =>
                  renderField(
                    field,
                    values[field.id],
                    (value) => onChange(field.id, value, field.id),
                    'section',
                    values,
                    String(field.id),
                    { compact: true },
                  ),
                )}
              </div>
            </div>
          )}
          {rest.map((field) =>
            renderField(
              field,
              values[field.id],
              (value) => onChange(field.id, value, field.id),
              'section',
              values,
              String(field.id),
            ),
          )}
        </div>
      </section>
    );
  }

  function renderInsights(): ReactNode {
    if (spec.id === 'salary') {
      const insight = salaryInsight(values);
      if (insight.gross === 0 && insight.parts === 0 && insight.hra === null) return null;
      return (
        <div className="section__insights">
          {insight.gross === 0 && insight.parts === 0 ? null : (
            <p
              className="section__insight"
              data-insight="salary-gross"
              data-tone={insight.difference === 0 ? 'ok' : 'warn'}
            >
              {copy('section.insight.salaryGross', {
                gross: formatRupees(insight.gross),
                parts: formatRupees(insight.parts),
              })}
            </p>
          )}
          {insight.hra === null ? null : (
            <div className="section__insight" data-insight="hra">
              <p>
                {copy('section.insight.hra', {
                  actual: formatRupees(insight.hra.actual),
                  rent: formatRupees(insight.hra.rentHeadroom),
                  salary: formatRupees(insight.hra.percentLimit),
                  exempt: formatRupees(insight.hra.exempt),
                })}
              </p>
              {insight.hra.warnings.map((warning) => (
                <p className="section__insight-warning" key={warning}>{warning}</p>
              ))}
            </div>
          )}
        </div>
      );
    }
    if (spec.id === 'savings') {
      const insight = savingsInsights(values);
      if (
        insight.c.used + insight.ccd1b.used + insight.dSelf.used + insight.dParents.used + insight.donationCash ===
        0
      ) {
        return null;
      }
      return (
        <div className="section__insights" data-insight="deduction-caps">
          <p className="section__insight-title">{copy('section.insight.deductionCaps')}</p>
          <CapProgressBar label={copy('q.savings80C')} usedPaise={insight.c.used} capPaise={insight.c.cap} />
          <CapProgressBar label={copy('q.savings80Ccd1b')} usedPaise={insight.ccd1b.used} capPaise={insight.ccd1b.cap} />
          <CapProgressBar label={copy('q.savings80D')} usedPaise={insight.dSelf.used} capPaise={insight.dSelf.cap} />
          <CapProgressBar label={copy('q.savings80DParents')} usedPaise={insight.dParents.used} capPaise={insight.dParents.cap} />
          {insight.donationCash === 0 ? null : (
            <p className="section__insight" data-insight="80g-cash" data-tone={insight.donationCash > insight.donationCashCap ? 'warn' : 'ok'}>
              {copy('section.insight.80gCash', {
                used: formatRupees(insight.donationCash),
                cap: formatRupees(insight.donationCashCap),
              })}
            </p>
          )}
        </div>
      );
    }
    if (spec.id === 'house') {
      const insight = houseInsight(values);
      if (insight.nav === 0 && insight.selfOccupiedInterest === 0) return null;
      return (
        <p className="section__insight" data-insight="house">
          {copy(insight.selfOccupiedCap === null ? 'section.insight.houseMixed' : 'section.insight.house', {
            nav: formatRupees(insight.nav),
            standard: formatRupees(insight.standardDeduction),
            interest: formatRupees(insight.selfOccupiedInterest),
            cap: formatRupees(insight.selfOccupiedCap ?? 0),
          })}
        </p>
      );
    }
    if (spec.id === 'business') {
      const insight = businessInsight(values);
      if (insight.minimumProfit === 0 && insight.declaredProfit === 0) return null;
      return (
        <p
          className="section__insight"
          data-insight="business"
          data-tone={insight.shortfall > 0 ? 'warn' : 'ok'}
        >
          {copy('section.insight.business', {
            minimum: formatRupees(insight.minimumProfit),
            declared: formatRupees(insight.declaredProfit),
            shortfall: formatRupees(insight.shortfall),
          })}
        </p>
      );
    }
    return null;
  }

  function next(): void {
    if (spec.id === 'house') {
      const count = Math.max(0, numberValue(values.houseProperties));
      const rows = houseRowsOf(values);
      if (count > 0 && rows.length !== count) {
        setError(copy('section.house.countMismatch', { count }));
        return;
      }
    }
    // The whole answer set, not only the visible fields: a seeded otherTds or nps still counts.
    const found = checkIssues === undefined
      ? sectionIssues(spec.id, values as ManualAnswers)
      : checkIssues();
    // An untouched section that may be empty means "nothing to add". Once anything is answered,
    // every required answer must be there before the screen lets go (D57).
    const started = spec.fields.some(
      (field) => applies(field, form) && !blank(values[field.id]),
    );
    if (spec.canBeEmpty && !started && found.length === 0) {
      setError(null);
      onNext();
      return;
    }
    if (spec.id === 'details' && bankRequired && bankRows(values).length === 0) {
      setError(copy('section.details.bankRequired'));
      setClosedCards((ids) => ids.filter((id) => id !== 'bank'));
      return;
    }
    const bad = formatProblem(spec, values, form);
    if (bad !== null) {
      setFormatError(bad);
      if (spec.id === 'details') revealDetailsField(bad.field);
      else {
        const input = document.getElementById(bad.field);
        input?.focus();
        input?.scrollIntoView?.({ block: 'center' });
      }
      return;
    }
    const ifscAnswers = ifscFields(spec, values, form).map((answer) => {
      const stored = ifscStatesRef.current[answer.id];
      return {
        ...answer,
        state: cachedIfsc(answer.code) ?? (stored?.code === answer.code ? stored.state : undefined),
      };
    });
    let filledBank = false;
    for (const { id, code, bankIndex, state } of ifscAnswers) {
      if (state?.status === 'found') {
        setIfscState(id, code, state);
        if (bankIndex !== undefined) filledBank = applyIfscBank(bankIndex, state.bank) || filledBank;
      }
    }
    const unchecked = ifscAnswers.filter((entry) => entry.state === undefined);
    if (unchecked.length > 0) {
      for (const { id, code, bankIndex } of unchecked) {
        checkIfsc(id, code, bankIndex === undefined ? undefined : (bank) => {
          applyIfscBank(bankIndex, bank);
        });
      }
      setError(copy('section.details.ifscChecking'));
      revealIfscField(unchecked[0]);
      return;
    }
    if (filledBank) {
      setError(null);
      return;
    }
    const absent = spec.id === 'business' && !started && found.length > 0
      ? []
      : missingRequired(spec, values, form);
    if (absent.length > 0) {
      setMissing(absent.map((entry) => entry.id));
      setError(
        copy('section.requiredMissing', {
          fields: absent.map((entry) => entry.label).join(', '),
        }),
      );
      if (spec.id === 'details') revealDetailsField(absent[0].id);
      else {
        const first = document.getElementById(absent[0].id);
        first?.focus();
        first?.scrollIntoView?.({ block: 'center' });
      }
      return;
    }
    if (spec.id === 'details') {
      const confirmationProblem = bankConfirmationProblem(values);
      if (confirmationProblem !== null) {
        setError(confirmationProblem);
        setClosedCards((ids) => ids.filter((id) => id !== 'bank'));
        return;
      }
    }
    const missingBranch = ifscAnswers.find((entry) => entry.state?.status === 'notFound');
    if (missingBranch !== undefined) {
      setError(copy('section.details.ifscNotFound'));
      revealIfscField(missingBranch);
      return;
    }
    const checkingBranch = ifscAnswers.find((entry) => entry.state?.status === 'checking');
    if (checkingBranch !== undefined) {
      setError(copy('section.details.ifscChecking'));
      revealIfscField(checkingBranch);
      return;
    }
    if (found.length > 0) {
      setIssues(found);
      setFlagged(found
        .map((issue) => issue.fieldId === null ? null : `section-${issue.fieldId.split('.').join('-')}`)
        .filter((id): id is string => id !== null));
      setMissing([]);
      setError(null);
      const first = found.find((issue) => issue.fieldId !== null);
      if (first?.fieldId !== null && first?.fieldId !== undefined) revealIssueField(first.fieldId);
      return;
    }
    setIssues([]);
    setFlagged([]);
    setMissing([]);
    setError(null);
    setSaved(true);
    onNext();
  }

  const shownFields = spec.fields.filter((field) => applies(field, form) && visible(field, values))
    .filter((field) => !(
      spec.id === 'house' &&
      (String(field.id) === 'houseCoOwners' || String(field.id) === 'houseLoans')
    ));

  return (
    <section className="section" data-section={spec.id}>
      {steps === undefined ? null : (
        <nav className="section-steps" aria-label={copy(steps.labelKey)}>
          <ol className="section-steps__list">
            {steps.items.map((item) => (
              <li
                className="section-steps__item"
                key={item.id}
                data-state={item.state}
                aria-current={item.current ? 'step' : undefined}
              >
                {item.current || !STEP_OPEN.includes(item.state) ? (
                  <span className="section-steps__label">{copy(item.labelKey)}</span>
                ) : (
                  <button
                    type="button"
                    className="section-steps__label"
                    onClick={() => steps.onOpen(item.id)}
                  >
                    {copy(item.labelKey)}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <header className="section__head">
        {icon === undefined ? null : <Icon name={icon} />}
        <div className="section__heading">
          <h1 className="section__title">{copy(titleKey ?? spec.titleKey)}</h1>
          {status}
          {source === undefined ? null : (
            <p className="section__source">{copy('section.fromPapers')}</p>
          )}
          {whyKey === undefined ? null : (
            <details className="section__why">
              <summary>
                {copy('section.why')}
                <Icon name="info" />
              </summary>
              <p>{copy(whyKey)}</p>
            </details>
          )}
        </div>
      </header>

      {intro}

      {spec.id === 'house' && onEditHouses !== undefined ? (
        <p className="section__house-count">
          {copy('section.house.countNote')}{' '}
          <button type="button" className="section__link" onClick={onEditHouses}>
            {copy('section.house.editCount')}
          </button>
        </p>
      ) : null}

      {spec.fields.length === 0 ? (
        // No questions yet: a Continue here would mark the section done without asking anything.
        <p className="section__hint">{copy('section.nothingYet')}</p>
      ) : (
        <>
          {spec.id === 'savings' ? (
            <button
              type="button"
              className="section__nothing"
              onClick={() => {
                setError(null);
                setMissing([]);
                onNext();
              }}
            >
              {copy('section.savings.nothing')}
            </button>
          ) : null}
          {spec.id === 'details' ? (
            <div className="details-cards">{DETAILS_CARDS.map(renderDetailsCard)}</div>
          ) : (
            shownFields.map((field, index) => (
              <Fragment key={field.id}>
                {field.groupKey !== undefined &&
                field.groupKey !== shownFields[index - 1]?.groupKey &&
                !(
                  spec.id === 'house' &&
                  (String(field.id) === 'houseCoOwners' || String(field.id) === 'houseLoans')
                ) ? (
                  <h2 className="section__group">{copy(field.groupKey)}</h2>
                ) : null}
                {renderField(
                  field,
                  values[field.id],
                  (value) => onChange(field.id, value, field.id),
                  'section',
                  values,
                  String(field.id),
                )}
              </Fragment>
            ))
          )}

          {renderInsights()}

          {issues.length > 0 ? (
            <div role="alert">
              {issues.map((issue, index) => (
                <p className="section__hint" key={index}>{issue.message}</p>
              ))}
            </div>
          ) : error === null ? null : (
            <p className="section__hint" role="alert">
              {error}
            </p>
          )}

          {continueDisabled && continueHint !== undefined ? (
            <p className="section__hint">{copy(continueHint)}</p>
          ) : null}

          <div className="section__actions">
            {onBack === undefined ? null : (
              <button type="button" className="section__back" onClick={onBack}>
                {copy(backLabel ?? 'action.back')}
              </button>
            )}
            <button type="button" className="section__next" onClick={next} disabled={continueDisabled}>
              {spec.id === 'salary' ? null : (
                <Icon name={continueLabel === 'about.details.save' ? 'save' : 'check'} />
              )}
              {copy(continueLabel ?? 'action.continue')}
              {spec.id === 'salary' ? <Icon name="arrow" /> : null}
            </button>
          </div>
          {saved ? (
            <p className="spine__toast" role="status">
              <Icon name="save" />
              {copy('shell.save.confirm')}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
