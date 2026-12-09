// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearSession,
  emptySession,
  exportSession,
  getSession,
  loadSession,
  saveSession,
  saveStatus,
} from '../../../src/ui/session/store';
import { sectionStates } from '../../../src/ui/session/journey';

afterEach(async () => {
  await clearSession();
});

describe('session flags', () => {
  it('starts with the new flags off and no save signal', () => {
    const state = emptySession();
    expect(state.confirmed).toMatchObject({
      factsAnswered: false,
      savedSections: [],
      reviewed: false,
      downloaded: false,
    });
    expect(state.acknowledgedWarnings).toEqual([]);
    expect(state.saving).toBe(false);
    expect(state.savedAt).toBeNull();
    expect(state.sectionId).toBeNull();
    expect(state.sectionPoint).toBeNull();
    expect(state.factAnswers).toEqual([]);
    expect(state.reaskIncome).toBe(false);
  });

  it('records a completed save without persisting the live signal', async () => {
    await saveSession({ door: 'empty', acknowledgedWarnings: ['a'] });
    const state = getSession();
    expect(state.door).toBe('empty');
    expect(state.acknowledgedWarnings).toEqual(['a']);
    expect(state.saving).toBe(false);
    expect(typeof state.savedAt).toBe('number');

    const reloaded = await loadSession();
    expect(reloaded.saving).toBe(false);
    expect(reloaded.savedAt).toBeNull();
    expect(reloaded.acknowledgedWarnings).toEqual(['a']);
  });

  it('normalises an old record before the journey map reads it', async () => {
    // A record written before this change has only the three old confirmed fields.
    await saveSession({
      door: 'empty',
      confirmed: { skipped: [], documentsSkipped: [], documentsDeferred: [] } as never,
    });
    const reloaded = await loadSession();
    expect(reloaded.confirmed.factsAnswered).toBe(false);
    expect(reloaded.confirmed.savedSections).toEqual([]);
    expect(reloaded.confirmed.reviewed).toBe(false);
    expect(reloaded.confirmed.downloaded).toBe(false);
    expect(reloaded.confirmed.documentsSkipped).toEqual([]);
    expect(reloaded.acknowledgedWarnings).toEqual([]);
    expect(reloaded.sectionId).toBeNull();
    expect(reloaded.sectionPoint).toBeNull();
  });

  it('loads an old record with no stop reasons as an empty list', async () => {
    // A record written before the refusal reasons were kept has no such field.
    await saveSession({ door: 'empty', stopReasons: undefined as never });
    const reloaded = await loadSession();
    expect(reloaded.stopReasons).toEqual([]);
  });

  it('re-asks the split income questions when an old combined fact is loaded', async () => {
    await saveSession({
      facts: { business: false, house: 0, shares: false, carriedLoss: false, stops: [] } as never,
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
    });

    const reloaded = await loadSession();
    expect(reloaded.facts).toMatchObject({ business: 'unsure', professional: 'unsure' });
    expect(reloaded.confirmed.factsAnswered).toBe(false);
    expect(reloaded.reaskIncome).toBe(true);
    expect(reloaded.factAnswers).toEqual(['house', 'shares', 'carriedLoss']);
  });

  it('loads an old record without salary with Salary locked', async () => {
    await saveSession({
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] } as never,
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
    });

    const reloaded = await loadSession();
    expect(reloaded.facts?.salary).toBe(false);
    const states = sectionStates(reloaded);
    expect(states.find((section) => section.id === 'salary')?.state).toBe('locked');
    expect(states.find((section) => section.id === 'business')?.state).toBe('locked');
  });

  it('persists exactly which fact cards were answered', async () => {
    await saveSession({
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      factAnswers: ['business'],
    });

    const reloaded = await loadSession();
    expect(reloaded.factAnswers).toEqual(['business']);
  });

  it('persists the salary follow-up answer for a business record (UI-18)', async () => {
    await saveSession({
      facts: { business: true, professional: false, salary: true, house: 0, shares: false, carriedLoss: false, stops: [] },
      factAnswers: ['business', 'professional', 'salary', 'house'],
    });

    const reloaded = await loadSession();
    expect(reloaded.factAnswers).toEqual(['business', 'professional', 'salary', 'house']);
    expect(reloaded.facts).toMatchObject({ business: true, salary: true });
  });

  it('does not invent a salary follow-up for an older business record (UI-18)', async () => {
    // A record saved before the follow-up existed: its answers survive, and the
    // follow-up stays unanswered so the income question reopens instead of
    // silently treating salary as decided.
    await saveSession({
      facts: { business: true, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      factAnswers: ['business', 'professional', 'house', 'shares', 'carriedLoss'],
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
    });

    const reloaded = await loadSession();
    expect(reloaded.factAnswers).toEqual(['business', 'professional', 'house', 'shares', 'carriedLoss']);
    expect(reloaded.facts).toMatchObject({ business: true, salary: false });
  });

  it('does not infer the salary follow-up when an old record has no factAnswers list (UI-18)', async () => {
    await saveSession({
      facts: { business: true, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      factAnswers: [],
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
    });

    const reloaded = await loadSession();
    expect(reloaded.factAnswers).not.toContain('salary');
    expect(reloaded.factAnswers).toEqual(['business', 'professional', 'house', 'shares', 'carriedLoss']);
  });

  it('persists the section and menu point, not an index', async () => {
    await saveSession({ sectionId: 'salary', sectionPoint: 'income' });
    const reloaded = await loadSession();
    expect(reloaded.sectionId).toBe('salary');
    expect(reloaded.sectionPoint).toBe('income');
  });

  it('reports the save status from the live fields and the storage mode', () => {
    expect(saveStatus(emptySession())).toBe('stored');
    expect(saveStatus({ ...emptySession(), saving: true })).toBe('saving');
    expect(saveStatus({ ...emptySession(), idb: 'memory' })).toBe('memory');
    expect(saveStatus({ ...emptySession(), savedAt: 1 })).toBe('saved');
  });

  it('keeps the live signal out of the diagnostic export', async () => {
    await saveSession({ door: 'empty' });
    const exported = JSON.parse(exportSession()) as Record<string, unknown>;
    expect(exported).not.toHaveProperty('saving');
    expect(exported).not.toHaveProperty('savedAt');
  });
});
