import factsJson from '../../../../data/ui/facts.en.json';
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

/** Checked at import rather than remembered: a refusal the record cannot hold is a build error. */
for (const stop of STOPS) {
  if (!STOP_IDS.includes(stop.id)) {
    throw new Error(`facts.en.json names a refusal the record cannot hold: ${stop.id}`);
  }
}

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

export function Facts({ facts, onChange, onNext }: FactsProps) {
  const current = facts ?? BASE;
  const hints = formHints(current);

  const set = (patch: Partial<FilingFacts>): void => onChange({ ...current, ...patch });

  return (
    <section className="facts">
      <h1 className="facts__title">{copy('facts.title')}</h1>

      {QUESTIONS.filter((question) => question.kind === 'yesNo').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={truthValue(current[question.field] as boolean | 'unsure')}
            onChange={(event) =>
              set({ [question.field]: truth(event.target.value) } as Partial<FilingFacts>)
            }
          >
            <option value="yes">{copy('facts.yes')}</option>
            <option value="no">{copy('facts.no')}</option>
            <option value="unsure">{copy('facts.unsure')}</option>
          </select>
        </label>
      ))}

      {QUESTIONS.filter((question) => question.kind === 'count').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={HOUSE.find((row) => row.count === current.house)?.value ?? 'more'}
            onChange={(event) => {
              const chosen = HOUSE.find((row) => row.value === event.target.value);
              set({ house: chosen?.count ?? 0 });
            }}
          >
            {HOUSE.map((row) => (
              <option key={row.value} value={row.value}>
                {copy(row.labelKey)}
              </option>
            ))}
          </select>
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
                set({ stops: next });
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

      <button type="button" className="facts__next" onClick={onNext}>
        {copy('action.continue')}
      </button>
    </section>
  );
}
