import { guideFor, type GuideId } from '../docGuides/contract';
import type { CopyKey } from '../../session/copy.types';
import type { DocumentKind } from '../../session/record';

/**
 * The papers named under "What you need". A need with a `reader` can be given to the app now; a
 * plain need has no reader yet and is typed by hand; a `refused` need belongs to a schedule this
 * version does not build. Every need shares a guide file with the landing page, so the two screens
 * cannot show different steps.
 */
export interface Need {
  id:
    | 'form16'
    | 'prefill'
    | 'broker'
    | '26as'
    | 'ais'
    | 'deductions'
    | 'bankInterest'
    | 'form12bb'
    | 'homeLoan'
    | 'rentReceipts'
    | 'form16a'
    | 'donation80g'
    | 'foreignAsset'
    | 'educationLoan'
    | 'capitalGainsFund'
    | 'other';
  name: CopyKey;
  /** The document kind the app can read; the chip offers a real file picker only when set. */
  reader?: DocumentKind;
  /** The schedule this version refuses to file. */
  refused?: true;
  guide: GuideId;
}

export const NEEDS: readonly Need[] = [
  { id: 'form16', name: 'source.form16', reader: 'form16', guide: 'form16' },
  { id: 'prefill', name: 'source.prefill', reader: 'prefill', guide: 'prefill' },
  { id: 'broker', name: 'source.broker', reader: 'broker', guide: 'broker' },
  { id: '26as', name: 'source.26as', reader: '26as', guide: '26as' },
  { id: 'ais', name: 'source.ais', reader: 'ais', guide: 'ais' },
  { id: 'deductions', name: 'source.deductions', reader: 'deductions', guide: 'deductions' },
  // This paper has a reader at documents.ts:341. It used to name none, so the screen offered it as a
  // typing job and said "no reader for this paper" — the red-line case: a paper that can be read is
  // never a typing job.
  { id: 'bankInterest', name: 'need.bankInterest', reader: 'bankInterest', guide: 'bankInterest' },
  { id: 'form12bb', name: 'source.form12bb', reader: 'form12bb', guide: 'form12bb' },
  { id: 'homeLoan', name: 'need.homeLoan', guide: 'homeLoan' },
  { id: 'rentReceipts', name: 'need.rentReceipts', guide: 'rentReceipts' },
  { id: 'form16a', name: 'need.form16a', guide: 'form16a' },
  { id: 'donation80g', name: 'need.donation80g', guide: 'donation80g' },
  { id: 'foreignAsset', name: 'need.foreignAsset', refused: true, guide: 'foreignAsset' },
  { id: 'educationLoan', name: 'need.educationLoan', guide: 'educationLoan' },
  { id: 'capitalGainsFund', name: 'need.capitalGainsFund', guide: 'capitalGainsFund' },
  { id: 'other', name: 'need.other', guide: 'other' },
];

/** The steps for a need, read from the guide file it names. */
export function stepsFor(need: Need): readonly string[] {
  return guideFor(need.guide).steps;
}
