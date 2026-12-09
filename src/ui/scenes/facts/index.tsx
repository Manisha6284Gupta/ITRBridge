import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import factsJson from '../../../../data/ui/facts.en.json';
import { Icon } from '../../components/Icon';
import { DURATION } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { likelyForm } from '../../session/form';
import type { FilingFacts } from '../../session/record';
import { BOTH_INCOME_STOP, factsStop, formHints, unlockKey, type FactsProps } from './contract';

/** The four questions and the refusal line, in `data/ui/facts.en.json`, in the order it gives. */
export interface FactQuestion {
  field: 'business' | 'house' | 'shares' | 'carriedLoss';
  kind: 'yesNo' | 'count' | 'income';
  labelKey: CopyKey;
}

export interface IncomeChoice {
  value: 'professional' | 'business' | 'both' | 'salary' | 'retired';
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
  incomeChoices: IncomeChoice[];
  houseChoices: HouseChoice[];
  stopChoices: StopChoice[];
  stops: FactStop[];
}

/** The screen's content lives in data; this file only renders it. */
const FACTS = factsJson as FactsData;

export const QUESTIONS: readonly FactQuestion[] = FACTS.questions;
const INCOME: readonly IncomeChoice[] = FACTS.incomeChoices;

/** The one choice the question shows; `null` means an older Not sure record. */
function incomeState(facts: FilingFacts): IncomeChoice['value'] | null {
  if (facts.business === 'unsure' || facts.professional === 'unsure') return null;
  if (facts.business === true && facts.professional === true) return 'both';
  if (facts.professional === true) return 'professional';
  if (facts.business === true) return 'business';
  if (facts.salary === true) return 'salary';
  return 'retired';
}

/** Business or Professional also needs the salary follow-up; the other choices do not. */
function needsSalaryFollowup(facts: FilingFacts): boolean {
  return facts.business === true || facts.professional === true;
}

/** The income question is answered only when the follow-up is too, where one is asked. */
function incomeAnswered(facts: FilingFacts, answered: ReadonlySet<string>): boolean {
  return (
    answered.has('business') &&
    answered.has('professional') &&
    (!needsSalaryFollowup(facts) || answered.has('salary'))
  );
}

function questionAnswered(question: FactQuestion, answered: Set<string>, facts: FilingFacts): boolean {
  return question.kind === 'income' ? incomeAnswered(facts, answered) : answered.has(question.field);
}

function questionUnsure(question: FactQuestion, facts: FilingFacts): boolean {
  return question.kind === 'income'
    ? facts.business === 'unsure' || facts.professional === 'unsure'
    : question.field !== 'house' && facts[question.field] === 'unsure';
}

/** The same counts the screen uses, also available before the questions group is mounted. */
export function factsProgress(
  facts: FilingFacts | null,
  reaskIncome = false,
  answeredFacts?: string[],
): { answered: number; total: number; unsure: number } {
  const asked = QUESTIONS.filter((question) => !reaskIncome || question.kind !== 'income');
  const answered =
    facts === null
      ? 0
      : asked.filter((question) =>
          answeredFacts === undefined
            ? // No answer list: the record itself is the answer, except that a Business or
              // Professional record without the follow-up marker is not complete (UI-18).
              question.kind !== 'income' || !needsSalaryFollowup(facts)
            : question.kind === 'income'
              ? incomeAnswered(facts, new Set(answeredFacts))
              : answeredFacts.includes(question.field),
        ).length;
  return {
    answered,
    total: QUESTIONS.length,
    unsure: facts === null ? 0 : QUESTIONS.filter((question) => questionUnsure(question, facts)).length,
  };
}
export const HOUSE: readonly HouseChoice[] = FACTS.houseChoices;
export const STOP_CHOICES: readonly StopChoice[] = FACTS.stopChoices;
export const STOPS: readonly FactStop[] = FACTS.stops;

function answerStatus(question: FactQuestion, facts: FilingFacts): 'yes' | 'no' | 'unsure' {
  if (question.kind === 'income') {
    const state = incomeState(facts);
    return state === null ? 'unsure' : state === 'retired' ? 'no' : 'yes';
  }
  const value = facts[question.field];
  if (value === 'unsure') return 'unsure';
  return value === true || (question.field === 'house' && (value as number) > 0) ? 'yes' : 'no';
}

/** The one-word status a settled card shows beside its sentence. */
function settledStatus(question: FactQuestion, facts: FilingFacts): string {
  if (question.kind === 'income') {
    const state = incomeState(facts);
    if (state === null) return copy('facts.unsure');
    return copy(state === 'retired' ? 'facts.row.status.no' : (`facts.income.${state}` as CopyKey));
  }
  const status = answerStatus(question, facts);
  return copy(status === 'unsure' ? 'facts.unsure' : status === 'yes' ? 'facts.row.status.yes' : 'facts.row.status.no');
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
for (const choice of INCOME) copy(choice.labelKey);
for (const row of HOUSE) copy(row.labelKey);
for (const row of STOP_CHOICES) copy(row.labelKey);

const BASE: FilingFacts = {
  business: false,
  professional: false,
  salary: false,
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

/** The two income choices whose meaning is not obvious from one word. */
const INCOME_EXAMPLES: Partial<Record<IncomeChoice['value'], CopyKey>> = {
  professional: 'facts.income.example.professional',
  business: 'facts.income.example.business',
};

function truth(value: string): boolean | 'unsure' {
  if (value === 'unsure') return 'unsure';
  return value === 'yes';
}

const TRUTH: ReadonlyArray<['yes' | 'no', CopyKey]> = [
  ['yes', 'facts.yes'],
  ['no', 'facts.no'],
];

const QUESTION_ICONS: Record<FactQuestion['field'], string> = {
  business: 'ledger',
  house: 'roof',
  shares: 'chart',
  carriedLoss: 'flag',
};

const INCOME_ICONS: Record<IncomeChoice['value'], string> = {
  professional: 'payslip',
  business: 'ledger',
  both: 'ledger',
  salary: 'person',
  retired: 'shield',
};

const STOP_ICONS: Record<string, string> = {
  residence: 'person',
  crypto: 'document',
  lottery: 'receipt',
  farm: 'roof',
  huf: 'person',
  foreign: 'bank',
  debtFund: 'chart',
};

/** The sentence a settled card shows, from the answer itself. */
function answerKey(question: FactQuestion, facts: FilingFacts): CopyKey {
  if (question.kind === 'income') {
    const state = incomeState(facts);
    // Business or Professional plus salary gets its own sentence (UI-18).
    if (
      (state === 'business' || state === 'professional' || state === 'both') &&
      facts.salary === true
    ) {
      return `facts.answer.income.${state}Salary` as CopyKey;
    }
    return `facts.answer.income.${state ?? 'unsure'}` as CopyKey;
  }
  if (question.field === 'house') {
    const suffix = facts.house === 0 ? 'none' : facts.house === 1 ? 'one' : facts.house === 2 ? 'two' : 'more';
    return `facts.answer.house.${suffix}` as CopyKey;
  }
  const value = facts[question.field];
  const suffix = value === 'unsure' ? 'unsure' : value ? 'yes' : 'no';
  return `facts.answer.${question.field}.${suffix}` as CopyKey;
}

/** The one line under a settled answer: what opens and what stays locked. */
function unlockTextKey(question: FactQuestion, facts: FilingFacts): CopyKey {
  if (question.kind === 'income') {
    const state = incomeState(facts);
    if (state === null) return 'facts.unlock.unsure';
    if (state === 'retired') return 'facts.unlock.incomeRetired';
    if (state === 'salary') return 'facts.unlock.incomeSalary';
    if (state === 'both') {
      return facts.salary === true ? 'facts.unlock.bothSalaryYes' : 'facts.unlock.bothYes';
    }
    if (facts.salary === true) {
      return state === 'professional' ? 'facts.unlock.professionalSalaryYes' : 'facts.unlock.businessSalaryYes';
    }
    return state === 'professional' ? 'facts.unlock.professionalYes' : 'facts.unlock.businessYes';
  }
  return unlockKey(question.field, facts);
}

/**
 * The facts one income choice writes. Business and Professional leave `salary` out on
 * purpose: the follow-up question settles it, so an earlier salary answer is preserved
 * (never forced to false) until the person answers (UI-18).
 */
function incomePatch(
  value: IncomeChoice['value'],
): Pick<FilingFacts, 'business' | 'professional'> & { salary?: boolean } {
  if (value === 'both') return { business: true, professional: true };
  if (value === 'business' || value === 'professional') {
    return { business: value === 'business', professional: value === 'professional' };
  }
  return { business: false, professional: false, salary: value === 'salary' };
}

export function Facts({
  facts,
  onChange,
  onNext,
  sections = [],
  onPause,
  onBack,
  proposals = [],
  embedded = false,
  onCompleteChange,
  onProgressChange,
  answeredFacts,
  onAnsweredChange,
  reaskIncome = false,
}: FactsProps) {
  const current = facts ?? BASE;
  const latest = useRef(current);
  const hints = formHints(current);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [stopsOpen, setStopsOpen] = useState(
    () =>
      (facts?.stops.length ?? 0) > 0 ||
      (typeof window !== 'undefined' && window.innerWidth >= 768),
  );
  // Which questions the person has actually answered. A screen that was never touched must not
  // write its display defaults into the record: `false` and `0` are real answers, and the record
  // cannot tell them from "not asked yet". A record that already exists counts as answered.
  const [answered, setAnswered] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (facts === null) return initial;
    for (const question of QUESTIONS) {
      if (reaskIncome && question.kind === 'income') continue;
      const included =
        answeredFacts === undefined
          ? !(question.kind === 'income' && needsSalaryFollowup(facts))
          : question.kind === 'income'
            ? incomeAnswered(facts, new Set(answeredFacts))
            : answeredFacts.includes(question.field);
      if (!included) continue;
      initial.add(question.field);
      if (question.kind === 'income') {
        initial.add('professional');
        if (needsSalaryFollowup(facts)) initial.add('salary');
      }
    }
    return initial;
  });
  const [editing, setEditing] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (facts === null || reaskIncome) return initial;
    // A Business/Professional record whose salary follow-up was never answered reopens
    // with its primary choice still showing, so only the follow-up is missing (UI-18).
    if (needsSalaryFollowup(facts) && !incomeAnswered(facts, new Set(answeredFacts ?? []))) {
      initial.add('business');
    }
    return initial;
  });
  const pendingFocus = useRef<string | null>(null);
  const selected = STOP_IDS.filter((id) => current.stops.includes(id));
  const selectedLabels = STOPS.filter((stop) => current.stops.includes(stop.id)).map((stop) =>
    copy(stop.labelKey),
  );
  const unsure = QUESTIONS.filter((question) => questionUnsure(question, current)).length;
  const answeredCount = QUESTIONS.filter((question) => questionAnswered(question, answered, current)).length;
  const stop = factsStop(current);
  // Both heads at once is a refusal, not a question to move past: Continue stays closed
  // while the derived stop is on, so no section or download can follow it.
  const stopped = stop !== null && stop.stop === BOTH_INCOME_STOP;
  const complete = answeredCount === QUESTIONS.length && unsure === 0 && !stopped;
  const firstOpen = QUESTIONS.findIndex((question) => !questionAnswered(question, answered, current));

  useEffect(() => {
    latest.current = facts ?? BASE;
  }, [facts]);

  useEffect(() => {
    onCompleteChange?.(complete);
  }, [complete]);

  useEffect(() => {
    onProgressChange?.({ answered: answeredCount, total: QUESTIONS.length, unsure });
  }, [answeredCount, unsure]);

  // The answered card's control is removed with the choices, so focus lands there on the next render.
  // A Business/Professional pick instead lands on the salary follow-up that just appeared (UI-18).
  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    const button =
      id === 'alsoSalary'
        ? document.querySelector<HTMLButtonElement>('[data-fact="income"] .facts__also-salary .facts__choice')
        : document.querySelector<HTMLButtonElement>(`[data-fact="${id}"] .facts__change`);
    if (button === null) return;
    pendingFocus.current = null;
    button.focus();
  }, [answered]);

  const motionPrefs = useMotionPrefs();
  const form = complete ? likelyForm(current, {}) : null;
  const estimateState = stop !== null ? 'refusal' : !complete ? 'waiting' : form === null ? 'unsure' : 'ready';

  const set = (patch: Partial<FilingFacts>, field: string): void => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    const question = QUESTIONS.find((entry) => entry.field === field);
    if (question !== undefined) {
      const nextAnswered = new Set(answered);
      const nextEditing = new Set(editing);
      if (question.kind === 'income') {
        nextAnswered.add('business');
        nextAnswered.add('professional');
        // A primary income choice carries business/professional; the follow-up carries
        // only salary. That difference is what tells the two apart here.
        const isPrimary = 'business' in patch || 'professional' in patch;
        if (isPrimary && patch.salary === undefined) {
          // A Business/Professional primary choice: keep the card open for the salary
          // follow-up, and keep any earlier salary fact until the person answers (UI-18).
          nextAnswered.delete('salary');
          nextEditing.add(question.field);
          pendingFocus.current = 'alsoSalary';
        } else if (isPrimary) {
          // A Salary/Retired primary choice: settled, and no follow-up marker applies.
          nextAnswered.delete('salary');
          nextEditing.delete(question.field);
          pendingFocus.current = 'income';
        } else {
          // The salary follow-up itself: settled, with its answer recorded.
          nextAnswered.add('salary');
          nextEditing.delete(question.field);
          pendingFocus.current = 'income';
        }
      } else {
        pendingFocus.current = question.field;
        nextAnswered.add(field);
        nextEditing.delete(field);
      }
      setAnswered(nextAnswered);
      setEditing(nextEditing);
      onChange(next, [...nextAnswered]);
    } else {
      onChange(next);
    }
  };

  return (
    <section className="facts" data-embedded={embedded ? 'yes' : 'no'}>
      {embedded ? null : (
        <h1 className="facts__title">
          <Icon name="person" />
          {copy('facts.title')}
        </h1>
      )}
      {embedded ? null : <p className="facts__subtitle">{copy('facts.subtitle')}</p>}
      {embedded ? null : (
        <p className="facts__progress" aria-live="polite">
          {unsure > 0
            ? copy('facts.progressReview', { count: answeredCount, total: QUESTIONS.length, unsure })
            : copy('facts.progress', { count: answeredCount, total: QUESTIONS.length })}
        </p>
      )}

      {QUESTIONS.map((question, index) => {
        const done = questionAnswered(question, answered, current);
        const chosen = done || editing.has(question.field);
        const active = !done && index === firstOpen;
        const cardId = question.kind === 'income' ? 'income' : question.field;
        const selectedIncome = question.kind === 'income' && chosen ? incomeState(current) : null;
        if (done) {
          return (
            <section
              className="facts__card"
              data-fact={cardId}
              data-state="answered"
              data-status={answerStatus(question, current)}
              key={cardId}
              aria-label={copy(question.labelKey)}
            >
              <span className="facts__card-icon" aria-hidden="true">
                <Icon name={QUESTION_ICONS[question.field]} />
              </span>
              <span className="facts__card-text">
                {question.field === 'house' && current.house > 2
                  ? copy('facts.answer.house.count', { count: current.house })
                  : copy(answerKey(question, current))}
              </span>
                <span className="facts__card-status">{settledStatus(question, current)}</span>
              <span className="facts__unlock">{copy(unlockTextKey(question, current))}</span>
              <button
                type="button"
                className="facts__change"
                onClick={() => {
                  const next = new Set(answered);
                  if (question.kind === 'income') {
                    next.delete('business');
                    next.delete('professional');
                    next.delete('salary');
                  } else {
                    next.delete(question.field);
                  }
                  const nextEditing = new Set(editing);
                  nextEditing.add(question.field);
                  setAnswered(next);
                  setEditing(nextEditing);
                  onAnsweredChange?.([...next]);
                }}
              >
                {copy('facts.change')}
              </button>
            </section>
          );
        }
        return (
          <fieldset
            className="facts__card"
            data-fact={cardId}
            data-state="open"
            data-active={active ? 'yes' : 'no'}
            key={cardId}
          >
            <legend className="facts__label">
              <span className="facts__card-icon" aria-hidden="true">
                <Icon name={QUESTION_ICONS[question.field]} />
              </span>
              <span>{copy(question.labelKey)}</span>
            </legend>
            {question.kind === 'income' ? (
              <>
              <ul className="facts__checklist facts__income-list" aria-label={copy('facts.income')}>
                {INCOME.map((choice) => {
                  const checked = selectedIncome === choice.value;
                  const example = INCOME_EXAMPLES[choice.value];
                  const exampleId = `facts-income-${choice.value}-example`;
                  return (
                    <li
                      className={`facts__checklist-row${choice.value === 'retired' ? ' facts__checklist-row--none' : ''}`}
                      data-checked={checked ? 'true' : 'false'}
                      key={choice.value}
                    >
                      <label className="facts__checklist-row-label">
                        <span className="facts__checklist-icon" aria-hidden="true">
                          <Icon name={INCOME_ICONS[choice.value]} />
                        </span>
                        <input
                          type="radio"
                          className="facts__checklist-box"
                          name={`facts-income-${question.field}`}
                          aria-label={copy(choice.labelKey)}
                          aria-describedby={example === undefined ? undefined : exampleId}
                          checked={checked}
                          onChange={() => set(incomePatch(choice.value), question.field)}
                        />
                        <span className="facts__checklist-text">{copy(choice.labelKey)}</span>
                        {example === undefined ? null : (
                          <p className="facts__checklist-helper" id={exampleId}>
                            {copy(example)}
                          </p>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
              {selectedIncome === 'business' || selectedIncome === 'professional' || selectedIncome === 'both' ? (
                <div className="facts__also-salary">
                  <span className="facts__also-salary-label" id="facts-also-salary-label">
                    {copy('facts.income.alsoSalary')}
                  </span>
                  <div className="facts__choices" role="group" aria-labelledby="facts-also-salary-label">
                    {TRUTH.map(([value, key]) => {
                      const active = answered.has('salary') && current.salary === truth(value);
                      return (
                        <button
                          type="button"
                          className="facts__choice"
                          key={value}
                          aria-pressed={active}
                          data-selected={active ? 'true' : 'false'}
                          onClick={() => set({ salary: value === 'yes' }, question.field)}
                        >
                          {copy(key)}
                          {active ? (
                            <motion.span
                              className="facts__choice-check"
                              aria-hidden="true"
                              initial={motionPrefs.reduced ? false : { opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: motionPrefs.reduced ? 0 : DURATION.fast }}
                            >
                              <Icon name="check" />
                            </motion.span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              </>
            ) : (
              <div className="facts__choices">
                {question.kind === 'yesNo'
                  ? TRUTH.map(([value, key]) => {
                      const active = chosen && facts !== null && current[question.field] === truth(value);
                      return (
                        <button
                          type="button"
                          className="facts__choice"
                          key={value}
                          aria-pressed={active}
                          data-selected={active ? 'true' : 'false'}
                          onClick={() =>
                            set(
                              { [question.field]: truth(value) } as Partial<FilingFacts>,
                              question.field,
                            )
                          }
                        >
                          {copy(key)}
                          {active ? (
                            <motion.span
                              className="facts__choice-check"
                              aria-hidden="true"
                              initial={motionPrefs.reduced ? false : { opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: motionPrefs.reduced ? 0 : DURATION.fast }}
                            >
                              <Icon name="check" />
                            </motion.span>
                          ) : null}
                        </button>
                      );
                    })
                  : HOUSE.map((row) => {
                      const active = chosen &&
                        facts !== null &&
                        (row.value === 'more' ? current.house >= 3 : current.house === row.count);
                      return (
                        <button
                          type="button"
                          className="facts__choice"
                          key={row.value}
                          aria-pressed={active}
                          data-selected={active ? 'true' : 'false'}
                          onClick={() => {
                            if (row.value === 'more') {
                              const next = { ...latest.current, house: Math.max(3, current.house) };
                              latest.current = next;
                              const nextAnswered = new Set(answered);
                              nextAnswered.delete('house');
                              setAnswered(nextAnswered);
                              setEditing(new Set([...editing, 'house']));
                              onChange(next, [...nextAnswered]);
                              return;
                            }
                            set({ house: row.count }, question.field);
                          }}
                        >
                          {copy(row.labelKey)}
                          {active ? (
                            <motion.span
                              className="facts__choice-check"
                              aria-hidden="true"
                              initial={motionPrefs.reduced ? false : { opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: motionPrefs.reduced ? 0 : DURATION.fast }}
                            >
                              <Icon name="check" />
                            </motion.span>
                          ) : null}
                        </button>
                      );
                    })}
              </div>
            )}
            {question.field === 'house' && chosen && current.house >= 3 ? (
              <div className="facts__house-count">
                <label className="facts__house-count-label">
                  {copy('facts.house.count')}
                  <input
                    className="facts__house-count-input"
                    type="number"
                    min={3}
                    max={50}
                    step={1}
                    value={current.house}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (!Number.isFinite(value) || value < 3) return;
                      const next = { ...latest.current, house: Math.round(value) };
                      latest.current = next;
                      onChange(next);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="facts__house-count-done"
                  onClick={() => set({ house: Math.max(3, current.house) }, question.field)}
                >
                  {copy('facts.house.countDone')}
                </button>
              </div>
            ) : null}
          </fieldset>
        );
      })}

      <details
        className="facts__stops"
        open={embedded ? stopsOpen : true}
        onToggle={(event) => setStopsOpen(event.currentTarget.open)}
        aria-label={copy('facts.stops')}
      >
        <summary
          className="facts__stops-summary"
          aria-describedby={selected.length === 0 ? undefined : 'facts-stops-preview'}
        >
          <h2 className="facts__stops-heading">{copy('facts.stops.heading')}</h2>
          <span className="facts__stops-preview" id="facts-stops-preview" role="tooltip">
            {selectedLabels.length === 0 ? copy('facts.stops.banner') : selectedLabels.join(' · ')}
          </span>
          <span className="facts__stops-summary-right">
            <span className="facts__seg-counter" aria-live="polite">
              {copy('facts.stops.count', { count: selected.length })}
            </span>
            <Icon name="chevron" />
          </span>
        </summary>
        <div className="facts__stops-body">
          <p className="facts__stops-subtitle">{copy('facts.stops.subtitle')}</p>
          <ul className="facts__checklist" aria-label={copy('facts.stops')}>
            {STOPS.map((stop) => (
              <li
                className="facts__checklist-row"
                data-checked={current.stops.includes(stop.id) ? 'true' : 'false'}
                data-selected={current.stops.includes(stop.id) ? 'true' : 'false'}
                key={stop.id}
              >
                <label className="facts__checklist-row-label">
                  <span className="facts__checklist-icon" aria-hidden="true">
                    <Icon name={STOP_ICONS[stop.id]} />
                  </span>
                  <input
                    type="checkbox"
                    className="facts__checklist-box"
                    checked={current.stops.includes(stop.id)}
                    onChange={() => {
                      const next = current.stops.includes(stop.id)
                        ? current.stops.filter((id) => id !== stop.id)
                        : [...current.stops, stop.id];
                      set({ stops: next }, 'stops');
                    }}
                  />
                  <span className="facts__checklist-text">{copy(stop.labelKey)}</span>
                  <p className="facts__checklist-helper">{copy(HELPER_KEYS[stop.id])}</p>
                </label>
              </li>
            ))}
            <li
              className="facts__checklist-row facts__checklist-row--none"
              data-checked={selected.length === 0 ? 'true' : 'false'}
            >
              <label className="facts__checklist-row-label">
                <span className="facts__checklist-icon" aria-hidden="true">
                  <Icon name="shield" />
                </span>
                <input
                  type="checkbox"
                  className="facts__checklist-box"
                  checked={selected.length === 0}
                  onChange={() => set({ stops: [] }, 'stops')}
                />
                <span className="facts__checklist-text">{copy('facts.stops.none')}</span>
                <p className="facts__checklist-helper">{copy('facts.stops.banner')}</p>
              </label>
            </li>
          </ul>
          {embedded ? null : (
            <div className="facts__stops-actions facts__stops-actions--single">
              <button
                type="button"
                className="facts__stops-continue"
                onClick={onNext}
                disabled={!complete}
              >
                {copy('facts.stops.continue')}
              </button>
            </div>
          )}
          <p className="facts__stops-footnote">{copy('facts.stops.footnote')}</p>
        </div>
      </details>

      <section className="facts__estimate" data-state={estimateState} aria-live="polite">
        <Icon name={estimateState === 'refusal' ? 'shield' : 'info'} />
        <p>
          {estimateState === 'refusal' && stop !== null
            ? copy(stop.key)
            : estimateState === 'waiting'
              ? copy('facts.estimate.waiting')
              : estimateState === 'unsure'
                ? copy('facts.estimate.unsure')
                : copy(form === 'ITR-3' ? 'facts.estimate.preliminary' : 'facts.estimate', {
                    form: form ?? '',
                  })}
        </p>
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

      {complete || stopped ? null : <p className="facts__hint">{copy('facts.needAnswers')}</p>}

      {embedded ? null : (
        <div className="facts__actions">
          {onBack === undefined ? null : (
            <button type="button" className="facts__back" onClick={onBack}>
              {copy('action.back')}
            </button>
          )}
          <button type="button" className="facts__next" onClick={onNext} disabled={!complete}>
            <Icon name="check" />
            {copy('action.continue')}
          </button>
        </div>
      )}
    </section>
  );
}
