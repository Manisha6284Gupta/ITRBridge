import { DOCUMENTS, isSkipped } from './record';
import type { BrokerSlot, DocumentKind, DocumentSlots, Form16Slot, PrefillSlot } from './record';
import type { FilingFile } from './runFiling';
import type { SessionState } from './store';

/**
 * What a slot reports as figures. A Form 16 counts the fields it carried, a broker statement counts
 * trades, a prefill counts mapped fields. Showing 0 for a successful read was never honest (§6.2).
 */
export function figuresIn(kind: DocumentKind, slot: SlotValue): number {
  switch (kind) {
    case 'form16':
      return (slot as Form16Slot).figures;
    case 'broker':
      return (slot as BrokerSlot).rows.length;
    case 'prefill':
      return Object.keys((slot as PrefillSlot).mapped as object).length;
  }
}

/** What one read file produces. The caller appends it to a list, or replaces a single slot. */
export type SlotValue = Form16Slot | PrefillSlot | BrokerSlot;

export type DocumentRead =
  | { ok: true; slot: SlotValue; warnings: string[]; seeded?: number }
  | { ok: false; code: string; reasons: string[] };

/** These papers now live in the answers; the raw slots must not be counted a second time. */
export function withoutSeededPapers(documents: DocumentSlots): DocumentSlots {
  return { ...documents, form16: undefined, prefill: undefined, broker: undefined };
}

/**
 * The first document that still needs an answer, in the order the data gives. Filled and skipped
 * documents are done; a deferred one is passed over for this pass and offered again next time, which
 * is what makes "not now" different from "I do not have this".
 */
export function nextDocument(state: SessionState, includeDeferred = false): DocumentKind | null {
  for (const spec of DOCUMENTS) {
    const kind = spec.id;
    if (isSkipped(state, kind)) continue;
    if (!includeDeferred && state.confirmed.documentsDeferred.includes(kind)) continue;
    const slot = state.documents[kind as keyof DocumentSlots];
    if (slot !== undefined && (Array.isArray(slot) ? slot.length > 0 : true)) continue;
    return kind;
  }
  return null;
}

/**
 * One reader per document, keyed by the same ids the data file uses. Each is loaded lazily: xlsx and
 * pdf.js are the reason runFiling is already behind a dynamic import, and a static import here would
 * drag them back into the first paint of `/app` (D47).
 *
 * Batch 2 adds `ais`, batch 4 adds `26as`, batch 5 adds `deductions` — one entry each, and the
 * screen, the record and the data file need no change.
 */
export const READERS: Record<DocumentKind, (file: FilingFile) => Promise<DocumentRead>> = {
  form16: async (file): Promise<DocumentRead> => {
    const { parseForm16 } = await import('../../modules/parsers/form16');
    const summary = await parseForm16(file.bytes);
    // Count the fields the certificate actually carries, not the shape's own keys: a blank PDF
    // would otherwise report the same number as a complete one (§6.2's "read 14 figures").
    const present = Object.values(summary).filter((value) => value !== undefined && value !== null);
    return {
      ok: true,
      slot: { name: file.name, figures: present.length, summary },
      warnings: summary.warnings,
    };
  },

  prefill: async (file): Promise<DocumentRead> => {
    const raw = JSON.parse(new TextDecoder().decode(file.bytes));
    const { mapPrefill } = await import('../../modules/parsers/prefill');
    const mapped = mapPrefill(raw);
    return {
      ok: true,
      slot: {
        name: file.name,
        raw,
        mapped: mapped.mapped,
        fragments: mapped.fragments,
        warnings: mapped.errors,
      },
      warnings: mapped.errors,
    };
  },

  broker: async (file): Promise<DocumentRead> => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(new Uint8Array(file.bytes), { type: 'array' });
    const { brokerReadFromWorkbook } = await import('../../core/brokerWorkbook');
    const read = brokerReadFromWorkbook(workbook);
    return {
      ok: true,
      slot: { name: file.name, rows: read.rows, charges: read.charges, warnings: [] },
      warnings: [],
    };
  },
};

/** §6.2's three cases — close enough to separate detection from unreadability honestly. */
const PLAIN_NOT_RIGHT: Record<DocumentKind, string> = {
  form16: 'This does not look like a Form 16. It may be a different document, or one from another year.',
  prefill: 'This does not look like a portal prefill file. It may be a different document, or one from another year.',
  broker: 'This does not look like a broker statement. It may be a different document, or one from another broker.',
};
const PLAIN_UNREADABLE =
  'We could not read this file. It may be a scanned copy or password-protected. Try the original download, or type the figures.';

function refusalSentence(kind: DocumentKind, fileName: string, error: Error): string {
  const raw = (error as Error & { name?: string }).message ?? '';
  const name = (error as Error & { name?: string }).name ?? '';
  const isSyntax = name === 'SyntaxError' || raw.includes('notRecognized') || raw.includes('was not recognized');
  return `${fileName}: ${isSyntax ? PLAIN_NOT_RIGHT[kind] : PLAIN_UNREADABLE}`;
}

/** The one place a refusal is shaped, so every document fails the same way (§6.2). */
export async function readDocument(kind: DocumentKind, file: FilingFile): Promise<DocumentRead> {
  try {
    return await READERS[kind](file);
  } catch (error) {
    return {
      ok: false,
      code: 'unreadable_document',
      reasons: [refusalSentence(kind, file.name, error as Error)],
    };
  }
}
