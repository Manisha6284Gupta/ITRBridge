import type { DocumentKind } from './record';
import type { FilingFile } from './runFiling';

/**
 * Sorting a mixed drop before anything is read.
 *
 * Two rules hold this together:
 * - The kind is decided by **content**, never by the extension alone. A file renamed by hand is a
 *   real thing people do, and a `.pdf` that is really a spreadsheet must not be sent to the PDF
 *   reader.
 * - A file that cannot be placed is a result with `status: 'unknown'`, never a silent discard. The
 *   plan's rule for this layer is that the person sees a card for every file they dropped.
 */

/** What the screen needs to draw one card. */
export interface BatchFileResult {
  fileName: string;
  detectedKind: DocumentKind | 'unknown';
  /** `duplicate` and `mismatch` are both "do not read this one as a new paper". */
  status: 'ready' | 'duplicate' | 'mismatch' | 'unknown';
  /** One plain line for the card, e.g. "Portal download · PAN ABCPE1234F". */
  summary: string;
  warnings: string[];
  /** Set when this file repeats one already in the batch. */
  duplicateOf?: string;
}

/** The first `n` bytes as text, which is all a heading test needs. */
function headText(bytes: ArrayBuffer, limit = 4000): string {
  const view = new Uint8Array(bytes, 0, Math.min(limit, bytes.byteLength));
  return new TextDecoder().decode(view);
}

function looksJson(text: string): boolean {
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

/** The ITD prefill carries these keys and nothing else does. */
function isPrefillJson(text: string): boolean {
  if (!looksJson(text)) return false;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed === null || typeof parsed !== 'object') return false;
    return (
      'personalInfo' in parsed
      || 'filingStatus' in parsed
      || 'form3cd' in parsed
      || 'itdForm' in parsed
    );
  } catch {
    return false;
  }
}

/**
 * PDF headings, most specific first. A 26AS quotes "section 203AA" while a Form 16 quotes "section
 * 203", so the 26AS test must run first or a 26AS would be read as a salary certificate and its tax
 * credits would land in the wrong schedule.
 */
const PDF_HEADINGS: Array<{ kind: DocumentKind; match: RegExp }> = [
  { kind: '26as', match: /FORM\s*26\s*AS|Annual Tax Statement under section 203AA/i },
  { kind: 'form12bb', match: /FORM\s*(NO\.?\s*)?12\s*BB/i },
  { kind: 'form16', match: /FORM\s*(NO\.?\s*)?16\b|Certificate under section 203/i },
  { kind: 'bankInterest', match: /interest certificate|interest paid certificate/i },
];

/** The portal's AIS export, by its own column names. */
function isAisText(text: string): boolean {
  if (!/description|category|nature/i.test(text)) return false;
  return /value|amount/i.test(text) && text.includes(',');
}

/**
 * The kind of one file, by content. `unknown` means the app will not guess: the person is told the
 * file could not be placed and can say what it is.
 */
export function sniffKind(file: FilingFile): DocumentKind | 'unknown' {
  const bytes = file.bytes;
  const text = headText(bytes);
  if (text.trim() === '') return 'unknown';

  // A zip container is an xlsx; the reader decides which broker it belongs to.
  const magic = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  const isZip = magic.length >= 2 && magic[0] === 0x50 && magic[1] === 0x4b;
  if (isZip) return 'broker';

  if (isPrefillJson(text)) return 'prefill';

  // A real PDF starts `%PDF`, but a text-layer PDF is decoded as prose above, so the headings are
  // tested on the decoded text either way: pdf.js is not needed for a sniff.
  if (isAisText(text)) return 'ais';

  for (const entry of PDF_HEADINGS) {
    if (entry.match.test(text)) return entry.kind;
  }

  return 'unknown';
}

/** A prefill's PAN, so two files can be compared. Nothing else carries one this early. */
function panOf(file: FilingFile): string | undefined {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(file.bytes)) as {
      personalInfo?: { pan?: string };
    };
    return parsed.personalInfo?.pan?.toUpperCase();
  } catch {
    return undefined;
  }
}

/**
 * A fingerprint of the whole file, to catch the same paper dropped twice under two names.
 *
 * It hashes every byte rather than sampling the ends: two different broker workbooks can share their
 * first and last few hundred bytes (the zip container is identical), and treating the second as a
 * duplicate would silently drop a whole broker's trades.
 */
function fingerprint(file: FilingFile): string {
  const view = new Uint8Array(file.bytes);
  // FNV-1a, 32-bit. Cheap, and only used to compare files in one drop, never for security.
  let hash = 0x811c9dc5;
  for (let i = 0; i < view.length; i += 1) {
    hash ^= view[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return `${view.length}:${(hash >>> 0).toString(16)}`;
}

function summaryFor(result: BatchFileResult, pan: string | undefined): string {
  if (result.detectedKind === 'unknown') return 'Could not be placed';
  const label: Record<DocumentKind, string> = {
    form16: 'Form 16',
    prefill: 'Portal download',
    broker: 'Broker file',
    ais: 'AIS',
    '26as': 'Form 26AS',
    deductions: '80C or 80D proofs',
    bankInterest: 'Bank interest certificate',
    form12bb: 'Form 12BB',
  };
  const name = label[result.detectedKind as DocumentKind];
  return pan === undefined ? name : `${name} · PAN ${pan}`;
}

/**
 * Sort a whole drop. One result per file, in the order the person gave them, so the screen can show
 * a card for every one and nothing is quietly missing from the list.
 */
export async function classifyBatch(files: FilingFile[]): Promise<BatchFileResult[]> {
  const seen = new Map<string, string>();
  let firstPan: string | undefined;

  return files.map((file) => {
    const detectedKind = sniffKind(file);
    const pan = detectedKind === 'prefill' ? panOf(file) : undefined;
    const warnings: string[] = [];
    let status: BatchFileResult['status'] = 'ready';
    let duplicateOf: string | undefined;

    if (detectedKind === 'unknown') {
      status = 'unknown';
      warnings.push(`${file.name}: this file could not be placed. Say what it is, or remove it.`);
    } else {
      // The same bytes under two names is the same paper, and reading both would double it.
      const print = `${detectedKind}:${fingerprint(file)}`;
      const earlier = seen.get(print);
      if (earlier !== undefined) {
        status = 'duplicate';
        duplicateOf = earlier;
        warnings.push(`${file.name}: the same paper as ${earlier}. Only one is used.`);
      } else {
        seen.set(print, file.name);
      }

      // A prefill that disagrees with an earlier one cannot be a second paper: one return belongs to
      // one PAN. The first PAN seen is the reference, so the order of the drop does not change the
      // verdict, only which file is reported as the odd one out.
      if (pan !== undefined && status === 'ready') {
        if (firstPan === undefined) firstPan = pan;
        else if (firstPan !== pan) {
          status = 'mismatch';
          warnings.push(
            `${file.name}: this prefill carries PAN ${pan}, but another carries ${firstPan}. One return belongs to one PAN.`,
          );
        }
      }
    }

    const result: BatchFileResult = {
      fileName: file.name,
      detectedKind,
      status,
      summary: '',
      warnings,
      ...(duplicateOf === undefined ? {} : { duplicateOf }),
    };
    return { ...result, summary: summaryFor(result, pan) };
  });
}
