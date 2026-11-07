import { useState, type ReactNode } from 'react';
import { parseRupeesToPaise, rupeesText } from '../../components/MoneyFig/format';
import { copy } from '../../session/copy';
import type { SectionField, SectionSpec } from '../../session/sections';
import type { SectionProps, SectionValue } from './contract';

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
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

/** The labels of the required answers this screen is still waiting for, in the data's order. */
function missingRequired(spec: SectionSpec, values: SectionProps['values']): string[] {
  const missing: string[] = [];
  for (const field of spec.fields) {
    if (field.kind === 'rows') {
      const rows = Array.isArray(values[field.id])
        ? (values[field.id] as Array<Record<string, unknown>>)
        : [];
      for (const row of rows) {
        for (const nested of field.fields ?? []) {
          if (nested.required === true && blank(row[nested.id])) missing.push(copy(nested.labelKey));
        }
      }
      continue;
    }
    const wanted = field.requiredWhen?.equals;
    const current = field.requiredWhen === undefined ? undefined : values[field.requiredWhen.field];
    const matches = Array.isArray(wanted)
      ? wanted.includes(String(current ?? ''))
      : current === wanted;
    const required = field.required === true || (field.requiredWhen !== undefined && matches);
    if (required && blank(values[field.id])) missing.push(copy(field.labelKey));
  }
  return [...new Set(missing)];
}

/** One screen for every section: the fields come from data, the behaviour does not. */
export function Section({ spec, values, onChange, onNext, onBack }: SectionProps) {
  const [error, setError] = useState<string | null>(null);

  function change(field: SectionField, raw: string, set: (value: SectionValue) => void): void {
    setError(null);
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
      if (!/^\d+$/.test(raw.trim())) {
        setError(copy('section.badNumber'));
        return;
      }
      set(Number(raw.trim()));
      return;
    }
    set(raw === '' ? undefined : raw);
  }

  function renderField(
    field: SectionField,
    value: unknown,
    set: (value: SectionValue) => void,
    prefix: string,
  ): ReactNode {
    if (field.kind === 'rows') {
      const rows = (Array.isArray(value) ? value : []) as Array<Record<string, unknown>>;
      return (
        <fieldset className="section__rows" key={field.id} data-field={field.id}>
          <legend className="section__label">{copy(field.labelKey)}</legend>
          {field.helpKey === undefined ? null : (
            <span className="section__help">{copy(field.helpKey)}</span>
          )}
          {rows.map((row, index) => (
            <div className="section__row" key={index}>
              <div className="section__row-grid">
                {(field.fields ?? []).map((nested) =>
                  renderField(
                    nested,
                    row[nested.id],
                    (next) => {
                      const updated = rows.map((entry, at) =>
                        at === index ? { ...entry, [nested.id]: next } : entry,
                      );
                      set(updated);
                    },
                    `${prefix}-${index}`,
                  ),
                )}
              </div>
              <button
                type="button"
                className="section__remove"
                onClick={() => set(rows.filter((_, at) => at !== index))}
              >
                {copy('section.removeRow')}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="section__add"
            onClick={() => set([...rows, {}])}
          >
            {copy('section.addRow', { what: copy(field.rowTitleKey ?? field.labelKey) })}
          </button>
        </fieldset>
      );
    }

    const id = `${prefix}-${field.id}`;
    const shown =
      field.kind === 'money' && typeof value === 'number' ? rupeesText(value) : asText(value);

    return (
      <label className="section__field" key={field.id} htmlFor={id} data-field={field.id}>
        <span className="section__label">{copy(field.labelKey)}</span>
        {field.helpKey === undefined ? null : (
          <span className="section__help">{copy(field.helpKey)}</span>
        )}
        {field.kind === 'choice' ? (
          <select
            id={id}
            className="section__input"
            value={asText(value)}
            aria-required={field.required}
            onChange={(event) => change(field, event.target.value, set)}
          >
            <option value="" />
            {(field.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label ??
                  (option.labelKey === undefined ? option.value : copy(option.labelKey))}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={id}
            className="section__input"
            type={field.kind === 'date' ? 'date' : 'text'}
            inputMode={field.kind === 'money' || field.kind === 'number' ? 'numeric' : undefined}
            value={shown}
            aria-required={field.required}
            onChange={(event) => change(field, event.target.value, set)}
          />
        )}
      </label>
    );
  }

  function next(): void {
    // An untouched section that may be empty means "nothing to add". Once anything is answered,
    // every required answer must be there before the screen lets go (D57).
    const started = spec.fields.some((field) => !blank(values[field.id]));
    if (spec.canBeEmpty && !started) {
      setError(null);
      onNext();
      return;
    }
    const missing = missingRequired(spec, values);
    if (missing.length > 0) {
      setError(copy('section.requiredMissing', { fields: missing.join(', ') }));
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <section className="section">
      <h1 className="section__title">{copy(spec.titleKey)}</h1>

      {spec.fields.length === 0 ? (
        // No questions yet: a Continue here would mark the section done without asking anything.
        <p className="section__hint">{copy('section.nothingYet')}</p>
      ) : (
        <>
          {spec.fields.map((field) =>
            renderField(field, values[field.id], (value) => onChange(field.id, value), 'section'),
          )}

          {error === null ? null : <p className="section__hint">{error}</p>}

          <div className="section__actions">
            {onBack === undefined ? null : (
              <button type="button" className="section__back" onClick={onBack}>
                {copy('action.back')}
              </button>
            )}
            <button type="button" className="section__next" onClick={next}>
              {copy('action.continue')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
