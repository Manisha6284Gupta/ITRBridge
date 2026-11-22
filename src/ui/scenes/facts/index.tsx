import { useState } from 'react';
import factsJson from '../../../../data/ui/facts.en.json';
import { SectionMap } from '../../components/SectionMap';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type { FilingFacts } from '../../session/record';
import { factsStop, formHints, unlockKey, type FactsProps } from './contract';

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

interface FactsData {
  questions: FactQuestion[];
  houseChoices: HouseChoice[];
  stops: FactStop[];
}

/** The screen's content lives in data; this file only renders it. */
const FACTS = factsJson as FactsData;

export const QUESTIONS: readonly FactQuestion[] = FACTS.questions;
export const HOUSE: readonly HouseChoice[] = FACTS.houseChoices;
export const STOPS: readonly FactStop[] = FACTS.stops;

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

const BASE: FilingFacts = {
  business: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
};

function truth(value: string): boolean | 'unsure' {
  if (value === 'unsure') return 'unsure';
  return value === 'yes';
}

/** The current answer of a yes/no question, as the select's own value. */
function truthValue(value: boolean | 'unsure'): string {
  if (value === 'unsure') return 'unsure';
  return value ? 'yes' : 'no';
}

export function Facts({
  facts,
  onChange,
  onNext,
  sections = [],
  onPause,
  onStopHelp,
  proposals = [],
}: FactsProps) {
  const current = facts ?? BASE;
  const hints = formHints(current);
  const stopped = factsStop(current);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  // Which questions the person has actually answered. A screen that was never touched must not
  // write its display defaults into the record: `false` and `0` are real answers, and the record
  // cannot tell them from "not asked yet". A record that already exists counts as answered.
  const [answered, setAnswered] = useState<Set<string>>(
    () => new Set(facts === null ? [] : QUESTIONS.map((question) => question.field)),
  );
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
      <h1 className="facts__title">{copy('facts.title')}</h1>

      {QUESTIONS.filter((question) => question.kind === 'yesNo').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={answered.has(question.field) ? truthValue(current[question.field] as boolean | 'unsure') : ''}
            onChange={(event) =>
              set({ [question.field]: truth(event.target.value) } as Partial<FilingFacts>, question.field)
            }
          >
            {answered.has(question.field) ? null : (
              <option value="" disabled>
                {copy('facts.choice')}
              </option>
            )}
            <option value="yes">{copy('facts.yes')}</option>
            <option value="no">{copy('facts.no')}</option>
            <option value="unsure">{copy('facts.unsure')}</option>
          </select>
          {answered.has(question.field) ? (
            <span className="facts__unlock">{copy(unlockKey(question.field, current))}</span>
          ) : null}
        </label>
      ))}

      {QUESTIONS.filter((question) => question.kind === 'count').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={answered.has(question.field) ? (HOUSE.find((row) => row.count === current.house)?.value ?? 'more') : ''}
            onChange={(event) => {
              const chosen = HOUSE.find((row) => row.value === event.target.value);
              set({ house: chosen?.count ?? 0 }, question.field);
            }}
          >
            {answered.has(question.field) ? null : (
              <option value="" disabled>
                {copy('facts.choice')}
              </option>
            )}
            {HOUSE.map((row) => (
              <option key={row.value} value={row.value}>
                {copy(row.labelKey)}
              </option>
            ))}
          </select>
          {answered.has(question.field) ? (
            <span className="facts__unlock">{copy(unlockKey(question.field, current))}</span>
          ) : null}
        </label>
      ))}

      <fieldset className="facts__stops">
        <legend className="facts__label">{copy('facts.stops')}</legend>
        {STOPS.map((stop) => (
          <label className="facts__stop" key={stop.id}>
            <input
              type="checkbox"
              id={`fact-${stop.id}`}
              checked={current.stops.includes(stop.id)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...current.stops, stop.id]
                  : current.stops.filter((id) => id !== stop.id);
                set({ stops: next }, 'skip');
              }}
            />
            <span>{copy(stop.labelKey)}</span>
          </label>
        ))}
      </fieldset>

      {hints.map((hint) => (
        <p className="facts__hint" data-hint={hint} key={hint}>
          {copy(hint)}
        </p>
      ))}

      {sections.length === 0 ? null : <SectionMap sections={sections} mode="preview" />}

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

      {stopped === null ? (
        complete ? (
          <button type="button" className="facts__next" onClick={onNext}>
            {copy('action.continue')}
          </button>
        ) : (
          <p className="facts__hint">{copy('facts.needAnswers')}</p>
        )
      ) : (
        <p className="facts__stop" data-stop={stopped.stop}>
          {copy(stopped.key)}{' '}
          {onStopHelp === undefined ? null : (
            <a
              className="facts__stop-help"
              href="#needs-your-attention"
              onClick={(event) => {
                event.preventDefault();
                onStopHelp();
              }}
            >
              {copy('facts.whatNow')}
            </a>
          )}
        </p>
      )}
    </section>
  );
}
