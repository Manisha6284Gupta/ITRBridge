import { useId, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { copy } from '../../session/copy';
import type { AnswerSource } from '../../session/store';
import { formatRupees, parseRupeesToPaise, rupeesText } from '../MoneyFig/format';

export interface MoneyFieldProps {
  id?: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  source?: AnswerSource;
  proposal?: { value: number };
  onUseProposal?: (value: number) => void;
  onDismissProposal?: () => void;
  error?: string;
  /** A rule on another box pointed at this one, without an inline message of its own. */
  invalid?: boolean;
  required?: boolean;
  onBlur?: () => void;
}

export function MoneyField({
  id,
  label,
  value,
  onChange,
  source,
  proposal,
  onUseProposal,
  onDismissProposal,
  error,
  invalid: markedInvalid = false,
  required,
  onBlur,
}: MoneyFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? '' : groupInput(rupeesText(value)));
  const invalidDraft = draft !== null && draft !== '' && parseRupeesToPaise(draft) === undefined;
  const errorMessage = error ?? (invalidDraft ? copy('section.badAmount') : undefined);
  const invalid = errorMessage !== undefined || markedInvalid;
  const sourceLabel =
    source === 'edited'
      ? copy('moneyField.edited')
      : source !== undefined && source !== 'manual'
        ? copy('moneyField.fromPaper')
        : undefined;

  useLayoutEffect(() => {
    if (pendingCaret.current === null || inputRef.current === null) return;
    inputRef.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });

  function change(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.value;
    const caret = event.currentTarget.selectionStart ?? next.length;
    if (next === '') {
      pendingCaret.current = 0;
      setDraft('');
      onChange(null);
      return;
    }
    const paise = parseRupeesToPaise(next);
    if (paise === undefined) {
      setDraft(next);
      return;
    }
    const grouped = groupInput(next);
    const nextCaret = caretAtDigit(grouped, digitsBefore(next, caret));
    if (grouped === draft) inputRef.current?.setSelectionRange(nextCaret, nextCaret);
    else pendingCaret.current = nextCaret;
    setDraft(grouped);
    onChange(paise);
  }

  return (
    <div className="money-field">
      <label className="money-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="money-field__control" data-invalid={invalid ? 'true' : 'false'}>
        <span className="money-field__prefix" aria-hidden="true">
          {copy('moneyField.rupee')}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          className="money-field__input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={shown}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={errorMessage === undefined ? undefined : `${inputId}-error`}
          onFocus={() => {
            if (draft === null) {
              const focused = value === null ? '' : groupInput(rupeesText(value));
              pendingCaret.current = focused.length;
              setDraft(focused);
            }
          }}
          onChange={change}
          onBlur={() => {
            if (draft === null) {
              onBlur?.();
              return;
            }
            const paise = parseRupeesToPaise(draft);
            if (draft !== '' && paise !== undefined) onChange(paise);
            if (draft === '' || paise !== undefined) setDraft(null);
            onBlur?.();
          }}
        />
      </div>
      {sourceLabel === undefined ? null : (
        <span className="money-field__source" data-source={source}>
          {sourceLabel}
        </span>
      )}
      {errorMessage === undefined ? null : (
        <span className="money-field__error" id={`${inputId}-error`} role="alert">
          {errorMessage}
        </span>
      )}
      {proposal === undefined ? null : (
        <div className="money-field__proposal">
          <div className="money-field__proposal-actions">
            <button
              type="button"
              className="money-field__proposal-use"
              disabled={onUseProposal === undefined}
              onClick={() => {
                setDraft(null);
                onUseProposal?.(proposal.value);
              }}
            >
              {copy('moneyField.usePaper', { value: formatRupees(proposal.value) })}
            </button>
            {onDismissProposal === undefined ? null : (
              <button
                type="button"
                className="money-field__proposal-keep"
                onClick={onDismissProposal}
              >
                {copy('seed.keep')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function groupInput(text: string): string {
  const cleaned = text.replace(/[₹,\s]/g, '');
  if (!/^\d*(\.\d{0,2})?$/.test(cleaned)) return text;
  const [whole, decimals] = cleaned.split('.');
  const grouped =
    whole.length <= 3
      ? whole
      : `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`;
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

function digitsBefore(text: string, caret: number): number {
  return (text.slice(0, caret).match(/\d/g) ?? []).length;
}

function caretAtDigit(text: string, count: number): number {
  if (count === 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (!/\d/.test(text[index])) continue;
    seen += 1;
    if (seen === count) return index + 1;
  }
  return text.length;
}
