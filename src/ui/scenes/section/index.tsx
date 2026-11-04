import { useState } from 'react';
import { parseRupeesToPaise, rupeesText } from '../../components/MoneyFig/format';
import { copy } from '../../session/copy';
import type { SectionField } from '../../session/sections';
import type { SectionProps } from './contract';

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

/** One screen for every section: the fields come from data, the behaviour does not. */
export function Section({ spec, values, onChange, onNext }: SectionProps) {
  const [error, setError] = useState<string | null>(null);

  function shown(field: SectionField): string {
    const value = values[field.id];
    if (field.kind !== 'money') return asText(value);
    return typeof value === 'number' ? rupeesText(value) : '';
  }

  function change(field: SectionField, raw: string): void {
    setError(null);
    if (field.kind === 'money') {
      if (raw.trim() === '') {
        onChange(field.id, undefined);
        return;
      }
      const paise = parseRupeesToPaise(raw);
      if (paise === undefined) {
        setError(copy('section.badAmount'));
        return;
      }
      onChange(field.id, paise);
      return;
    }
    if (field.kind === 'number') {
      if (raw.trim() === '') {
        onChange(field.id, undefined);
        return;
      }
      if (!/^\d+$/.test(raw.trim())) {
        setError(copy('section.badNumber'));
        return;
      }
      onChange(field.id, Number(raw.trim()));
      return;
    }
    onChange(field.id, raw === '' ? undefined : raw);
  }

  return (
    <section className="section">
      <h1 className="section__title">{copy(spec.titleKey)}</h1>

      {spec.fields.length === 0 ? (
        // No questions yet: a Continue here would mark the section done without asking anything.
        <p className="section__hint">{copy('section.nothingYet')}</p>
      ) : (
        <>
          {spec.fields.map((field) => (
            <label
              className="section__field"
              key={field.id}
              htmlFor={`section-${field.id}`}
              data-field={field.id}
            >
              <span className="section__label">{copy(field.labelKey)}</span>
              {field.helpKey === undefined ? null : (
                <span className="section__help">{copy(field.helpKey)}</span>
              )}
              {field.kind === 'choice' ? (
                <select
                  id={`section-${field.id}`}
                  className="section__input"
                  value={asText(values[field.id])}
                  aria-required={field.required}
                  onChange={(event) => change(field, event.target.value)}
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
                  id={`section-${field.id}`}
                  className="section__input"
                  type={field.kind === 'date' ? 'date' : 'text'}
                  inputMode={
                    field.kind === 'money' || field.kind === 'number' ? 'numeric' : undefined
                  }
                  value={shown(field)}
                  aria-required={field.required}
                  onChange={(event) => change(field, event.target.value)}
                />
              )}
            </label>
          ))}

          {error === null ? null : <p className="section__hint">{error}</p>}

          <button type="button" className="section__next" onClick={onNext}>
            {copy('action.continue')}
          </button>
        </>
      )}
    </section>
  );
}
