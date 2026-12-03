# UX-2 — mobile, touch, keyboard, focus, screen reader, reduced motion, contrast

Read-only audit of the running app. No source, test, data or config file was edited; nothing
was committed. Everything below was observed in a fresh Playwright context, not in the
person's browser profile and not through the `browse` MCP. The working tree already contained
modified source and test files when this audit started; this audit did not touch them.

**Setup**

- Server: `http://localhost:4321/app` (the dev server that was already running; answered 200).
  No server was started or stopped.
- Browser: Chromium **156.0.8078.4** through Playwright **1.64.1**.
- Viewports: **390x844** for the phone pass, **1440x900** for keyboard, **720x450** as the
  200% zoom proxy, **320x640** for the narrow reflow check.
- Screenshots: `status/audit-ui/shots/ux2-*.png`. Scratch scripts and raw measurements:
  `status/audit-ui/scratch/ux2-*`.
- Page compile: the running dev server cannot serve its optimized `xlsx` and `ajv` chunks
  (504 "Outdated Optimize Dep"), so the app's own worker could not compile. The answers were
  captured from the real screens, compiled with the app's own `buildManualInputs` and
  `compilePipeline` in a scratch vitest run, and the real result was written back to
  IndexedDB. Review, Old or new, Fix these and Your file are the real screens; only the
  worker transport was bypassed. See **Not checked**.

**Findings at a glance:** 0 blocking, 3 high, 4 medium, 1 low. The top finding is **M3**.

## Page-by-page

| Page | Mobile result | Blockers |
|---|---|---|
| start | Pass. The two doors and cards fit; the small controls are in M5. | M5 |
| resume | Pass. Progress bar and both buttons fit; dark saved summary is dim (M6). | M5, M6 |
| facts | Pass. Four question cards fit and wrap; answer buttons are 36 px high (M5); keyboard focus falls to the page after an answer (M7). | M5, M7 |
| details | Pass. All cards and fields fit; Yes/No pills 36 px, date picker 32 px (M5); one badge is too faint (M8). | M5, M8 |
| questions | Same screen as **facts**, opened by "Open questions". No separate page is mounted. | M5, M7 |
| documents (single) | Pass. The drop zone and buttons fit, no overflow. The read receipt could not be kept (see Handed to UX-1). | None page-specific |
| documents (batch) | Pass. The card wraps and shows its warnings; no overflow. Batch behaviour itself is U001 F6/F7. | Duplicate |
| extraction | Not reachable. The current flow has no path to it. | Not reached |
| salary | Pass. Fields and rows fit; row remove is 36x36, Back/Continue are 41-43 px high (M5). | M5 |
| house | Pass. Property card fits; step pills are 23 px high and property kind buttons 36 px (M5). | M5 |
| other | Pass. Row and select fit; step pills 23 px (M5). | M5 |
| shares | Pass. Row and fields fit; step pills 23 px (M5). | M5 |
| losses | Pass. Fields fit; step pills 23 px (M5). | M5 |
| business | Pass. Three business-kind choices fit; they are 36 px high (M5). | M5 |
| savings | **Fail.** The fourth "Kind of donation" choice is off the screen and cannot be tapped. | **M3**, M5 |
| paid | Pass. Empty state and buttons fit; step pills 23 px (M5). | M5 |
| regimeCompare | Pass. Both regime cards stack; the disabled old-regime choice is readable. | None |
| review | **Fail.** The ring chart covers the five summary figures; the page is 413 px wide on a 390 px phone. | **M1**, M5 |
| fixThese | **Fail.** Each "Fix this now" button covers the right end of its warning text. | **M2**, M5 |
| manualReview | Pass. Reason, Back and Start again fit; "Download my answers" is only 22 px high (M5). | M5 |
| downloadGuide | **Fail.** The three "import" cards stay in one row; the third is cut off at the right edge. | **M4**, M5 |
| export/seal | No seal control exists. The review has "Confirm this head" instead (34 px high). | Duplicate of U001 F22 / D10 |

## Findings

### Must fix

#### M1 — Review hides the tax figures on a phone (high)

- Page and viewport: review, 390x844; also 320x640, 720x450 and dark theme.
- Selector / visible text: `.review__hero`, `.review__kpis`, `.income-mix__legend`; the five
  tiles "Gross income", "Deductions", "Taxable income", "Estimated Total Tax", "Taxes paid";
  the legend "Salary ₹12,00,000".
- Screenshots: `status/audit-ui/shots/ux2-review-top.png`,
  `ux2-review-320x640.png`, `ux2-review-720x450.png`, `ux2-review-dark-top.png`.
- What happened: the hero stays a two-column grid. The ring chart keeps a 220 px column, the
  five figures are squeezed into about 106 px, and the chart paints over them. Values read
  "₹12,0…" and "₹5,00…". The chart legend ends at x=413, so the page scrolls sideways
  (`scrollWidth` 413 at 390; 343 at 320; 725 at 720).
- What should happen: the five figures stay whole and the legend fits, with no sideways scroll.
- Reproduce: follow the manual path in `test/e2e-ui/journey.spec.ts` to Review at 390x844 and
  look at the summary band.
- Smallest fix: in the existing `@media (max-width: 48rem)` block add
  `.review__hero { grid-template-columns: 1fr; }` so the chart sits under the figures.

#### M2 — "Fix this now" covers the warning it belongs to (high)

- Page and viewport: fixThese, 390x844.
- Selector / visible text: `.fix-list__item`, `.fix-list__check span`, `.fix-list__fix`
  ("Fix this now"); "Salary 17(1) composition missing for Acme Systems Pvt Ltd".
- Screenshots: `status/audit-ui/shots/ux2-fix-these-overlap.png`,
  `ux2-fix-these-full.png`, `ux2-fix-these-top.png`.
- What happened: the message column is 99 px wide while the text spans 113 px. The 113x34
  "Fix this now" button starts at x=207 and paints over the right 34 px of every line. The
  warning shows as "Salary 17(" instead of "Salary 17(1)", and the rest wraps one word per
  line. The last item, which has no button, uses the full width and is readable, so the button
  is what squeezes the text.
- What should happen: the full warning is readable and the button does not sit on top of it.
- Reproduce: reach Fix these with any "Please check" item at 390x844.
- Smallest fix: at phone width make the row
  `grid-template-columns: auto minmax(0, 1fr)` and put `.fix-list__fix` on its own row
  (`grid-column: 2; justify-self: start`).

#### M3 — "50% with approval" donation cannot be chosen on a phone (high)

- Page and viewport: savings, 390x844.
- Selector / visible text: the fourth option of the "Kind of donation" pill group,
  "50% with approval".
- Screenshots: `status/audit-ui/shots/ux2-savings-donation-kind.png`,
  `ux2-savings-full.png`.
- What happened: the group starts at x=56 and is 378 px wide. The fourth option runs from
  x=334 to x=429 while the screen ends at 390. The group does not scroll. A hit test at the
  option's centre returns the card behind it, not the button. The visible third option ends at
  x=332, and only "50%…" of the fourth is painted before the cut.
- What should happen: all four choices are visible, or the group wraps or scrolls.
- Reproduce: manual path to Your savings, scroll to "Kind of donation"; the fourth choice is
  cut off, and a tap on the visible sliver lands on the card, not the option.
- Smallest fix: allow the pill group to wrap on a phone
  (`.pill-select { flex-wrap: wrap; max-width: 100%; }`).

### Should fix

#### M4 — The three import instructions are cut off on a phone (medium)

- Page and viewport: downloadGuide, 390x844.
- Selector / visible text: `.guide__import` and its three cards, especially "Verify and
  submit" and its sentence.
- Screenshots: `status/audit-ui/shots/ux2-download-guide-overflow.png`,
  `ux2-download-guide-full.png`.
- What happened: the three cards stay in one row inside a 350 px column. The third card runs
  to x=398 against a 390 px screen, so its right edge and the end of "…keep the
  acknowledgement." are cut. The page's `scrollWidth` is 398.
- What should happen: the cards stack or fit, with every sentence complete.
- Reproduce: open Your file after a filing, scroll to "Import this file into the income-tax
  utility".
- Smallest fix: in the phone media block add `.guide__import { grid-template-columns: 1fr; }`.

#### M5 — Many controls are smaller than 44 px (medium)

- Pages: all, at 390x844 (measured from the rendered DOM).
- What happened: the brief's 44 px minimum is missed by primary actions, destructive actions
  and navigation. Measured examples:

  | Control | Measured | Where |
  |---|---|---|
  | Theme switch | 63x22 | every page header |
  | Brand link | 86x26 | every page header |
  | Mobile step buttons | 42x44 (Start), 23-25 px high elsewhere | header and Start's document list |
  | Question choices (None / No / Yes) | 84x36 | facts |
  | Section step pills | 23 px high | salary, house, other, shares, losses, business, savings, paid |
  | Back / Continue | 69x43 / 124x41 | section screens |
  | Employer row remove | 36x36 | salary |
  | Add another employer | 192x41 | salary |
  | Yes / No pills | 84x36 | details, house, business |
  | Date picker button | 32x32 | details |
  | Why this form? | 124x26 | review |
  | Change / Confirm this head | 85x36 / 133x34 | review |
  | Fix this now | 113x34 | fixThese |
  | Delete my data | 110x24 | downloadGuide |
  | Download my answers | 182x22 | manualReview |

- Screenshots: `ux2-start-top.png`, `ux2-facts-overview-top.png`,
  `ux2-salary-filled-full.png`, `ux2-review-top.png`, `ux2-manual-review-top.png`.
- What should happen: buttons, icon buttons, row add/remove, radio/checkbox labels and the
  download link offer at least a 44x44 tap area.
- Reproduce: measure the controls with a bounding box; the theme switch is 63x22 and Delete my
  data is 110x24.
- Smallest fix: give the listed controls a 44 px minimum height (and the theme switch and
  brand a 44 px hit area) at phone width. The file inputs are 1x1, but their whole label zone
  is the target, so they are not counted here.

#### M6 — Dark theme makes the main Continue and the saved rows hard to read (medium)

- Pages: review, resume and start with the dark theme; 390x844.
- Selector / visible text: `.spine__continue` "Continue"; `.resume__row-label`
  ("Start", "About you", "What you earned"); `.start__strip-title` "What you need".
- Screenshots: `ux2-review-dark-top.png`, `ux2-resume-dark-top.png`,
  `ux2-start-dark-full.png`.
- What happened: the dark review Continue is dark text `rgb(26,23,18)` on green
  `rgb(71,102,63)` — **2.76:1**. The resume saved-summary labels are **1.98:1**. The start
  "What you need" summary is **2.76:1**. The light theme passes these spots.
- What should happen: normal text is at least 4.5:1 in both themes.
- Reproduce: click the theme switch at the top right, then open Review or Continue where you
  left off.
- Smallest fix: use the light ink on the seal-green button in dark, and use the normal dark
  ink (not the dim secondary ink) for the resume row labels and the start summary.

#### M7 — Answering a question with the keyboard drops focus to the page (medium)

- Page and viewport: facts / questions, 390x844 and 1440x900.
- Selector / visible text: the "No" choice for "Did you sell any shares or mutual funds this
  year?"; the income radio group.
- Screenshot: `ux2-keyboard-facts.png` shows the focus ring before the answer. The raw trail
  is `status/audit-ui/scratch/ux2-keyboard-results.json`.
- What happened: focus the "No" button and press Space. The card answers and collapses; the
  focused button is removed, so `document.activeElement` becomes `BODY`. The next Tab lands on
  the answered card's "Change", not on the next question. The same happens after an arrow-key
  radio selection.
- What should happen: focus moves to a control that stays on the screen, normally the answered
  card's "Change" button or the next question.
- Reproduce: open Questions, Tab to "No" under shares, press Space, then press Tab.
- Smallest fix: after the card collapses, focus its "Change" button (or keep the card open
  while it contains focus).

### Nice to have

#### M8 — The "Refunding Account" badge is too faint (low)

- Page and viewport: details, 390x844.
- Selector / visible text: `.section__badge`, "Refunding Account".
- Screenshot: `ux2-details-filled-full.png` (bank account card).
- What happened: 12 px blue `rgb(26,115,232)` on `rgb(232,240,254)` is **3.93:1**, below the
  4.5:1 needed for small text.
- What should happen: the badge text reaches 4.5:1.
- Reproduce: add a bank account and open the bank card.
- Smallest fix: darken the badge text (for example to `#174ea6`) or lighten its background.

## Duplicates of U001 (new evidence only, not counted)

- **DUPLICATE of U001 F22 / D10 — no seal control.** There is no `.seal-button` on the review
  at 390 or 1440. Review shows per-chapter "Confirm this head" buttons (133x34) instead. The
  journey spec's seal step cannot run. No new count.
- **DUPLICATE of U001 F6/F7 — batch papers.** The batch card wraps and shows all its warnings
  at 390 with no overflow; the "Choose several files" zone is a large label with a 1x1 input,
  so its tap target is fine. The two-file loss and the PDF classifier behaviour are unchanged.
- **DUPLICATE of U001 F23 — warnings on Start.** Not re-observed; the Start flow was not
  given a file in this pass.

## Handed to UX-1 (not counted here)

- **A paper's read receipt disappears as soon as it is stored.** On `documents`, after
  "I don't have this" on Form 16, choose `test/fixtures/prefill/sample_itr1.json` on the
  prefill screen. The screen jumps to "Broker file" with no receipt, so the person cannot see
  what was read or its warnings. The likely cause is that the skip path leaves
  `documentKind` null and the screen follows `nextDocument`, which advances as soon as the
  slot is stored. Screenshot: `ux2-documents-single-receipt-top.png`.
- **An unreadable amount says "This is required."** On salary, type `abc` into Gross salary
  and leave the field. The announced message is "This is required." rather than an amount
  problem. The message is correctly linked with `aria-describedby`, so this is wording, not a
  screen-reader defect. Screenshot: `ux2-error-salary-amount.png`.
- **"Delete my data" on Your file deletes immediately.** It is 110x24 and has no
  confirmation. The size is included in M5; the missing confirmation is a flow decision for
  UX-1.

## What passed

- No horizontal overflow on start, resume, facts, questions, details, documents, salary,
  house, other, shares, losses, business, savings, paid, regimeCompare, fixThese or
  manualReview at 390x844. Review and downloadGuide fail (M1, M4).
- Keyboard: Tab order is logical on start, facts and details; every sampled focus ring is a
  visible 2 px solid outline. Enter toggles the details cards and `aria-expanded` follows.
  Escape closes the "Start a new return?" dialog, focus stays inside it while open, and focus
  returns to "Start over" afterwards. No outside focus trap.
- Screen reader: no unnamed buttons or links on any audited page; the trash, theme and step
  controls have names. All 17 visible fields on details are labelled. Required fields expose
  `aria-required`; the only mismatch was a hidden 5x4 date proxy input. All six details
  collapsibles expose `aria-expanded` and `aria-controls`.
- Errors: the section error is a `role="alert"`; the money-field error sets `aria-invalid` and
  `aria-describedby` to the alert id, and the ids match.
- Reduced motion: with `prefers-reduced-motion: reduce`, `html[data-motion="reduced"]`, no
  animation is left running, `.spine__stage` is `data-stage="static"`, and every answer stays
  visible as text. Screenshots: `ux2-reduced-start.png`, `ux2-reduced-questions.png`.
- Contrast in the light theme: body, help, error, disabled and the main actions pass, apart
  from M8.
- 200% checks: facts reflows at 720x450 with no overflow; details reflows at 320x640 with no
  overflow; at 200% root text the facts page is 391 px wide (1 px rounding) and no control is
  lost. Review still fails through M1 at both sizes.
- Fix checks: the smallest fix for M1-M4 was applied in the scratch browser only (no source
  edit). Review and downloadGuide fell to 390 px wide, the fix-list text/button overlap fell to
  0, and all four donation choices came on screen.

## Not checked

Not checked: the items below were skipped, for the reasons given.

- **extraction, dropHero and docGuides** — unreachable. The old drop/guide screens are out of
  both flows; `extraction` maps back to review or the first screen, and `docGuides` is only
  opened from it.
- **export/seal** — absent; U001 F22 / D10 covers it. The new mobile fact is that "Confirm this
  head" is 133x34, not a seal.
- **The single-paper receipt layout** — the screen advances when the paper is stored (see
  Handed to UX-1), so the receipt was not kept long enough to audit.
- **The papers path with a real Form 16** — there is no AY 2025-26 fixture; the manual path
  was used.
- **The app's own compile worker** — the running dev server returned 504 "Outdated Optimize
  Dep" for `xlsx` and `ajv`. The screens were reached with the app's own
  `buildManualInputs` + `compilePipeline` from a scratch vitest run. The worker transport,
  progress and failure UI were not tested.
- **Real screen reader software** — checks were DOM/ARIA and keyboard only.
- **Dark theme on every page** — start, resume, facts and review were checked; other pages
  were checked in the light theme only.
- **House, shares, losses and business end to end** — opened with a seeded facts set and empty
  rows; no full filing was entered on those screens.
- **Two-file batch drop and real PDF classification** — U001 F6/F7 already report them; not
  repeated.
- **The browser's own 200% zoom control** — approximated with a 720x450 CSS viewport and a
  32 px root font.
- **The Astro dev toolbar** — it is injected by the dev server, not the product; it was hidden
  before measuring and screenshotting.

## Verdict

Verdict: Not phone-ready: three screens hide or block real content (review figures, Fix these messages, the donation kind choice), and touch targets, dark-theme contrast and keyboard focus after an answer need work before a mobile pilot.
