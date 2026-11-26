// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sniffKind } from '../../../src/ui/session/classifyBatch';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

/**
 * Task 6: a mixed drop has to be sorted before anything is read. The classifier looks at content,
 * never the extension alone, because a file renamed by hand is a real thing people do.
 */
describe('sniffKind', () => {
  it('reads an ITD prefill by its own keys, not by the .json name', () => {
    const json = JSON.stringify({
      personalInfo: { assesseeName: { firstName: 'Ravi' } },
      filingStatus: { returnFileSec: 11 },
    });
    expect(sniffKind({ name: 'download', bytes: bytes(json) })).toBe('prefill');
  });

  it('does not mistake any JSON for a prefill', () => {
    // A broker export saved as JSON is not the portal file.
    const json = JSON.stringify({ trades: [{ symbol: 'INFY', qty: 10 }] });
    expect(sniffKind({ name: 'trades.json', bytes: bytes(json) })).toBe('unknown');
  });

  it('reads a Form 26AS by its heading', () => {
    expect(sniffKind({ name: 'scan.pdf', bytes: bytes('FORM 26AS Annual Tax Statement') })).toBe(
      '26as',
    );
  });

  it('reads a Form 16 by its certificate heading', () => {
    expect(
      sniffKind({ name: 'x.pdf', bytes: bytes('FORM NO. 16 Certificate under section 203') }),
    ).toBe('form16');
  });

  it('reads a Form 12BB by its own heading', () => {
    expect(sniffKind({ name: 'y.pdf', bytes: bytes('FORM NO. 12BB') })).toBe('form12bb');
  });

  it('prefers 26AS over Form 16 when a page says both', () => {
    // A 26AS quotes section 203AA; a Form 16 quotes section 203. The 26AS heading wins because it is
    // the more specific statement, and reading it as a Form 16 would put TDS in the wrong schedule.
    const text = 'FORM 26AS\nAnnual Tax Statement under section 203AA';
    expect(sniffKind({ name: 'a.pdf', bytes: bytes(text) })).toBe('26as');
  });

  it('says unknown for a file it cannot place, rather than guessing', () => {
    expect(sniffKind({ name: 'notes.txt', bytes: bytes('my notes for the accountant') })).toBe(
      'unknown',
    );
  });

  it('says unknown for an empty file', () => {
    expect(sniffKind({ name: 'empty.pdf', bytes: bytes('') })).toBe('unknown');
  });
});
