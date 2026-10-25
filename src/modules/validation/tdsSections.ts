// Form TDSSection enum for the non-salary TDS schedules (ITR-1/2/3/4 carry
// the same list). The data lives in data/tds-sections.json.
import sections from '../../../data/tds-sections.json';

export const TDS_SECTIONS: ReadonlySet<string> = new Set(sections);

export const isTdsSection = (value: string): boolean => TDS_SECTIONS.has(value);
