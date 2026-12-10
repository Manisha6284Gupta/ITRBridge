import { describe, expect, it } from 'vitest';
import { likelyForm } from '../../../src/ui/session/form';
import type { DocumentSlots, FilingFacts } from '../../../src/ui/session/record';

const facts = (over: Partial<FilingFacts> = {}): FilingFacts => ({
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
  ...over,
});

const prefill = (raw: unknown): DocumentSlots => ({
  prefill: { name: 'prefill.json', raw, mapped: {}, fragments: {}, warnings: [] },
});

describe('likelyForm', () => {
  it('returns the short form when nothing rules it out', () => {
    expect(likelyForm(facts(), {})).toBe('ITR-1');
  });

  it('keeps every field visible until the facts are answered', () => {
    expect(likelyForm(null, {})).toBeNull();
    expect(likelyForm(facts({ business: 'unsure' }), {})).toBeNull();
    expect(likelyForm(facts({ professional: 'unsure' }), {})).toBeNull();
    expect(likelyForm(facts({ shares: 'unsure' }), {})).toBeNull();
    expect(likelyForm(facts({ carriedLoss: 'unsure' }), {})).toBeNull();
  });

  it('moves up for business, losses, many homes and share sales', () => {
    expect(likelyForm(facts({ business: true }), {})).toBe('ITR-3');
    expect(likelyForm(facts({ professional: true }), {})).toBe('ITR-3');
    expect(likelyForm(facts({ carriedLoss: true }), {})).toBe('ITR-2');
    expect(likelyForm(facts({ house: 3 }), {})).toBe('ITR-2');
    expect(likelyForm(facts({ shares: true }), {})).toBe('ITR-2');
  });

  it('predicts ITR-4 only when the presumptive answers fit within the ITR-4 bounds', () => {
    // 44AD chosen, profit equals turnover: above the 6% floor for all-digital
    // receipts, profit not over turnover, receipts within the ₹3 crore cap.
    const within = {
      businessKind: '44AD' as const,
      businessTurnover: 200_000_000,
      businessCash: 0,
      businessProfit: 200_000_000,
    };
    expect(likelyForm(facts({ business: true }), {}, within)).toBe('ITR-4');
    // Below the presumptive floor the filer needs the full business return.
    expect(
      likelyForm(facts({ business: true }), {}, { ...within, businessProfit: 10_000_000 }),
    ).toBe('ITR-3');
    // Receipts over the cap.
    expect(
      likelyForm(facts({ business: true }), {}, {
        ...within,
        businessTurnover: 4_000_000_000,
        businessProfit: 4_000_000_000,
      }),
    ).toBe('ITR-3');
    // Profit over receipts is refused by both forms.
    expect(
      likelyForm(facts({ business: true }), {}, { ...within, businessProfit: 200_000_001 }),
    ).toBe('ITR-3');
    // Account books are never the presumptive short form.
    expect(
      likelyForm(facts({ business: true }), {}, { ...within, businessKind: 'books' as const }),
    ).toBe('ITR-3');
    // Without the figures there is nothing to predict from.
    expect(likelyForm(facts({ business: true }), {})).toBe('ITR-3');
    expect(
      likelyForm(facts({ professional: true }), {}, {
        businessKind: '44ADA',
        businessTurnover: 50_000_000,
        businessProfit: 25_000_000,
      }),
    ).toBe('ITR-4');
  });

  it('keeps ITR-3 when a loss, shares or many homes rule out ITR-4', () => {
    const within = {
      businessKind: '44AD' as const,
      businessTurnover: 200_000_000,
      businessCash: 0,
      businessProfit: 200_000_000,
    };
    expect(likelyForm(facts({ business: true, carriedLoss: true }), {}, within)).toBe('ITR-3');
    expect(likelyForm(facts({ business: true, shares: true }), {}, within)).toBe('ITR-3');
    expect(likelyForm(facts({ business: true, house: 3 }), {}, within)).toBe('ITR-3');
    expect(
      likelyForm(facts({ business: true }), {}, {
        ...within,
        losses: [{ head: 'BusProfExclSpecProf', amount: 500_000 }],
      }),
    ).toBe('ITR-3');
    expect(
      likelyForm(facts({ business: true }), {}, {
        ...within,
        shareSales: [{ name: 'Infosys Limited', sellValue: 50_000_000 }],
      }),
    ).toBe('ITR-3');
    expect(
      likelyForm(facts({ business: true }), {
        broker: [{ name: 'broker.xlsx', rows: [{}], charges: [], warnings: [] }],
      }, within),
    ).toBe('ITR-3');
  });

  it('reads the papers that already rule out the short forms', () => {
    expect(
      likelyForm(facts(), {
        broker: [{ name: 'broker.xlsx', rows: [{}], charges: [], warnings: [] }],
      }),
    ).toBe('ITR-2');
    expect(
      likelyForm(facts(), {
        form16: [{ name: 'form16.pdf', figures: 1, summary: { reportedOtherSources: 1_000_000 } }],
      }),
    ).toBe('ITR-2');
    expect(likelyForm(facts(), prefill({ scheduleCGFor23: { totalCapitalGains: 5000 } }))).toBe(
      'ITR-2',
    );
    expect(likelyForm(facts(), prefill({ scheduleCGFor23: { totalCapitalGains: 0 } }))).toBe('ITR-1');
  });
});
