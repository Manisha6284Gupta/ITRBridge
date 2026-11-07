import naturesJson from '../../../data/ui/business-natures.en.json';
import type { SectionOption } from './sections';

/** The official nature-of-business list, generated from the AY 2026-27 schemas. */
export interface BusinessNature {
  code: string;
  description: string;
  ad: boolean;
  ada: boolean;
}

export const BUSINESS_NATURES = naturesJson as BusinessNature[];

export const BUSINESS_NATURE_OPTIONS: SectionOption[] = BUSINESS_NATURES.map((row) => ({
  value: row.code,
  label: row.description,
}));
