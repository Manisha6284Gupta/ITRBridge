// Task 24: cross-source reconciliation (D12). Every field supplied by more than
// one source is compared exactly; a mismatch is a visible alert, never a block.
// Resolution is per leaf with manual > form16 > broker > prefill, so a partial
// manual entry never erases an uncontested form-16 key. The onus for the
// figures stays with the user; the tool never files and never signs.
export type SourceName = 'prefill' | 'form16' | 'broker' | 'manual';

export interface SourceValue {
  /** Dotted contract path, e.g. `salary` or `deductionsOld.80c`. */
  path: string;
  source: SourceName;
  value: string | number;
}

export interface SourceAlert {
  path: string;
  used: { source: SourceName; value: string | number };
  other: { source: SourceName; value: string | number };
}

export interface ReconcileResult {
  alerts: SourceAlert[];
  /** The resolved value for every path, in first-seen order. */
  use: Array<{ path: string; source: SourceName; value: string | number }>;
}

const RANK: Record<SourceName, number> = {
  manual: 4,
  form16: 3,
  broker: 2,
  prefill: 1,
};

const isScalar = (value: unknown): value is string | number =>
  typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));

export function reconcileSources(values: SourceValue[]): ReconcileResult {
  const order: string[] = [];
  const byPath = new Map<string, SourceValue[]>();
  for (const item of values) {
    if (typeof item?.path !== 'string' || item.path.trim() === '') {
      throw new Error('reconcileSources: every value needs a non-empty path.');
    }
    if (!(item.source in RANK)) {
      throw new Error(`reconcileSources: ${item.path} has an unknown source "${String(item.source)}".`);
    }
    if (!isScalar(item.value)) {
      throw new Error(`reconcileSources: ${item.path} must be a string or a finite number.`);
    }
    const list = byPath.get(item.path) ?? [];
    if (list.some((entry) => entry.source === item.source)) {
      throw new Error(`reconcileSources: duplicate ${item.source} value for ${item.path}.`);
    }
    if (list.length === 0) order.push(item.path);
    list.push(item);
    byPath.set(item.path, list);
  }

  const alerts: SourceAlert[] = [];
  const use: ReconcileResult['use'] = [];
  for (const path of order) {
    const ranked = [...(byPath.get(path) as SourceValue[])].sort((a, b) => RANK[b.source] - RANK[a.source]);
    const winner = ranked[0];
    use.push({ path, source: winner.source, value: winner.value });
    for (const other of ranked.slice(1)) {
      if (other.value === winner.value) continue;
      alerts.push({
        path,
        used: { source: winner.source, value: winner.value },
        other: { source: other.source, value: other.value },
      });
    }
  }
  return { alerts, use };
}
