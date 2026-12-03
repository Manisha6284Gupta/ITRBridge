# U003 — UI/UX behaviour audit (desktop and mobile)

Read-only browser audit of the running app. No source, test, data or config file
was edited; nothing was committed. Every observation is from a fresh Playwright
context, not the person's browser profile and not the `browse` MCP.

The detailed worker files are `UX-1.md` (desktop, 1440x900) and `UX-2.md`
(mobile, 390x844, plus keyboard, screen reader, reduced motion and contrast).
This file consolidates them, re-checks the new findings, and dedupes against
U001.

## Setup

- Server: `http://localhost:4321/app` (the dev server that was already running;
  it answered 200; no server was started or stopped).
- Browser: Chromium **156.0.8078.4**, Playwright **1.64.1**, fresh context.
- Viewports: 1440x900 desktop; 390x844 phone; 720x450 and 320x640 as reflow
  checks; dark theme and `prefers-reduced-motion: reduce` were checked where
  the worker says so.
- Screenshots: `status/audit-ui/shots/ux1-*.png` and `ux2-*.png`.
- Scratch: `status/audit-ui/scratch/ux1-*.mjs`, `ux2-*`.
- Development-server issue: the running server returned `504 (Outdated Optimize
  Dep)` for its stale `xlsx` and `ajv` optimized chunks. UX-1 worked around the
  two URLs with Playwright request mapping after its raw-error walk; UX-2
  captured the answers from the real screens, compiled with the app's own
  `buildManualInputs` + `compilePipeline` in a scratch vitest run, and wrote the
  real result into IndexedDB. The screens are real; the compile-worker transport
  path was not exercised. See **Not checked**.

## Page-by-page

| Page | Desktop (UX-1) | Mobile (UX-2) | Blockers |
|---|---|---|---|
| start | Pass; no overflow, no console error. | Pass; small controls are M5. | M5 |
| resume | Pass; reload keeps the answers and returns to review. | Pass; dark saved summary is dim. | M5, M6 |
| facts / questions | Pass; Save disabled until all four questions are answered. | Pass; 36 px choices; keyboard focus drops after an answer. | M5, M7 |
| details | Pass; format messages next to PAN/email/mobile/PIN/IFSC; bank add works. | Pass; one badge too faint; small controls. | M5, M8 |
| documents, one file | Partial; the refusal state renders, but the prefill sample produced no receipt and the readers hit the 504. | Pass for layout; the receipt is not kept. | U001 F6/F23 evidence only |
| documents, several files | **Fail**; a real PDF card says “Say what it is, or remove it” but offers neither action. | Pass for layout; batch behaviour is U001 F6/F7. | UX1-3; U001 F7 duplicate |
| extraction | Unreachable; no button opens it. | Not reachable. | Not reached |
| salary | Pass; employer address/city/state/type visible and required on this path. | Pass; small controls. | M5 |
| house | Not reached on the desktop facts path. | Pass; small controls. | M5; desktop not checked |
| other | Pass; the row trash removes a filled row with no confirmation. | Pass; small controls. | UX1-6, M5 |
| shares | Not reached on the desktop facts path. | Pass; small controls. | M5; desktop not checked |
| losses | Not reached on the desktop facts path. | Pass; small controls. | M5; desktop not checked |
| business | Not reached on the desktop facts path. | Pass; the three kind choices are 36 px. | M5; desktop not checked |
| savings | **Fail**; the 80G form is visible before the question is answered, and a “Yes” with no amount silently claims nothing. | **Fail**; the fourth donation-kind choice is off-screen. | UX1-2, UX1-5, M3 |
| paid | Pass for the empty state; rows were not filled in this walk. | Pass; small controls. | M5 |
| regimeCompare | Pass; the old card is locked on a late return with a plain note. | Pass; cards stack. | None |
| review | Partial; no warnings/failed checks, and a confirmed chapter stays confirmed after an edit (U001 F21/F22). | **Fail**; the ring chart covers the five figures and the page is 413 px wide. | M1; U001 F21/F22 duplicates |
| fixThese | Pass; six check items, Continue opens the file page. | **Fail**; “Fix this now” covers the end of the warning. | M2 |
| manualReview | Partial; a tax refusal is readable; a load failure is raw and has no retry; the top bar says “Fix these”. | Pass; reason, Back and Start again fit. | UX1-4, UX1-7 |
| downloadGuide / Your file | Pass for the file: `ITR-1-AY2026-27.json`, 4,183 bytes, L1/L2/L3 pass; **Delete my data wipes the record with one click**. | **Fail**; the three import cards are cut off; small controls. | UX1-1, M4, M5 |
| export / seal | No separate page; `.seal-button` is 0 nodes; the real control is “Confirm this head”. | Same. | U001 D10 duplicate |

## Findings

New findings: **16** — 0 blocking, **5 high**, **8 medium**, **3 low**. Six
observations are U001 duplicates and are not counted again.

### Must fix

**UX1-1 — “Delete my data” wipes the whole filing with one click, with no confirmation (high).**
Page: Your file (`downloadGuide`), bottom action row, `.guide__delete`. Source:
`src/ui/scenes/downloadGuide/index.tsx:186-192` calls `deleteAllMyData()` directly.
Screenshots: `status/audit-ui/shots/ux1-f2-deleted.png`, `ux1-f2-download.png`.
What happened: one click showed no dialog, deleted the IndexedDB record
(`record after delete=null`), and replaced the page with “Everything the app
stored has been deleted from this device.” A reload opened the start screen; the
left rail still said “Your file” and “STEP 4 OF 4” with 0% until the reload.
What should happen: a confirmation dialog like “Start over” on the resume screen,
and a return to the start screen after deletion. Smallest fix: wrap
`.guide__delete` in the same Radix confirm dialog as `resume`, call
`deleteAllMyData()` only on the confirm branch, then `go('start')`.

**UX1-2 — The 80G donation form is shown before the donation question is answered (high).**
Page: savings (`Your savings`), card `data-field="donations"`.
Screenshot: `status/audit-ui/shots/ux1-f2-savings.png`, `ux1-debug-savings.png`.
What happened: on first load, with no question answered, the screen shows
“Donations” and an open “Donation 1” row with seven required stars (Donee name,
Donee PAN, Address, City, State, PIN, Kind). `savingsHasDonations` is unanswered,
and the screen reports `savings required markers=7`. What should happen: the row
stays hidden until the 80G question is Yes. Cause: the `rows` branch in
`src/ui/session/sections.ts:255-293` returns before `visibleWhen` is parsed or
copied, so a rows field with `visibleWhen` is treated as always visible;
`savings.en.json:310-315` does set `visibleWhen` on `donations`. Smallest fix:
parse the condition before the rows branch, or copy `visibleWhen` into the rows
return, and add a test that opens savings with no question answered and expects
no Donations row. This also affects the mobile savings screen.

**M3 — “50% with approval” donation cannot be chosen on a phone (high).**
Page and viewport: savings, 390x844. Selector: the fourth option of the “Kind of
donation” pill group. Screenshots:
`status/audit-ui/shots/ux2-savings-donation-kind.png`, `ux2-savings-full.png`.
What happened: the group starts at x=56 and is 378 px wide; the fourth option
runs from x=334 to x=429 while the screen ends at 390. The group does not scroll;
a hit test at the option’s centre returns the card behind it, not the button.
The visible third option ends at x=332, and only “50%…” of the fourth is painted.
What should happen: all four choices are visible, or the group wraps or scrolls.
Smallest fix: allow the pill group to wrap on a phone
(`.pill-select { flex-wrap: wrap; max-width: 100%; }`).

**M1 — Review hides the tax figures on a phone (high).**
Page and viewport: review, 390x844; also 320x640, 720x450 and dark theme.
Selectors: `.review__hero`, `.review__kpis`, `.income-mix__legend`; the five
tiles “Gross income”, “Deductions”, “Taxable income”, “Estimated Total Tax”,
“Taxes paid”. Screenshots: `ux2-review-top.png`, `ux2-review-320x640.png`,
`ux2-review-720x450.png`, `ux2-review-dark-top.png`. What happened: the hero
stays a two-column grid; the ring chart keeps a 220 px column, the five figures
are squeezed into about 106 px, and the chart paints over them; values read
“₹12,0…” and “₹5,00…”. The legend ends at x=413, so the page scrolls sideways
(`scrollWidth` 413 at 390; 343 at 320; 725 at 720). What should happen: the five
figures stay whole and the legend fits with no sideways scroll. Smallest fix: in
the existing `@media (max-width: 48rem)` block add
`.review__hero { grid-template-columns: 1fr; }`.

**M2 — “Fix this now” covers the warning it belongs to (high).**
Page and viewport: fixThese, 390x844. Selectors: `.fix-list__item`,
`.fix-list__check span`, `.fix-list__fix`; “Salary 17(1) composition missing for
Acme Systems Pvt Ltd”. Screenshots: `ux2-fix-these-overlap.png`,
`ux2-fix-these-full.png`, `ux2-fix-these-top.png`. What happened: the message
column is 99 px wide while the text spans 113 px; the 113x34 button starts at
x=207 and paints over the right 34 px of every line; the warning shows as
“Salary 17(” instead of “Salary 17(1)”, and the rest wraps one word per line. The
last item, which has no button, uses the full width and is readable. What should
happen: the full warning is readable and the button does not sit on top of it.
Smallest fix: at phone width make the row
`grid-template-columns: auto minmax(0, 1fr)` and put `.fix-list__fix` on its own
row (`grid-column: 2; justify-self: start`).

### Should fix

**UX1-3 — A batch card says “Say what it is, or remove it”, but offers neither action (medium).**
Page: documents, “Drop several papers at once”. Screenshot:
`ux1-batch-real-pdf.png`. Dropping `cleartax_sample.pdf` produced “Could not be
placed” and the sentence “this file could not be placed. Say what it is, or
remove it.” The card has no type picker and no remove button; the only way on is
to choose files again or use the single-file card below. The “Continue with n
files” button is absent. Smallest fix: add a per-card remove button and a small
“What is this?” selection, or change the wording to the action the screen offers.
The classifier defect itself is U001 F7 and is not counted here.

**UX1-4 — An internal load failure is shown raw on manual review, with no retry (medium).**
Page: manualReview. Screenshot: `ux1-f2-manual-review-internal-error.png`. A
build during the dev server’s 504 opened the attention screen with the only
reason “Failed to fetch dynamically imported module:
http://localhost:4321/src/ui/session/runFiling.ts”. A localhost URL and module
wording are not a reason a person can act on; neither “Back to my answers” nor
“Start again” retries the build; a reload was needed. A second attempt showed
“the filing worker failed” with no detail. Smallest fix: catch a load or worker
failure separately from a tax refusal and show a plain sentence such as “This
part of the app failed to load. Reload the page; your answers are saved.” with a
Reload button; keep the technical text in `console.error`.

**UX1-5 — A “Yes” question with no amount is accepted and silently claims nothing (medium).**
Page: savings, `savingsHasInvestments` (and the other amount questions).
Screenshot: `ux1-f2-savings-yes-empty.png`. Answering Yes opens `savings80C`
with no star; leaving it empty and pressing Continue moves on, and the review
shows “Deductions ₹0” with no warning. The same shape exists for 80D, 80DDB,
80DD/80U, 80E and the interest question. Smallest fix: add
`requiredWhen: { field: "savingsHasInvestments", equals: "yes" }` to `savings80C`
and the matching amount fields, so the existing “Please fill in these” message
names them.

**UX1-6 — Removing a filled row has no confirmation and loses the values (medium).**
Page: other income (same row control on salary, paid TDS/TCS, shares and losses).
Screenshot: `ux1-f2-other-row-removed.png`. With Kind = Savings and Amount =
₹5,000, one click on `.collapsible-card__remove` removed the row with no dialog.
The bank and house co-owner/loan rows do ask, so the behaviour is inconsistent.
Smallest fix: in the row `onRemove`, when the row has any non-blank value, call
`window.confirm(copy('section.removeRowConfirm'))`; keep the direct remove for a
blank row.

**M4 — The three import instructions are cut off on a phone (medium).**
Page and viewport: downloadGuide, 390x844. Selectors: `.guide__import` and its
three cards. Screenshots: `ux2-download-guide-overflow.png`,
`ux2-download-guide-full.png`. The three cards stay in one row inside a 350 px
column; the third runs to x=398 against a 390 px screen, so its right edge and
the end of “…keep the acknowledgement.” are cut; `scrollWidth` is 398. Smallest
fix: add `.guide__import { grid-template-columns: 1fr; }` in the phone block.

**M5 — Many controls are smaller than 44 px (medium).**
Pages: all, at 390x844. Measured examples: theme switch 63x22; brand link 86x26;
mobile step buttons 42x44 or 23-25 px high; question choices 84x36; section step
pills 23 px; Back/Continue 69x43 / 124x41; employer row remove 36x36; Add another
employer 192x41; Yes/No pills 84x36; date picker 32x32; Why this form? 124x26;
Change/Confirm this head 85x36 / 133x34; Fix this now 113x34; Delete my data
110x24; Download my answers 182x22. Screenshots: `ux2-start-top.png`,
`ux2-facts-overview-top.png`, `ux2-salary-filled-full.png`, `ux2-review-top.png`,
`ux2-manual-review-top.png`. Smallest fix: give the listed controls a 44 px
minimum height (and the theme switch and brand a 44 px hit area) at phone width.

**M6 — Dark theme makes the main Continue and the saved rows hard to read (medium).**
Pages: review, resume and start with the dark theme; 390x844. Selectors:
`.spine__continue`, `.resume__row-label`, `.start__strip-title`. Screenshots:
`ux2-review-dark-top.png`, `ux2-resume-dark-top.png`, `ux2-start-dark-full.png`.
Measured: the dark review Continue is dark text `rgb(26,23,18)` on green
`rgb(71,102,63)` — **2.76:1**; the resume saved labels are **1.98:1**; the start
“What you need” summary is **2.76:1**. The light theme passes these spots.
Smallest fix: use the light ink on the seal-green button in dark, and the normal
dark ink for the resume labels and start summary.

**M7 — Answering a question with the keyboard drops focus to the page (medium).**
Page and viewport: facts / questions, 390x844 and 1440x900. Selector: the “No”
choice for “Did you sell any shares or mutual funds this year?”; the income radio
group. Screenshot: `ux2-keyboard-facts.png`; raw trail
`status/audit-ui/scratch/ux2-keyboard-results.json`. Focus the “No” button and
press Space: the card answers and collapses, the focused button is removed, and
`document.activeElement` becomes `BODY`; the next Tab lands on the answered
card’s “Change”, not the next question. The same happens after an arrow-key radio
selection. Smallest fix: after the card collapses, focus its “Change” button (or
keep the card open while it contains focus).

### Nice to have

**UX1-7 — Manual review says the current step is “Fix these” (low).**
Page: manualReview. The top bar reads “Summary / Fix these” and the left rail
marks “Fix these” as current while the stage is “This return needs your
attention”; Fix these is a different screen. Smallest fix: give manualReview its
own point label (“Needs attention”) or keep the last real point current.

**UX1-8 — Personal details logs a console warning about a list item (low).**
Page: details. Console: “Warning: Each child in a list should have a unique
‘key’ prop. Check the render method of `Section`.” It appears once when the
details screen opens; no visible effect, but it is a console error on a normal
page. Smallest fix: add the missing stable key (`key={field.id}` or the matching
id) in the `Section` list.

**M8 — The “Refunding Account” badge is too faint (low).**
Page and viewport: details, 390x844. Selector: `.section__badge`, “Refunding
Account”. Screenshot: `ux2-details-filled-full.png`. 12 px blue
`rgb(26,115,232)` on `rgb(232,240,254)` is **3.93:1**, below 4.5:1 for small
text. Smallest fix: darken the badge text (for example `#174ea6`) or lighten the
background.

## U001 duplicates (new evidence only, not counted)

- **U001 F21 — review shows no unresolved warning or failed check.** UX-1 found
  0 matches for `[data-issue]`, `.review__issue`, `.review__warning`,
  `.review__failed` after Fix these listed six items; UX-2 saw the same clean
  review. Screenshots: `ux1-f2-review.png`, `ux1-f2-fix.png`.
- **U001 F22 — a confirmed chapter stays “Confirmed” after an edit.** UX-1:
  “Confirm this head” → 3 sealed rows; change salary from ₹12,00,000 to
  ₹12,00,001; KPI updates; the button still reads “Confirmed”. Screenshots:
  `ux1-f2-review-stale-seal.png`, `ux1-f2-review-sealed.png`.
- **U001 D10 — the Playwright seal target is gone.** `.seal-button` count 0 on
  review at 390 and 1440; the real control is `.review__head-confirm`
  (“Confirm this head”/“Confirmed”), 133x34 on mobile. `journey.spec.ts` cannot
  pass its seal step.
- **U001 F7 — the batch classifier cannot place a real PDF.** UX-1 dropped
  `cleartax_sample.pdf` and got `data-status="unknown"`; the no-action card is
  UX1-3, but the classifier is the U001 defect. Screenshot:
  `ux1-batch-real-pdf.png`.
- **U001 F6 — not re-tested.** Two broker workbooks came back “Could not be
  read” because of the xlsx 504; no new evidence for the two-file loss.
- **U001 F23 — warnings on Start.** Not re-observed; UX-2 did not give the Start
  flow a file.
- **U001 F4/F5 — not the same path.** In the UX-1 walk (professional facts,
  compiled ITR-1) the employer address/city/state/type were visible and required;
  that does not add evidence for the hidden-field case.

## Handed / other

UX-2 handed three observations to UX-1; they are not counted above:
- The single-paper receipt disappears as soon as the paper is stored (the screen
  advances to the next paper). UX-1’s prefill attempt produced no receipt within
  5 seconds; the flow was not kept long enough to audit. This is adjacent to
  U001 F23; treat it as **not counted / not re-confirmed**.
- An unreadable salary amount (`abc`) says “This is required.” rather than an
  amount problem. The message is linked with `aria-describedby`; it is a wording
  issue, not an accessibility defect. Not counted (low, UX-2 evidence
  `ux2-error-salary-amount.png`).
- “Delete my data” deletes with no confirmation; this is **UX1-1**, counted.

## Verdict

**Verdict:** Not ready for a pilot on this build. The desktop flow reaches a
valid L1/L2/L3 download, but “Delete my data” destroys the whole filing with no
confirmation, and Savings shows an 80G form the person was never asked about. On
a 390 px phone, the review figures, the Fix these messages and the fourth
donation choice are hidden or covered, and touch targets, dark-theme contrast and
keyboard focus need work.

## Not checked

- House, shares, losses and business on desktop: the facts answers chose the
  no-house/no-shares/no-loss/professional path. UX-2 opened them at 390 px but
  without a full filing.
- Extraction, dropHero and docGuides: unreachable in both flows.
- Export/seal as a separate page: it does not exist; the real control is
  “Confirm this head” (U001 D10).
- The papers path with a real AY 2025-26 Form 16: no such fixture; the manual
  path was used.
- The app's own compile worker: the dev server returned 504 for `xlsx`/`ajv`;
  the screens were reached with the app's own `buildManualInputs` +
  `compilePipeline` in a scratch vitest run. The worker transport, progress and
  failure UI were not tested.
- Real screen-reader software: checks were DOM/ARIA and keyboard only.
- Dark theme on every page: start, resume, facts and review only.
- Slow parse, a real masked reader failure, the two-file batch loss (U001 F6),
  the 2026 utility import (D29), and the browser's own 200% zoom control.
- The Astro dev toolbar was hidden before measuring; it is not the product.
