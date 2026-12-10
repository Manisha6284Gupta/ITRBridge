import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The OCR assets are served from this app's own origin, because the zero-network rule forbids a CDN
 * and the product reads papers on the device. They are large, so they are pinned here: a new build
 * that quietly doubles them is a change somebody has to make on purpose.
 *
 * Measured 2026-11-25:
 *   eng.traineddata.gz            2.82 MB  (the quantised model, not the 10.4 MB full one)
 *   tesseract-core-simd-lstm.wasm 2.73 MB
 *   tesseract-core-simd-lstm.wasm.js 3.72 MB
 */
const CAP_MB = 10;

const OCR_DIR = join(process.cwd(), 'public/ocr');

function totalMb(): number {
  return readdirSync(OCR_DIR).reduce((sum, name) => sum + statSync(join(OCR_DIR, name)).size, 0) / (1024 * 1024);
}

describe('the OCR assets', () => {
  it('are present on our own origin, not fetched from a CDN', () => {
    const names = readdirSync(OCR_DIR);
    expect(names).toContain('eng.traineddata.gz');
    expect(names.some((name) => name.endsWith('.wasm'))).toBe(true);
    // The worker script too: without it the browser build defaults to a CDN copy.
    expect(names).toContain('tesseract.worker.min.js');
  });

  it('stay under the pinned cap, so a heavier build is a deliberate change', () => {
    expect(totalMb()).toBeLessThanOrEqual(CAP_MB);
  });
});
