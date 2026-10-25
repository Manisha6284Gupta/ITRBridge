// Task 18: pure bucketed loss placement. CYLA carries current-year income per
// head; BFLA set-off is restricted to the same head; CFL is placed into the
// AY column the form actually exposes. No tax math and no compute() change.
import type { LossCflHead, LossCylaHead, LossFrag, NormalizedIncome } from '../types';
import { EngineError } from './errors';
import { LOSS_CF } from './constants';
import { isRealDate } from '../validation/patterns';

export interface PlacedCyla {
  head: LossCylaHead;
  currentYear: number;
}

export interface PlacedBfla {
  head: LossCylaHead;
  currentYear: number;
  setOff: number;
  after: number;
}

export interface PlacedCfl {
  head: LossCflHead;
  fromAY: string;
  amount: number;
  column: string;
  dateOfFiling: string;
}

export interface PlacedLosses {
  cyla: PlacedCyla[];
  bfla: PlacedBfla[];
  cfl: PlacedCfl[];
  totalBflaSetOff: number;
  totalAfterBfla: number;
}

const ITR2_HEADS = new Set<LossCylaHead>([
  'Salary',
  'HP',
  'STCG20Per',
  'STCG30Per',
  'STCGAppRate',
  'LTCG12_5Per',
  'OthSrcExclRaceHorse',
]);

const ITR3_HEADS = new Set<LossCylaHead>([
  ...ITR2_HEADS,
  'BusProfExclSpecProf',
  'SpeculativeInc',
  'SpecifiedInc',
]);

const CF_HEADS = new Set<LossCflHead>([
  'HP',
  'STCG20Per',
  'STCG30Per',
  'STCGAppRate',
  'LTCG12_5Per',
  'BusProfExclSpecProf',
  'SpeculativeInc',
  'SpecifiedInc',
]);

/** Heads whose BFLA schema has no brought-forward set-off column. */
const NO_BFLA_SETOFF = new Set<LossCylaHead>(['Salary', 'OthSrcExclRaceHorse']);
export const hasBflaSetoff = (head: string): boolean => !NO_BFLA_SETOFF.has(head as LossCylaHead);

/** CYLA rows the v1 tax engine cannot price; non-zero values are refusals. */
const UNSUPPORTED_CYLA = new Set<LossCylaHead>(['STCG30Per', 'SpeculativeInc', 'SpecifiedInc']);

const assertHead = (form: 'ITR-2' | 'ITR-3', head: string): LossCylaHead => {
  if (form === 'ITR-2' && !ITR2_HEADS.has(head as LossCylaHead)) {
    throw new EngineError(
      'LOSS_HEAD_UNSUPPORTED',
      `Loss head "${head}" is not supported on ITR-2; business u/s 44AD/44ADA buckets belong to ITR-3.`,
    );
  }
  if (form === 'ITR-3' && !ITR3_HEADS.has(head as LossCylaHead)) {
    throw new EngineError('LOSS_HEAD_UNSUPPORTED', `Loss head "${head}" is not a ScheduleCYLA row.`);
  }
  return head as LossCylaHead;
};

const assertCflHead = (form: 'ITR-2' | 'ITR-3', head: string): LossCflHead => {
  if (!CF_HEADS.has(head as LossCflHead)) {
    throw new EngineError(
      'LOSS_CF_HEAD_UNSUPPORTED',
      `Loss head "${head}" cannot be carried forward in ScheduleCFL.`,
    );
  }
  if (form === 'ITR-2' && (
    head === 'BusProfExclSpecProf' || head === 'SpeculativeInc' || head === 'SpecifiedInc'
  )) {
    throw new EngineError(
      'LOSS_CF_HEAD_UNSUPPORTED',
      `Loss head "${head}" is business-only and not supported on ITR-2.`,
    );
  }
  return head as LossCflHead;
};

const assertAmount = (value: number, label: string): void => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EngineError('LOSS_AMOUNT_INVALID', `${label} must be non-negative integer paise.`);
  }
};

const assertDate = (value: string | undefined): string => {
  if (!value || !isRealDate(value)) {
    throw new EngineError(
      'LOSS_CF_DATE_INVALID',
      'ScheduleCFL requires a real filing date (YYYY-MM-DD); supply dateOfFiling before writing carry-forward rows.',
    );
  }
  return value;
};

const cflAge = (fromAY: string): number => {
  const match = /^(\d{4})-(\d{2})$/.exec(fromAY);
  if (!match) {
    throw new EngineError('LOSS_CF_AY_INVALID', `fromAY "${fromAY}" is not YYYY-YY.`);
  }
  const start = parseInt(match[1], 10);
  const suffix = parseInt(match[2], 10);
  if (suffix !== (start + 1) % 100) {
    throw new EngineError('LOSS_CF_AY_INVALID', `fromAY "${fromAY}" has mismatched years.`);
  }
  const age = LOSS_CF.currentAyStart - start;
  if (age < 1 || age > LOSS_CF.maxYears) {
    throw new EngineError(
      'LOSS_CF_AY_OUT_OF_RANGE',
      `CFL AY ${fromAY} is outside the eight available columns (AY ${LOSS_CF.currentAyStart - LOSS_CF.maxYears}-${String((LOSS_CF.currentAyStart - LOSS_CF.maxYears + 1) % 100).padStart(2, '0')} to AY ${LOSS_CF.currentAyStart - 1}-${String(LOSS_CF.currentAyStart % 100).padStart(2, '0')}).`,
    );
  }
  return age;
};

export function placeBFLossesBucketed(form: 'ITR-2' | 'ITR-3', loss: LossFrag): PlacedLosses {
  const cyla: PlacedCyla[] = [];
  const seenCyla = new Set<LossCylaHead>();
  for (const row of loss.cylaBuckets) {
    const head = assertHead(form, row.head);
    if (seenCyla.has(head)) {
      throw new EngineError('LOSS_DUPLICATE_BUCKET', `ScheduleCYLA head "${head}" is repeated.`);
    }
    assertAmount(row.currentYear, `CYLA ${head}`);
    if (UNSUPPORTED_CYLA.has(head) && row.currentYear !== 0) {
      throw new EngineError(
        'LOSS_HEAD_UNSUPPORTED',
        `${head} has no engine tax bucket; current-year income cannot be written to ScheduleCYLA.`,
      );
    }
    seenCyla.add(head);
    cyla.push({ head, currentYear: row.currentYear });
  }

  const bflaByHead = new Map<LossCylaHead, number>();
  for (const row of loss.bfla) {
    const head = assertHead(form, row.head);
    if (bflaByHead.has(head)) {
      throw new EngineError('LOSS_DUPLICATE_BUCKET', `ScheduleBFLA head "${head}" is repeated.`);
    }
    assertAmount(row.amount, `BFLA ${head}`);
    if (row.amount > 0 && NO_BFLA_SETOFF.has(head)) {
      throw new EngineError(
        'LOSS_BFLA_HEAD_UNSUPPORTED',
        `ScheduleBFLA has no brought-forward set-off column for "${head}".`,
      );
    }
    if (row.amount > 0 && UNSUPPORTED_CYLA.has(head)) {
      throw new EngineError(
        'LOSS_HEAD_UNSUPPORTED',
        `${head} has no engine tax bucket; BF set-off cannot be written.`,
      );
    }
    bflaByHead.set(head, row.amount);
  }

  const bfla: PlacedBfla[] = [];
  let totalBflaSetOff = 0;
  let totalAfterBfla = 0;
  const byHead = new Map(cyla.map((row) => [row.head, row.currentYear]));
  for (const row of cyla) {
    const setOff = bflaByHead.get(row.head) ?? 0;
    if (setOff > row.currentYear) {
      throw new EngineError(
        'LOSS_BFLA_EXCEEDS_CYLA',
        `BF loss set-off ${setOff} paise exceeds current-year income ${row.currentYear} paise under ${row.head}.`,
      );
    }
    const after = row.currentYear - setOff;
    bfla.push({ head: row.head, currentYear: row.currentYear, setOff, after });
    totalBflaSetOff += setOff;
    totalAfterBfla += after;
  }
  for (const [head, amount] of bflaByHead) {
    if (byHead.has(head)) continue;
    if (amount > 0) {
      throw new EngineError(
        'LOSS_BFLA_EXCEEDS_CYLA',
        `BF loss set-off ${amount} paise exceeds current-year income 0 paise under ${head}.`,
      );
    }
  }

  const cfl: PlacedCfl[] = [];
  const seenCfl = new Set<string>();
  const columnDates = new Map<string, string>();
  for (const row of loss.cfl) {
    const head = assertCflHead(form, row.head);
    assertAmount(row.amount, `CFL ${head}`);
    const key = `${head}:${row.fromAY}`;
    if (seenCfl.has(key)) {
      throw new EngineError('LOSS_DUPLICATE_BUCKET', `ScheduleCFL row "${key}" is repeated.`);
    }
    seenCfl.add(key);
    const age = cflAge(row.fromAY);
    const columns = form === 'ITR-2' ? LOSS_CF.itr2Columns : LOSS_CF.itr3Columns;
    const column = columns[age];
    if (!column) {
      throw new EngineError(
        'LOSS_CF_AY_OUT_OF_RANGE',
        `No ScheduleCFL column for ${form} AY ${row.fromAY}.`,
      );
    }
    const dateOfFiling = assertDate(row.dateOfFiling ?? loss.dateOfFiling);
    const columnDate = columnDates.get(column);
    if (columnDate !== undefined && columnDate !== dateOfFiling) {
      throw new EngineError(
        'LOSS_CF_DATE_CONFLICT',
        `ScheduleCFL column ${column} has two filing dates (${columnDate}, ${dateOfFiling}).`,
      );
    }
    columnDates.set(column, dateOfFiling);
    cfl.push({ head, fromAY: row.fromAY, amount: row.amount, column, dateOfFiling });
  }

  return {
    cyla,
    bfla,
    cfl,
    totalBflaSetOff,
    totalAfterBfla,
  };
}

const take = (value: number, amount: number, head: string): number => {
  if (amount > value) {
    throw new EngineError(
      'LOSS_SETOFF_EXCEEDS_INCOME',
      `BF loss set-off ${amount} paise exceeds ${value} paise under ${head}.`,
    );
  }
  return value - amount;
};

/**
 * Feed the same-head BFLA set-off into the income the tax engine computes,
 * except HP: computeRegime applies HP per regime so old/new nets stay separate.
 */
export function applyLossSetOff(
  income: NormalizedIncome,
  loss: LossFrag,
  form: 'ITR-2' | 'ITR-3',
): NormalizedIncome {
  const next = structuredClone(income);
  const seen = new Set<LossCylaHead>();
  for (const row of loss.bfla) {
    const head = assertHead(form, row.head);
    if (seen.has(head)) {
      throw new EngineError('LOSS_DUPLICATE_BUCKET', `ScheduleBFLA head "${head}" is repeated.`);
    }
    seen.add(head);
    assertAmount(row.amount, `BFLA ${head}`);
    if (row.amount === 0) continue;
    if (NO_BFLA_SETOFF.has(head)) {
      throw new EngineError(
        'LOSS_BFLA_HEAD_UNSUPPORTED',
        `ScheduleBFLA has no brought-forward set-off column for "${head}".`,
      );
    }
    switch (head) {
      case 'HP':
        // The old/new HP nets can differ. computeRegime applies this amount
        // inside each regime, so a loss is never erased or clamped here.
        break;
      case 'STCG20Per':
        next.specialPlus.stcg111a = take(next.specialPlus.stcg111a, row.amount, head);
        break;
      case 'STCG30Per':
        throw new EngineError(
          'LOSS_HEAD_UNSUPPORTED',
          'STCG30Per has no engine tax bucket; apply this BF set-off manually.',
        );
      case 'STCGAppRate':
        next.stcgSlab = take(next.stcgSlab ?? 0, row.amount, head);
        break;
      case 'LTCG12_5Per': {
        const ltcg112 = next.specialPlus.ltcg112;
        const ltcg112a = next.specialPlus.ltcg112a;
        if (row.amount > ltcg112 + ltcg112a) {
          throw new EngineError(
            'LOSS_SETOFF_EXCEEDS_INCOME',
            `BF loss set-off ${row.amount} paise exceeds total 12.5% LTCG.`,
          );
        }
        const first = Math.min(row.amount, ltcg112);
        next.specialPlus.ltcg112 = ltcg112 - first;
        next.specialPlus.ltcg112a = ltcg112a - (row.amount - first);
        break;
      }
      case 'OthSrcExclRaceHorse': {
        const total = next.otherIncome + next.dividend;
        if (row.amount > total) {
          throw new EngineError(
            'LOSS_SETOFF_EXCEEDS_INCOME',
            `BF loss set-off ${row.amount} paise exceeds other-source income.`,
          );
        }
        const first = Math.min(row.amount, next.otherIncome);
        next.otherIncome -= first;
        next.dividend -= row.amount - first;
        break;
      }
      case 'BusProfExclSpecProf':
        if (row.amount > next.presumptive.profit) {
          throw new EngineError(
            'LOSS_SETOFF_EXCEEDS_INCOME',
            `BF loss set-off ${row.amount} paise exceeds presumptive business profit.`,
          );
        }
        next.presumptive.profit -= row.amount;
        break;
      case 'SpeculativeInc':
      case 'SpecifiedInc':
        throw new EngineError(
          'LOSS_HEAD_UNSUPPORTED',
          `${head} has no engine tax bucket; apply this BF set-off manually.`,
        );
      default:
        throw new EngineError('LOSS_HEAD_UNSUPPORTED', `Unsupported loss head "${head}".`);
    }
  }
  return next;
}
