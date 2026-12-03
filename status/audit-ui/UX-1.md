# UX-1 — desktop flow audit (U003)

Read-only browser audit of the `/app` flow on desktop. No source, test, data or
config file was edited; nothing was committed. The new files are this report, the
screenshots under `status/audit-ui/shots` and the scratch scripts under
`status/audit-ui/scratch`.

- Server: `http://localhost:4321/app` (the already-running dev server; not restarted).
- Browser: Chromium `156.0.8078.4`, started with Playwright `chromium.launch()`.
- Viewport: `1440 x 900`. A fresh browser context, so no real IndexedDB record was read or changed.
- Full walk: `status/audit-ui/scratch/ux1-flow2.mjs`; documents walk: `status/audit-ui/scratch/ux1-documents2.mjs`.
- The dev server's Astro dev toolbar (the floating menu at the bottom) appears in the
  screenshots. It is a dev-server tool, not the product, and is not counted as a finding.

The dev server was serving stale optimized-dependency URLs: requests for
`/node_modules/.vite/deps/xlsx.js?v=b98aef93` and `.../ajv.js?v=fce14a46` returned
`504 (Outdated Optimize Dep)`. Without a workaround the build stops on the
manual-review screen with a raw module error (finding UX1-4). The full walk after
the build was reached by mapping those two stale URLs to the package's own modules
with Playwright request mapping. This changes no source and no server state; it only
works around the development cache. The walk without the mapping is the one that produced the
raw-error evidence.

## Page-by-page result

| Page | Desktop result | Blockers |
|---|---|---|
| start | Pass. Two doors, no horizontal overflow, no console error. | None. |
| resume | Pass. A reload after a full filing shows "83% complete (5 of 6 ready)" and returns to the review with the answers kept. | None. |
| facts / questions | Pass. Save is disabled until all four questions are answered; the screen says "Answer all four questions to continue." | None. |
| details | Pass. Format messages appear next to the field: PAN, email, mobile, PIN, IFSC, account mismatch. Adding a bank works; cancelling the bank removal keeps the account. | The first empty save names only the bank account, not the other empty cards. Not counted; adding a bank then saving names them. |
| documents, one file | Partial. The page and refusal state render. The real old-year Form 16 gives a plain sentence: "We could not read this file… Try the original download, or type the figures." | The prefill sample produced no receipt within 5 seconds. The broker/PDF readers were hit by the development server error 504. |
| documents, several files | Fail. A real PDF is "Could not be placed" and the card says "Say what it is, or remove it", but the card has no control to do either. | UX1-3. Two broker files could not be read at all because of the development server error 504; the U001 F6 batch-loss case could not be re-tested. |
| extraction | Unreachable. No button in either flow opens it. `dropHero` and `docGuides` are also unreachable (the runner only redirects away from them). | Recorded as unreachable, not invented. |
| salary | Pass. Employer address/city/state/type were visible and required on this path (professional facts; the compiled form was ITR-1). An empty save says "Please fill in these before you continue: Employer address, Employer city, Employer state, Employer type." | None. |
| house | Not reached. The facts answer was "None", so the section is not in this walk. U001 covers the page. | Not checked here. |
| other | Pass for rendering and add/remove. The trash removes a filled row with no confirmation. | UX1-6. |
| shares | Not reached. The facts answer was "No". | Not checked here. |
| losses | Not reached. The facts answer was "No". | Not checked here. |
| business | Not reached. The facts answer was Professional only, so the business screen was not in the walk. | Not checked here. |
| savings | Fail. The 80G Donation form is visible before the 80G question is answered, with seven required stars. A "Yes" answer with no amount is accepted and gives ₹0. | UX1-2, UX1-5. |
| paid | Pass for the empty state (Continue skips an empty section). Rows were not filled in this walk. | None. |
| regimeCompare | Pass. For a late return the old regime card is locked with the plain note "The old regime is locked out because this return is being filed late." Choosing the new regime and continuing works. | None. |
| review | Partial. KPIs, tabs and chapter rows render. There are no warnings or failed checks on the page (U001 F21) and a confirmed chapter stays "Confirmed" after its figure changes (U001 F22). | Duplicates, not counted. |
| fixThese | Pass. Six "Please check" items and no "Must fix"; each has a checkbox, Continue opens the file page. | None. Messages are readable, if technical at times. |
| manualReview | Partial. A tax refusal is readable ("Total income above ₹50,00,000 needs a statement of assets and liabilities… Nothing was built."). A load failure is shown raw with a localhost URL and no retry. The top bar says "Summary / Fix these" while the page is the attention screen. | UX1-4, UX1-7. |
| downloadGuide / Your file | Pass for the file. Download gave `ITR-1-AY2026-27.json`, 4,183 bytes, SHA-256 shown, L1/L2/L3 all `pass` and "You acknowledged these" lists the six checks. | The page also contains "Delete my data", which wipes the record with one click (UX1-1). |
| export / seal | No separate export page exists. The real seal control is the review chapter button "Confirm this head" (`.review__head-confirm`). `.seal-button` does not exist (0 nodes). | Duplicate of U001 D10; see dedupe. |

## Findings

New findings: **2 high, 4 medium, 2 low**. Six observed behaviours are duplicates of
U001 and are not counted.

### Must fix

**UX1-1 — "Delete my data" wipes the whole filing with one click, with no confirmation (high).**
Page: Your file (`downloadGuide`), bottom action row, button `.guide__delete`, text "Delete my data".
Screenshot: `status/audit-ui/shots/ux1-f2-deleted.png` and `.../ux1-f2-download.png`.
What happened: one click on "Delete my data" showed no dialog, deleted the IndexedDB record
(`record after delete=null`), and the page was replaced by "Everything the app stored has
been deleted from this device." A reload opened the start screen. The left rail still
showed "Your file" and "STEP 4 OF 4" with 0% until the reload, so the deleted state is also
a dead end.
What should happen: a confirmation dialog like the one "Start over" already uses on the
resume screen ("Start over" asks first), and after deleting, return to the start screen.
Reproduction: complete the manual filing (steps in `ux1-flow2.mjs`) → choose the new regime →
tick the six "Please check" items → Continue → click "Delete my data". No dialog appears.
Smallest fix: wrap `.guide__delete` in the same Radix confirm dialog as `resume` and call
`deleteAllMyData()` only on the confirm branch; after it resolves, `go('start')`.

**UX1-2 — The 80G Donation form is shown before the donation question is answered (high).**
Page: savings (`Your savings`), card `data-field="donations"`.
Screenshot: `status/audit-ui/shots/ux1-f2-savings.png` (whole card below the questions) and
`.../ux1-debug-savings.png` (viewport, page inspection).
What happened: on first load, with no question answered and no answers stored, the screen shows
"Donations" and an open "Donation 1" row. It has seven required stars: Donee name, Donee PAN,
Address, City, State, PIN code and Kind of donation. The screen also reports
`savings required markers=7` before any interaction, while `savingsHasDonations` is unanswered.
What should happen: the donation row stays hidden until "Did you make donations eligible under
80G?" is Yes. The visible row is editable; the screen offers a deduction entry before the
question has been answered.
Reproduction: new filing → facts House None, Shares No, Carried loss No → go to
Deductions → Your savings → do not touch any question. The donation form is already open.
Cause: the rows branch in `src/ui/session/sections.ts` (around lines 255–293) returns before
`visibleWhen` is parsed or copied, so the field is treated as always visible. `savings.en.json`
does say `visibleWhen: { "field": "savingsHasDonations", "equals": "yes" }`.
Smallest fix: parse the condition before the rows branch, or copy `visibleWhen` into the rows
return, and add a test that opens savings with no question answered and expects no Donations row.

### Should fix

**UX1-3 — A batch card says "Say what it is, or remove it", but offers neither action (medium).**
Page: documents, "Drop several papers at once".
Screenshot: `status/audit-ui/shots/ux1-batch-real-pdf.png`.
What happened: dropping `cleartax_sample.pdf` produced a card with status "Could not be placed"
and the sentence "cleartax_sample.pdf: this file could not be placed. Say what it is, or remove
it." The card has no type picker and no remove button; the only way on is to choose files again
or use the single-file Form 16 card below. The "Continue with n files" button is absent.
What should happen: either provide a kind picker and a remove button on each unplaced card,
or say only what the screen can do ("Choose the files again without this one").
Reproduction: `/app` → Upload your tax papers → in "Drop several papers at once" choose
`test/fixtures/form16/cleartax_sample.pdf` → wait for the card.
Smallest fix: add a per-card remove button and a small "What is this?" selection, reusing the
document kinds; or change `batch.unplaced` wording to the available action.

**UX1-4 — An internal load failure is shown raw on manual review, with no retry (medium).**
Page: manualReview (`This return needs your attention`).
Screenshot: `status/audit-ui/shots/ux1-f2-manual-review-internal-error.png`.
What happened: a build during the development server's stale-dependency 504 opened the attention
screen with the only reason "Failed to fetch dynamically imported module:
http://localhost:4321/src/ui/session/runFiling.ts". A localhost URL and module wording are not
a reason a person can act on, and neither "Back to my answers" nor "Start again" retries the
build; a reload was needed. A second attempt showed "the filing worker failed" with no detail.
What should happen: catch a load or worker failure separately from a tax refusal and show a
plain sentence such as "This part of the app failed to load. Reload the page; your answers are
saved." with a Reload button, logging the technical text to the console.
Reproduction: in this environment, with the dev server's stale xlsx/ajv URLs, complete any
manual filing and press Continue on the last section (the step is also visible in
`ux1-flow2.mjs` before the URL workaround was added).
Smallest fix: in `compileAnswers`/`apply`, map a non-pipeline error to the plain sentence and
add a reload action; keep the real message in `console.error`.

**UX1-5 — A "Yes" question with no amount is accepted and silently claims nothing (medium).**
Page: savings, questions `savingsHasInvestments` (and the other amount questions).
Screenshot: `status/audit-ui/shots/ux1-f2-savings-yes-empty.png`.
What happened: answering Yes to "Did you put money into 80C investments or your own NPS?" opens
`savings80C` with no star; leaving it empty and pressing Continue moves on. The review then shows
"Deductions ₹0" with no warning. The same shape exists for 80D, 80DDB, 80DD/80U, 80E and the
interest question.
What should happen: a "Yes" question should require its amount (or show a warning that the answer
will not change the return). The person has said they have the investment; a blank amount loses
the deduction without saying so.
Reproduction: savings → click Yes on the first question → leave the amount empty → Continue →
complete the flow → review shows Deductions ₹0.
Smallest fix: add `requiredWhen: { field: "savingsHasInvestments", equals: "yes" }` to
`savings80C` (and the matching amount fields for the other questions), so the existing
"Please fill in these" message names them.

**UX1-6 — Removing a filled row has no confirmation and loses the values (medium).**
Page: other income (same row control on salary, paid TDS/TCS, shares and losses).
Screenshot: `status/audit-ui/shots/ux1-f2-other-row-removed.png`.
What happened: with Kind = Savings and Amount = ₹5,000, one click on the trash button
(`.collapsible-card__remove`) removed the row with no dialog; the row was left blank.
The bank account row and the house co-owner/loan rows do ask "Remove this bank account?" /
similar, so the behaviour is inconsistent on the same form.
What should happen: any row that holds a value asks before it is removed; cancelling keeps it.
Reproduction: other income → fill Kind and Amount → click the row trash. No dialog appears.
Smallest fix: in the row `onRemove`, when the row has any non-blank value, call
`window.confirm(copy('section.removeRowConfirm'))`; keep the direct remove for a blank row.

### Nice to have

**UX1-7 — Manual review says the current step is "Fix these" (low).**
Page: manualReview. Screenshots: `status/audit-ui/shots/ux1-f2-manual-review-internal-error.png`
(the same top bar on the load-failure screen) and `.../ux1-fail2-review-seal-then-edit.png`
(a tax refusal).
The top bar reads "Summary / Fix these" and the left rail marks "Fix these" as the current step,
while the stage is "This return needs your attention". This is a false location: Fix these is a
different screen (the check list). Reproduction: any refusal that opens manual review
(a tax refusal such as total income above ₹50,00,000, or the load failure above). Smallest fix:
give manualReview its own point label ("Needs attention") or keep the last real point current
in the rail plan.

**UX1-8 — Personal details logs a console warning about a list item (low).**
Page: details. Console (error): "Warning: Each child in a list should have a unique "key" prop.
Check the render method of `Section`." It appears once when the details screen opens. No visible
effect, but it is a console error on a normal page and can hide a real one. Reproduction: open
Your details with all cards. Smallest fix: find the list rendered by `Section` without a stable
key (the warning's stack points at the `div` and `Section`) and add `key={field.id}` or the
matching id. Recorded from `ux1-flow2.mjs` logs.

## Duplicates with U001 (not counted)

- **DUPLICATE of U001 F22 — a confirmed chapter stays "Confirmed" after an edit.**
  Browser evidence: review → "Confirm this head" on salary → 3 rows `data-state="sealed"` and the
  button reads "Confirmed"; change salary gross from ₹12,00,000 to ₹12,00,001 through the
  review's "Change" link; rebuild; the KPI gross updates to ₹12,00,001 and the button still
  reads "Confirmed" with 3 sealed rows. Screenshot: `.../ux1-f2-review-stale-seal.png` and
  `.../ux1-f2-review-sealed.png`.
- **DUPLICATE of U001 F21 — review shows no unresolved warning or failed check.**
  Browser evidence: Fix these listed six "Please check" items, but the review page had
  0 matches for `[data-issue]`, `.review__issue`, `.review__warning`, `.review__failed` and no
  "warning"/"manual review" text. The review looked clean. Screenshots: `.../ux1-f2-review.png`
  and `.../ux1-f2-fix.png`.
- **DUPLICATE of U001 D10 — the Playwright seal target is gone.** `.seal-button` count is 0 on
  review; the real control is `.review__head-confirm` ("Confirm this head"/"Confirmed"). The
  current `journey.spec.ts` seal step cannot pass.
- **DUPLICATE of U001 F7 — the batch classifier cannot place a real PDF.**
  Browser evidence: `cleartax_sample.pdf` in the batch zone returned `data-status="unknown"` and
  was not read. Screenshot: `.../ux1-batch-real-pdf.png`.
- **U001 F6 — not re-tested.** Two broker workbooks (`zerodha_pnl.xlsx`, `groww_pnl.xlsx`) both
  came back "Could not be read" because of the development server's xlsx error 504, so no new evidence for the
  "only the last paper is stored" case. `storedBrokerCount=0` and no Continue button.
- **U001 F4/F5 — not the same path.** In this walk (professional facts; the compiled form was
  ITR-1) the employer address, city, state and type were visible and required. That is the
  ITR-4-like guess; it does not add evidence for the hidden-field case.

## Verdict

**Not ready for a pilot on this build.** The desktop flow reaches a valid download, but
"Delete my data" destroys the whole filing with no confirmation and the savings screen shows an
80G form that the person was never asked about; both are small fixes.

## Not checked

- house, shares, losses and business screens were not opened; the facts answers chose the
  no-house, no-shares, no-loss and professional-only path. U001 covers their fields; UX-2 covers
  the other form factors.
- Broker, prefill and PDF reading after the development server error 504: the xlsx/ajv requests returned
  `504 (Outdated Optimize Dep)`, so the broker files could not be read and the prefill sample
  produced no receipt within 5 seconds. The full flow after the build used the Playwright request mapping
  workaround described at the top; the raw-error finding is from the walk without it.
- A slow parse (no artificial slow file), a valid AY 2025-26 paper (the repo has only older
  Form 16 files), and a reader failure on a real masked sample. The single old Form 16 refusal
  was reached but the 504 may have caused that refusal; it is evidence of the error screen only.
- The 2026 filing utility import (D29) and a real portal upload; the app never submits.
- Mobile layout, keyboard order, screen-reader names, contrast, touch targets and reduced
  motion: UX-2's scope.
