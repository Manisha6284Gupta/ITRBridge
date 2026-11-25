import { useState } from 'react';
import factsJson from '../../../../data/ui/facts.en.json';
import { Icon } from '../../components/Icon';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type { FilingFacts } from '../../session/record';
import { formHints, type FactsProps } from './contract';

/** The four questions and the refusal line, in `data/ui/facts.en.json`, in the order it gives. */
export interface FactQuestion {
  field: 'business' | 'house' | 'shares' | 'carriedLoss';
  kind: 'yesNo' | 'count';
  labelKey: CopyKey;
}

export interface HouseChoice {
  value: string;
  count: number;
  labelKey: CopyKey;
}

export interface FactStop {
  id: string;
  labelKey: CopyKey;
}

export interface StopChoice {
  value: 'none' | 'some';
  labelKey: CopyKey;
}

interface FactsData {
  questions: FactQuestion[];
  houseChoices: HouseChoice[];
  stopChoices: StopChoice[];
  stops: FactStop[];
}

/** The screen's content lives in data; this file only renders it. */
const FACTS = factsJson as FactsData;

export const QUESTIONS: readonly FactQuestion[] = FACTS.questions;
export const HOUSE: readonly HouseChoice[] = FACTS.houseChoices;
export const STOP_CHOICES: readonly StopChoice[] = FACTS.stopChoices;
export const STOPS: readonly FactStop[] = FACTS.stops;

/** The one-word status a settled card shows beside its sentence. */
function settledStatus(question: FactQuestion, facts: FilingFacts): string {
  const value = facts[question.field];
  const yes = value === true || (question.field === 'house' && (value as number) > 0);
  return copy(yes ? 'facts.row.status.yes' : 'facts.row.status.no');
}

/** The same seven refusals the record's `stops` field names, and nothing else. */
const STOP_IDS: readonly string[] = [
  'residence',
  'crypto',
  'lottery',
  'farm',
  'huf',
  'foreign',
  'debtFund',
];

/** Checked at import rather than remembered: a typo is a load error, not a crash on render. */
for (const stop of STOPS) {
  if (!STOP_IDS.includes(stop.id)) {
    throw new Error(`facts.en.json names a refusal the record cannot hold: ${stop.id}`);
  }
  copy(stop.labelKey);
}
for (const question of QUESTIONS) copy(question.labelKey);
for (const row of HOUSE) copy(row.labelKey);
for (const row of STOP_CHOICES) copy(row.labelKey);

const BASE: FilingFacts = {
  business: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
};

/** The one-line explanation under each checklist row, from the copy deck. */
const HELPER_KEYS: Record<FactsData['stops'][number]['id'], CopyKey> = {
  residence: 'facts.stops.helper.residence',
  crypto: 'facts.stops.helper.crypto',
  lottery: 'facts.stops.helper.lottery',
  farm: 'facts.stops.helper.farm',
  huf: 'facts.stops.helper.huf',
  foreign: 'facts.stops.helper.foreign',
  debtFund: 'facts.stops.helper.debtFund',
};

function truth(value: string): boolean | 'unsure' {
  if (value === 'unsure') return 'unsure';
  return value === 'yes';
}

const TRUTH: ReadonlyArray<['yes' | 'no' | 'unsure', CopyKey]> = [
  ['yes', 'facts.yes'],
  ['no', 'facts.no'],
  ['unsure', 'facts.unsure'],
];

/** The sentence a settled card shows, from the answer itself. */
function answerKey(question: FactQuestion, facts: FilingFacts): CopyKey {
  if (question.field === 'house') {
    const suffix = facts.house === 0 ? 'none' : facts.house === 1 ? 'one' : facts.house === 2 ? 'two' : 'more';
    return `facts.answer.house.${suffix}` as CopyKey;
  }
  const value = facts[question.field];
  const suffix = value === 'unsure' ? 'unsure' : value ? 'yes' : 'no';
  return `facts.answer.${question.field}.${suffix}` as CopyKey;
}

export function Facts({
  facts,
  onChange,
  onNext,
  sections = [],
  onPause,
  onBack,
  proposals = [],
}: FactsProps) {
  const current = facts ?? BASE;
  const hints = formHints(current);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  // Which questions the person has actually answered. A screen that was never touched must not
  // write its display defaults into the record: `false` and `0` are real answers, and the record
  // cannot tell them from "not asked yet". A record that already exists counts as answered.
  const [answered, setAnswered] = useState<Set<string>>(
    () => new Set(facts === null ? [] : QUESTIONS.map((question) => question.field)),
  );
  const [expanded, setExpanded] = useState<boolean>(() => (facts?.stops.length ?? 0) > 0);
  const selected = STOP_IDS.filter((id) => current.stops.includes(id));
  const showChecklist = expanded || selected.length > 0;
  const complete = answered.size === QUESTIONS.length;

  const set = (patch: Partial<FilingFacts>, field: string): void => {
    setAnswered((previous) => {
      if (!QUESTIONS.some((question) => question.field === field)) return previous;
      return new Set(previous).add(field);
    });
    onChange({ ...current, ...patch });
  };

  return (
    <section className="facts">
      <h1 className="facts__title">
        <Icon name="person" />
        {copy('facts.title')}
      </h1>
        <p className="facts__subtitle">{copy('facts.subtitle')}</p>

      {QUESTIONS.map((question) => {
        const done = answered.has(question.field);
        if (done) {
          return (
            <section
              className="facts__card"
              data-fact={question.field}
              key={question.field}
              aria-label={copy(question.labelKey)}
            >
              <span className="facts__card-text">{copy(answerKey(question, current))}</span>
                <span className="facts__card-status">{settledStatus(question, current)}</span>
              <button
                type="button"
                className="facts__change"
                onClick={() =>
                  setAnswered((previous) => {
                    const next = new Set(previous);
                    next.delete(question.field);
                    return next;
                  })
                }
              >
                {copy('facts.change')}
              </button>
            </section>
          );
        }
        return (
          <fieldset className="facts__card" data-fact={question.field} key={question.field}>
            <legend className="facts__label">{copy(question.labelKey)}</legend>
            <div className="facts__choices">
              {question.kind === 'yesNo'
                ? TRUTH.map(([value, key]) => (
                    <button
                      type="button"
                      className="facts__choice"
                      key={value}
                      onClick={() =>
                        set(
                          { [question.field]: truth(value) } as Partial<FilingFacts>,
                          question.field,
                        )
                      }
                    >
                      {copy(key)}
                    </button>
                  ))
                : HOUSE.map((row) => (
                    <button
                      type="button"
                      className="facts__choice"
                      key={row.value}
                      onClick={() => set({ house: row.count }, question.field)}
                    >
                      {copy(row.labelKey)}
                    </button>
                  ))}
            </div>
          </fieldset>
        );
      })}

      <section className="facts__stops" aria-label={copy('facts.stops')}>
        <h2 className="facts__stops-heading">{copy('facts.stops.heading')}</h2>
        <p className="facts__stops-subtitle">{copy('facts.stops.subtitle')}</p>
        <div className="facts__seg">
          <button
            type="button"
            className="facts__seg-btn"
            aria-pressed={showChecklist && selected.length === 0}
            onClick={() => setExpanded(false)}
          >
            {copy(STOP_CHOICES[0].labelKey)}
          </button>
          <button
            type="button"
            className="facts__seg-btn"
            aria-pressed={selected.length > 0}
            onClick={() => setExpanded(true)}
          >
            {copy(STOP_CHOICES[1].labelKey)}
          </button>
          {showChecklist ? (
            <span className="facts__seg-counter" aria-live="polite">
              {copy('facts.stops.count', { count: selected.length })}
            </span>
          ) : null}
        </div>
        {showChecklist ? (
          <ul className="facts__checklist" aria-label={copy('facts.stops')}>
            {STOPS.map((stop) => (
              <li
                className="facts__checklist-row"
                data-checked={current.stops.includes(stop.id) ? 'true' : 'false'}
                key={stop.id}
              >
                <label className="facts__checklist-row-label">
                  <input
                    type="checkbox"
                    className="facts__checklist-box"
                    checked={current.stops.includes(stop.id)}
                    onChange={() => {
                      const next = current.stops.includes(stop.id)
                        ? current.stops.filter((id) => id !== stop.id)
                        : [...current.stops, stop.id];
                      set({ stops: next }, 'stops');
                      setExpanded(true);
                    }}
                  />
                  <span className="facts__checklist-text">{copy(stop.labelKey)}</span>
                  <p className="facts__checklist-helper">{copy(HELPER_KEYS[stop.id])}</p>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="facts__stops-banner">{copy('facts.stops.banner')}</p>
        )}
        <p className="facts__stops-footnote">{copy('facts.stops.footnote')}</p>
      </section>

      {hints.map((hint) => (
        <p className="facts__hint" data-hint={hint} key={hint}>
          {copy(hint)}
        </p>
      ))}

      {sections.filter((section) => section.state === 'paused').length === 0 ? null : (
        <section className="facts__paused">
          <h2 className="facts__paused-title">{copy('facts.paused')}</h2>
          {sections
            .filter((section) => section.state === 'paused')
            .map((section) => (
              <div className="facts__paused-row" key={section.id}>
                <span>{copy(section.titleKey)}</span>
                <button
                  type="button"
                  className="facts__paused-keep"
                  onClick={() => onPause?.(section, 'keep')}
                >
                  {copy('facts.keep')}
                </button>
                <button
                  type="button"
                  className="facts__paused-remove"
                  onClick={() => onPause?.(section, 'remove')}
                >
                  {copy('facts.remove')}
                </button>
              </div>
            ))}
        </section>
      )}

      {proposals
        .filter((proposal) => !dismissed.has(proposal.field))
        .map((proposal) => (
          <section className="facts__proposal" key={proposal.field}>
            <p className="facts__proposal-text">{copy(proposal.labelKey)}</p>
            <div className="facts__proposal-actions">
              <button
                type="button"
                className="facts__proposal-use"
                onClick={() =>
                  set({ [proposal.field]: proposal.value } as Partial<FilingFacts>, proposal.field)
                }
              >
                {copy('facts.useProposal')}
              </button>
              <button
                type="button"
                className="facts__proposal-no"
                onClick={() =>
                  setDismissed((previous) => new Set(previous).add(proposal.field))
                }
              >
                {copy('facts.noProposal')}
              </button>
            </div>
          </section>
        ))}

      {complete ? null : <p className="facts__hint">{copy('facts.needAnswers')}</p>}

      <div className="facts__actions">
        {onBack === undefined ? null : (
          <button type="button" className="facts__back" onClick={onBack}>
            {copy('action.back')}
          </button>
        )}
        <button type="button" className="facts__next" onClick={onNext} disabled={!complete}>
          {copy('action.continue')}
        </button>
      </div>
    </section>
  );
}
