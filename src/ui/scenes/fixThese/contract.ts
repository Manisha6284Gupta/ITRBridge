import { copy } from '../../session/copy';
import type { SectionId } from '../../session/sections';

export interface FixTarget {
  section: SectionId;
  field?: string;
}

/** The small, explicit map from a known validation message back to its input. */
export function fixTarget(item: string): FixTarget | null {
  if (item === copy('fix.refundBank')) return { section: 'details', field: 'bankRows' };
  const employer = item.match(/employers\[(\d+)\].*TDS/i);
  if (employer !== null) return { section: 'salary', field: `salaryRows.${employer[1]}.tds` };
  if (/place is required/i.test(item)) return { section: 'details', field: 'place' };
  if (/pan/i.test(item)) return { section: 'details', field: 'pan' };
  if (/mobile/i.test(item)) return { section: 'details', field: 'mobile' };
  if (/email/i.test(item)) return { section: 'details', field: 'email' };
  if (/address|pin code|state/i.test(item)) return { section: 'details', field: 'address' };
  if (/80c|80d|deduction/i.test(item)) return { section: 'savings' };
  if (/house|rent|municipal|home loan/i.test(item)) return { section: 'house' };
  if (/share|capital gain|broker/i.test(item)) return { section: 'shares' };
  if (/interest|dividend|other income/i.test(item)) return { section: 'other' };
  if (/44ad|44ada|business/i.test(item)) return { section: 'business' };
  if (/salary|employer|tds/i.test(item)) return { section: 'salary' };
  return null;
}

export interface FixTheseProps {
  /** L1/L2/L3 failures on the compiled result. Any item here blocks the file. */
  mustFix: string[];
  /** Pipeline warnings and source alerts. The person can acknowledge each one. */
  pleaseCheck: string[];
  /** The items already acknowledged. */
  acknowledged: string[];
  onAcknowledge: (item: string) => void;
  onNext: () => void;
  onBack: () => void;
  /** The bank Must fix offers a way straight to Your details. */
  onOpenDetails?: () => void;
  /** Open the owning section and focus the named field when one is known. */
  onFix?: (section: SectionId, field?: string) => void;
}
