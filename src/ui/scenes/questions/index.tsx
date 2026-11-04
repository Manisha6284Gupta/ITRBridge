import { useState } from 'react';
import { parseRupeesToPaise, rupeesText } from '../../components/MoneyFig/format';
import type { ManualAnswers } from '../../session/answers';
import { copy } from '../../session/copy';
import { saveSession, getSession, useSession } from '../../session/store';
import { FIELDS, missingDeclaration, type AnswerField, type QuestionsProps } from './contract';

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

/** The gaps, plus the full manual path — the declaration is typed, never mirrored. */
export function Questions({ onCompile }: QuestionsProps) {
  const session = useSession();
  const answers = session.answers as ManualAnswers;
  const [error, setError] = useState<string | null>(null);
  // A money field shows the rupees being typed, never the paise the store keeps.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const missing = missingDeclaration(answers);

  function shown(field: AnswerField): string {
    if (field.kind !== 'money') return asText(answers[field.id]);
    const text = typed[field.id];
    if (text !== undefined) return text;
    const stored = answers[field.id];
    return typeof stored === 'number' ? rupeesText(stored) : '';
  }

  async function answer(field: AnswerField, raw: string): Promise<void> {
    setError(null);
    // Merge against the store, not this render's snapshot: two quick edits must not lose one.
    const live = getSession().answers as ManualAnswers;
    if (field.kind === 'money') {
      setTyped((current) => ({ ...current, [field.id]: raw }));
      const paise = parseRupeesToPaise(raw);
      if (paise === undefined) {
        setError(`${copy(field.labelKey)} ${copy('q.invalidAmount')}`);
        return;
      }
      await saveSession({ answers: { ...live, [field.id]: paise } });
      return;
    }
    if (field.kind === 'number') {
      if (raw.trim() === '') return;
      if (!/^\d+$/.test(raw.trim())) {
        setError(`${copy(field.labelKey)} ${copy('q.invalidNumber')}`);
        return;
      }
      await saveSession({ answers: { ...live, [field.id]: Number(raw.trim()) } });
      return;
    }
    await saveSession({ answers: { ...live, [field.id]: raw === '' ? undefined : raw } });
  }

  return (
    <section className="questions">
      {FIELDS.filter((field) => field.declaration !== true).map((field) => (
        <label key={field.id} className="questions__field" htmlFor={`q-${field.id}`}>
          <span className="questions__label">{copy(field.labelKey)}</span>
          {field.kind === 'choice' ? (
            <select
              id={`q-${field.id}`}
              value={asText(answers[field.id])}
              onChange={(event) => void answer(field, event.target.value)}
            >
              <option value="" />
              {(field.options ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label ?? (option.labelKey === undefined ? option.value : copy(option.labelKey))}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`q-${field.id}`}
              type={field.kind === 'date' ? 'date' : 'text'}
              inputMode={field.kind === 'money' || field.kind === 'number' ? 'numeric' : undefined}
              value={shown(field)}
              onChange={(event) => void answer(field, event.target.value)}
            />
          )}
        </label>
      ))}

      {error === null ? null : <p className="questions__error">{error}</p>}

      <fieldset className="questions__declaration">
        <legend>{copy('q.declaration.title')}</legend>
        {FIELDS.filter((field) => field.declaration === true).map((field) => (
          <label key={field.id} className="questions__field" htmlFor={`q-${field.id}`}>
            <span className="questions__label">{copy(field.labelKey)}</span>
            {field.kind === 'choice' ? (
              <select
                id={`q-${field.id}`}
                value={asText(answers[field.id])}
                onChange={(event) => void answer(field, event.target.value)}
              >
                <option value="" />
                {(field.options ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label ?? (option.labelKey === undefined ? option.value : copy(option.labelKey))}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={`q-${field.id}`}
                type="text"
                value={asText(answers[field.id])}
                onChange={(event) => void answer(field, event.target.value)}
              />
            )}
          </label>
        ))}

        {missing.length === 0 ? null : (
          <ul className="questions__missing">
            {missing.map((field) => (
              <li key={field.id} data-missing={field.id}>
                {copy(field.labelKey)}
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          className="questions__build"
          disabled={missing.length > 0}
          onClick={onCompile}
        >
          {copy('q.build')}
        </button>
      </fieldset>
    </section>
  );
}
