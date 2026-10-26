// Task 16: broker row -> statutory capital-gains bucket. The tax math remains
// Task 6's computeCG; this module only decides 111A/112A/112 vs business and
// carries the broker dates/ISIN into the schedule writers.
import type { BrokerRow, CGRow } from '../../modules/types';
import { CG } from '../../modules/engine/constants';
import { assertMoney, parseAmountUnits, toPaise } from '../../modules/money/money';

export class CGClassifyError extends Error {
  constructor(
    public code:
      | 'CG_DATE_MISSING'
      | 'CG_DATE_INVALID'
      | 'CG_UNSUPPORTED_OTHER_ST'
      | 'CG_OTHER_ASSET_CLASS_MISSING'
      | 'CG_OTHER_ASSET_UNSUPPORTED'
      | 'CG_112A_GRANDFATHER_MISSING'
      | 'CG_FMV_INVALID'
      | 'CG_QTY_INVALID'
      | 'CG_SEGMENT_UNKNOWN'
      | 'CG_STT_EXCEEDS_TAXES',
    message: string,
  ) {
    super(message);
    this.name = 'CGClassifyError';
  }
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;

const pad = (value: number): string => String(value).padStart(2, '0');

/** Parse ISO or Indian DD/MM/YYYY broker dates; invalid calendar dates are loud. */
function parseDate(value: string, label: string): Date {
  let year: number;
  let month: number;
  let day: number;
  const iso = ISO.exec(value);
  const dmy = DMY.exec(value);
  if (iso) {
    year = parseInt(iso[1], 10);
    month = parseInt(iso[2], 10);
    day = parseInt(iso[3], 10);
  } else if (dmy) {
    day = parseInt(dmy[1], 10);
    month = parseInt(dmy[2], 10);
    year = parseInt(dmy[3], 10);
  } else {
    throw new CGClassifyError('CG_DATE_INVALID', `${label} date "${value}" is not ISO or DD/MM/YYYY`);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isInteger(year)
    || !Number.isInteger(month)
    || !Number.isInteger(day)
    || date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new CGClassifyError('CG_DATE_INVALID', `${label} date "${value}" is not a real calendar date`);
  }
  return date;
}

const isoDate = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(date.getUTCDate(), lastDay)));
}

function requireDates(row: BrokerRow): { buy: Date; sell: Date } {
  if (!row.buyDate || !row.sellDate) {
    throw new CGClassifyError(
      'CG_DATE_MISSING',
      `${row.symbol}: buy and sell dates are required to decide 111A vs 112A — supply them, never guess`,
    );
  }
  return {
    buy: parseDate(row.buyDate, `${row.symbol} buy`),
    sell: parseDate(row.sellDate, `${row.symbol} sell`),
  };
}

const QTY_SCALE = 10_000;

function qtyScaled(value: string, label: string): number {
  const clean = value.replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,4})?$/.test(clean)) {
    throw new CGClassifyError('CG_QTY_INVALID', `${label} quantity "${value}" is not a positive number with ≤4 decimals.`);
  }
  const [whole, fraction = ''] = clean.split('.');
  const scaled = parseInt(whole, 10) * QTY_SCALE + parseInt(fraction.padEnd(4, '0'), 10);
  if (!Number.isSafeInteger(scaled) || scaled <= 0) {
    throw new CGClassifyError('CG_QTY_INVALID', `${label} quantity "${value}" is not positive.`);
  }
  return scaled;
}

function bucket(row: BrokerRow, kind: CGRow['kind'], dates: { buy: Date; sell: Date }): CGRow {
  const sale = toPaise(row.sell_value);
  const actualCost = toPaise(row.buy_value);
  const brokerage = toPaise(row.brokerage);
  const taxes = toPaise(row.taxes);
  const stt = row.stt === undefined ? 0 : toPaise(row.stt);
  assertMoney(sale, `${row.symbol} sale`);
  assertMoney(actualCost, `${row.symbol} cost`);
  assertMoney(brokerage, `${row.symbol} brokerage`);
  assertMoney(taxes, `${row.symbol} taxes`);
  assertMoney(stt, `${row.symbol} STT`);
  if (row.stt !== undefined && stt > taxes) {
    throw new CGClassifyError(
      'CG_STT_EXCEEDS_TAXES',
      `${row.symbol}: STT ${row.stt} exceeds the taxes column ${row.taxes}`,
    );
  }

  let cost = actualCost;
  let fmvPerUnit: number | undefined;
  let fmvTotal: number | undefined;
  if (kind === '112a' && isoDate(dates.buy) <= CG.LTCG112A_GRANDFATHER_CUTOFF) {
    if (!row.fmv31Jan2018) {
      throw new CGClassifyError(
        'CG_112A_GRANDFATHER_MISSING',
        `${row.symbol}: 31-Jan-2018 FMV per share is required for a pre-2018 112A row - supply it, never invent it.`,
      );
    }
    // The form allows four decimals for the per-share FMV; parse at that scale
    // and compute the total exactly instead of rounding the unit price to paise.
    let units4: bigint;
    try {
      units4 = parseAmountUnits(row.fmv31Jan2018, 4);
    } catch {
      throw new CGClassifyError(
        'CG_FMV_INVALID',
        `${row.symbol}: 31-Jan-2018 FMV "${row.fmv31Jan2018}" is not a readable amount with up to 4 decimals.`,
      );
    }
    if (units4 < 0n || units4 > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new CGClassifyError(
        'CG_FMV_INVALID',
        `${row.symbol}: 31-Jan-2018 FMV "${row.fmv31Jan2018}" must be a non-negative amount.`,
      );
    }
    fmvPerUnit = Number(units4);
    const qty = qtyScaled(row.qty, row.symbol);
    // (1e-4 ₹) × (1e-4 shares) = 1e-8 ₹; paise = ₹×1e2 -> divide by 1e6, half-up.
    fmvTotal = Number((units4 * BigInt(qty) + 500_000n) / 1_000_000n);
    assertMoney(fmvTotal, `${row.symbol} FMV total`);
    cost = Math.max(actualCost, Math.min(fmvTotal, sale));
  }

  // No STT split => only brokerage is provable; exclude taxes. With a split,
  // the non-STT balance is treated as deductible transfer charges.
  const deductibleTaxes = row.stt === undefined ? 0 : taxes - stt;
  return {
    kind,
    sale,
    cost,
    ...(cost !== actualCost ? { actualCost } : {}),
    ...(fmvPerUnit === undefined ? {} : { fmv31Jan2018: fmvPerUnit }),
    ...(fmvTotal === undefined ? {} : { fmvTotal }),
    expenses: brokerage + deductibleTaxes,
    ...(row.isin ? { isin: row.isin } : {}),
    ...(row.symbol ? { symbol: row.symbol } : {}),
    ...(row.qty ? { qty: row.qty } : {}),
    buyDate: isoDate(dates.buy),
    sellDate: isoDate(dates.sell),
  };
}

/**
 * Classify one broker row. Delivery equity becomes 111A (≤12 months) or 112A
 * (>12 months). OTHER requires an explicit asset class: unlisted shares use
 * the 24-month test and s.112; debt funds are s.50AA and refuse this path.
 * Intraday/F&O are business.
 */
export function classifyCG(row: BrokerRow): CGRow | { business: 'intraday' | 'fno' } {
  if (row.segment === 'EQ_INTRADAY') return { business: 'intraday' };
  if (row.segment === 'FNO') return { business: 'fno' };
  if (row.segment !== 'EQ_DELIVERY' && row.segment !== 'OTHER') {
    throw new CGClassifyError('CG_SEGMENT_UNKNOWN', `${row.symbol}: unknown broker segment "${row.segment}"`);
  }

  const dates = requireDates(row);
  if (row.segment === 'EQ_DELIVERY') {
    const longTerm = dates.sell.getTime() > addMonths(dates.buy, CG.LISTED_EQUITY_LONG_TERM_MONTHS).getTime();
    return bucket(row, longTerm ? '112a' : '111a', dates);
  }
  if (row.assetClass === undefined) {
    throw new CGClassifyError(
      'CG_OTHER_ASSET_CLASS_MISSING',
      `${row.symbol}: OTHER rows need an explicit asset class (unlisted shares or debt fund) — never guess from 12 months`,
    );
  }
  if (row.assetClass === 'DEBT_FUND') {
    throw new CGClassifyError(
      'CG_OTHER_ASSET_UNSUPPORTED',
      `${row.symbol}: debt funds are s.50AA short-term/slab income, not 111A/112A/112 — use the manual path`,
    );
  }
  const longTerm = dates.sell.getTime()
    > addMonths(dates.buy, CG.UNLISTED_SHARES_LONG_TERM_MONTHS).getTime();
  if (!longTerm) {
    throw new CGClassifyError(
      'CG_UNSUPPORTED_OTHER_ST',
      `${row.symbol}: unlisted shares held ≤24 months are short-term — use the manual capital-gains path`,
    );
  }
  return bucket(row, '112', dates);
}
