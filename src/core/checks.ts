// What the engine can honestly tell the file screen: which checks ran, and which schedules were
// written and then removed. §6.5 allows the screen to say what was checked only if the return
// carries this. A schedule that was never composed is absent by design, not left out — naming it
// would make every return look incomplete.

export interface CheckReport {
  /** The checks that produced a result for every compiled side. */
  ran: string[];
  /** Top-level schedules that had content before pruning and are absent from the written file. */
  leftOut: string[];
}

/**
 * Compares the composed form with the pruned one. A key counts only when it differs from the
 * pristine skeleton and is gone afterwards: `pruneUnused` deletes keys still equal to the skeleton,
 * and the skeleton pre-fills every optional schedule, so "has keys" is not "was written".
 *
 * Empty today, because prune only removes what equals the skeleton; it exists so a future writer
 * that loses content is named instead of being counted as "nothing was left out".
 */
export function leftOutSchedules(composed: object, pruned: object, pristine: object): string[] {
  const before = composed as Record<string, unknown>;
  const after = pruned as Record<string, unknown>;
  const empty = pristine as Record<string, unknown>;
  return Object.keys(before).filter(
    (key) =>
      !(key in after) && JSON.stringify(before[key]) !== JSON.stringify(empty[key]),
  );
}
