# Report 2 — field format and UI/UX audit (U002 + U003)

This is the delta over the U001 compliance report. It adds a field-format matrix
and a browser UI/UX audit, re-checks both against U001, and removes duplicates.
Read-only: no source, test, data or config file was edited; nothing was
committed.

## What this adds

U001 checked the saved answers against the ITR JSON schemas. This second audit
asks two different questions:

- **U002 — format:** does each field's UI check match the schema's regex, length,
  enum, date bound, range and unit, and does a bad value reach the filed JSON?
- **U003 — behaviour:** does the real desktop and phone screen load, stay usable,
  validate, keep the person's work, and expose the review, fix, manual-review,
  download and seal paths?

Detailed outputs: `FORMAT-MATRIX.md` (with `FORMAT-1.md` and `FORMAT-2.md`),
`UIUX-AUDIT.md` (with `UX-1.md` and `UX-2.md`). Evidence screenshots are under
`status/audit-ui/shots/`; scratch scripts are under `status/audit-ui/scratch/`.

## Counts

| Source | New findings | Must fix / blocking | High | Medium | Low |
|---|---:|---:|---:|---:|---:|
| U001 (accepted, unchanged) | 25 | 17 must fix | — | — | — |
| U002 format | 15 | 0 | 0 | 7 | 8 |
| U003 UI/UX | 16 | 0 | 5 | 8 | 3 |
| **New in U002 + U003** | **31** | **0** | **5** | **15** | **11** |

U001's 25 findings are unchanged and none is withdrawn. The U002 and U003 files
keep 52 duplicate entries (43 field rows plus 9 grouped entries) and six browser
behaviours as U001 duplicates; they are not counted again. The combined open list
is 56 findings.

## Per-page delta

| Page | U001 status | U002 new | U003 new |
|---|---|---|---|
| start | partial (F23) | — | M5 |
| resume | compliant | — | M5, M6 |
| facts / questions | partial (F10) | F1-4 house count | M5, M7 |
| details | partial (F11, F12) | F1-1 mobile, F1-2 PIN, F1-3 address lengths, F1-5 bank label | M5, M8 |
| documents (single) | not compliant (F6, F7) | — | prefill receipt not kept, 504 limits; F6/F7 duplicate |
| documents (batch) | not compliant (F6, F7) | — | UX1-3; F7 duplicate; F6 not re-tested |
| extraction / dropHero / docGuides | not applicable | — | unreachable |
| salary | not compliant (F4, F5) | P-6 long names | M5 |
| house | compliant for asked fields | P-9 address 50 vs 200 | M5; desktop not reached |
| other | compliant | — | UX1-6 row remove; M5 |
| shares | not compliant (F3) | P-4 date order | M5; desktop not reached |
| losses | partial (F13) | — | M5; desktop not reached |
| business | partial (F15, F17) | P-7 trade name | M5; desktop not reached |
| savings | not compliant (F2, F14, F16, F19, F20) | P-3 80E account, P-5 80G bounds, P-10 UDID | UX1-2 form before question, UX1-5 Yes/blank, M3 phone choice, M5 |
| paid | not compliant (F1, F24) | P-1 date, P-2 BSR/serial, P-8 year list | M5 |
| regimeCompare | partial (C12) | — | pass |
| review | partial (F21, F22) | — | M1 phone figures; F21/F22 duplicate |
| fixThese | partial (F8, F12) | — | M2 phone overlap |
| manualReview | compliant | — | UX1-4 raw load failure, UX1-7 step label |
| downloadGuide / Your file | compliant for covered cases | — | UX1-1 delete no confirm, M4 phone cards, M5 |
| export / seal | compliant for covered cases | — | D10 seal target duplicate |

## Findings

### Must fix — new (all high)

1. **UX1-1 — “Delete my data” wipes the whole filing with one click, with no confirmation.**
   Your file (`downloadGuide`), `.guide__delete` (`downloadGuide/index.tsx:186-192`
   calls `deleteAllMyData()` directly). One click deletes the IndexedDB record
   and leaves a dead-end “deleted” page until reload. Smallest fix: reuse the
   “Start over” confirm dialog; delete only on confirm; then go to start.
   Evidence: `shots/ux1-f2-deleted.png`, `ux1-f2-download.png`.

2. **UX1-2 — The 80G donation form is shown before the donation question is answered.**
   Savings, `data-field="donations"`. The row has seven required stars while
   `savingsHasDonations` is unanswered. Cause: the `rows` branch in
   `src/ui/session/sections.ts:255-293` returns before `visibleWhen` is parsed or
   copied. Smallest fix: parse the condition before the rows branch and add the
   no-question test. Evidence: `shots/ux1-f2-savings.png`.

3. **M3 — “50% with approval” donation cannot be chosen on a phone.**
   Savings, 390x844. The fourth option runs from x=334 to x=429 against a 390 px
   screen; the group does not scroll; a tap on the sliver hits the card. Smallest
   fix: let `.pill-select` wrap at phone width. Evidence:
   `shots/ux2-savings-donation-kind.png`.

4. **M1 — Review hides the tax figures on a phone.**
   Review, 390x844 (also 320x640, 720x450, dark). The ring chart keeps a 220 px
   column, the five figures are squeezed to about 106 px, values read “₹12,0…”,
   and the page is 413 px wide. Smallest fix: one-column `.review__hero` in the
   existing phone media block. Evidence: `shots/ux2-review-top.png`.

5. **M2 — “Fix this now” covers the warning it belongs to.**
   Fix these, 390x844. The 113x34 button starts at x=207 and covers the right
   34 px of every line; “Salary 17(1)” reads “Salary 17(”. Smallest fix: put the
   button on its own row at phone width. Evidence:
   `shots/ux2-fix-these-overlap.png`.

### Should fix — new (medium)

- **U002:** P-2 (a mistyped BSR code or challan serial drops the whole tax
  credit), P-4 (a share sale dated before its purchase is taxed as short-term),
  F1-1 (leading-zero mobile passes the screen, then L1 fails on a required
  field), F1-2 (leading-zero PIN passes, then the return goes out without a
  PIN), P-1 (challan date before 2025-04-01 accepted), P-3 (80E account 20/pattern
  unguarded), F1-4 (house count 999 renders 999 cards).
- **U003:** UX1-3 (batch card says “Say what it is, or remove it” but offers
  neither), UX1-4 (raw module/load failure on manual review, no retry), UX1-5
  (“Yes” with no amount silently claims nothing), UX1-6 (filled row removed with
  no confirmation), M4 (three import cards cut off on a phone), M5 (many controls
  below 44 px), M6 (dark-theme Continue and saved rows below 4.5:1), M7
  (answering a question drops focus to the page).

### Nice to have — new (low)

- **U002:** F1-3 (three address lines exceed 50), F1-5 (bank card says
  “optional” but is required), P-5 (80G text/PIN bounds), P-6 (long
  employer/deductor/collector names), P-7 (long trade name), P-8 (TDS/TCS year
  list has 4 of 18), P-9 (house address 50 vs 200 on ITR-2/3), P-10 (UDID > 18).
- **U003:** UX1-7 (manual review calls the current step “Fix these”), UX1-8
  (console key warning on details), M8 (“Refunding Account” badge 3.93:1).

### U001 must fix — unchanged

The U001 top blockers remain as reported: F1 paid TDS/TCS year, F2 80DD/80U/80DDB
tiers, F3 shares row/FMV, F4/F5 hidden employer fields, F6/F7 batch papers, F8
cross-source message, F9/F10/F11 declaration and identity flags, F12 capacity
list, F13 brought-forward loss, F14 80D flags/tiers, F15 ITR-3 “NA”, F16 missing
80EE/80GGC/80GGA, F17 blank business cash. None was fixed in this read-only
audit.

## Dedupe with U001

- **52 field rows** in U002 are U001 duplicates: A1/A2/A3/A4/A6/A8/A9/A10/A11,
  B9/B10, C12-C15, F1/F2/F3/F4/F5/F13/F14/F15/F17/F18/F19/F20/F24. They add
  format evidence only and are not counted.
- **Six browser behaviours** are U001 duplicates: F21 (review shows no
  warnings), F22 (stale confirmed seal), D10 (no `.seal-button`), F7 (batch
  classifier), F6 (not re-tested because of the xlsx 504), F23 (not
  re-observed). F4/F5 did not appear on the UX-1 path; no new evidence.
- **New source-level defects** not in U001: UX1-1 delete no confirmation,
  UX1-2 the `rows`/`visibleWhen` bug, UX1-3 the batch card’s missing actions,
  UX1-4 raw load failure, UX1-5 Yes/blank, UX1-6 row remove, and the phone
  findings M1-M8.

## Known cuts (not counted)

D1 (234-I fee/flag), D4/D5 (one assessment year), D7 (slab-rate CG has no
oracle), D8 (browser PDF-worker check), D17 (actual business profit refused),
D25 (HRA worksheet cross-check only), D26 (no masked AIS/bank/FD/home-loan
samples), D29 (no 2026 utility import), D55 (three old `/app` visual baselines).

## Top 5 new findings

1. UX1-1 — Delete my data, no confirmation (data loss).
2. UX1-2 — 80G form before the question (wrong prompt and seven false stars).
3. M3 — fourth donation kind cannot be chosen on a phone.
4. M1 — review figures hidden on a phone.
5. M2 — Fix these warning covered by its own button.

U001's top 5 remains the first priority: paid TDS/TCS year, shares row, 80DD/80U/
80DDB tiers, batch papers, and the identity declarations.

## Verdict

**Verdict:** U001's blockers remain, and this second audit adds no new blocking
format defect but finds five high UI/UX defects. The desktop flow reaches a valid
L1/L2/L3 download, but it can delete the whole filing with one click, and the
savings page shows an 80G form before the person is asked about donations. On a
390 px phone, the review figures, the Fix these messages and the fourth donation
choice are hidden or covered. Not ready for a pilot on this build.

## Tests and checks

- U002 tests: `npx vitest run test/ui/scenes/section/index.test.tsx
  test/ui/scenes/section/details.test.tsx test/sections/identity/index.test.ts`
  → 3 files, 97 passed; `npx vitest run test/sections test/modules test/core`
  → 66 files, 896 passed.
- U002 schema checks: the worker files' `node` commands against
  `data/cbdt/ITR-{1,2,3,4}_2026_Main_*.json` (address, mobile, PIN, 80E, 80G,
  UDID, BSR/serial, TDS year, section codes); the orchestrator re-ran the
  address/mobile/PIN, 80E, 80G, UDID and house-length checks.
- U003 browser: Chromium 156.0.8078.4 through Playwright 1.64.1, fresh context,
  `http://localhost:4321/app` (already running; not restarted). Viewports
  1440x900, 390x844, 720x450, 320x640. Screenshots under
  `status/audit-ui/shots/`.
- U003 server caveat: the dev server returned `504 (Outdated Optimize Dep)` for
  the stale xlsx/ajv chunks. UX-1 mapped those two URLs after its raw-error walk;
  UX-2 compiled with the app's own `buildManualInputs` + `compilePipeline` in a
  scratch vitest run and wrote the real result to IndexedDB. The screens are
  real; the compile-worker transport was not exercised.

## Worker lifecycle

Four fresh one-task workers were used: Format-1, Format-2, UX-1 and UX-2. Each
read `AGENTS.md` and its own brief; no worker was reused for a different task.
UX-1 received one follow-up, only for its own dev-server/workaround defect. The
worker sessions are finished and are not reused. These were subagent sessions,
not Herdr panes, so no Herdr pane was opened or closed by this audit.

## Not checked

- The 2026 filing utility import (D29); only the schemas and the upload key maps
  were checked.
- The app's own compile worker, its progress and its failure UI (the 504
  workaround above).
- House, shares, losses and business on desktop; extraction, dropHero and
  docGuides (unreachable); export/seal as a separate page (it does not exist).
- The papers path with a real AY 2025-26 Form 16; a slow parse; a real masked
  reader failure; U001 F6 (two-file batch loss) because the xlsx chunk failed.
- Real screen-reader software; dark theme on every page; the browser's own
  200% zoom control; other assessment years and Schedule AL.
