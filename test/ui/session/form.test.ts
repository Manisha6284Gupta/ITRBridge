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
