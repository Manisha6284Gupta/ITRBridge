import brokerJson from '../../../../data/ui/guides/broker.en.json';
import form16Json from '../../../../data/ui/guides/form16.en.json';
import prefillJson from '../../../../data/ui/guides/prefill.en.json';
import utilityJson from '../../../../data/ui/guides/utility-import.en.json';

export type GuideId = 'prefill' | 'form16' | 'broker' | 'utility';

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
};

export function guideFor(id: GuideId): Guide {
  return GUIDES[id];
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
