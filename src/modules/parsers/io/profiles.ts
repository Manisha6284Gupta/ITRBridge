// Broker profile registry — carved from TallyBridge io/profiles.ts for the
// Option A copy. `data/profiles/*.yaml` is the single source; scripts/build-profiles.mjs
// compiles it to `profiles.gen.json` so tests and the browser read one committed
// artifact without a YAML parser. Code executes rules; the profiles decide every
// header alias, column meaning and segment. Vouchers (TallyBridge accounting)
// are dropped: ITRBridge books no ledgers.
import profilesJson from '../../../../data/profiles/profiles.gen.json';

export type ProfileShape = 'broker' | 'broker_statement';

export interface HeaderMatch {
  /** Every group must be satisfied; one column per group, any alias counts. */
  required: string[][];
  /** Filename hints (lowercase substrings); only a tie-break, never a pick. */
  filename?: string[];
}

/** Maps a source column's value onto a category (segment). */
export interface ValueMap {
  column: string;
  map: Record<string, string>;
  default?: string;
}

/**
 * One block of a broker statement: a trade table, a charges list or a summary.
 * Code matches and executes; the profile decides everything.
 */
export interface StatementBlock {
  kind: 'trades' | 'charges' | 'summary' | 'skip';
  /** Sheet name aliases; omitted for "any sheet". */
  sheet?: string[];
  /** Header groups that identify this block's table. */
  match?: { required: string[][] };
  /** The columns this block reads, as header -> field. */
  columns?: Record<string, string>;
  /** The segment this block's trades belong to. */
  segment?: string;
  /** For a skip block: what the sheet carries that this import does not book. */
  reason?: string;
}

export interface Profile {
  id: string;
  bridge: 'broker';
  label: string;
  match: HeaderMatch;
  shape?: ProfileShape;
  /** Source header -> logical field. Values live here, not in code. */
  columns?: Record<string, string>;
  /** Broker: how the segment/trade-type column maps to a segment. */
  segments?: ValueMap;
  /** Broker statement shape: one entry per block of the statement. */
  statement?: StatementBlock[];
  /** Fixture columns the rules read structurally but not financially. */
  ignore?: string[];
}

const BROKER_SEGMENTS = new Set(['EQ_DELIVERY', 'EQ_INTRADAY', 'FNO', 'OTHER']);
const BLOCK_KINDS = new Set(['trades', 'charges', 'summary', 'skip']);

const RAW_PROFILES = profilesJson as unknown as unknown[];

let registry: Profile[] | null = null;

function validateStatementProfile(profile: Profile): void {
  const blocks = profile.statement;
  if (!Array.isArray(blocks) || blocks.length === 0) {
    throw new Error(`Profile ${profile.id}: a statement profile declares its blocks.`);
  }
  let trades = 0;
  for (const block of blocks) {
    if (!BLOCK_KINDS.has(block.kind)) {
      throw new Error(`Profile ${profile.id}: unknown block kind "${String(block.kind)}".`);
    }
    if (block.kind === 'skip') continue;
    const groups = block.match?.required;
    if (!Array.isArray(groups) || groups.length === 0) {
      throw new Error(`Profile ${profile.id}: the ${block.kind} block declares match.required.`);
    }
    if (!block.columns || Object.keys(block.columns).length === 0) {
      throw new Error(`Profile ${profile.id}: the ${block.kind} block declares its columns.`);
    }
    if (block.segment !== undefined && !BROKER_SEGMENTS.has(block.segment)) {
      throw new Error(`Profile ${profile.id}: unknown segment "${block.segment}".`);
    }
    const fields = new Set(Object.values(block.columns));
    if (block.kind === 'trades') {
      trades += 1;
      for (const field of ['symbol', 'qty', 'buy_value', 'sell_value', 'pnl']) {
        if (!fields.has(field)) {
          throw new Error(`Profile ${profile.id}: the trades block declares its ${field} column.`);
        }
      }
      const hasSegment = fields.has('segment') || block.segment !== undefined || profile.segments?.default;
      if (!hasSegment) {
        throw new Error(`Profile ${profile.id}: a trades block needs a segment column or a segment.`);
      }
    }
    if (block.kind === 'charges' || block.kind === 'summary') {
      for (const field of ['label', 'amount']) {
        if (!fields.has(field)) {
          throw new Error(`Profile ${profile.id}: the ${block.kind} block declares its ${field} column.`);
        }
      }
    }
  }
  if (trades === 0) {
    throw new Error(`Profile ${profile.id}: a statement profile needs a trades block.`);
  }
}

export function validateProfile(value: unknown): asserts value is Profile {
  const profile = value as Partial<Profile> | null;
  if (!profile || typeof profile !== 'object') throw new Error('Profile YAML is not an object.');
  if (!profile.id) throw new Error('Profile YAML is missing an id.');
  if (profile.bridge !== 'broker') {
    throw new Error(`Profile ${profile.id}: bridge must be broker.`);
  }
  if (profile.shape !== undefined && profile.shape !== 'broker' && profile.shape !== 'broker_statement') {
    throw new Error(`Profile ${profile.id}: broker profiles use shape broker or broker_statement.`);
  }
  const required = profile.match?.required;
  if (!Array.isArray(required) || required.length === 0) {
    throw new Error(`Profile ${profile.id}: match.required must be a non-empty list.`);
  }
  for (const group of required) {
    if (!Array.isArray(group) || group.length === 0) {
      throw new Error(`Profile ${profile.id}: every match group needs at least one alias.`);
    }
  }
  if (profile.shape === 'broker_statement') {
    validateStatementProfile(profile as Profile);
  } else if (!profile.columns || Object.keys(profile.columns).length === 0) {
    throw new Error(`Profile ${profile.id}: a flat broker profile declares its columns.`);
  }
}

/** Every broker profile, parsed once. */
export function allProfiles(): Profile[] {
  if (registry === null) {
    registry = RAW_PROFILES.map((raw) => {
      validateProfile(raw);
      return raw;
    });
    const ids = registry.map((profile) => profile.id);
    if (new Set(ids).size !== ids.length) throw new Error('Duplicate profile id in data/profiles.');
  }
  return registry;
}

/** One profile by id; an unknown id is a data bug, not a user state. */
export function loadProfile(id: string): Profile {
  const found = allProfiles().find((profile) => profile.id === id);
  if (!found) throw new Error(`Unknown profile: ${id}`);
  return found;
}
