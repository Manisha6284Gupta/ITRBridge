import { useSyncExternalStore } from 'react';
import type { PipelineResult } from '../../core/orchestrator';
import type { Fragments } from '../../modules/types';
import type { SceneId } from '../scenes/_contract';
import { THEME_KEY } from '../theme/theme';
import { createSessionDb } from './db';
import type { ConfirmedState, DocumentSlots, FilingFacts } from './record';

export const STORAGE_WARNING = 'storage/idb-unavailable';

export interface SessionState {
  door: 'papers' | 'empty' | null;
  chosenRegime: 'old' | 'new' | null;
  /** The screen the person was on, so a reload returns there. Null means "never started". */
  screen: SceneId | null;
  /** The four facts no document contains, and the two that decide the form. */
  facts: FilingFacts | null;
  /** Which of the manual section screens is open. Lost on a reload without this. */
  sectionIndex: number;
  /** One slot per document kind; a slot holds parsed results, never bytes. */
  documents: DocumentSlots;
  /** What the person has told the app, including what they said is empty. */
  confirmed: ConfirmedState;
  sealedRows: string[];
  answers: Record<string, unknown>;
  fragments: Fragments | null;
  result: PipelineResult | null;
  idb: 'ok' | 'memory';
  warnings: string[];
}

export function emptySession(): SessionState {
  return {
    door: null,
    chosenRegime: null,
    screen: null,
    facts: null,
    sectionIndex: 0,
    documents: {},
    confirmed: { skipped: [], documentsSkipped: [], documentsDeferred: [] },
    sealedRows: [],
    answers: {},
    fragments: null,
    result: null,
    idb: 'ok',
    warnings: [],
  };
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
  // "Not now" is for this pass only. A deferral persisted from a previous visit is dropped here, so
  // a document the person put off is offered again next time — that is the whole difference between
  // it and "I do not have this".
  merged.confirmed = { ...merged.confirmed, documentsDeferred: [] };
  // Only the fields a person can change while a read is in flight; `idb` and `warnings` belong to
  // the store itself, and the rest are written alongside the screen rather than by hand.
  const live: Array<keyof SessionState> = [
    'door',
    'chosenRegime',
    'screen',
    'answers',
    'facts',
    'sectionIndex',
    'documents',
    'confirmed',
    'sealedRows',
    'fragments',
    'result',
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

export async function saveSession(patch: Partial<SessionState>): Promise<SessionState> {
  // Publish before awaiting the write: the store is the live truth, and a second edit arriving
  // while the first is still being persisted must merge against it, not against a stale copy.
  const next = publish(withStorage({ ...current, ...patch }));
  writes = writes.then(() => db.write(next));
  await writes;
  return next;
}

export async function clearSession(): Promise<void> {
  publish(withStorage(emptySession()));
  writes = writes.then(() => db.clear());
  await writes;
}

export function exportSession(): string {
  return JSON.stringify(current, null, 2);
}

export async function deleteAllMyData(): Promise<void> {
  publish(withStorage(emptySession()));
  writes = writes.then(() => db.clear());
  await writes;
  try {
    globalThis.localStorage?.removeItem(THEME_KEY);
  } catch (error) {
    console.warn('could not clear the stored theme', error);
  }
}
