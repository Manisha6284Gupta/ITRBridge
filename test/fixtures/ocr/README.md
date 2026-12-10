# Synthetic OCR fixtures (made up, not taxpayer data)

These files were drawn by a script (black text on white, Arial) and exist
only to prove that scanned/image input reaches the letter reader (OCR) and
then the parsers. They are not real documents and never evidence of coverage.

| File | What it prints | Used by |
|---|---|---|
| `synthetic-26as-scanned.pdf` | `FORM 26AS`, `Assessment Year 2026-27`, `PART A`, one TDS row `ABCD12345F ACME PVT LTD 192 10000.00` — embedded as the page's only content (a JPEG image), so the PDF has no text layer | scanned-PDF tests |
| `synthetic-26as.png` | The same 26AS page as a standalone PNG image | standalone-image tests |
| `synthetic-deduction-receipt.png` | `Section 80C`, `Amount 150000.00`, `Policy No: LIC-12345` | standalone-image tests |
| `synthetic-ais.png` | `Savings bank interest 12500.00` | AIS image routing test |
| `synthetic-two-receipts-scanned.pdf` | Page 1 `Section 80C` / `Amount 100000.00`, page 2 `Section 80D` / `Amount 50000.00` — both pages image-only | multi-page scanned test |
| `synthetic-blank.png` | A blank white image (nothing printed) | loud-refusal test |

To remake them: draw the same lines on a canvas, save PNGs, and embed the JPEG
of the 26AS page as a `/DCTDecode` image XObject in a one-page PDF.
