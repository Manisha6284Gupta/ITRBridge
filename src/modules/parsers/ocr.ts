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

/** tesseract.js v7 answers in blocks -> paragraphs -> lines once `blocks` output is switched on. */
interface RecognisedBlock {
  paragraphs: Array<{ lines: Array<{ words: RecognisedWord[] }> }>;
}

interface TesseractResult {
  data: { blocks: RecognisedBlock[] | null };
}

interface TesseractWorker {
  recognize: (
    image: ArrayBuffer | Uint8Array,
    options?: Record<string, unknown>,
    output?: { blocks?: boolean },
  ) => Promise<TesseractResult>;
  terminate: () => Promise<unknown>;
}

interface TesseractModule {
  createWorker: (
    language: string,
    oem?: number,
    options?: Record<string, unknown>,
  ) => Promise<TesseractWorker>;
}

/** True when the bytes start with a known image signature (PNG, JPEG, GIF, WebP). */
export function isImageBytes(buf: ArrayBuffer): boolean {
  const b = new Uint8Array(buf, 0, Math.min(12, buf.byteLength));
  if (b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return true;
  return (
    b.length >= 12
    && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
    && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  );
}

/**
 * Where the engine and language model live. In the browser they are served from
 * this origin at `/ocr/`; under Node (tests, the compile worker) there is no
 * origin, so the same folder is read from disk under `public/ocr/`.
 */
function ocrAssetPath(): string {
  if (typeof window !== 'undefined') return '/ocr';
  const proc = (globalThis as { process?: { cwd?: () => string } }).process;
  return proc?.cwd !== undefined ? `${proc.cwd()}/public/ocr` : '/ocr';
}

/** Pages are rendered at this scale for the letter reader; coordinates are divided back by it. */
export const PDF_RENDER_SCALE = 2;

/** The slice of a canvas this module needs, in the browser and in Node alike. */
interface CanvasLike {
  width: number;
  height: number;
  getContext: (kind: string) => CanvasContextLike | null;
  toBlob?: (callback: (blob: Blob | null) => void, type?: string) => void;
  convertToBlob?: (options?: { type?: string }) => Promise<Blob>;
  toBuffer?: (type: string) => Uint8Array;
}

interface CanvasContextLike {
  fillStyle: string;
  fillRect: (x: number, y: number, w: number, h: number) => void;
}

async function makeCanvas(width: number, height: number): Promise<CanvasLike | null> {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas as unknown as CanvasLike;
  }
  // A dedicated worker has no `document`, but it has OffscreenCanvas.
  const Offscreen = (globalThis as { OffscreenCanvas?: new (w: number, h: number) => CanvasLike }).OffscreenCanvas;
  if (Offscreen !== undefined) return new Offscreen(width, height);
  try {
    // Node only (pdf.js rendering in tests): pdf.js's own optional canvas
    // package. Named through a variable so the browser bundler cannot resolve
    // or ship a native Node module it can never load (a literal import here
    // makes the production build fail on the .node binary).
    const spec = '@napi-rs/canvas';
    const mod = (await import(/* @vite-ignore */ spec)) as {
      createCanvas: (w: number, h: number) => CanvasLike;
    };
    return mod.createCanvas(width, height);
  } catch {
    return null;
  }
}

async function canvasToBytes(canvas: CanvasLike): Promise<ArrayBuffer> {
  if (typeof canvas.convertToBlob === 'function') {
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return blob.arrayBuffer();
  }
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob?.(resolve, 'image/png'));
    if (blob === null) throw new Error('OCR: the rendered page could not be turned into an image.');
    return blob.arrayBuffer();
  }
  const png = canvas.toBuffer?.('image/png');
  if (png === undefined) throw new Error('OCR: the rendered page could not be turned into an image.');
  return png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer;
}

/**
 * Renders PDF pages to PNG rasters, at twice the printed size so the letter
 * reader gets text it can actually read. `pages` limits the render to the
 * given 1-based pages (a mixed copy only renders its image-only pages);
 * without it every page is rendered. Returns one image per rendered page, in
 * the order asked; an empty array when no canvas is available in this
 * environment (the caller then keeps the text-layer result, exactly as before).
 */
export async function renderPdfPagesToImages(
  buf: ArrayBuffer,
  pages?: readonly number[],
): Promise<ArrayBuffer[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const inWorker = typeof globalThis !== 'undefined' && 'WorkerGlobalScope' in globalThis;
  if ((typeof window !== 'undefined' || inWorker) && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.mjs',
      import.meta.url,
    ).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const wanted = pages ?? Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const images: ArrayBuffer[] = [];
  for (const pageNo of wanted) {
    if (pageNo < 1 || pageNo > doc.numPages) continue;
    const page = await doc.getPage(pageNo);
    const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
    const canvas = await makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    if (canvas === null) return [];
    const context = canvas.getContext('2d');
    if (context === null) return [];
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas: canvas as never, canvasContext: context as never, viewport }).promise;
    images.push(await canvasToBytes(canvas));
  }
  return images;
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

  const assets = ocrAssetPath();
  const worker = await tesseract.createWorker('eng', 1, {
    langPath: assets,
    corePath: assets,
    // In the browser the worker script itself must also come from this origin:
    // tesseract.js otherwise defaults to fetching it from a CDN, which would
    // break the local-only rule before a single word is read. Under Node the
    // package default (a local worker file) is correct and stays.
    ...(typeof window !== 'undefined' ? { workerPath: `${assets}/tesseract.worker.min.js` } : {}),
    // The language model is shipped gzipped because it is 2.8 MB; the engine unpacks it itself.
    gzip: true,
    cacheMethod: 'none',
  });

  try {
    // Word boxes are the `blocks` output; tesseract.js v7 leaves it off by default.
    const result = await worker.recognize(new Uint8Array(bytes), {}, { blocks: true });
    const words: OcrWord[] = [];
    for (const block of result.data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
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
    }
    return wordsToLines(words);
  } finally {
    // A worker left alive holds its 2.7 MB of WebAssembly for the life of the tab.
    await worker.terminate();
  }
}
