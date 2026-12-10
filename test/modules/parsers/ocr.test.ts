import { describe, expect, it } from 'vitest';
import { isImageBytes, wordsToLines, type OcrWord } from '../../../src/modules/parsers/ocr';

const word = (text: string, left: number, top: number, height = 20): OcrWord => ({
  text,
  left,
  top,
  width: text.length * 10,
  height,
});

describe('wordsToLines', () => {
  it('puts words printed on one row into one line, left to right', () => {
    // Deliberately out of order: tesseract's own order is not guaranteed to be left to right.
    const lines = wordsToLines([
      word('Systems', 120, 100),
      word('Acme', 20, 101),
      word('Ltd', 240, 99),
    ]);

    expect(lines).toHaveLength(1);
    expect(lines[0].cells.map((cell) => cell.text)).toEqual(['Acme', 'Systems', 'Ltd']);
    expect(lines[0].cells.map((cell) => cell.x)).toEqual([20, 120, 240]);
  });

  it('keeps rows apart when the text is a full line height apart', () => {
    const lines = wordsToLines([word('First', 20, 100), word('Second', 20, 140)]);

    expect(lines).toHaveLength(2);
    expect(lines[0].cells[0].text).toBe('First');
    expect(lines[1].cells[0].text).toBe('Second');
  });

  it('reads top to bottom, whatever order the words arrive in', () => {
    const lines = wordsToLines([
      word('bottom', 20, 300),
      word('top', 20, 100),
      word('middle', 20, 200),
    ]);

    expect(lines.map((line) => line.cells[0].text)).toEqual(['top', 'middle', 'bottom']);
  });

  it('does not split a row when one word sits a few pixels low, as a scan does', () => {
    // 4 px on a 20 px line: a real wobble from a phone held slightly crooked.
    const lines = wordsToLines([word('Name', 20, 100), word('Ravi', 100, 104)]);

    expect(lines).toHaveLength(1);
    expect(lines[0].cells.map((cell) => cell.text)).toEqual(['Name', 'Ravi']);
  });

  it('uses the height of the text, not a fixed number, so a larger scan still groups', () => {
    // A 300 dpi scan: lines are ~40 px apart, which a fixed tolerance of 3 would split into words.
    const lines = wordsToLines([
      word('Assessment', 20, 100, 40),
      word('Year', 300, 102, 40),
      word('2026-27', 20, 145, 40),
    ]);

    expect(lines).toHaveLength(2);
    expect(lines[0].cells.map((cell) => cell.text)).toEqual(['Assessment', 'Year']);
    expect(lines[1].cells.map((cell) => cell.text)).toEqual(['2026-27']);
  });

  it('marks every line as page one, so a photo is never read as several receipts', () => {
    const lines = wordsToLines([word('a', 20, 100), word('b', 20, 200)]);
    expect(lines.every((line) => line.page === 1)).toBe(true);
  });

  it('drops blank words and returns nothing for an empty read', () => {
    expect(wordsToLines([])).toEqual([]);
    expect(wordsToLines([word('   ', 20, 100)])).toEqual([]);
  });
});

describe('isImageBytes', () => {
  const bytes = (head: number[]): ArrayBuffer => new Uint8Array(head).buffer as ArrayBuffer;

  it('recognises the image signatures a photo or scan starts with', () => {
    expect(isImageBytes(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe(true); // PNG
    expect(isImageBytes(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe(true); // JPEG
    expect(isImageBytes(bytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(true); // GIF89a
    expect(isImageBytes(bytes([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe(true); // WebP
  });

  it('does not claim a PDF, a workbook or plain bytes', () => {
    expect(isImageBytes(bytes([0x25, 0x50, 0x44, 0x46]))).toBe(false); // %PDF
    expect(isImageBytes(bytes([0x50, 0x4b, 0x03, 0x04]))).toBe(false); // zip / xlsx
    expect(isImageBytes(new ArrayBuffer(0))).toBe(false);
  });
});
