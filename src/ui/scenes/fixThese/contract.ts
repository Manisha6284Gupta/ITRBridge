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
}
