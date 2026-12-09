import { useSyncExternalStore } from 'react';
import type { PipelineResult } from '../../core/orchestrator';
import type { Fragments } from '../../modules/types';
import type { SceneId } from '../scenes/_contract';
import { THEME_KEY } from '../theme/theme';
import { createSessionDb } from './db';
import type { ConfirmedState, DocumentSlots, FilingFacts } from './record';
import { SECTION_IDS, type SectionId } from './sections';

export const STORAGE_WARNING = 'storage/idb-unavailable';

// 'salary' is the Business/Professional salary follow-up marker (UI-18): it may only
// enter factAnswers by being answered, never by inference from a stored facts object.
const FACT_FIELDS = ['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss'] as const;

export type AnswerSource =
  | 'manual'
  | 'form16'
  | 'prefill'
  | 'broker'
  | 'ais'
  | '26as'
  | 'deductions'
  | 'bankInterest'
  | 'form12bb'
  | 'edited';

export interface AnswerProposal {
  /** The answer path, e.g. `salaryRows.0.tds` or `pan`. */
  path: string;
  value: unknown;
  source: AnswerSource;
  /** Plain words for a proposal whose value is a row or list the screen cannot print. */
  note?: string;
}

export interface SessionState {
  door: 'papers' | 'empty' | null;
  /** Where each seeded answer came from; a person's edit becomes `edited`. */
  answerSources: Record<string, AnswerSource>;
  /** A paper value that disagrees with an answer already given; nothing changes until Use this. */
  answerProposals: AnswerProposal[];
  chosenRegime: 'old' | 'new' | null;
  /** The screen the person was on, so a reload returns there. Null means "never started". */
  screen: SceneId | null;
  /** The five facts no document contains, including the split business and professional questions. */
  facts: FilingFacts | null;
  /** Exactly which fact cards the person has answered; display defaults are not answers. */
  factAnswers: string[];
  /** An old combined income answer must be split again before the page can continue. */
  reaskIncome: boolean;
  /** Which of the manual section screens is open. Lost on a reload without this. */
  sectionIndex: number;
  /** The current form section, stored by id so a reorder cannot open the wrong one. */
  sectionId: SectionId | null;
  /** The open Income/Deductions menu, or null when a form is open. */
  sectionPoint: 'income' | 'deductions' | null;
  /** One slot per document kind; a slot holds parsed results, never bytes. */
  documents: DocumentSlots;
  /** What the person has told the app, including what they said is empty. */
  confirmed: ConfirmedState;
  /** The Please-check items the person has acknowledged. */
  acknowledgedWarnings: string[];
  /** True while a write is in flight. Live-only; never stored. */
  saving: boolean;
  /** When the last write finished. Live-only; never stored. */
  savedAt: number | null;
  sealedRows: string[];
  answers: Record<string, unknown>;
  fragments: Fragments | null;
  result: PipelineResult | null;
  /** The refusal sentences behind a null result, so a reload still lists them. */
  stopReasons: string[];
  idb: 'ok' | 'memory';
  warnings: string[];
}

export function emptySession(): SessionState {
  return {
    door: null,
    answerSources: {},
    answerProposals: [],
    chosenRegime: null,
    screen: null,
    facts: null,
    factAnswers: [],
    reaskIncome: false,
    sectionIndex: 0,
    sectionId: null,
    sectionPoint: null,
    documents: {},
    confirmed: {
      skipped: [],
      documentsSkipped: [],
      documentsDeferred: [],
      factsAnswered: false,
      savedSections: [],
      reviewed: false,
      downloaded: false,
    },
    acknowledgedWarnings: [],
    saving: false,
    savedAt: null,
    sealedRows: [],
    answers: {},
    fragments: null,
    result: null,
    stopReasons: [],
    idb: 'ok',
    warnings: [],
  };
}

export type SaveStatus = 'saving' | 'memory' | 'saved' | 'stored';

/** What the top bar says about the last save. Honest, and with no retry it cannot perform. */
export function saveStatus(session: SessionState): SaveStatus {
  if (session.saving) return 'saving';
  if (session.idb === 'memory') return 'memory';
  if (session.savedAt !== null) return 'saved';
  return 'stored';
}

const db = createSessionDb();
const listeners = new Set<() => void>();
let current: SessionState = withStorage(emptySession());

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function publish(next: SessionState): SessionState {
  current = next;
  for (const listener of listeners) listener();
  return current;
}

function withStorage(state: SessionState): SessionState {
  const mode = db.mode();
  const warnings = state.warnings.filter((warning) => warning !== STORAGE_WARNING);
  if (mode === 'memory') warnings.push(STORAGE_WARNING);
  return { ...state, idb: mode, warnings };
}

export function getSession(): SessionState {
  return current;
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSession, getSession);
}

export async function loadSession(): Promise<SessionState> {
  // What the record looks like the moment the read starts. The read is asynchronous, so the person
  // can answer a question while it is in flight; a field that changed since must keep the new value,
  // or the stored record would silently undo the answer they just gave.
  const started = current;
  const stored = await db.read();
  if (stored === null) return publish(withStorage(current));

  const merged: SessionState = { ...current, ...stored };
  // A record written before the journey flags existed has only the three old confirmed fields.
  // Fill the rest here so a saved record from last week cannot crash the journey map.
  merged.confirmed = {
    ...emptySession().confirmed,
    ...merged.confirmed,
    // "Not now" is for this pass only. A deferral persisted from a previous visit is dropped here,
    // so a document the person put off is offered again next time — that is the whole difference
    // between it and "I do not have this".
    documentsDeferred: [],
  };
  merged.acknowledgedWarnings = merged.acknowledgedWarnings ?? [];
  merged.reaskIncome = merged.reaskIncome ?? false;
  // A record written before the refusal reasons were kept has no such field.
  merged.stopReasons = merged.stopReasons ?? [];
  const storedAnswers = (stored as Partial<SessionState>).factAnswers;
  merged.factAnswers = Array.isArray(storedAnswers)
    ? storedAnswers.filter(
        (field): field is string =>
          typeof field === 'string' && FACT_FIELDS.includes(field as typeof FACT_FIELDS[number]),
      )
    : merged.facts === null
      ? []
      : FACT_FIELDS.filter(
          (field) => field !== 'salary' && Object.hasOwn(merged.facts as object, field),
        );
  if (
    merged.factAnswers.length === 0 &&
    merged.confirmed.factsAnswered &&
    merged.facts !== null
  ) {
    merged.factAnswers = FACT_FIELDS.filter(
      (field) => field !== 'salary' && Object.hasOwn(merged.facts as object, field),
    );
  }
  // The old combined business/professional answer cannot say which income the person meant.
  // Re-ask both split questions rather than inventing a professional answer.
  if (merged.facts !== null && (merged.facts as Partial<FilingFacts>).professional === undefined) {
    merged.facts = { ...merged.facts, business: 'unsure', professional: 'unsure' };
    merged.confirmed = { ...merged.confirmed, factsAnswered: false };
    merged.reaskIncome = true;
    merged.factAnswers = FACT_FIELDS.filter(
      (field) =>
        field !== 'business' &&
        field !== 'professional' &&
        field !== 'salary' &&
        Object.hasOwn(merged.facts as object, field),
    );
  }
  // A record saved before the salary choice must not open Salary by accident.
  if (merged.facts !== null && !Object.hasOwn(merged.facts, 'salary')) {
    merged.facts = { ...merged.facts, salary: false };
  }
  if (merged.sectionId === null || !SECTION_IDS.includes(merged.sectionId)) {
    merged.sectionId = null;
  }
  if (merged.sectionPoint !== 'income' && merged.sectionPoint !== 'deductions') {
    merged.sectionPoint = null;
  }
  // The save signal belongs to this tab, not to the record.
  merged.saving = false;
  merged.savedAt = null;
  // Only the fields a person can change while a read is in flight; `idb` and `warnings` belong to
  // the store itself, and the rest are written alongside the screen rather than by hand.
  const live: Array<keyof SessionState> = [
    'door',
    'chosenRegime',
    'screen',
    'answers',
    'facts',
    'factAnswers',
    'reaskIncome',
    'sectionIndex',
    'sectionId',
    'sectionPoint',
    'documents',
    'confirmed',
    'acknowledgedWarnings',
    'answerSources',
    'answerProposals',
    'sealedRows',
    'fragments',
    'result',
    'stopReasons',
  ];
  for (const key of live) {
    if (!Object.is(current[key], started[key])) {
      Object.assign(merged, { [key]: current[key] });
    }
  }
  return publish(withStorage(merged));
}

/** Persistence writes are serialised so the disk order matches the order of the patches. */
let writes: Promise<void> = Promise.resolve();
/** Only the newest save may clear the save signal; an older completion must not hide a newer one. */
let saveSequence = 0;

export async function saveSession(patch: Partial<SessionState>): Promise<SessionState> {
  // Publish before awaiting the write: the store is the live truth, and a second edit arriving
  // while the first is still being persisted must merge against it, not against a stale copy.
  const sequence = ++saveSequence;
  const next = publish(withStorage({ ...current, ...patch, saving: true }));
  const persisted = { ...next, saving: false, savedAt: null };
  writes = writes.then(() => db.write(persisted));
  await writes;
  if (sequence === saveSequence) {
    publish(withStorage({ ...current, saving: false, savedAt: Date.now() }));
  }
  return next;
}

export async function clearSession(): Promise<void> {
  saveSequence += 1;
  publish(withStorage(emptySession()));
  writes = writes.then(() => db.clear());
  await writes;
}

export function exportSession(): string {
  // The diagnostic export is what the person can read; the live save signal is this tab's business.
  const { saving: _saving, savedAt: _savedAt, ...rest } = current;
  return JSON.stringify(rest, null, 2);
}

export async function deleteAllMyData(): Promise<void> {
  saveSequence += 1;
  publish(withStorage(emptySession()));
  writes = writes.then(() => db.clear());
  await writes;
  try {
    globalThis.localStorage?.removeItem(THEME_KEY);
  } catch (error) {
    console.warn('could not clear the stored theme', error);
  }
}
