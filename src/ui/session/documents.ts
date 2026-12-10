import { DOCUMENTS, isSkipped } from './record';
import type {
  AisSlot,
  BankInterestSlot,
  BrokerSlot,
  DeductionsSlot,
  DocumentKind,
  DocumentSlots,
  Form12bbSlot,
  Form16Slot,
  PrefillSlot,
  Statement26asSlot,
} from './record';
import type { FilingFile } from './runFiling';
import type { SessionState } from './store';
import type { Statement26asResult } from '../../modules/parsers/statement26as';
import type { ProofResult } from '../../modules/parsers/deductionProof';
import type { Form12BBSummary } from '../../modules/parsers/form12bb';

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
    case 'ais':
      return (slot as AisSlot).rows.length;
    case '26as': {
      const result = (slot as Statement26asSlot).result as Statement26asResult;
      return (
        result.salaryTds.length
        + result.otherTds.length
        + result.tcs.length
        + result.advance.length
        + result.selfAssessment.length
      );
    }
    case 'deductions': {
      // Only the receipts that produced a figure count; a section we could not place is not a figure.
      return ((slot as DeductionsSlot).proofs as ProofResult[]).filter(
        (proof) => proof.amount !== undefined,
      ).length;
    }
    case 'bankInterest':
      return (slot as BankInterestSlot).rows.length;
    case 'form12bb': {
      // A declaration that named neither figure told us nothing, so it is not counted as one.
      const summary = (slot as Form12bbSlot).summary as Form12BBSummary;
      return [summary.rentPaid, summary.homeLoanInterest].filter(
        (value) => value !== undefined,
      ).length;
    }
  }
}

/** What one read file produces. The caller appends it to a list, or replaces a single slot. */
export type SlotValue =
  | Form16Slot
  | PrefillSlot
  | BrokerSlot
  | AisSlot
  | Statement26asSlot
  | DeductionsSlot
  | BankInterestSlot
  | Form12bbSlot;

export type DocumentRead =
  | { ok: true; slot: SlotValue; warnings: string[]; seeded?: number }
  | { ok: false; code: string; reasons: string[] };

/** The kinds that already hold a file, so a second upload of the same paper is not offered. */
export function addedDocuments(documents: DocumentSlots): DocumentKind[] {
  return DOCUMENTS.map((spec) => spec.id).filter((kind) => {
    const slot = documents[kind];
    return slot !== undefined && (Array.isArray(slot) ? slot.length > 0 : true);
  });
}

/** How many files each kind holds. A kind holding nothing is left out, so a count of 0 never shows. */
export function documentCounts(session: SessionState): Partial<Record<DocumentKind, number>> {
  const counts: Partial<Record<DocumentKind, number>> = {};
  for (const spec of DOCUMENTS) {
    const slot = session.documents[spec.id];
    if (slot === undefined) continue;
    const count = Array.isArray(slot) ? slot.length : 1;
    if (count > 0) counts[spec.id] = count;
  }
  return counts;
}

/** True once any paper has been read, which is what the papers screen needs to know. */
export function hasAnyDocument(session: SessionState): boolean {
  return addedDocuments(session.documents).length > 0;
}

/**
 * Drop one file. A kind that holds a list loses only that entry; a single-file kind loses the slot
 * itself, because leaving an empty object behind would read as a paper that was read.
 */
export function removeDocument(
  documents: DocumentSlots,
  kind: DocumentKind,
  index: number,
): DocumentSlots {
  const slot = documents[kind];
  if (slot === undefined) return documents;

  if (!Array.isArray(slot)) {
    return index === 0 ? { ...documents, [kind]: undefined } : documents;
  }
  if (index < 0 || index >= slot.length) return documents;

  const rest = slot.filter((_entry, position) => position !== index);
  return { ...documents, [kind]: rest.length === 0 ? undefined : rest };
}

/**
 * Move a file that was classified wrongly. The slot's own contents are kept as they are: a person
 * correcting a mistaken kind does not expect the figures to be read again.
 */
export function setDocumentKind(
  documents: DocumentSlots,
  from: DocumentKind,
  index: number,
  to: DocumentKind,
): DocumentSlots {
  if (from === to) return documents;
  const slot = documents[from];
  if (slot === undefined) return documents;

  const moving = Array.isArray(slot) ? slot[index] : index === 0 ? slot : undefined;
  if (moving === undefined) return documents;

  const without = removeDocument(documents, from, index);
  const target = without[to];
  const moved =
    target === undefined
      ? Array.isArray(slot)
        ? [moving]
        : moving
      : Array.isArray(target)
        ? [...target, moving]
        : // The destination holds one file of its own kind. Two papers of a single-file kind cannot
          // both live under one key, so the newcomer joins as a list and the record keeps both.
          [target, moving];

  return { ...without, [to]: moved };
}

/**
 * These papers now live in the answers; the raw slots must not be counted a second time.
 * Deduction proofs stay: their figures are already the answers, but the numbers printed on
 * them are the only source of the 80C/80D detail rows, which answers.ts composes at compile.
 */
export function withoutSeededPapers(documents: DocumentSlots): DocumentSlots {
  return {
    ...documents,
    form16: undefined,
    prefill: undefined,
    broker: undefined,
    ais: undefined,
    '26as': undefined,
    bankInterest: undefined,
    form12bb: undefined,
  };
}

/**
 * The first document that still needs an answer, in the order the data gives. Filled and skipped
 * documents are done; a deferred one is passed over for this pass and offered again next time, which
 * is what makes "not now" different from "I do not have this".
 *
 * A record whose papers loop was already finished keeps it finished. The facts page is answered only
 * after the loop, so `factsAnswered` marks a finished loop; once it is set, a kind added in a later
 * version must not send the person back to be asked for a paper the app could not ask for then.
 */
export function nextDocument(state: SessionState, includeDeferred = false): DocumentKind | null {
  const loopFinished = state.confirmed.factsAnswered;
  for (const spec of DOCUMENTS) {
    const kind = spec.id;
    if (isSkipped(state, kind)) continue;
    if (!includeDeferred && state.confirmed.documentsDeferred.includes(kind)) continue;
    const slot = state.documents[kind as keyof DocumentSlots];
    if (slot !== undefined && (Array.isArray(slot) ? slot.length > 0 : true)) continue;
    if (loopFinished) continue;
    return kind;
  }
  return null;
}

/**
 * One reader per document, keyed by the same ids the data file uses. Each is loaded lazily: xlsx and
 * pdf.js are the reason runFiling is already behind a dynamic import, and a static import here would
 * drag them back into the first paint of `/app` (D47).
 *
 * Batch 4 adds `26as`, batch 5 adds `deductions` — one entry each, and the screen, the record and the
 * data file need no change beyond the places the kind is named by type.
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

  ais: async (file): Promise<DocumentRead> => {
    const { aisFromCsv, aisFromJson, aisFromLines } = await import('../../modules/parsers/ais');

    // Decided by content, never by the extension alone, so a misnamed file still reads. A PDF is
    // checked first: its bytes begin `%PDF` and its body is full of commas, so a comma test would
    // send every real AIS to the CSV reader and return zero rows.
    const head = new Uint8Array(file.bytes, 0, Math.min(4, file.bytes.byteLength));
    const isPdf =
      head.length === 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    const text = new TextDecoder().decode(file.bytes);
    const trimmed = text.trimStart();

    let result;
    // Lines by the letter reader carry a confirm warning (§ loud failure): a
    // misread digit looks exactly like a true one.
    const fromLines = async () => {
      const { OCR_CONFIRM_WARNING, readLinesDetailed } = await import('../../modules/parsers/form16');
      const detailed = await readLinesDetailed(file.bytes);
      const read = aisFromLines(detailed.lines);
      if (detailed.viaOcr && read.rows.length > 0) read.warnings.push(OCR_CONFIRM_WARNING);
      return read;
    };
    // A photo of an AIS is read by the letter reader first: its bytes decoded as
    // text are full of commas, so the CSV test below would claim it and read nothing.
    const { isImageBytes } = await import('../../modules/parsers/ocr');
    if (isImageBytes(file.bytes)) {
      result = await fromLines();
    } else if (isPdf) {
      result = await fromLines();
    } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      result = aisFromJson(JSON.parse(text));
    } else if (text.includes(',')) {
      result = aisFromCsv(text);
    } else {
      result = await fromLines();
    }

    // A zero-row read is a refusal, not a receipt: showing "Read 0 figures" for a successful read was
    // never honest (see the note above `figuresIn`). The parser's own warning says what was missing.
    if (result.rows.length === 0) {
      return {
        ok: false,
        code: 'unreadable_document',
        reasons: [`${file.name}: ${result.warnings[0] ?? PLAIN_NOT_RIGHT.ais}`],
      };
    }

    return {
      ok: true,
      slot: { name: file.name, rows: result.rows, warnings: result.warnings },
      warnings: result.warnings,
    };
  },

  '26as': async (file): Promise<DocumentRead> => {
    const { OCR_CONFIRM_WARNING, readLinesDetailed } = await import('../../modules/parsers/form16');
    const { parse26as } = await import('../../modules/parsers/statement26as');
    const detailed = await readLinesDetailed(file.bytes);
    const result = parse26as(detailed.lines);
    if (detailed.viaOcr) result.warnings.push(OCR_CONFIRM_WARNING);

    // A 26AS with nothing placed is a refusal, not a receipt for nothing: a person whose tax paid is
    // visible on a paper must never be told "Read 0 figures" (see `figuresIn`).
    const placed =
      result.salaryTds.length
      + result.otherTds.length
      + result.tcs.length
      + result.advance.length
      + result.selfAssessment.length;
    if (placed === 0) {
      return {
        ok: false,
        code: 'unreadable_document',
        reasons: [`${file.name}: ${result.warnings[0] ?? PLAIN_NOT_RIGHT['26as']}`],
      };
    }

    return {
      ok: true,
      slot: { name: file.name, result, warnings: result.warnings },
      warnings: result.warnings,
    };
  },

  deductions: async (file): Promise<DocumentRead> => {
    const { OCR_CONFIRM_WARNING, readLinesDetailed } = await import('../../modules/parsers/form16');
    const { parseDeductionProof } = await import('../../modules/parsers/deductionProof');
    const detailed = await readLinesDetailed(file.bytes);
    const proofs = parseDeductionProof(detailed.lines);

    if (proofs.length === 0) {
      return {
        ok: false,
        code: 'unreadable_document',
        reasons: [`${file.name}: ${PLAIN_NOT_RIGHT.deductions}`],
      };
    }

    // Every receipt is kept, including one we could not place: it carries its own warning, and the
    // person is asked about it rather than the row being dropped.
    const warnings = proofs.flatMap((proof) => proof.warnings);
    if (detailed.viaOcr) warnings.push(OCR_CONFIRM_WARNING);
    return {
      ok: true,
      slot: {
        name: file.name,
        proofs,
        warnings,
      },
      warnings,
    };
  },

  bankInterest: async (file): Promise<DocumentRead> => {
    const { parseBankInterestPdf } = await import('../../modules/parsers/bankInterest');
    const result = await parseBankInterestPdf(file.bytes);

    // A certificate with no interest row is a refusal: "Read 0 figures" for a successful read was
    // never honest, and the person would rather be told the file could not be read.
    if (result.rows.length === 0) {
      return {
        ok: false,
        code: 'unreadable_document',
        reasons: [`${file.name}: ${result.warnings[0] ?? PLAIN_NOT_RIGHT.bankInterest}`],
      };
    }

    return {
      ok: true,
      slot: { name: file.name, rows: result.rows, warnings: result.warnings },
      warnings: result.warnings,
    };
  },

  form12bb: async (file): Promise<DocumentRead> => {
    const { parseForm12bb } = await import('../../modules/parsers/form12bb');
    const summary = await parseForm12bb(file.bytes);

    // A declaration that named neither figure is not a declaration we can use.
    if (summary.rentPaid === undefined && summary.homeLoanInterest === undefined) {
      return {
        ok: false,
        code: 'unreadable_document',
        reasons: [`${file.name}: ${PLAIN_NOT_RIGHT.form12bb}`],
      };
    }

    return {
      ok: true,
      slot: { name: file.name, summary, warnings: summary.warnings },
      warnings: summary.warnings,
    };
  },
};

/** §6.2's three cases — close enough to separate detection from unreadability honestly. */
const PLAIN_NOT_RIGHT: Record<DocumentKind, string> = {
  form16: 'This does not look like a Form 16. It may be a different document, or one from another year.',
  prefill: 'This does not look like a portal prefill file. It may be a different document, or one from another year.',
  broker: 'This does not look like a broker statement. It may be a different document, or one from another broker.',
  ais: 'This does not look like an AIS. It may be a different document, or one from another year.',
  '26as': 'This does not look like a Form 26AS. It may be a different document, or one from another year.',
  deductions:
    'This does not look like an 80C or 80D receipt. It may be a different document, or one from another year.',
  bankInterest:
    'This does not look like a bank interest certificate. It may be a different document, or one from another year.',
  form12bb:
    'This does not look like a Form 12BB declaration. It may be a different document, or one from another year.',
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
