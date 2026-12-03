# D — Review, export and support pages

Scope: the review screen, Fix these, the manual-review screen, the download/export screen, the document screens (documents, batch drop, extraction, drop hero, document guides) and the seal/export path. Read-only audit of `src/ui/scenes/{review,fixThese,manualReview,downloadGuide,documents,extraction,dropHero,docGuides}`, `src/ui/scenes/_runner.tsx`, `src/ui/session/{vm,ledger,journey,messages,store,documents,docWorkspace,classifyBatch,seed,answers,record,chapters/*}`, `src/core/{orchestrator,skeleton,L2,checks,validateSchemaL1,summaries}`, `src/forms/*`, the four `data/cbdt/` schemas and templates, `data/ui/sections/*`, `data/ui/guides/*`, and the tests listed at the end.

Two facts about reachability, because they change what a defect can do today:

- The flow reaches `review`, `fixThese`, `manualReview`, `downloadGuide` and `documents`. It does **not** reach `dropHero`, `extraction` or `docGuides`: the runner says so itself (`src/ui/scenes/_runner.tsx:315-317`) and no code calls `go('dropHero')`; the only callers of `go('extraction')` and `go('docGuides')` are the dead drop hero and the dead extraction screen (`src/ui/scenes/_runner.tsx:1127,1136`). Those three pages are described in the table but their defects are not findings unless they also affect a reachable screen.
- The seal component `SealButton` (`src/ui/components/SealButton/index.tsx:16`) is not imported anywhere; the review screen's real seal is `.review__head-confirm` (`src/ui/scenes/review/index.tsx:79-88`).

## Field table

Columns: page · UI key/label · source · destination/consumer · exported JSON path(s) and form(s) · requirement · current behaviour · status · severity.

| Page | UI key / label | Source | Destination / consumer | Exported JSON path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| review | form verdict, "You are filing {form}" | `src/ui/scenes/_runner.tsx:1140-1141`; `src/ui/components/Verdict/index.tsx:14` | `Form_ITRx.FormName` written by identity (`src/sections/identity/index.ts:42`) | `ITR.ITRx.Form_ITRx.FormName`, all forms | required | shown from the written result, not re-derived | compliant | — |
| review | "Why this form?" reasons | `src/modules/engine/gates.ts:40-58`; `src/ui/components/Verdict/contract.ts:10-35` | copy deck sentences, one per code | none (engine reasons) | optional | every code has a sentence; an unknown code throws | compliant | — |
| review | five KPI figures (gross, deductions, taxable, tax, paid) | `src/ui/session/ledger.ts:19-38` | chapter rows read from the written form (`src/ui/session/chapters/*.ts`) | `ITR1_IncomeDeductions` / `PartB-TI` / `TaxComputation` / `TaxPaid`, per form | required totals | read back from the file that ships (not recomputed) | compliant | — |
| review | chapter rows (salary, house, other, shares, savings, paid, tax) | `src/ui/session/ledger.ts:46-68`; `src/ui/session/chapters/index.ts:12` | `LedgerRow` (`src/ui/components/LedgerRow/index.tsx:16-56`) | per-form schedule paths, both regimes | required | covered by `test/ui/session/chapters/index.test.ts` for ITR-1/2 | compliant | — |
| review | "the tax changed by …" | `src/ui/scenes/_runner.tsx:716-718` | UI only | none | not applicable | shown only after a recompile | compliant | — |
| review | paused sections + "Not in this return" | `src/ui/scenes/_runner.tsx:1143-1145`; `src/ui/session/journey.ts:337-348` | `review/index.tsx:171-191` | none (answers kept, left out by `withoutPausedSections`) | conditional (facts lock an answered section) | shown with a link back | compliant | — |
| review | "Your answers" lines and source | `src/ui/scenes/_runner.tsx:1146-1153`; `src/ui/session/summaries.ts` | `review/index.tsx:192-205` | none | optional | shown when a section has a summary | compliant | — |
| review | "Confirm this head" seal | `src/ui/scenes/review/index.tsx:62-69` | `store.sealedRows` (`src/ui/session/store.ts:66`), applied in `src/ui/session/vm.ts:107-113` | none | not applicable | seal survives a later edit of the same figure | missing (F5) | medium |
| review | warnings / failed checks | producers `src/core/orchestrator.ts:886-888,915` (warning lines) and `:944-948` (layer errors); consumer only `src/ui/session/journey.ts:415-436` | not on this page | none | not applicable | no unresolved issue or warning appears on the review page | missing (F4) | medium |
| fixThese | "Must fix" list | `src/ui/session/journey.ts:420-424`; `src/ui/scenes/fixThese/index.tsx:40-58` | blocks Continue (`fixThese/index.tsx:17-18,90`) | none | not applicable | L1/L2/L3 errors block the file | compliant | — |
| fixThese | "Please check" list | `src/ui/session/journey.ts:428-434`; `fixThese/index.tsx:60-80` | acknowledgement checkboxes | none | not applicable | a source alert is shown as its bare path, e.g. `deductionsOld.80c` | wrong format (F3) | high |
| fixThese | acknowledged items | `src/ui/session/store.ts:61`; `fixThese/index.tsx:68-72` | scope on the next write | none | not applicable | persisted and re-checked on restore (`_runner.tsx:306-313`) | compliant | — |
| fixThese | "Fix now" / "Your details" | `src/ui/scenes/fixThese/contract.ts:10-26`; `_runner.tsx:457-460` | opens the owning section, focuses the field (`src/ui/scenes/section/index.tsx:623-638`) | none | not applicable | known messages map; the missing capacity rule is reported as A4 | compliant | — |
| manualReview | reasons list | `_runner.tsx:1313-1315`; `src/ui/scenes/manualReview/index.tsx:14-20` | shown verbatim | none | not applicable | every pipeline refusal reason is listed | compliant | — |
| manualReview | "Download my answers" | `src/ui/scenes/manualReview/index.tsx:7,22-24`; `src/ui/session/store.ts:262-266` | session JSON as a data URL | not the ITR JSON | not applicable | labelled as answers, not as the return | compliant | — |
| manualReview | back / start over | `manualReview/index.tsx:26-33`; `_runner.tsx:1316-1322` | scene move / `clearSession` | none | not applicable | never a dead end | compliant | — |
| downloadGuide | file name + `data-form` | `src/ui/scenes/downloadGuide/contract.ts:19-29`; `downloadGuide/index.tsx:55,230` | `side.form` + hardcoded `AY2026-27` | `Form_ITRx.FormName`, `Form_ITRx.AssessmentYear` = `2026` (`src/modules/engine/constants.ts:283-288`) | required | the name comes from the written form; the compile covers all four, the browser test downloads ITR-1 | compliant | — |
| downloadGuide | the download itself | `_runner.tsx:1311`; `downloadGuide/index.tsx:46-48,63-74,223-231` | `side.json`, data URL | full return, the chosen regime's side | required | schema-valid for all four forms in `test/core/e2e.test.ts` | compliant | — |
| downloadGuide | size and SHA-256 | `downloadGuide/index.tsx:207-219,232-235` | computed from the same pretty-printed text | none | not applicable | hash matches the bytes of the href | compliant | — |
| downloadGuide | L1/L2/L3 verdicts | `src/ui/session/vm.ts:92-99`; `downloadGuide/index.tsx:90-137` | layer results from the compile | none | not applicable | a failed layer keeps its gold edge and its errors | compliant | — |
| downloadGuide | warnings list | `vm.ts:100`; `downloadGuide/index.tsx:147-154` | side + result warnings, de-duplicated | none | not applicable | shown | compliant | — |
| downloadGuide | acknowledged list | `downloadGuide/index.tsx:52,76-85` | `acknowledgedWarnings` | none | not applicable | shown | compliant | — |
| downloadGuide | "Your file passed our own checks" | `downloadGuide/index.tsx:141-143`; `src/core/checks.ts:6-11` | `checks.leftOut` + three layers | none | conditional (all pass and nothing dropped) | leftOut is empty by construction today (`checks.ts:13-20`) | compliant | — |
| downloadGuide | utility steps | `downloadGuide/contract.ts:31-33` | `data/ui/guides/utility-import.en.json` | none | not applicable | shown | compliant | — |
| downloadGuide | Delete my data | `downloadGuide/index.tsx:186-194`; `store.ts:268-278` | clears IndexedDB and the theme | none | not applicable | shows the deleted message | compliant | — |
| documents | kind title, guide intro, file filter | `src/ui/scenes/documents/index.tsx:31-33,47-61`; `data/ui/documents.en.json` | `data/ui/guides/*` | none | not applicable | a screen knows only its own data entry | compliant | — |
| documents | "Read N figures" | `documents/index.tsx:63-72`; `src/ui/session/documents.ts:24-60` | the reader's slot | none | optional (not applicable) | counts what the paper carried, never 0 for a success | compliant | — |
| documents | receipt warnings | `documents/index.tsx:81-89` | `readAndSeed` warnings (`_runner.tsx:113-117`) | none | not applicable | shown on this screen | compliant | — |
| documents | refusal reasons | `documents/index.tsx:101-109`; `documents.ts:400-418` | reader refusal | none | not applicable | shown, the picker stays | compliant | — |
| documents | "I don't have this" / "Not now" | `documents/index.tsx:111-118`; `_runner.tsx:1100-1112`; `record.ts:187-215` | `documentsSkipped` / `documentsDeferred` | none | not applicable | absent is permanent, later is for this pass | compliant | — |
| documents | batch cards, file kind, status, duplicate/mismatch notes | `documents/BatchDrop.tsx:109-141`; `src/ui/session/classifyBatch.ts:151-200` | the classifier | none | not applicable | a real PDF comes back `unknown` (F2) | missing (F2) | high |
| documents | batch read + store | `BatchDrop.tsx:58-78`; `_runner.tsx:1091`; `src/ui/session/docWorkspace.ts:49-75` | `commitSlot` on a captured session | the seeded answers | not applicable | only the last paper of a drop is kept (F1) | missing (F1) | high |
| extraction | conflict path + both sources | `src/ui/scenes/extraction/contract.ts:38-43`; `extraction/index.tsx:44-61` | the only screen that shows both values | none | not applicable | correct, but the screen is unreachable | not applicable | — |
| extraction | prefill errors + unknown keys | `extraction/contract.ts:45-56` | warnings with the source tag | none | not applicable | unreachable; the unknown-key warning is also shown on the documents receipt | not applicable | — |
| extraction | "Nothing disagreed" claim | `extraction/contract.ts:68`; `extraction/index.tsx:33` | conflicts + prefill errors | none | conditional | unreachable | not applicable | — |
| dropHero | two doors, file picker, rows | `src/ui/scenes/dropHero/index.tsx:27-96` | `runFiling`, then the document loop | none | not applicable | unreachable; its file filter also omits `.csv` although the AIS reader takes it (`index.tsx:83` vs `documents.ts:263-264`) | not applicable | — |
| docGuides | guide title, intro, steps | `src/ui/scenes/docGuides/index.tsx:6-23`; `contract.ts:81-100` | `data/ui/guides/*` | none | not applicable | unreachable; it is also hardcoded to the prefill guide (`_runner.tsx:1133`) | not applicable | — |
| start (intake of this area) | "Read N figures" after a paper upload | `src/ui/scenes/start/index.tsx:61-79`; `_runner.tsx:1066-1068` | `picked[kind]`, then `onRead` navigates away | the seeded answers | not applicable | reader warnings are dropped (F6) | missing (F6) | medium |

## Findings

Ranked worst first. A finding whose page is unreachable is not listed as a bug; it is in the table and in "Not checked". Three findings from the first draft were removed by the reviewer pass because worker A already reports them, more broadly: representative flag (A5), unlisted shares/directorship/194N (A3), capacity options (A4). They are not double-counted here; the reviewer pass records the mapping.

### F1 — A batch drop of two papers stores only the last one (high)

- Page / UI control: Documents → "Add several papers at once" batch zone, then "Continue with N files" (`src/ui/scenes/documents/BatchDrop.tsx:93-105,143-147`).
- UI spec: `src/ui/scenes/documents/index.tsx:43-45` (the batch zone is the first control on the page), `BatchDrop.tsx:34-43` (one card per file, all read).
- Saved answer key: not applicable (documents and seeded answers, not a form field).
- Mapping: `src/ui/scenes/_runner.tsx:1091` passes `read={(k, file) => readAndSeed(k, file, session)}`; `session` is the value from the render that created the handler.
- Writer: `src/ui/scenes/_runner.tsx:103-117` calls `commitSlot(session, kind, receipt.slot)`; `src/ui/session/docWorkspace.ts:49-75,166-175` builds the new document set by spreading the **passed** `documents`; `src/ui/session/store.ts:241-245` shallow-merges that patch over the live record.
- ITR JSON path(s): none directly; the lost paper's figures never reach `ScheduleCGFor23` / `Schedule112A`, `ScheduleOS`, `TDSonSalaries`/`ScheduleTDS1` or `TaxPaid` for the corresponding form.
- Requirement: all the papers the person gave must be read and kept (`docs/ITRBridge-architecture.md` §6 step 1; the product promise in `AGENTS.md`).
- Current behaviour: `BatchDrop` reads the ready files one after another (`BatchDrop.tsx:62-66`), but every read inside one drop uses the same session snapshot, so each commit writes a document set that contains only that one new paper. The second paper's commit removes the first paper and the answers it seeded.
- Status: missing.
- Concrete failing case: drop `test/fixtures/broker/groww_pnl.xlsx` and `test/fixtures/broker/upstox_pnl.xlsx` together on the Documents screen. The classifier marks both `broker` (`classifyBatch.ts:84-86`), both readers succeed (the repo's broker parser test reads Groww at `test/modules/parsers/broker.test.ts:27-30,73-91` and Upstox at `:127-143`), both cards say "ready", and the button says "Continue with 2 files". The stored record holds one broker slot; the first broker's trades are not in the return, and no warning names them. The same happens with a prefill plus a broker file, which is the common "portal download + broker statement" drop.
- Smallest fix: in `readAndSeed`, take the live record at write time — `commitSlot(getSession(), kind, receipt.slot)` — instead of the `session` argument (`_runner.tsx:111`). `getSession` is already exported (`store.ts:141-143`). One line; the extra `session` parameter can then be dropped.
- What the scratch check printed (bundle outside the repo, because this audit may write only this file):

```
one file alone          : [ 'groww.xlsx' ]
two files, same snapshot: [ 'upstox.xlsx' ]
two files, fresh session: [ 'groww.xlsx', 'upstox.xlsx' ]
```

- Why the tests miss it: the screen tests inject a mock `onRead` (`test/ui/scenes/documents/BatchDrop.edge.test.tsx:108-126` counts two cards and never checks storage); `test/ui/scenes/documents/BatchDrop.real.test.tsx` only reads one file.

### F2 — The batch classifier cannot place the real PDFs in this repo (their text is compressed), so the "several papers at once" path refuses Form 16, 26AS, 12BB and bank-interest papers (high)

- Page / UI control: Documents → batch zone (`BatchDrop.tsx:93-105`).
- UI spec: `BatchDrop.tsx:34-43` says every file gets a card and is read under the kind the classifier chose; the ordinary card below is one file at a time (`documents/index.tsx:50-61`).
- Saved answer key: not applicable.
- Mapping: `src/ui/session/classifyBatch.ts:29-32` decodes the **raw bytes** as text; `classifyBatch.ts:61-66` matches headings against that text; `classifyBatch.ts:78-99` returns `unknown` when nothing matches.
- Writer: no writer runs for `unknown` (`BatchDrop.tsx:63`), so the paper is never read.
- ITR JSON path(s): none for the refused file; its salary, TDS, 80C or bank interest never reach `ScheduleS`/`TDSonSalaries`/`Schedule80C`/`ScheduleOS` for the chosen form.
- Requirement: every paper the person has must be read from the file itself (`AGENTS.md`, product promise).
- Current behaviour: these PDFs store their text in a compressed stream, so the first 4,000 raw bytes contain the `%PDF` header and binary data, not the heading. The heading test therefore fails for all four real PDFs in the repository. The comment at `classifyBatch.ts:90-92` says pdf.js "is not needed for a sniff", which is what makes this fail.
- Status: missing.
- Concrete failing case: drop the repo's own real samples in the batch — `test/fixtures/form16/cleartax_sample.pdf`, `test/fixtures/form16/traces_partb_sample.pdf`, `test/fixtures/documents/form12bb_blank.pdf`, `test/fixtures/documents/term_loan_interest_format.pdf`. All four produce a card "Could not be placed" and are not read. The AIS reader already shows the working pattern: it detects `%PDF` and uses `readLines` (`src/ui/session/documents.ts:251-260`), the same helper the Form 16 parser uses.
- Smallest fix: in `sniffKind`, when the bytes start with `%PDF`, read the lines with `readLines` (lazy import, as the AIS reader does) and run `PDF_HEADINGS` (and the AIS column test) over the decoded text instead of the raw bytes. This makes `sniffKind` asynchronous, so `classifyBatch` must await the sniff for each file (it already returns a Promise; use `Promise.all` over `files`). No new dependency.
- Reproducible check (the classifier's input has no heading):

```
node -e "const b=require('fs').readFileSync('test/fixtures/form16/cleartax_sample.pdf').subarray(0,4000);const t=new TextDecoder().decode(b);console.log(/FORM\s*(NO\.?\s*)?16\b|Certificate under section 203/i.test(t))"
false
```

The same command prints `false` for `traces_partb_sample.pdf` and `form12bb_blank.pdf`.

- Why the tests miss it: no classifier or batch test uses a real PDF — `test/ui/session/classifyBatch.test.ts:32-40` and `test/ui/scenes/documents/BatchDrop.edge.test.tsx:36,89` use a plain-text string named `.pdf`, and `BatchDrop.real.test.tsx:71` uses a one-line text file named `fake.pdf`. The Form 16 parser tests do read two real PDFs (`test/modules/parsers/form16.test.ts:20-21,29-31`), so the readers work; the classifier never gets there.

### F3 — A cross-source mismatch is shown as a bare JSON path, with neither amount nor source, on the only reachable screen (high)

- Page / UI control: Fix these → "Please check" row text (`src/ui/scenes/fixThese/index.tsx:64-73`).
- UI spec: `src/ui/scenes/fixThese/contract.ts:31-33` ("Pipeline warnings and source alerts. The person can acknowledge each one.").
- Saved answer key: `src/ui/session/store.ts:61` (`acknowledgedWarnings`); acknowledging the path is enough to continue.
- Mapping: `src/ui/session/journey.ts:428-434` adds `result.alerts.map((alert) => alert.path)`.
- Writer: the alert is produced by `src/core/sourceReconciliation.ts` through `src/core/orchestrator.ts:600,969`; the value actually written is the resolved `use` value (`orchestrator.ts:620-630`).
- ITR JSON path(s): the figure is written on the form path the alert names, e.g. `ITR1_IncomeDeductions.UsrDeductUndChapVIA.Section80C` on ITR-1, `IncomeDeductions.UsrDeductUndChapVIA.Section80C` on ITR-4, and `ScheduleVIA.UsrDeductUndChapVIA.Section80C` on ITR-2/3 (`src/core/L2.ts:138-161`); the alert itself has no JSON path.
- Requirement: a mismatch never blocks but is a visible alert with **both values and sources** (`Docs/ITRBridge-deferred.md` D12).
- Current behaviour: `humanMessage` (`src/ui/session/messages.ts:33-39`) only rewrites four salary messages and leaves anything without `[digits]` unchanged, so the person reads `deductionsOld.80c`, `taxPayments.advance` or `specialPlus.ltcg112a`. The screen that renders both values and their sources (`src/ui/scenes/extraction/contract.ts:38-43`) is unreachable (`_runner.tsx:315-317,1136`).
- Status: wrong format.
- Concrete failing case: the repo's own e2e case (`test/core/e2e.test.ts:155-174`): a Form 16 claims 80C of ₹1,50,000 and the typed answer says ₹1,00,000. The return writes ₹1,00,000, and Fix these lists `deductionsOld.80c` with no amounts. The Savings screen shows the ₹1,00,000 that was used, but nothing shows the certificate's ₹1,50,000 or says the two disagree. The 80C row does get a "Fix now" button (`fixThese/contract.ts:19`), so the person can reach Savings; what they cannot recover is the disagreement. The same happens for a prefill-versus-manual advance-tax difference (`orchestrator.ts:567-582`), where the two challan totals can differ by lakhs and no saving screen shows either total side by side.
- Smallest fix: in `fixClassification`, turn each alert into a sentence using the fields already on `SourceAlert` — both values and both source names (`sourceTagLabel` already exists at `src/ui/components/sourceTag.ts`) — and keep `alert.path` as the stable id for acknowledgement.
- Evidence that the good version is unreachable: `_runner.tsx:315-317` ("The old drop and guide screens are not part of either flow now") and no `go('extraction')` except the dead drop hero at `_runner.tsx:1127`.

### F4 — The review page shows no unresolved warning and no failed check (medium)

- Page / UI field: the whole review screen (`src/ui/scenes/review/index.tsx:111-232`).
- UI spec: `src/ui/scenes/review/contract.ts:37-55` has no warnings, must-fix or check-count property.
- Saved answer key: not applicable (the data exists in `session.result`, `warnings`, `forms[regime].runs`).
- Mapping: the only consumer of the issue list is `fixClassification` (`src/ui/session/journey.ts:415-436`), used by Fix these (`_runner.tsx:1291-1307`), the download screen (`downloadGuide/index.tsx:50-51`) and the journey lock (`journey.ts:474-478`).
- Writer: none; this is a display gap.
- ITR JSON path(s): none.
- Requirement: "The review screen shows every unresolved issue, warning and `manual_review_needed` reason" (U001, area D).
- Current behaviour: the page shows the form verdict, five figures, the chapters, paused sections, answers and seals. A committed result with three warnings and a failing L2 rule looks exactly like a clean one. `manual_review_needed` cannot coexist with a result (it is a thrown refusal), but warnings and L1/L2/L3 failures can.
- Status: missing.
- Concrete failing case: an ITR-1 with the refund-bank must-fix (confirmed by the run below) reaches Review first. The page shows "You are filing ITR-1" and a refund figure; nothing says a bank account is required. The person seals the rows, continues to Old or new, and only there learns the file is blocked.
- Smallest fix: pass the two counts (and at most three sentences) from `fixClassification` into `Review` and render one line above the tabs: "N must fix, M to check before the file is available", linking to Fix these with the existing `go('fixThese')` path.
- Run that produces the hidden must-fix:

```
ITR-1, no bank row, refund due
refundOrPayable: 3620000 paise
old mustFix: [ 'Add the bank account that should receive the refund.' ]
L1 true, L2 true
```

### F5 — A sealed figure stays "confirmed" after the person changes it (medium)

- Page / UI control: Review → "Confirm this head" (`src/ui/scenes/review/index.tsx:62-69,79-88`).
- UI spec: `src/ui/session/vm.ts:107-113` gives a row `sealed` whenever its id is in `sealedRows`.
- Saved answer key: `sealedRows` (`src/ui/session/store.ts:66,100`); persisted and restored (`store.ts:224`).
- Mapping: `src/ui/scenes/review/index.tsx:72-74,90-99`.
- Writer: none to the JSON; the seal is a screen state.
- ITR JSON path(s): none, but the seal is the person's "I checked this figure" mark.
- Requirement: not applicable (UI state), but it must not claim a check that did not happen.
- Current behaviour: the answer-change write resets `reviewed` and `downloaded` but not `sealedRows` (`_runner.tsx:1242-1249`); the details and facts change paths do the same (`_runner.tsx:869-882,913-938`). No edit path clears it; only the manual toggle (`review/index.tsx:65-67`) and a full `clearSession` (`store.ts:255-260`) do.
- Status: missing (the reset is missing).
- Concrete failing case: confirm the Salary head; go back to Salary and add ₹1,00,000 of bonus; compile again and return to Review. The gross-salary row renders `data-state="sealed"` and the head button reads "Confirmed", although the person has never seen the new amount. If they trust the mark and continue, `confirmed.reviewed` is also true (set on mount, `review/index.tsx:56-60`), so the journey shows the tax step as done.
- Smallest fix: add `sealedRows: []` to the patches that already reset `reviewed` on an answer change (`_runner.tsx:1246-1247`, `479-484`, `869-882`, `913-938`, `1095-1098`). One field, no new state.
- Why the tests miss it: `test/ui/scenes/review/index.test.tsx:184-209` only checks that a seal persists; no test edits an answer after sealing.

### F6 — A paper uploaded from the Start screen loses every warning its reader produced (medium)

- Page / UI control: Start → "What you need" → a paper with a reader → file picker (`src/ui/scenes/start/index.tsx:61-79`).
- UI spec: the same reader receipt is shown on the Documents screen with its warnings (`src/ui/scenes/documents/index.tsx:81-89`).
- Saved answer key: the seeded answers and `answerSources`; the missing part is `commit.warnings`.
- Mapping: `_runner.tsx:1069-1076` `onUpload={... readAndSeed(...)}`, `onRead={() => saveSession({door:'papers'}).then(openAboutYou)}`.
- Writer: `readAndSeed` collects the warnings (`_runner.tsx:113-117`), and `Start` keeps only `count` or `reasons` (`start/index.tsx:72-77`).
- ITR JSON path(s): none directly; the warnings name fields the app did not use or merged, e.g. the prefill's combined interest figure that becomes one `ScheduleOS` row.
- Requirement: nothing is silent (`AGENTS.md` red-lines).
- Current behaviour: after a successful read, `onRead` navigates to About you (`_runner.tsx:1066-1068`), so even the "Read N figures" line is not seen. The three seed warnings are dropped.
- Status: missing.
- Concrete failing case: upload `test/fixtures/prefill/sample_itr1.json` from the Start drawer. The commit produces these warnings, and the screen shows none of them (the journey test at `test/e2e-ui/journey.spec.ts:211-225` asserts the navigation). Output reformatted from the one-line JSON the check printed:

```
mapped keys: [ 'dividend', 'otherIncome', 'deductionsOld' ]
commit.warnings:
  The portal file has address lines this screen does not ask for: Lotus Apartments, MG Road.
  The portal file combines interest into one Other income figure of ₹17,000.
  The portal file has 1 fields this return does not use yet, such as unknownSection.mysteryKey.
```

The same file uploaded on the Documents screen shows all three (`documents/index.tsx:81-89`).
- Smallest fix: keep the receipt on the Start drawer instead of navigating away when there are warnings, showing `receipt.warnings` and a Continue button (reuse the Documents receipt block). The smallest version that loses nothing: pass `warnings` into `Picked`, delay the `onRead` navigation (`start/index.tsx:78`) until the person presses Continue, and render the warnings with the picked card. Rendering them without delaying `onRead` would never be seen.

### F7 — The Playwright journey's seal step targets a control no screen renders, so the review/export leg has no passing browser guard (low)

- Page / UI control: the journey smoke after it reaches Review (`test/e2e-ui/journey.spec.ts:118-120`).
- UI spec: the review screen's seal is `.review__head-confirm` (`src/ui/scenes/review/index.tsx:79-88`).
- Saved answer key: not applicable.
- Mapping: not applicable.
- Writer: not applicable.
- ITR JSON path(s): none.
- Requirement: not applicable (test coverage).
- Current behaviour: the spec clicks `.seal-button` and expects `data-sealed="yes"`. `SealButton` is never imported (`src/ui/components/SealButton/index.tsx:16`; grep for `SealButton` finds only its own file), and no other component renders `seal-button`; the class survives only in `src/ui/theme/app.css:5091-5113`. The locator therefore waits and fails, so the test cannot reach the download assertion at line 150-152.
- Status: missing (the guard is missing/mis-pointed).
- Concrete failing case: run `npx playwright test test/e2e-ui/journey.spec.ts -g "empty-handed"` — it cannot pass as written; the only browser check that walks Review → Fix these → Download is broken. The visual spec is separately known-bad (D55).
- Smallest fix: point the spec at `.review__head-confirm` and assert `data-confirmed="true"`, or delete the unused `SealButton` and keep the spec on the real control.
- Why this matters: every review/export claim in this file otherwise rests on jsdom scene tests and the vitest e2e compile, not on the rendered page.

## Known cuts

Only items still **open** in `Docs/ITRBridge-deferred.md` are cuts. Three items that register marks DONE or CLOSED are listed after them because they explain placeholders a reader may mistake for bugs. None of them is counted as a finding.

Open cuts:

- **D8** — the browser PDF-worker check is still open. Relevant to F2, but F2 is a classifier defect that fails before pdf.js is used, so it is not excused by D8.
- **D26** — real AIS/bank samples are still needed.
- **D29** — the utility import/rounding check is still open; the JSON is schema-valid but has not been round-tripped through the 2026 utility.
- **D55** — the three `/app` visual baselines still show the old journey; the founder looks first.

Closed or done, not cuts:

- **D15 (DONE)** — the prefill whitelist is from the AY-2024 utility maps; an AY-2026 prefill can carry keys the mapper does not know. The caveat stands, but the item is closed. This is why F6's unknown-key warning matters.
- **D31 (DONE)** — `CreationInfo` placeholders (`SWCreatedBy: SW00000000`, `IntermediaryCity: Delhi`, `Digest: '-'`) and the exact `Form_ITRx` values are the recorded design (`src/modules/engine/constants.ts:280-288`); the due date and creation date are written for real. The schema allows all of them (checked with node).
- **D46 (CLOSED)** — the AY 2026-27 utility key-trees are extracted and L3 runs against them.

No D number covers F1–F7.

## Reader-to-field matrix

### Reader field → UI destination

| Reader | Field | Destination in the answers | UI destination | Note |
|---|---|---|---|---|
| Form 16 `src/modules/parsers/form16.ts` → `Form16Summary` | employerName, employerTan, employerAddress/city/state, natureOfEmployment | `salaryRows.*.employerName/.employerTan/.employerAddress/.employerCity/.employerState/.natureOfEmployment` (`src/ui/session/seed.ts:165-187`) | Salary card, per employer | compliant |
| Form 16 | grossSalary, salary17_1, basicSalary, perquisites17_2, profits17_3, exemptTotal, exemptRetirement, professionalTax, entertainmentAllowance, employerNps, tds | `salaryRows.*` (`seed.ts:165-187`) | Salary card | compliant |
| Form 16 | `section10Items` | `answers.section10Items` (`seed.ts:186`) | **no field** — no `section10Items` in `data/ui/sections/salary.en.json` | the person cannot see or edit the breakdown the certificate carries; the writer uses it (`src/ui/session/answers.ts:889-894`) |
| Form 16 | pan | `answers.pan` (`seed.ts:124-127`) | Your details → PAN | compliant |
| Form 16 | deductionsOld 80c, 80ccd_1b, 80tta_ttb, 80ccd_1, 80d, 80ddb, 80dd, 80u, 80e | `savings80C`, `savings80Ccd1b`, `savingsInterest`, `nps`, `savings80D`, `savings80DdbAmount`, `savings80DD`, `savings80U`, `savings80E` (`seed.ts:218-226`) | Savings screen | compliant |
| Form 16 | deductionsOld 80g, 80gga, 80ggc, 80ee, 80eea, 80eeb, other | warning only (`seed.ts:237-268`) | none | deliberate: the detail rows are required, so a warning names the amount |
| Form 16 | fy, stdDedCalculated, salaryByQuarter, warnings | checked / warning / no destination (`seed.ts:113-118`; `orchestrator.ts:878-890`) | none | not needed on a screen |
| Prefill `src/modules/parsers/prefill.ts` | identity.*, banks | `details` answers and `bankRows` (`seed.ts:303-351`) | Your details | compliant |
| Prefill | taxPayments (advance/self-assessment) | `advanceRows`, `selfAssessmentRows` (`seed.ts:353-384`) | Tax already paid | compliant |
| Prefill | tdsSalary, tdsOther, tcs | `salaryRows`/`tdsRows`/`tcsRows` (`seed.ts:386-475`) | Salary / Tax already paid | compliant |
| Prefill | interest, dividend, deductions 80c/80ccd_1b/80d/80e/80tta_ttb | `otherRows` and `savings*` (`seed.ts:414-451`) | Other income / Savings | the interest is one combined figure; a warning says so |
| Prefill | `unknownKeys`, `errors` | warning (`seed.ts:510-517`) / receipt (`documents.ts:227-229`) | Documents receipt and Start (count only) | Start drops them (F6) |
| Prefill | `fragments.loss` | never set by the current mapper (`prefill.ts:17-28,459-463`) | none | the prefill-map has no loss bindings; the losses screen has **no reader** |
| Broker `src/modules/parsers/broker.ts` | name, qty, buyDate, sellDate, buyValue, sellValue, charges, isin, segment, assetClass, taxes, stt, fmv31Jan2018 | `shareSales.*` (`seed.ts:538-579`) | Shares card shows the first seven (`data/ui/sections/shares.en.json`); the rest ride unseen for the engine | deliberate (`seed.ts:522-525`) |
| AIS `src/modules/parsers/ais.ts` | nature, amount | `otherRows.kind/.amount` (`seed.ts:620-643`) | Other income | compliant |
| AIS | description | not stored | none | used only to classify |
| 26AS `src/modules/parsers/statement26as.ts` | salaryTds, otherTds, tcs, advance, selfAssessment | `tdsRows`, `tcsRows`, `advanceRows`, `selfAssessmentRows` (`seed.ts:673-729`) | Tax already paid | rows missing name/TAN/year/BSR become warnings, not silent rows |
| Deduction proofs `src/modules/parsers/deductionProof.ts` | section, amount | `savings80C`, `savings80D`, `savings80Ccd1b` (`seed.ts:750-774`) | Savings | `page` has no destination; unknown sections warn |
| Bank interest `src/modules/parsers/bankInterest.ts` | nature, amount | `otherRows` (`seed.ts:784-813`) | Other income | compliant |
| Form 12BB `src/modules/parsers/form12bb.ts` | rentPaid | `hraRent` (`seed.ts:833`) | Salary → HRA | compliant |
| Form 12BB | homeLoanInterest | `house.0.interestPaid`, only when exactly one property (`seed.ts:835-846`) | Your house | otherwise a warning; the app will not guess the property |

### UI field → reader that fills it

| Section / field | Reader | Note |
|---|---|---|
| details: pan, name, dob, email, mobile, address, state, pin, bankRows | prefill | compliant |
| details: revised, originalAckNumber, originalFiledDate, fatherName, capacity, place, declarationDate | **no reader** | the declaration facts are typed, as they must be |
| salary: employer row fields | Form 16, prefill (TDS row) | compliant |
| salary: hraReceived, hraActual, hraRent, hraPlace, hraCommission, basicPlusDa | **no reader** | `hraRent` also from Form 12BB; the rest typed |
| house: type, rent, municipalTaxes, loanPurpose, addrDetail, city, state, share, houseCoOwners, houseLoans | **no reader** | `interestPaid` can come from Form 12BB, nothing else |
| other: otherRows | AIS, bank interest, prefill | compliant |
| shares: shareSales | broker | compliant; a typed row works only for listed shares with an ISIN |
| savings: all 80* fields | Form 16, prefill, deduction proofs | the donation rows are typed (a Form 16 80G amount gives a warning, not a row) |
| losses: head, fromAy, amount, filedOn | **no reader** | no reader writes `LossFrag` from a paper; the prefill mapper does not set it |
| paid: tdsRows, tcsRows, advanceRows, selfAssessmentRows | prefill, 26AS | compliant |
| business: businessKind, name, nature, turnover, cash, profit, tenIea | **no reader** | typed only |

## Tests and schema checks run

1. Representative compile for all four forms, through the real writer:

```
npx vitest run test/core/e2e.test.ts
Test Files  1 passed (1)
Tests       26 passed (26)
```

The file compiles ITR-1 (`test/core/e2e.test.ts:105-153`), ITR-2 (`455-471`), ITR-3 (`473-514`) and ITR-4 (`516-541`) and asserts L1 and L2 pass on both sides; L3 is asserted for ITR-1. I also compiled one representative case per form with the real `compilePipeline` and `ALL_PLUGINS` outside the test runner and checked every leaf:

```
ITR-1 old/new: L1/L2/L3 pass, no empty string/null/empty-array leaf
ITR-2 old/new: L1/L2/L3 pass, no empty leaf
ITR-3 old/new: L1/L2/L3 pass, no empty leaf
ITR-4 old/new: L1/L2/L3 pass, no empty leaf
checks.leftOut: [] on every side
```

Top-level root blocks written (nothing outside them): ITR-1 `CreationInfo,Form_ITR1,PersonalInfo,FilingStatus,ITR1_IncomeDeductions,ITR1_TaxComputation,TaxPaid,Refund,TDSonSalaries,LTCG112A,Verification`; ITR-2 `CreationInfo,Form_ITR2,PartA_GEN1,ScheduleCGFor23,Schedule112A,ScheduleCYLA,ScheduleBFLA,ScheduleSI,PartB-TI,PartB_TTI,Verification`; ITR-3 `CreationInfo,Form_ITR3,PartA_GEN1,PartA_GEN2,PARTA_BS,PARTA_PL,ScheduleS,ITR3ScheduleBP,ScheduleCGFor23,ScheduleCYLA,ScheduleBFLA,ScheduleSI,PartB-TI,PartB_TTI,ScheduleTDS1,Verification`; ITR-4 `CreationInfo,Form_ITR4,PersonalInfo,FilingStatus,IncomeDeductions,TaxComputation,TaxPaid,Refund,Verification,ScheduleBP`.

`ScheduleCYLA`, `ScheduleBFLA` (ITR-2/3) and `PARTA_BS`/`PARTA_PL` (ITR-3) are written as required blocks with zero values. That is not a placeholder bug: the schemas require those nodes (checked below), and L1 and L3 pass on them.

2. Schema checks (all run against `data/cbdt/`; output copied verbatim).

```
node -e "for (const f of ['ITR-1_2026_Main_V1.1','ITR-2_2026_Main_V1.2','ITR-3_2026_Main_V1.1','ITR-4_2026_Main_V1.1']) { const s=require('./data/cbdt/'+f+'.json'); const v=s.definitions.Verification; console.log(f, '| required:', JSON.stringify(v.required), '| Capacity:', JSON.stringify(v.properties.Capacity.enum), '| Place:', 'Place' in v.properties, '| Date:', 'Date' in v.properties); }"
ITR-1_2026_Main_V1.1 | required: ["Declaration","Capacity","Place"] | Capacity: ["S","R"] | Place: true | Date: false
ITR-2_2026_Main_V1.2 | required: ["Declaration","Capacity"] | Capacity: ["S","R","K","A"] | Place: true | Date: true
ITR-3_2026_Main_V1.1 | required: ["Declaration","Capacity","Date","Place"] | Capacity: ["S","R","K","A"] | Place: true | Date: true
ITR-4_2026_Main_V1.1 | required: ["Declaration","Capacity","Place"] | Capacity: ["S","R","K","P"] | Place: true | Date: false
```

```
node -e "for (const f of ['ITR-1_2026_Main_V1.1','ITR-2_2026_Main_V1.2','ITR-3_2026_Main_V1.1','ITR-4_2026_Main_V1.1']) { const s=require('./data/cbdt/'+f+'.json'); const fs2=s.definitions.FilingStatus; console.log(f); console.log('  FilingStatus required:', JSON.stringify(fs2.required)); console.log('  AsseseeRepFlg:', JSON.stringify(fs2.properties.AsseseeRepFlg.enum)); console.log('  HeldUnlisted required:', (fs2.required||[]).includes('HeldUnlistedEqShrPrYrFlg')); }"
ITR-1_2026_Main_V1.1
  FilingStatus required: ["ReturnFileSec","OptOutNewTaxRegime","AsseseeRepFlg","ItrFilingDueDate"]
  AsseseeRepFlg: ["Y","N"]
  HeldUnlisted required: false
ITR-2_2026_Main_V1.2
  FilingStatus required: ["ReturnFileSec","OptOutNewTaxRegime","SeventhProvisio139","ResidentialStatus","HeldUnlistedEqShrPrYrFlg","FiiFpiFlag","ItrFilingDueDate"]
  AsseseeRepFlg: ["Y","N"]
  HeldUnlisted required: true
ITR-3_2026_Main_V1.1
  FilingStatus required: ["ReturnFileSec","IncFrmBusOrProf","SeventhProvisio139","ResidentialStatus","HeldUnlistedEqShrPrYrFlg","ForeignExchangeFlag","FiiFpiFlag","ItrFilingDueDate"]
  AsseseeRepFlg: ["Y","N"]
  HeldUnlisted required: true
ITR-4_2026_Main_V1.1
  FilingStatus required: ["ReturnFileSec","Form10IEAEarlierAYOldRegime","AsseseeRepFlg","ItrFilingDueDate"]
  AsseseeRepFlg: ["Y","N"]
  HeldUnlisted required: false
```

```
node -e "for (const f of ['ITR-1_2026_Main_V1.1','ITR-2_2026_Main_V1.2','ITR-3_2026_Main_V1.1','ITR-4_2026_Main_V1.1']) { const s=require('./data/cbdt/'+f+'.json'); const d=s.definitions.Verification.properties.Declaration; console.log(f, '| Declaration required:', JSON.stringify(d.required)); }"
ITR-1_2026_Main_V1.1 | Declaration required: ["AssesseeVerName","FatherName","AssesseeVerPAN"]
ITR-2_2026_Main_V1.2 | Declaration required: ["AssesseeVerName","FatherName","AssesseeVerPAN"]
ITR-3_2026_Main_V1.1 | Declaration required: ["AssesseeVerName","FatherName","AssesseeVerPAN"]
ITR-4_2026_Main_V1.1 | Declaration required: ["AssesseeVerName","FatherName","AssesseeVerPAN"]
```

```
node -e "const s=require('./data/cbdt/ITR-1_2026_Main_V1.1.json');const ci=s.definitions.CreationInfo;console.log(JSON.stringify(ci.required));for(const k of Object.keys(ci.properties))console.log(k,JSON.stringify(ci.properties[k]).slice(0,240));"
["SWVersionNo","SWCreatedBy","JSONCreatedBy","JSONCreationDate","IntermediaryCity","Digest"]
SWVersionNo {"maxLength":10,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}],"default":"1.0"}
SWCreatedBy {"pattern":"[S][W][0-9]{8}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
JSONCreatedBy {"pattern":"[S][W][0-9]{8}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
JSONCreationDate {"description":"JSONCreationDate in YYYY-MM-DD format","type":"string","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
IntermediaryCity {"maxLength":25,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}],"default":"Delhi"}
Digest {"pattern":"-|.{44}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
```

```
node -e "for (const f of ['ITR-2_2026_Main_V1.2','ITR-3_2026_Main_V1.1']) { const s=require('./data/cbdt/'+f+'.json'); const d=s.definitions[f.slice(0,5).replace('-','')]; console.log(f, 'required:', JSON.stringify(d.required)); }"
ITR-2_2026_Main_V1.2 required: ["CreationInfo","Form_ITR2","PartA_GEN1","ScheduleCYLA","ScheduleBFLA","PartB-TI","PartB_TTI","Verification"]
ITR-3_2026_Main_V1.1 required: ["CreationInfo","Form_ITR3","PartA_GEN1","PartA_GEN2","PARTA_BS","PARTA_PL","ITR3ScheduleBP","ScheduleCYLA","ScheduleBFLA","PartB-TI","PartB_TTI","Verification"]
```

3. The two checks behind F1 and F2:

```
npx vitest run test/modules/parsers/broker.test.ts
Test Files  1 passed (1)
Tests       17 passed (17)
```

That file reads `groww_pnl.xlsx` (lines 27-30, 73-91) and `upstox_pnl.xlsx` (lines 127-143), so both papers of the F1 drop really are readable. The batch classifier, run on all four real PDFs in the repo (`scratch bundle outside the repo`):

```
test/fixtures/form16/cleartax_sample.pdf -> unknown
test/fixtures/form16/traces_partb_sample.pdf -> unknown
test/fixtures/documents/form12bb_blank.pdf -> unknown
test/fixtures/documents/term_loan_interest_format.pdf -> unknown
```

4. Area UI tests:

```
npx vitest run test/ui/scenes/review test/ui/scenes/fixThese test/ui/scenes/manualReview test/ui/scenes/downloadGuide test/ui/scenes/documents test/ui/scenes/extraction test/ui/scenes/docGuides test/ui/scenes/dropHero test/ui/session/classifyBatch.test.ts test/ui/session/classifyBatchDrop.test.ts test/ui/session/docWorkspace.test.ts test/ui/session/journey.test.ts test/ui/session/ledger.test.ts test/ui/session/chapters
Test Files  17 passed (17)
Tests       164 passed (164)
```

5. Live page check: the dev server on `http://localhost:4321` was already running. I loaded `/app` with the browse tool and it rendered the real start screen (heading "What do you have for this year?", both doors, the eight "What you need" papers). I did **not** click into the flow: every click writes to the browser's IndexedDB (`store.ts:241-245`), and walking the manual path would replace whatever record the real browser holds. The review, Fix these and download screens were therefore not rendered live; they are covered by the jsdom tests above and by the Playwright spec, whose current state is F7.

## Reviewer pass

Second, read-only reviewer: an independent general subagent was given this brief, this findings file and the cited sources, with instructions to verify every claim against the real lines and schemas and to flag false positives, missing evidence, wrong schema paths, duplicates and inflated severity. It changed nothing. Session: `ses_dd8294669ffeOqaXRTdhni9JGs`.

What it found, and what changed:

- **Confirmed:** the seven findings now numbered F1–F7 (old numbering F1, F2, F3, F5, F6, F7, F10). No finding was a false positive.
- **Three duplicates, now removed from this file:** old F4 = A5 (representative flag, `status/audit-ui/A-identity.md:125-135`), old F8 = A3 (unlisted shares/directorship/194N, `A-identity.md:99-111`), old F9 = A4 (capacity list, `A-identity.md:113-123`). A's versions are broader and are already in `status/audit-ui/REPORT.md` as F10/F11/F12. The remaining findings were renumbered: old F5→F4, F6→F5, F7→F6, F10→F7. Final count: 7 findings (0 blocking, 3 high, 3 medium, 1 low).
- **F2 corrected:** "no test uses a real PDF" was wrong — the Form 16 parser tests read two real PDFs (`test/modules/parsers/form16.test.ts:20-21,29-31`); the point is that no classifier or batch test does. The fix is not one branch: `readLines` is async (`form16.ts:27`), so `sniffKind` must become async and `classifyBatch` must await it.
- **F3 corrected:** the 80C alert does get a "Fix now" button (`fixThese/contract.ts:19`), so "ticking the box is the only action" was wrong. The real loss is the certificate's figure and the fact of the disagreement, not the used figure.
- **F5 corrected:** "nothing else clears it" became "no edit path clears it; only the manual toggle and a full `clearSession` do".
- **F1 evidence corrected:** the Upstox read is at `test/modules/parsers/broker.test.ts:127-143`, not 73-91.
- **F4 producer line corrected** in the field table: warning lines are pushed at `orchestrator.ts:886-888,915`; `:944-948` is where the layer results are assembled.
- **Known cuts corrected:** D15 and D31 are DONE and D46 is CLOSED in the register, so they are now under "closed or done, not cuts"; only D8, D26, D29 and D55 are listed as open.
- **Severity:** the reviewer kept all seven confirmed findings at the severity written. It called old F9's medium fair on the merits, but that finding is dropped as a duplicate; A4's high is A's call.

After applying the corrections I re-ran the four-PDF sniff and the two schema commands quoted in "Tests"; the output was unchanged. No source, test, data or config file was touched.

## Not checked

- The rendered review, Fix these, manual-review and download pages. The dev server is up, but loading them needs a full filing written into the browser's IndexedDB; I would not overwrite the real browser record, and there is no throwaway profile. Covered instead by the jsdom tests and `test/e2e-ui/journey.spec.ts` (whose seal step is F7).
- `test/e2e-ui/*` could not be run: `playwright.config.ts:3,19-25` starts its own build and preview server on port 4328, and this audit must not start a second server (the build would also write `dist/`). F7 is therefore proven statically (no importer of `SealButton`, only `.review__head-confirm` renders), not by running the spec.
- The utility import itself (D29): the JSON passes L1/L2/L3 here, but nothing in this audit opened the 2026 offline utility.
- ITR-2/3 review rendering per employer/house/share row was checked through `test/ui/session/chapters/index.test.ts` (ITR-1 and ITR-2) and the compile, not by eye on ITR-3/4 screens.
- `dropHero`, `extraction` and `docGuides` were read but not counted as findings: the runner itself says they are out of the flow (`_runner.tsx:315-317`). Their defects (CSV filter, hardcoded prefill guide, prefill unknown-key list) are in the field table for whoever rewires them.
- Amount-of-work limit: I did not verify every one of the ~60 deduction paths in `chapters/savings.ts` against the schema; the chapter test covers 80C/80D and the ledger reads only what the writer wrote. Worker C owns the deduction mapping itself.
