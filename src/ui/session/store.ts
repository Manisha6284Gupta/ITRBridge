import { useSyncExternalStore } from 'react';
import type { PipelineResult } from '../../core/orchestrator';
import type { Fragments } from '../../modules/types';
import { THEME_KEY } from '../theme/theme';
import { createSessionDb } from './db';

export const STORAGE_WARNING = 'storage/idb-unavailable';

export interface SessionState {
  door: 'papers' | 'empty' | null;
  chosenRegime: 'old' | 'new' | null;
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
  const stored = await db.read();
  return publish(withStorage(stored ? { ...current, ...stored } : current));
}

export async function saveSession(patch: Partial<SessionState>): Promise<SessionState> {
  const next = withStorage({ ...current, ...patch });
  await db.write(next);
  return publish(withStorage(next));
}

export async function clearSession(): Promise<void> {
  await db.clear();
  publish(withStorage(emptySession()));
}

export function exportSession(): string {
  return JSON.stringify(current, null, 2);
}

export async function deleteAllMyData(): Promise<void> {
  await db.clear();
  try {
    globalThis.localStorage?.removeItem(THEME_KEY);
  } catch (error) {
    console.warn('could not clear the stored theme', error);
  }
  publish(withStorage(emptySession()));
}
