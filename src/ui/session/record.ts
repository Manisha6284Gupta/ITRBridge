import documentsJson from '../../../data/ui/documents.en.json';
import { copy } from './copy';
import type { CopyKey } from './copy.types';
import { guideFor } from '../scenes/docGuides/contract';
import type { GuideId } from '../scenes/docGuides/contract';
import type { SessionState } from './store';

/** Every kind that has a reader. Three were the first batch; the rest followed its shape. */
export type DocumentKind =
  | 'form16'
  | 'prefill'
  | 'broker'
  | 'ais'
  | '26as'
  | 'deductions'
  | 'bankInterest'
  | 'form12bb';

/**
 * Exhaustive on purpose: adding a kind to the union fails the compile until it is named here, so the
 * data file cannot name a kind the app cannot read. `READERS` is keyed the same way.
 */
const KINDS: Record<DocumentKind, true> = {
  form16: true,
  prefill: true,
  broker: true,
  ais: true,
  '26as': true,
  deductions: true,
  bankInterest: true,
  form12bb: true,
};

export interface DocumentSpec {
  id: DocumentKind;
  /** The paper's short name. Reuses the `source.*` keys the receipt already shows. */
  titleKey: CopyKey;
  /** How to get one: `data/ui/guides/`, which owns the title, the intro and the steps. */
  guide: GuideId;
  /** The file filters the picker offers. */
  accept: string[];
}

/** A parsed Form 16, kept as the reader returned it, minus the PDF. */
export interface Form16Slot {
  name: string;
  figures: number;
  summary: unknown;
}

export interface PrefillSlot {
  name: string;
  /** Raw JSON: the engine maps it itself, so the mapped copy is for display only. */
  raw: unknown;
  mapped: unknown;
  fragments: unknown;
  warnings: string[];
}

export interface BrokerSlot {
  name: string;
  rows: unknown[];
  /** The period charges the statement declared. Kept, never dropped. */
  charges: { kind: 'charge'; label: string; amount: string }[];
  warnings: string[];
}

/** An AIS is one file per year, but several rows arrive from it, so the slot is a single object. */
export interface AisSlot {
  name: string;
  rows: unknown[];
  warnings: string[];
}

/** A 26AS is also one file per year, and holds the tax already paid. */
export interface Statement26asSlot {
  name: string;
  result: unknown;
  warnings: string[];
}

/** One file may hold several receipts, so the proofs are a list. */
export interface DeductionsSlot {
  name: string;
  proofs: unknown[];
  warnings: string[];
}

/** A bank or deposit interest certificate. Several banks mean several files. */
export interface BankInterestSlot {
  name: string;
  rows: unknown[];
  warnings: string[];
}

/** The employer declaration: rent paid and home-loan interest. One per employer, so a list. */
export interface Form12bbSlot {
  name: string;
  summary: unknown;
  warnings: string[];
}

export interface FilingFacts {
  business: boolean | 'unsure';
  professional: boolean | 'unsure';
  /** The salary choice. Only the facts display and the Salary lock read it. */
  salary: boolean;
  /** How many homes. A count, not a yes: the form rule reads more than two. */
  house: number;
  shares: boolean | 'unsure';
  carriedLoss: boolean | 'unsure';
  /**
   * The refusal boxes that were ticked: `residence`, `crypto`, `lottery`, `farm`, `huf`, `foreign`,
   * `debtFund`. A list because each one is an independent fact.
   */
  stops: string[];
}

/**
 * One slot per document kind; a slot holds parsed results, never bytes. A document that can arrive
 * more than once is an array; `prefill` is the one exception, because a person has one portal export
 * per year and a second file replaces the first.
 */
export interface DocumentSlots {
  form16?: Form16Slot[];
  prefill?: PrefillSlot;
  broker?: BrokerSlot[];
  /** One AIS per year. A second file replaces the first, or the same income is counted twice. */
  ais?: AisSlot;
  /** One 26AS per year, for the same reason. */
  '26as'?: Statement26asSlot;
  /** Receipts accumulate: several insurers, several policies. */
  deductions?: DeductionsSlot[];
  /** Several banks, so several certificates. */
  bankInterest?: BankInterestSlot[];
  /** One declaration per employer. */
  form12bb?: Form12bbSlot[];
}

export interface ConfirmedState {
  /** Section keys the person said are empty (§5.2). Batch 3 fills this. */
  skipped: string[];
  /** Document kinds the person said they do not have. */
  documentsSkipped: DocumentKind[];
  /** Document kinds the person said "not now" to, for this pass only. */
  documentsDeferred: DocumentKind[];
  /** True once the facts page Continue has been pressed. */
  factsAnswered: boolean;
  /** The sections the person has completed. */
  savedSections: string[];
  /** True once the ledger has been reviewed. */
  reviewed: boolean;
  /** True once a file has been downloaded. */
  downloaded: boolean;
  /** True once prefill income has been shown back and agreed to. */
  prefillIncome?: boolean;
}

/**
 * The order and the words live in `data/ui/documents.en.json`; this only reads them and checks them.
 * A document appears when the data names it **and** a kind exists for it — §2.3's rule, enforced in
 * one place rather than remembered in a screen.
 */
export function parseDocuments(input: unknown): DocumentSpec[] {
  if (!Array.isArray(input)) throw new Error('documents.en.json must be a list.');
  return input.map((raw, index) => {
    const entry = raw as Partial<DocumentSpec>;
    if (typeof entry.id !== 'string' || !Object.hasOwn(KINDS, entry.id)) {
      throw new Error(
        'documents.en.json entry ' + index + ': ' + String(entry.id) + ' is not a document kind',
      );
    }
    if (typeof entry.titleKey !== 'string' || typeof entry.guide !== 'string') {
      throw new Error('documents.en.json entry ' + index + ': titleKey and guide are required');
    }
    if (!Array.isArray(entry.accept) || entry.accept.length === 0) {
      throw new Error('documents.en.json entry ' + index + ': accept is required');
    }
    // Both are resolved once at load, so a typo is a build error rather than a blank heading or a
    // missing guide at the moment a person asks for help.
    copy(entry.titleKey as CopyKey);
    guideFor(entry.guide as GuideId);
    return entry as DocumentSpec;
  });
}

export const DOCUMENTS: readonly DocumentSpec[] = parseDocuments(documentsJson);

export function isSkipped(state: SessionState, kind: DocumentKind): boolean {
  return state.confirmed.documentsSkipped.includes(kind);
}

export function markSkipped(state: SessionState, kind: DocumentKind): SessionState {
  if (isSkipped(state, kind)) return state;
  return {
    ...state,
    confirmed: {
      ...state.confirmed,
      documentsSkipped: [...state.confirmed.documentsSkipped, kind],
    },
  };
}

/**
 * A document the person put off until later. Kept apart from a skip so the two are still
 * distinguishable on a return visit: "I do not have this" is an answer, "not now" is not.
 */
export function markDeferred(state: SessionState, kind: DocumentKind): SessionState {
  if (state.confirmed.documentsDeferred.includes(kind)) return state;
  return {
    ...state,
    confirmed: {
      ...state.confirmed,
      documentsDeferred: [...state.confirmed.documentsDeferred, kind],
    },
  };
}
