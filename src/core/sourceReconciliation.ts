// Task 24: cross-source reconciliation (D12). Every field supplied by more than
// one source is compared exactly; a mismatch is a visible alert, never a block.
// Resolution is per leaf with manual > certificate > department statement >
// supporting paper, so a partial manual entry never erases an uncontested
// form-16 key. The onus for the figures stays with the user; the tool never
// files and never signs.

/**
 * Every paper that can state a figure. This list is the whole vocabulary of the engine, so a paper
 * that is not named here cannot be compared at all — an earlier version folded the AIS, 26AS, bank
 * certificate, 80C/80D proofs and Form 12BB into `prefill`, which made an AIS disagreeing with the
 * portal file compare as prefill-against-prefill and vanish. Being absent from this union is silent
 * loss, so adding a reader means adding its name here.
 */
export type SourceName =
  | 'prefill'
  | 'form16'
  | 'broker'
  | 'manual'
  | 'ais'
  | '26as'
  | 'deductions'
  | 'bankInterest'
  | 'form12bb';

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

/**
 * Who wins when two papers state the same figure. Higher wins.
 *
 * The order is by authority, not by arrival: a person's own edit beats everything, the certificate
 * of record beats every other paper, and the portal draft loses to all of them. The papers between
 * are ranked by how close each sits to the source of the money — the department's own statement
 * (26AS, then AIS) outweighs an employer's declaration (Form 12BB), which outweighs a receipt or a
 * bank certificate. Only the relative order matters; the gaps are not meaningful.
 */
const RANK: Record<SourceName, number> = {
  manual: 90,
  form16: 80,
  broker: 70,
  '26as': 60,
  ais: 50,
  form12bb: 40,
  bankInterest: 30,
  deductions: 20,
  prefill: 10,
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
