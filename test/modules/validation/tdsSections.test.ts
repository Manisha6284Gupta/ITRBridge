import { describe, expect, it } from 'vitest';
import { isTdsSection } from '../../../src/modules/validation/tdsSections';

describe('TDS section enum', () => {
  it('accepts a form code and rejects an invented one', () => {
    expect(isTdsSection('ITR-1', '94A')).toBe(true);
    expect(isTdsSection('ITR-1', '94T')).toBe(false);
    expect(isTdsSection('ITR-3', '94T')).toBe(true);
    expect(isTdsSection('ITR-1', 'NOPE')).toBe(false);
  });
});
