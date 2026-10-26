// Task 19: business-books plugin (ITR-3 only) — maps broker turnover into
// Part A-P&L, never invents business income (D17), and leaves the v1-cut
// schedules at their skeleton defaults.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { BrokerRow, Fragments, NormalizedIncome } from '../../../src/modules/types';
import { businessBooks } from '../../../src/sections/businessBooks';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));

const zeroIncome = (): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const withBroker = (broker: BrokerRow[]): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: { broker },
});

const row = (
  segment: BrokerRow['segment'],
  buy: string,
  sell: string,
  pnl: string,
): BrokerRow => ({
  symbol: 'TEST',
  segment,
  qty: '1',
  buy_value: buy,
  sell_value: sell,
  brokerage: '0.00',
  taxes: '0.00',
  pnl,
});

const formRoot = (): Record<string, any> => {
  const skeleton = buildSkeleton(itr3Schema, 'ITR-3') as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR.ITR3;
};

const ctx = (fno: number, intraday: number) => ({
  regime: 'new' as const,
  businessTurnover: { fno, intraday },
});

const registry = registerPlugins([businessBooks]);

describe('businessBooks', () => {
  it('declares only the ITR-3 schedules it owns', () => {
    expect(businessBooks.forms).toEqual(['ITR-3']);
    expect(businessBooks.schemaRef['ITR-3']).toEqual([
      'ITR3ScheduleBP',
      'PARTA_PL',
      'PARTA_OI',
    ]);
  });

  it('maps speculative and F&O turnover into Part A-P&L', () => {
    const form = formRoot();
    const result = registry.apply(
      'businessBooks',
      'ITR-3',
      withBroker([row('EQ_INTRADAY', '100.00', '150.00', '50.00'), row('FNO', '1000.00', '1200.00', '200.00')]),
      form,
      ctx(220_000, 25_000),
    );

    expect(form.PARTA_PL.TurnverFrmSpecActivity).toBe(toRupees(25_000));
    expect(form.PARTA_PL.NoBooksOfAccPL.GrossReceipt).toBe(toRupees(220_000));
    expect(result.sectionTotals).toEqual({ head: 'businessBooks', grossThisSection: 0 });
    expect(result.leftovers.some((entry) => /business income.*not supported|manual review/i.test(entry))).toBe(true);
  });

  it('writes turnover without a manual-review leftover when the business P&L is zero', () => {
    const form = formRoot();
    const result = registry.apply(
      'businessBooks',
      'ITR-3',
      withBroker([row('EQ_INTRADAY', '100.00', '100.00', '0.00')]),
      form,
      ctx(0, 20_000),
    );

    expect(form.PARTA_PL.TurnverFrmSpecActivity).toBe(toRupees(20_000));
    expect(result.leftovers.some((entry) => /business income/i.test(entry))).toBe(false);
  });

  it('refuses to guess when the orchestrator did not supply business turnover', () => {
    const form = formRoot();
    const fresh = formRoot();
    const result = registry.apply(
      'businessBooks',
      'ITR-3',
      withBroker([row('FNO', '1000.00', '1200.00', '200.00')]),
      form,
      { regime: 'new' },
    );

    expect(form.PARTA_PL).toEqual(fresh.PARTA_PL);
    expect(result.leftovers.some((entry) => /turnover was not supplied/i.test(entry))).toBe(true);
  });

  it('leaves the form untouched when the broker carries no business turnover', () => {
    const form = formRoot();
    const fresh = formRoot();
    const result = registry.apply(
      'businessBooks',
      'ITR-3',
      withBroker([row('EQ_DELIVERY', '100.00', '150.00', '50.00')]),
      form,
      ctx(0, 0),
    );

    expect(form.PARTA_PL).toEqual(fresh.PARTA_PL);
    expect(result.leftovers).toEqual([]);
  });

  it('keeps the v1-cut schedules at their skeleton defaults', () => {
    const form = formRoot();
    const fresh = formRoot();
    registry.apply(
      'businessBooks',
      'ITR-3',
      withBroker([row('FNO', '1000.00', '1200.00', '200.00')]),
      form,
      ctx(220_000, 0),
    );

    for (const def of [
      'PARTA_BS',
      'ScheduleDPM',
      'ScheduleDOA',
      'ScheduleDEP',
      'ScheduleDCG',
      'ScheduleGST',
      'ScheduleICDS',
      'ScheduleESR',
      'ScheduleIF',
      'ScheduleTPSA',
      'Schedule10AA',
    ]) {
      expect(form[def], def).toEqual(fresh[def]);
    }
  });
});
