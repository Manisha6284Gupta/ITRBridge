import { describe, expect, it } from 'vitest';
import { isTdsSection } from '../../../src/modules/validation/tdsSections';

describe('TDS section enum', () => {
  it('accepts a form code and rejects an invented one', () => {
    expect(isTdsSection('94A')).toBe(true);
    expect(isTdsSection('NOPE')).toBe(false);
  });
});
