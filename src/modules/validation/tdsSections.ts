// Form TDSSection enum for the non-salary TDS schedules (ITR-1/2/3/4 carry
// the same list). The data lives in data/tds-sections.json.
import sections from '../../../data/tds-sections.json';

export const TDS_SECTIONS: Record<'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4', ReadonlySet<string>> = {
  'ITR-1': new Set(sections['ITR-1']),
  'ITR-2': new Set(sections['ITR-2']),
  'ITR-3': new Set(sections['ITR-3']),
  'ITR-4': new Set(sections['ITR-4']),
};

export const isTdsSection = (form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4', value: string): boolean =>
  TDS_SECTIONS[form].has(value);
