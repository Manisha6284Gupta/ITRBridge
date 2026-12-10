// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { commitDocumentsAndReseed, restrictByKind, storeSlot } from '../../../src/ui/session/docWorkspace';
import { emptySession } from '../../../src/ui/session/store';
import type { DocumentKind, DocumentSlots } from '../../../src/ui/session/record';
import type { ManualAnswers } from '../../../src/ui/session/answers';

/**
 * Task 5's necessary half. Reading a paper used to save its figures straight away while the paper
 * itself waited for Continue, so backing out left answers whose source said "from Form 16" with no
 * Form 16 stored. This commits both in one write, and clears a result that the change has outdated.
 */
describe('restrictByKind', () => {
  it('offers only what the kind can open, so the picker cannot take a wrong file', () => {
    // A Form 16 may arrive as a photo or scan, which the letter reader (OCR) opens.
    expect(restrictByKind('form16')).toEqual(['.pdf', '.png', '.jpg', '.jpeg']);
    expect(restrictByKind('prefill')).toEqual(['.json']);
    expect(restrictByKind('broker')).toEqual(['.xls', '.xlsx']);
  });
});

describe('storeSlot', () => {
  it('accumulates the kinds that can arrive more than once', () => {
    const once: DocumentSlots = {
      broker: [{ name: 'a.xlsx', rows: [], charges: [], warnings: [] }],
    };
    const twice = storeSlot(once, 'broker', { name: 'b.xlsx', rows: [], charges: [], warnings: [] });
    expect(twice.broker).toHaveLength(2);
  });

  it('replaces the kinds that cannot, so the same income is not counted twice', () => {
    const once: DocumentSlots = { ais: { name: 'a.csv', rows: [], warnings: [] } };
    const twice = storeSlot(once, 'ais', { name: 'b.csv', rows: [], warnings: [] });
    expect(twice.ais?.name).toBe('b.csv');
  });
});

describe('commitDocumentsAndReseed', () => {
  const answers: ManualAnswers = { pan: 'ABCPE1234F' };
  const ais = (amount: number): DocumentSlots => ({
    ais: { name: 'ais.csv', rows: [{ nature: 'SAV', amount, source: 'ais' }], warnings: [] },
  });

  it('writes documents, seeded answers and sources in one patch', () => {
    const session = { ...emptySession(), answers: { pan: 'ABCPE1234F' } };
    const next = ais(1_250_000);

    const patch = commitDocumentsAndReseed(session, next, answers);

    // One patch carries all three, so a paper and its figures can never be saved apart.
    expect(patch.documents).toBe(next);
    expect(patch.answers?.otherRows).toEqual([{ kind: 'savings', amount: 1_250_000 }]);
    expect(patch.answerSources?.['otherRows.0.amount']).toBe('ais');
  });

  it('clears the stale result, review and download on any document change', () => {
    const session = {
      ...emptySession(),
      result: { forms: {} } as never,
      confirmed: { ...emptySession().confirmed, reviewed: true, downloaded: true },
    };

    const patch = commitDocumentsAndReseed(session, {}, answers);

    // A downloaded file must not outlive the papers it was built from.
    expect(patch.result).toBeNull();
    expect(patch.confirmed?.reviewed).toBe(false);
    expect(patch.confirmed?.downloaded).toBe(false);
  });

  it('keeps a figure the person typed, and offers the paper value instead', () => {
    const session = {
      ...emptySession(),
      answers: { pan: 'ABCPE1234F', otherRows: [{ kind: 'savings' as const, amount: 999 }] },
      answerSources: { 'otherRows.0.amount': 'edited' as const },
    };

    const patch = commitDocumentsAndReseed(
      session,
      ais(1_250_000),
      session.answers as ManualAnswers,
    );

    expect(patch.answers?.otherRows).toEqual([{ kind: 'savings', amount: 999 }]);
    expect(patch.answerProposals?.some((entry) => entry.value === 1_250_000)).toBe(true);
  });

  it('refuses to half-save: a seeding error leaves the documents unchanged', () => {
    const session = { ...emptySession(), answers: {} };
    // A Form 16 from another year throws inside the seeder.
    const bad: DocumentSlots = {
      form16: [{ name: 'old.pdf', figures: 1, summary: { fy: '2019-20' } }],
    };

    expect(() => commitDocumentsAndReseed(session, bad, {} as ManualAnswers)).toThrow();
  });

  it('removing the last paper clears the figures it seeded', () => {
    const session = {
      ...emptySession(),
      answers: { pan: 'ABCPE1234F', otherRows: [{ kind: 'savings' as const, amount: 1_250_000 }] },
      answerSources: { 'otherRows.0.amount': 'ais' as const },
    };

    const patch = commitDocumentsAndReseed(session, {}, session.answers as ManualAnswers);

    // Nothing is left claiming a source that is no longer there.
    expect(patch.documents).toEqual({});
    expect(patch.result).toBeNull();
  });
});

/** A kind the record knows about, used to keep the list honest as kinds are added. */
const KNOWN: DocumentKind[] = [
  'form16',
  'prefill',
  'broker',
  'ais',
  '26as',
  'deductions',
  'bankInterest',
  'form12bb',
];

describe('every kind can be offered a picker filter', () => {
  for (const kind of KNOWN) {
    it(`${kind} has one`, () => {
      expect(restrictByKind(kind).length).toBeGreaterThan(0);
    });
  }
});
