import { guideFor, type GuideId } from '../docGuides/contract';
import type { CopyKey } from '../../session/copy.types';

/**
 * The papers named under "What you need". `mode` is honest: `upload` files can be read by the drop
 * box; `typed` papers have no reader yet and are entered by hand; `unsupported` papers belong to a
 * schedule this version does not build. Every paper shares a guide file with the landing page, so
 * the two screens cannot show different steps.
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
    | 'homeLoan'
    | 'rentReceipts'
    | 'form16a'
    | 'donation80g'
    | 'foreignAsset'
    | 'educationLoan'
    | 'capitalGainsFund'
    | 'cryptoVda';
  name: CopyKey;
  mode: 'upload' | 'typed' | 'unsupported';
  /** The extensions the drop box accepts for this paper; absent when it cannot be uploaded. */
  files?: readonly string[];
  guide: GuideId;
}

export const NEEDS: readonly Need[] = [
  { id: 'form16', name: 'source.form16', mode: 'upload', files: ['.pdf'], guide: 'form16' },
  { id: 'prefill', name: 'source.prefill', mode: 'upload', files: ['.json'], guide: 'prefill' },
  { id: 'broker', name: 'source.broker', mode: 'upload', files: ['.xls', '.xlsx'], guide: 'broker' },
  { id: '26as', name: 'source.26as', mode: 'typed', guide: '26as' },
  { id: 'ais', name: 'source.ais', mode: 'typed', guide: 'ais' },
  { id: 'deductions', name: 'source.deductions', mode: 'typed', guide: 'deductions' },
  { id: 'bankInterest', name: 'need.bankInterest', mode: 'typed', guide: 'bankInterest' },
  { id: 'homeLoan', name: 'need.homeLoan', mode: 'typed', guide: 'homeLoan' },
  { id: 'rentReceipts', name: 'need.rentReceipts', mode: 'typed', guide: 'rentReceipts' },
  { id: 'form16a', name: 'need.form16a', mode: 'typed', guide: 'form16a' },
  { id: 'donation80g', name: 'need.donation80g', mode: 'typed', guide: 'donation80g' },
  { id: 'foreignAsset', name: 'need.foreignAsset', mode: 'unsupported', guide: 'foreignAsset' },
  { id: 'educationLoan', name: 'need.educationLoan', mode: 'typed', guide: 'educationLoan' },
  { id: 'capitalGainsFund', name: 'need.capitalGainsFund', mode: 'typed', guide: 'capitalGainsFund' },
  { id: 'cryptoVda', name: 'need.cryptoVda', mode: 'unsupported', guide: 'cryptoVda' },
];

/** The steps for a need, read from the guide file it names. */
export function stepsFor(need: Need): readonly string[] {
  return guideFor(need.guide).steps;
}
