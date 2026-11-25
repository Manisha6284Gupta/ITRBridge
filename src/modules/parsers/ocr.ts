import type { Cell, Line } from './form16';

/**
 * Photographs and scans, read locally. Nothing leaves the device: the engine and the language model
 * are served from `public/ocr/` on this app's own origin, which the zero-network check requires.
 *
 * The work here is turning recognised words into the same `Line[]` the PDF reader produces, so every
 * parser that already reads a PDF reads a photo with no change at all.
 *
 * A `Line` groups the words printed on one row. The PDF reader can use a fixed 3-unit tolerance
 * because its coordinates are PDF points. A photo has none of that: its coordinates are pixels, its
 * resolution is unknown, and its origin is the top left, not the bottom left. So the tolerance here
 * is derived from the height of the text actually seen, never guessed from a number that belongs to a
 * different coordinate system.
 */

/** One recognised word, with the box tesseract reports for it, in image pixels. */
export interface OcrWord {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Words whose baselines sit within half a line height of each other are on the same printed row.
 * The middle of a word's box is a steadier anchor than its top, because tall letters and low ones
 * share a baseline but not a top edge.
 */
const ROW_TOLERANCE = 0.5;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * Words to printed rows. Pure, so the grouping can be tested without a browser or a model.
 *
 * Lines come back in reading order, top to bottom, and every line is on page 1: the callers treat a
 * page as a receipt boundary (`parseDeductionProof`), so a photo must not look like several pages.
 */
export function wordsToLines(words: OcrWord[]): Line[] {
  const kept = words.filter((word) => word.text.trim() !== '');
  if (kept.length === 0) return [];

  // A photo has one text size, so the median height is the line height. Words far larger or smaller
  // are a letterhead or a footnote, and including them would move the median and break the grouping.
  const height = median(kept.map((word) => word.height));
  const tolerance = Math.max(1, height * ROW_TOLERANCE);

  const rows: Array<{ y: number; words: OcrWord[] }> = [];
  for (const word of kept) {
    const centre = word.top + word.height / 2;
    const row = rows.find((entry) => Math.abs(entry.y - centre) <= tolerance);
    if (row) {
      row.words.push(word);
      // Drift correction: a long line of words should not walk away from its first word.
      row.y = (row.y * (row.words.length - 1) + centre) / row.words.length;
    } else {
      rows.push({ y: centre, words: [word] });
    }
  }

  rows.sort((a, b) => a.y - b.y);

  return rows.map((row) => {
    const cells: Cell[] = [...row.words]
      .sort((a, b) => a.left - b.left)
      .map((word) => ({ x: word.left, text: word.text.trim() }));
    return { page: 1, y: row.y, cells };
  });
}

/** The engine's own types, kept loose so this module does not pin a tesseract version in its API. */
interface RecognisedWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface RecognisedPage {
  width: number;
  height: number;
  lines: Array<{ words: RecognisedWord[] }>;
}

interface TesseractResult {
  data: { pages: RecognisedPage[] };
}

interface TesseractWorker {
  recognize: (image: ArrayBuffer | Uint8Array) => Promise<TesseractResult>;
  terminate: () => Promise<unknown>;
}

interface TesseractModule {
  createWorker: (
    language: string,
    oem?: number,
    options?: Record<string, unknown>,
  ) => Promise<TesseractWorker>;
}

/**
 * Reads an image into rows of words, fully on this device.
 *
 * Everything the engine needs is named explicitly rather than downloaded: the language model and the
 * WebAssembly build are both served from `/ocr/`, so the zero-network rule holds and the 9 MB is paid
 * once, here, by the person who actually brought a photo.
 */
export async function imagesToLines(bytes: ArrayBuffer): Promise<Line[]> {
  const tesseract = (await import('tesseract.js')) as unknown as TesseractModule;

  const worker = await tesseract.createWorker('eng', 1, {
    langPath: '/ocr',
    corePath: '/ocr',
    // The language model is shipped gzipped because it is 2.8 MB; the engine unpacks it itself.
    gzip: true,
    cacheMethod: 'none',
  });

  try {
    const result = await worker.recognize(bytes);
    const words: OcrWord[] = [];
    for (const page of result.data.pages) {
      for (const line of page.lines) {
        for (const word of line.words) {
          words.push({
            text: word.text,
            left: word.bbox.x0,
            top: word.bbox.y0,
            width: word.bbox.x1 - word.bbox.x0,
            height: word.bbox.y1 - word.bbox.y0,
          });
        }
      }
    }
    return wordsToLines(words);
  } finally {
    // A worker left alive holds its 2.7 MB of WebAssembly for the life of the tab.
    await worker.terminate();
  }
}
