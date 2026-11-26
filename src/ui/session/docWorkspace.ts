import { DOCUMENTS } from './record';
import type {
  AisSlot,
  BankInterestSlot,
  BrokerSlot,
  DeductionsSlot,
  DocumentKind,
  DocumentSlots,
  Form12bbSlot,
  Form16Slot,
  PrefillSlot,
  Statement26asSlot,
} from './record';
import type { ManualAnswers } from './answers';
import {
  seedFrom26as,
  seedFromAis,
  seedFromBankInterest,
  seedFromBroker,
  seedFromDeductions,
  seedFromForm12bb,
  seedFromForm16,
  seedFromPrefill,
} from './seed';
import type { SeedResult } from './seed';
import type { AnswerProposal, AnswerSource, SessionState } from './store';

/**
 * The document workspace's write side.
 *
 * Reading a paper used to save its figures straight away while the paper itself waited for Continue.
 * Backing out there left answers whose source said "from Form 16" with no Form 16 stored, and
 * removing a paper later left its figures behind. Everything here exists so a paper and the figures
 * it seeded land in one write, or not at all.
 */

/** The file filters a kind accepts. Read from the one data file, never restated by hand. */
export function restrictByKind(kind: DocumentKind): string[] {
  return DOCUMENTS.find((spec) => spec.id === kind)?.accept ?? [];
}

/**
 * Put a read document into the slot its kind owns.
 *
 * The kinds that can arrive more than once accumulate: several employers, several brokers, several
 * banks, several insurers. The kinds that cannot replace, because a second AIS or prefill would count
 * the same income twice.
 */
export function storeSlot(documents: DocumentSlots, kind: DocumentKind, slot: unknown): DocumentSlots {
  switch (kind) {
    case 'prefill':
      return { ...documents, prefill: slot as PrefillSlot };
    case 'form16':
      return { ...documents, form16: [...(documents.form16 ?? []), slot as Form16Slot] };
    case 'broker':
      return { ...documents, broker: [...(documents.broker ?? []), slot as BrokerSlot] };
    case 'ais':
      return { ...documents, ais: slot as AisSlot };
    case '26as':
      return { ...documents, '26as': slot as Statement26asSlot };
    case 'deductions':
      return { ...documents, deductions: [...(documents.deductions ?? []), slot as DeductionsSlot] };
    case 'bankInterest':
      return {
        ...documents,
        bankInterest: [...(documents.bankInterest ?? []), slot as BankInterestSlot],
      };
    case 'form12bb':
      return { ...documents, form12bb: [...(documents.form12bb ?? []), slot as Form12bbSlot] };
    default: {
      const unreachable: never = kind;
      throw new Error(`unknown document kind ${String(unreachable)}`);
    }
  }
}

/**
 * Run the seeder for the papers now held. Each seeder reads the whole slot set, so the call order
 * matters only where two papers touch the same answer; the reconciliation in seed.ts is what keeps
 * two disagreeing papers visible rather than averaged.
 */
function seedAll(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const order = [
    seedFromForm16,
    seedFromPrefill,
    seedFromBroker,
    seedFromAis,
    seedFrom26as,
    seedFromDeductions,
    seedFromBankInterest,
    seedFromForm12bb,
  ];

  let merged: SeedResult = { answers: { ...answers }, sources: {}, proposals: [], warnings: [] };
  for (const seed of order) {
    const result = seed(documents, merged.answers);
    merged = {
      answers: result.answers,
      sources: { ...merged.sources, ...result.sources },
      proposals: [...merged.proposals, ...result.proposals],
      warnings: [...merged.warnings, ...result.warnings],
    };
  }
  return merged;
}

/** What one document change writes. Everything the change touches, so it cannot be applied in parts. */
export interface DocumentCommit {
  documents: DocumentSlots;
  answers: Record<string, unknown>;
  answerSources: Record<string, AnswerSource>;
  answerProposals: AnswerProposal[];
  warnings: string[];
  /** How many answers this paper filled, so the screen can say so. */
  seeded: number;
  result: null;
  confirmed: SessionState['confirmed'];
}

/**
 * Commit a document change and the answers it produces in one patch.
 *
 * The whole point is that this either returns the complete change or throws. A caller that saves the
 * returned patch cannot store a paper without its figures, or figures without their paper. It also
 * clears the stale result: a file that was already downloaded was built from papers that no longer
 * match, so it must not be offered again until the return is rebuilt.
 */
export function commitDocumentsAndReseed(
  session: SessionState,
  documents: DocumentSlots,
  answers: ManualAnswers,
): DocumentCommit {
  // Throws when a paper cannot be seeded, and the caller then writes nothing at all.
  const seeded = seedAll(documents, answers);

  const proposals = [
    ...session.answerProposals.filter(
      (entry) => !seeded.proposals.some((next) => next.path === entry.path),
    ),
    ...seeded.proposals,
  ];

  return {
    documents,
    answers: seeded.answers as Record<string, unknown>,
    answerSources: { ...session.answerSources, ...seeded.sources },
    answerProposals: proposals,
    warnings: seeded.warnings,
    seeded: Object.keys(seeded.sources).length,
    result: null,
    confirmed: {
      ...session.confirmed,
      reviewed: false,
      downloaded: false,
    },
  };
}

/**
 * Store one read paper and the figures it seeded, in a single patch.
 *
 * This is the fix for the partial save: the screen used to save the figures on read and the paper on
 * Continue, so backing out left figures claiming a source that was never stored. Both now land
 * together or not at all.
 */
export function commitSlot(
  session: SessionState,
  kind: DocumentKind,
  slot: unknown,
): DocumentCommit {
  return commitDocumentsAndReseed(
    session,
    storeSlot(session.documents, kind, slot),
    session.answers as ManualAnswers,
  );
}
