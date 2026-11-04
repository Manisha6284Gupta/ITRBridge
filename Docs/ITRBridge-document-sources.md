# Input-document sources (research note, 2026-10-23)

This note records what each requested document actually is, whether a public sample exists, and the
sample/masking policy. It is evidence, not law; the plan owns behaviour.

## "Form 12" — finding

- The official **Form 12** on the Income Tax Department site is a statutory reporting form used by a
  prescribed authority for an approved fund/institution — **not a document an individual taxpayer files or
  supplies**. Source: https://www.incometaxindia.gov.in/documents/d/guest/fn-12
- The employee declaration that contains HRA, LTA, home-loan interest and Chapter VI-A claims is **Form
  12BB** (see rule 26C). Under the Income Tax Act 2025 it is **Form No. 124**.
  Source: https://www.incometaxindia.gov.in/documents/d/guest/form-124-faqs
- Decision (plan Task 14): when the founder says "Form 12", the product supports **Form 12BB / Form 124**;
  the official Form 12 is out of scope.

## AIS (Annual Information Statement)

- Official help: https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/ais-annual-information-statement
  and FAQ: https://www.incometax.gov.in/iec/foportal/ais-faq
- AIS is downloaded **after taxpayer login** in PDF, JSON and CSV. The JSON may be encrypted for the AIS
  utility. No public real AIS sample exists; a redacted copy from the founder (or a future logged-in test
  fixture) is required before the parser can be pinned against a real file.
- Form 26AS is the older tax-credit statement; the 2025 Act renames/consolidates statements (Form 168
  references appear in current guidance). Treat 26AS/AIS as the same input family; confirm the exact file
  with the founder before 14C.

## Bank / FD / home-loan interest certificates

- Banks issue these from net banking / branch after login (SBI, HDFC, Indian Bank, etc.); layouts differ per
  bank and product. Public blank formats are available; public **filled** certificates are usually personal
  data and are not safely downloadable.
- Downloaded public formats (blank, no personal data):
  - Form 12BB: https://www.icar-crida.res.in/assets_c/files/Forms/Form-12BB.pdf
  - Term-loan interest certificate format (Gujarat government):
    https://dstpolicy.gujarat.gov.in/public/assets/btpolicy/document/Format%20for%20Term%20Loan%20Interest%20Certificate.pdf
- Reference pages (login-gated issuance, no public sample):
  - https://sbi.bank.in/web/personal-banking/deposit-interest-certificate
  - https://www.hdfc.bank.in/xpressway/insta-services/interest-certificate
  - https://apps.indianbank.in/ibintcer

## NSE equity names and ISINs (2026-11-05)

- Purpose: the ITR-2 share schedule needs an ISIN per row, and the app may **never ask a person for
  one** (`Docs/ITRBridge-deferred.md` D1/D53). This list is the lookup source.
- Source: https://raw.githubusercontent.com/bhavansh/isin-database/main/csv-data/equity.csv — a
  third-party mirror of NSE's "Securities available for Equity segment" file.
- Fetched: 2026-11-05. Raw copy kept at `Research/securities/nse-equity-2026-11-05.csv`.
  SHA-256: `3cada1088344cf16b9de178435ff0c277ea34e9de83cc48a9b968bc77b7eac19`.
  1,950 lines (header + 1,949 securities with a valid 12-character ISIN).
- Derived app data: `data/ui/securities.en.json` — `symbol`, `name`, `isin`, sorted by name.
- **Refreshing it:** drop the new NSE CSV into `Research/securities/` and run
  `npm run securities:build -- Research/securities/<file>.csv`. New listings and renames are picked up
  from the file; the app itself is never edited to add a security.
- **Licence not stated by the mirror.** NSE's own terms govern the underlying list. Treat this as
  unverified for redistribution until the founder confirms it; the app must keep the file local like
  the other data, never fetch it at runtime.

## Sample policy

1. Prefer real, publicly hosted samples (like the two Form 16 fixtures); record URL + SHA-256.
2. Never generate a Form 16 PDF.
3. For other documents, a filled real sample may be masked with PyMuPDF (names, PAN/TAN, account numbers,
   addresses) before it enters the repo. Record what was masked.
4. If no real filled sample exists, use the official blank format for layout/anchors and synthetic line
   tests for values; the parser must degrade to user confirmation, never invent missing values.
5. No AI/OCR in v1: PDF text extraction only; images/unmatched layouts fall back to manual entry.
