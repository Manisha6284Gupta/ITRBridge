import { describe, expect, it } from 'vitest';
import { sourceTagLabel } from '../../../src/ui/components/sourceTag';

/**
 * A source tag is the only place a person learns which paper a figure came from. An unlisted name
 * falls through to the raw id, so an omission here shows a person "bankInterest" instead of "Bank".
 * That is why every name the engine can produce is checked rather than only the common ones.
 */
describe('sourceTagLabel', () => {
  it('names every source the engine can produce', () => {
    const named: Record<string, string> = {
      manual: 'You entered',
      form16: 'Form 16',
      prefill: 'Portal download',
      broker: 'Broker file',
      ais: 'AIS',
      '26as': 'Form 26AS',
      deductions: '80C and 80D proofs',
      bankInterest: 'Bank',
      form12bb: 'Form 12BB',
    };

    for (const [source, label] of Object.entries(named)) {
      expect(sourceTagLabel(source), source).toBe(label);
    }
  });

  it('never shows a raw camel-case id', () => {
    // The tell for a missed label is an id that survives its own spelling: `bankInterest` keeps a
    // capital in the middle, and `26as` starts with a digit. A proper label never looks like either.
    for (const source of ['bankInterest', 'form12bb']) {
      expect(sourceTagLabel(source), source).not.toMatch(/[a-z][A-Z]/);
    }
    expect(sourceTagLabel('26as')).not.toMatch(/^\d/);
  });

  it('shows an unknown source raw rather than hiding it', () => {
    // Silently blanking an unknown source would lose the only clue about where a figure came from.
    expect(sourceTagLabel('somethingNew')).toBe('somethingNew');
  });
});
