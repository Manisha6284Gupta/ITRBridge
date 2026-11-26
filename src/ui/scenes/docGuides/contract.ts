import aisJson from '../../../../data/ui/guides/ais.en.json';
import bankInterestJson from '../../../../data/ui/guides/bank-interest.en.json';
import brokerJson from '../../../../data/ui/guides/broker.en.json';
import capitalGainsFundJson from '../../../../data/ui/guides/capital-gains-fund.en.json';
import cryptoVdaJson from '../../../../data/ui/guides/crypto-vda.en.json';
import deductionsJson from '../../../../data/ui/guides/deductions.en.json';
import donation80gJson from '../../../../data/ui/guides/donation-80g.en.json';
import educationLoanJson from '../../../../data/ui/guides/education-loan.en.json';
import foreignAssetJson from '../../../../data/ui/guides/foreign-asset.en.json';
import form12bbJson from '../../../../data/ui/guides/form12bb.en.json';
import form16Json from '../../../../data/ui/guides/form16.en.json';
import form16aJson from '../../../../data/ui/guides/form16a.en.json';
import homeLoanJson from '../../../../data/ui/guides/home-loan.en.json';
import otherJson from '../../../../data/ui/guides/other.en.json';
import prefillJson from '../../../../data/ui/guides/prefill.en.json';
import rentReceiptsJson from '../../../../data/ui/guides/rent-receipts.en.json';
import statementJson from '../../../../data/ui/guides/26as.en.json';
import utilityJson from '../../../../data/ui/guides/utility-import.en.json';

export type GuideId =
  | 'prefill'
  | 'form16'
  | 'broker'
  | 'utility'
  | 'ais'
  | '26as'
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
  | 'cryptoVda'
  | 'other';

export interface Guide {
  id: GuideId;
  title: string;
  intro: string;
  steps: string[];
}

export class GuideError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuideError';
  }
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new GuideError(`guide ${path} must be a non-empty string.`);
  }
  return value;
}

/** A guide that does not match the shape is a build error, never a blank screen. */
export function parseGuide(input: unknown, expectedId: GuideId): Guide {
  if (input === null || typeof input !== 'object') {
    throw new GuideError(`guide ${expectedId} is not an object.`);
  }
  const raw = input as Record<string, unknown>;
  if (raw.id !== expectedId) {
    throw new GuideError(`guide file says id ${String(raw.id)} but was loaded as ${expectedId}.`);
  }
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    throw new GuideError(`guide ${expectedId} needs a non-empty steps array.`);
  }
  return {
    id: expectedId,
    title: text(raw.title, `${expectedId}.title`),
    intro: text(raw.intro, `${expectedId}.intro`),
    steps: raw.steps.map((step, index) => text(step, `${expectedId}.steps[${index}]`)),
  };
}

const GUIDES: Record<GuideId, Guide> = {
  prefill: parseGuide(prefillJson, 'prefill'),
  form16: parseGuide(form16Json, 'form16'),
  broker: parseGuide(brokerJson, 'broker'),
  utility: parseGuide(utilityJson, 'utility'),
  ais: parseGuide(aisJson, 'ais'),
  '26as': parseGuide(statementJson, '26as'),
  deductions: parseGuide(deductionsJson, 'deductions'),
  bankInterest: parseGuide(bankInterestJson, 'bankInterest'),
  form12bb: parseGuide(form12bbJson, 'form12bb'),
  homeLoan: parseGuide(homeLoanJson, 'homeLoan'),
  rentReceipts: parseGuide(rentReceiptsJson, 'rentReceipts'),
  form16a: parseGuide(form16aJson, 'form16a'),
  donation80g: parseGuide(donation80gJson, 'donation80g'),
  foreignAsset: parseGuide(foreignAssetJson, 'foreignAsset'),
  educationLoan: parseGuide(educationLoanJson, 'educationLoan'),
  capitalGainsFund: parseGuide(capitalGainsFundJson, 'capitalGainsFund'),
  cryptoVda: parseGuide(cryptoVdaJson, 'cryptoVda'),
  other: parseGuide(otherJson, 'other'),
};

export function guideFor(id: GuideId): Guide {
  const guide = GUIDES[id];
  if (guide === undefined) throw new GuideError(`guide ${String(id)} does not exist.`);
  return guide;
}

/** The three documents the dropzone accepts; the utility guide is not one of them. */
export function listGuides(): Guide[] {
  return [GUIDES.prefill, GUIDES.form16, GUIDES.broker];
}

export interface DocGuidesProps {
  guide: GuideId;
  /** The runner maps this to the dropHero scene. */
  onBack: () => void;
}
