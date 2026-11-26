import { describe, expect, it } from 'vitest';
import { DOCUMENTS, isSkipped, markDeferred, markSkipped, parseDocuments } from '../../../src/ui/session/record';
import { emptySession } from '../../../src/ui/session/store';

describe('the document list', () => {
  it('is read from the data file, in the order the data gives', () => {
    expect(DOCUMENTS.map((doc) => doc.id)).toEqual([
      'form16',
      'prefill',
      'broker',
      'ais',
      '26as',
      'deductions',
      'bankInterest',
      'form12bb',
    ]);
  });

  it('carries its own labels, so no screen needs a title map', () => {
    for (const doc of DOCUMENTS) {
      expect(doc.titleKey.length).toBeGreaterThan(0);
      expect(doc.guide.length).toBeGreaterThan(0);
      expect(doc.accept.length).toBeGreaterThan(0);
    }
  });

  it('offers the 26AS now that it has a reader', () => {
    // The kind and the data entry land together, and neither before the reader exists.
    expect(DOCUMENTS.map((doc) => doc.id)).toContain('26as');
  });

  it('refuses a data file naming a kind the record does not hold', () => {
    expect(() =>
      parseDocuments([{ id: 'nope', titleKey: 'a.b', helpKey: 'a.b', accept: ['.pdf'] }]),
    ).toThrow(/not a document kind/i);
  });

  it('refuses a guide that does not exist, at load rather than at the moment it is needed', () => {
    expect(() =>
      parseDocuments([
        { id: 'form16', titleKey: 'source.form16', guide: 'no-such-guide', accept: ['.pdf'] },
      ]),
    ).toThrow(/guide/i);
  });

  it('refuses a title key the copy deck does not have', () => {
    expect(() =>
      parseDocuments([
        { id: 'form16', titleKey: 'no.such.key', guide: 'form16', accept: ['.pdf'] },
      ]),
    ).toThrow(/unknown copy key/i);
  });
});

describe('skipped is not the same as unopened', () => {
  it('records a skip', () => {
    const next = markSkipped(emptySession(), 'broker');
    expect(isSkipped(next, 'broker')).toBe(true);
  });

  it('leaves an unopened document alone', () => {
    expect(isSkipped(emptySession(), 'broker')).toBe(false);
  });

  it('does not record a skip twice', () => {
    const once = markSkipped(emptySession(), 'broker');
    const twice = markSkipped(once, 'broker');
    expect(twice.confirmed.documentsSkipped).toEqual(['broker']);
  });

  it('keeps a skip and a "not now" apart', () => {
    const deferred = markDeferred(emptySession(), 'broker');
    expect(deferred.confirmed.documentsDeferred).toEqual(['broker']);
    expect(isSkipped(deferred, 'broker')).toBe(false);
  });
});
