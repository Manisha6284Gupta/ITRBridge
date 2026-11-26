// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  documentCounts,
  hasAnyDocument,
  removeDocument,
  setDocumentKind,
} from '../../../src/ui/session/documents';
import type { DocumentSlots } from '../../../src/ui/session/record';
import { emptySession, loadSession, saveSession, clearSession } from '../../../src/ui/session/store';

const withDocs = (documents: DocumentSlots) => ({ ...emptySession(), documents });

/**
 * Task 4's workspace queries. The screen still asks one paper at a time (Task 7 changes that), but the
 * record has to be able to answer "what do I hold, how many, drop this one, reclassify that one" so a
 * workspace can be built on top without reshaping every slot.
 */
describe('documentCounts', () => {
  it('counts several files of one kind and one of another', () => {
    const session = withDocs({
      form16: [
        { name: 'a.pdf', figures: 1, summary: {} },
        { name: 'b.pdf', figures: 2, summary: {} },
      ],
      prefill: { name: 'p.json', raw: {}, mapped: {}, fragments: {}, warnings: [] },
    });

    expect(documentCounts(session)).toEqual({ form16: 2, prefill: 1 });
  });

  it('leaves out a kind that holds nothing', () => {
    expect(documentCounts(emptySession())).toEqual({});
  });

  it('counts an empty array as nothing, not as one', () => {
    expect(documentCounts(withDocs({ form16: [] }))).toEqual({});
  });
});

describe('hasAnyDocument', () => {
  it('is false before a file is read and true after', () => {
    expect(hasAnyDocument(emptySession())).toBe(false);
    expect(hasAnyDocument(withDocs({ form16: [{ name: 'a.pdf', figures: 1, summary: {} }] }))).toBe(
      true,
    );
  });
});

describe('removeDocument', () => {
  it('drops only the named file, keeping the others of that kind', () => {
    const documents: DocumentSlots = {
      broker: [
        { name: 'zerodha.xlsx', rows: [{}, {}], charges: [], warnings: [] },
        { name: 'groww.xlsx', rows: [{}], charges: [], warnings: [] },
      ],
    };

    const next = removeDocument(documents, 'broker', 0);

    expect(next.broker).toHaveLength(1);
    expect(next.broker?.[0].name).toBe('groww.xlsx');
  });

  it('removes a single-file kind entirely', () => {
    const documents: DocumentSlots = {
      ais: { name: 'ais.csv', rows: [{}], warnings: [] },
    };

    const next = removeDocument(documents, 'ais', 0);

    expect(next.ais).toBeUndefined();
  });

  it('leaves the record alone when the index does not exist', () => {
    const documents: DocumentSlots = {
      form16: [{ name: 'a.pdf', figures: 1, summary: {} }],
    };
    expect(removeDocument(documents, 'form16', 5).form16).toHaveLength(1);
  });
});

describe('setDocumentKind', () => {
  it('moves a file that was classified wrongly to the right kind', () => {
    // A bank certificate filed as 80C/80D proofs, then corrected.
    const documents: DocumentSlots = {
      deductions: [{ name: 'interest.pdf', proofs: [], warnings: [] }],
    };

    const next = setDocumentKind(documents, 'deductions', 0, 'bankInterest');

    expect(next.deductions).toBeUndefined();
    expect(next.bankInterest).toHaveLength(1);
    expect(next.bankInterest?.[0].name).toBe('interest.pdf');
  });

  it('does nothing when the file is already the kind asked for', () => {
    const documents: DocumentSlots = {
      form16: [{ name: 'a.pdf', figures: 1, summary: {} }],
    };
    expect(setDocumentKind(documents, 'form16', 0, 'form16')).toBe(documents);
  });
});

describe('a record written before the new kinds existed', () => {
  it('loads without crashing and simply holds no file of the new kinds', async () => {
    await clearSession();
    // The old record shape: only the first three slots, and none of the newer flags.
    await saveSession({
      door: 'papers',
      documents: { form16: [{ name: 'old.pdf', figures: 3, summary: {} }] },
    });

    const loaded = await loadSession();

    expect(loaded.documents.form16).toHaveLength(1);
    expect(loaded.documents.bankInterest).toBeUndefined();
    expect(loaded.documents.form12bb).toBeUndefined();
    expect(documentCounts(loaded)).toEqual({ form16: 1 });
    await clearSession();
  });
});
