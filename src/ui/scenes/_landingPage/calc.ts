import { computeBothRegimes } from '../../../modules/engine/compute';
import type { NormalizedIncome } from '../../../modules/types';

/** The estimator treats the figure as salary: that is the one head the page's own copy claims. */
const MAX_INCOME_PAISE = 1_00_00_000_00;

export interface Estimate {
  oldTotal: number;
  newTotal: number;
  oldTaxable: number;
  newTaxable: number;
}

function asSalary(incomePaise: number, savingsPaise: number): NormalizedIncome {
  return {
    salary: incomePaise,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    // 80C only: the engine applies the 1,50,000 cap itself, so the page cannot overstate it.
    deductionsOld: savingsPaise > 0 ? { '80c': savingsPaise } : {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
  };
}

/**
 * Both rules for one income, through the same engine that writes a real return. A hand-written
 * slab table here would be a second tax law, and would drift from the file the app produces.
 */
export function estimate(incomePaise: number, savingsPaise: number): Estimate {
  const out = computeBothRegimes(asSalary(incomePaise, savingsPaise), { age: 18 });
  return {
    oldTotal: out.old.total,
    newTotal: out.new.total,
    oldTaxable: out.old.taxableTotal,
    newTaxable: out.new.taxableTotal,
  };
}

export type AmountError = 'empty' | 'notANumber' | 'tooLarge';

/** Rupees as typed -> integer paise, or a reason the field cannot be used. */
export function readAmount(text: string): { paise: number } | { error: AmountError } {
  const cleaned = text.replace(/[,\s]/g, '');
  if (cleaned === '') return { error: 'empty' };
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return { error: 'notANumber' };
  const [rupees, decimals = ''] = cleaned.split('.');
  const paise = Number(rupees) * 100 + Number(decimals.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise)) return { error: 'tooLarge' };
  if (paise > MAX_INCOME_PAISE) return { error: 'tooLarge' };
  return { paise };
}

/** The share of the taller bar each side covers, for a bar that never collapses to nothing. */
export function barPercent(value: number, other: number): number {
  const top = Math.max(value, other, 1);
  return Math.round((value / top) * 100);
}
