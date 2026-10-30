# ITRBridge UI findings — 2026-10-29

Founder's verdict on the current product, in the founder's own words: *"very far from what i wanted"*,
*"i dont knwo if all the itr-1, itr-2, itr3 and itr-4 works"*, *"dumb landing site"*, *"worst app ui"*,
*"no validation on fileds"*, *"it ask if we have form or not but still provide a drop box"*,
*"the foirmation form is the worst i have seen"*, *"you have used jargons alsthout"*,
*"the lowest of lowest quality app created"*.

This document is the evidence behind those statements. Every claim below was checked against the
running code on 2026-10-29; the check used is named next to each finding so anyone can repeat it.
Nothing was changed in the product while collecting this.

Scope of this document: the user-facing product only (`/` and `/app`). Tax calculation and the
government file writing are covered where the app cannot reach them. Work order agreed with the
founder: **one item at a time, landing page first. No code changes until this document was written.**

---

## 1. How this was checked

| Check | Method |
|---|---|
| Which forms the app can produce | Compiled returns through `compilePipeline` using exactly the inputs the app's own form builds (`buildManualInputs`), then read the chosen form off the result |
| What the offered fields do | Same, adding one offered field at a time (other income, dividend, house properties) |
| Whether the written form is complete | Read `PersonalInfo`, `Refund` and `Verification` out of the compiled ITR-1 JSON; read required fields from `data/cbdt/ITR-1_2026_Main_V1.1.json` |
| Field checking in the app | Searched all of `src/ui/` for PAN, email, date or state validation; read the answers handler line by line |
| The screen layout | Read the four rendered screenshots in `test/e2e-ui/visual.spec.ts-snapshots/` |
| The words on screen | Read `data/ui/copy.en.json` in full (the single source of every string) |
| What the core accepts | Read `PipelineInputs`, `OtherSourcesFrag`, `HousePropertyFrag`, `TdsTcsFrag`, `TaxPaymentsFrag` |

---

## 2. Problems with the tax result itself (most serious first)

These are not looks. They change whether the file a user downloads is correct or usable.

### F1 — The app cannot produce ITR-3 or ITR-4 at all. Cannot produce ITR-2 without a broker file.

**Checked by:** compiling the app's own inputs; reading `PipelineInputs` and `buildManualInputs`.

The app's question list (`src/ui/scenes/questions/contract.ts`) has no business question and no
capital-gains question. `buildManualInputs` therefore never sets `manual.presumptive`, never sets
`brokerRows`, and never sets `turnover`. In the core, `business` is true only when one of those is
present (`src/core/orchestrator.ts:666`), so the form choice can only ever be ITR-1 or ITR-2.

| Form | Reachable from the app? | How |
|---|---|---|
| ITR-1 | Yes | Salary-only manual answers |
| ITR-2 | Only with a dropped broker workbook that has share-sale rows | No question can lead there |
| ITR-3 | **No** | Needs a business fact the app never asks for |
| ITR-4 | **No** | Needs a presumptive-business fact the app never asks for |

The landing page advertises four prices, one per form (`data/ui/pricing.en.json`). Two of them
describe a return the app cannot build.

### F2 — Two fields the app offers make the whole filing refuse

**Checked by:** compiling a salary-only return, then the same return plus each field.

| Field offered today | What actually happens |
|---|---|
| Other income | Refused: `Other-sources income is present but no detail rows were supplied; pass 'otherSources'` |
| Dividend income | Refused with the same message |
| House properties owned = 1 | **Accepted and silently ignored** — the written ITR-1 contains no house-property schedule |

The app asks a question, takes the answer, and then either dies or drops it. The house-property case
breaks the project's own red-line that nothing may be silently dropped.

### F3 — The app never asks for a bank account, so a refund cannot be paid

**Checked by:** reading the compiled ITR-1; reading the government schema.

- The written file contains `"Refund": {"RefundDue":0,"BankAccountDtls":{}}` — an empty bank block.
- `data/cbdt/ITR-1_2026_Main_V1.1.json` marks `BankAccountDtls` as required inside `Refund`,
  and each bank row requires `IFSCCode`, `BankName`, `BankAccountNo`, `AccountType`, `UseForRefund`.
- The app has no question for any of these. The identity writer can fill them (`IdentityFrag.banks`)
  but nothing collects them.

A user who is owed a refund gets a file with nowhere to pay it. This also means the file will fail
the government utility's own checks, even though the app's two internal checks report "passed".

### F4 — The app never asks for the old-rules deductions, so an old-rules return overstates tax

**Checked by:** reading the question list; reading `buildManualInputs`.

The only deduction question is NPS (80CCD(1)). There is no 80C, 80D, 80E, 80G, home-loan interest,
or HRA. The app computes and shows an "old rules" tax figure that ignores every one of them, so the
old-rules side of the comparison is wrong for anyone who has savings. The comparison screen then
recommends a regime based on that wrong figure.

### F5 — The missing PIN code is a silent gap

**Checked by:** reading the compiled address block; reading the schema.

The address questions collect house number, locality, city and state, but no PIN code. The identity
writer only writes a PIN when one is supplied (`src/sections/identity/index.ts:100`), so the written
address has no PIN. No warning is raised, so the user is never told. Whether the utility rejects
this has not been tested (that test needs the AY 2026 key-trees, D46).

### F6 — ITR-2 from a dropped file is not a complete return either

**Checked by:** reading the core test `builds an ITR-2 capital-gains-only return` and the gates.

The core can write ITR-2, and its own two checks pass, but the same identity gaps apply (no bank
account, no PIN). The app also never shows the user which share-sale rows were used, so the figure
cannot be checked against the broker statement.

---

## 3. Problems with field checking

### F7 — There is no checking while typing. One line at the bottom, after the fact.

**Checked by:** reading `src/ui/scenes/questions/index.tsx` and searching all of `src/ui/` for
validation patterns.

The only checks that exist are "is this text an amount" and "is this text a whole number". Both
show one message at the bottom of the form, not next to the box. Everything below accepts any text:

| Field | Today | Should be |
|---|---|---|
| PAN | Any text | Ten characters, `AAAAA9999A`, fifth letter tied to the name |
| Email | Any text | One `@`, a dot after it, no spaces |
| Date of birth | The browser's date picker only | Also a real date, not in the future, age band shown back |
| State code | Any text | A picker of the real state list |
| PIN code | Not asked at all | Six digits, first digit 1–9 |
| Mobile | Not asked at all | Ten digits starting 6–9 |
| Amounts | Has a check, message at the bottom | Message under the box, and the amount written back in Indian format |

### F8 — Nothing is marked required, and nothing explains a field

**Checked by:** reading the screenshot `app-questions-chromium-win32.png`.

Every box looks identical. There is no star, no "required" word, no example, no help text. The user
cannot tell that gross salary matters more than "locality or area", or what "Exemptions under
section 10" means.

### F9 — The single "build" button is disabled with no explanation

**Checked by:** reading the questions screen; reading `readyToCompile`.

When the required facts are missing, the button is simply dead. A "missing" list exists lower on the
screen but is easy to miss, and the automatic re-run means the screen can change under the user.

---

## 4. Problems with the flow

### F10 — "Do you have your papers?" shows the drop box anyway

**Checked by:** reading `src/ui/scenes/dropHero/index.tsx`.

Both buttons and the file drop zone are painted on the same screen at the same time. Choosing
"I have my papers" only records an answer; it does not reveal the drop box, which was already there.
This is exactly the founder's complaint.

### F11 — 22 questions on one page, in no helpful order

**Checked by:** counting `FIELDS` in `contract.ts` (22 non-declaration questions) and reading the
screenshot.

The order mixes identity, address, salary, other income, taxes, NPS and house property. A salary-only
filer sees questions that do not apply. There is no grouping, no paging, and no "next" — one long
scroll with a submit at the bottom.

### F12 — Nothing is written in the user's language

**Checked by:** reading `data/ui/copy.en.json`.

| Shown today | Plain words |
|---|---|
| The ledger | Your numbers / Your return |
| Seal this row | This looks right |
| The gaps | A few more details |
| Needs your eyes | Needs your attention |
| The journey | Steps |
| The regime fight | Old rules or new rules |
| The door / The drop / Assembly / The file | Start / Add your papers / How it adds up / Your file |
| Price card | Price |
| Receipt / What I read | What I found in your papers |
| "Read the full story" | Why this number |

### F13 — The stage names are cryptic and the order is fixed

**Checked by:** reading `data/ui/story.en.json` and the screenshot.

The step strip reads "Your papers · The ledger · The gaps · Which regime · Your file · Needs your
eyes". Four stop names change meaning depending on the path, and "Needs your eyes" is listed as a
normal step even though it only appears when something fails.

---

## 5. Problems with the landing page

### F14 — It is one very large sentence and two small links

**Checked by:** reading `landing-hero-chromium-win32.png`.

Measured at 1280 × 800, the first screen contains: the wordmark, a "0 bytes uploaded" badge, a theme
button, a headline in 86 px type, one short line, a text link, and one button. There is no product
picture, no example, no steps, no proof, no navigation, no footer. Compared with the reference the
founder named (`open-design.ai`), it has none of the parts a visitor expects.

### F15 — The price section sells two things the app cannot build

**Checked by:** reading `data/ui/pricing.en.json` and section 2 above.

Four prices are shown — ITR-1 at ₹49, ITR-4 at ₹99, ITR-2 at ₹149, ITR-3 at ₹249 — with lines like
"Capital-gains schedules the market charges thousands for" and "A broker's profit-and-loss turned
into business schedules". ITR-3 and ITR-4 cannot be produced from the app at all (F1), so half the
card describes a product that does not exist yet.

### F16 — It contains claims that are not true today

**Checked by:** comparing the words with the code.

| Claim on the page | Reality |
|---|---|
| "The cheaper side glows; the choice stays yours" | Old-rules deductions are never asked (F4), so the cheaper side can be wrong |
| "Every figure is lifted off your paper … and read back to you" | The read-back screen only shows conflicts and warnings, not the figures |
| "One price. No login. Your data never leaves your laptop." | True and worth keeping |
| "0 bytes uploaded" | True and worth keeping |

### F17 — The six scroll scenes are decoration, and the page is built around them

**Checked by:** the earlier fix pass (commit `786321c`), plus reading the built page.

With scripts off the page does degrade to a plain readable document, and the "Start" link is present
in the server HTML — that part is now correct. The problem is that the six full-screen scroll scenes
are the main structure of the page: each one holds a single sentence and a moving shape, and they
exist to look impressive rather than to help a visitor decide. They also make the page about
7,000 px tall on a desktop for six short lines. The whole body is still one React island
(`client:load`), so nothing on the page works as a normal site would.

### F18 — Nothing on the page answers the three questions a first-time visitor has

**Checked by:** reading the page end to end.

1. What does this actually do for me?
2. What will I see and type?
3. Can I trust it with my papers?

The answers ("one screen of numbers, twelve plain questions, nothing leaves this laptop") exist in
the code and the tests, but the page never says them in a way a stranger can follow.

---

## 6. Problems with the app's look

### F19 — The app has no visual hierarchy

**Checked by:** reading `app-questions-chromium-win32.png`.

Two even columns of white boxes on beige, 14 px labels above each, no spacing rhythm, no grouping,
no icons, no card, no sidebar, no progress bar beyond a text strip. It reads like an unstyled admin
form, not a product someone would pay for.

### F20 — The "invoice/ledger" theme actively fights ease of use

**Checked by:** reading `src/ui/theme/landing.css` and `app.css` tokens.

Serif display type, paper grain, hairline rules and a "seal" button are used for ordinary actions.
The theme is named "The Ledger" in the spec, which is where the jargon and the look both come from.
It suits a document to be signed, not a form to be filled on a phone.

### F21 — Long text runs at small sizes on a phone

**Checked by:** the 390 px baseline `app-questions-mobile-dark-chromium-win32.png`.

Labels wrap to two and three lines; the step strip runs off the edge; inputs become full width with
no breathing room. The screen is usable but not comfortable.

---

## 7. What is genuinely good and must be kept

These were checked and are real. Any rebuild must not lose them.

1. **Nothing leaves the laptop.** No server, no login, no portal credentials, no outbound request.
   Double-checked by a test that watches every request on both pages.
2. **The numbers come from the written file, not recomputed for display.** The review screen reads
   totals back out of the compiled return, so a shown figure cannot drift from the shipped figure.
3. **Loud failure.** When the pipeline cannot do something it refuses with a reason instead of
   guessing — visible in F2 and in the core's refusal messages.
4. **The price is honest.** No fake customer counts, no fake ratings, no fake logos.
5. **Reduced motion is respected**, including with scripts off (fixed in `786321c`).
6. **The tax engine and the four file writers are tested** (golden cases, L1/L2 checks, 1083 tests).
   The weak part is the app around them, not the arithmetic.

---

## 8. What the founder asked for, restated

This is what "good" means for the work that follows, taken from the founder's message and the named
reference:

**Landing page**
- Looks like a modern product site (the named reference: `open-design.ai`), not one giant sentence.
- Says in plain words what it does, what you will see, and why it is safe.
- Shows the actual product, not a drawing of it.
- Has normal navigation and a footer.
- Keeps the two true claims: no login, nothing leaves the laptop.

**App**
- One question at a time, like the named tax-site reference: ask "do you have salary?" and only
  then show the salary boxes.
- The "do you have your papers?" answer decides what appears next — never show a drop box to
  someone who said they have none.
- Every field is checked next to the field, in plain words.
- Every offered question either works or is removed.
- All four forms reachable, or the page stops advertising the two that are not.

**Words**
- No jargon anywhere: no "ledger", "seal", "gaps", "journey", "regime fight", "door", "drop",
  "assembly", "receipt", "island", "price card", "trailer".
- Section names a first-time filer understands: "Your details", "Your income", "Your tax", "Your file".

**How we work**
- One item at a time.
- No helper agents.
- No code change before the founder approves the item.

---

## 9. Open questions for the founder

All five were answered on 2026-10-29 and 2026-10-30. The answers are recorded in §10.2.

| # | Question | Answer |
|---|---|---|
| Q1 | Real screenshots, or a drawn preview? | Drawn panels in code, labelled as an example. AIS stays, and the code will be connected later. |
| Q2 | Keep the six scroll scenes, or a normal page? | Neither: the new page stacks six full screens, one per detail. |
| Q3 | Keep the ITR-3/ITR-4 prices while they are unreachable? | Prices stay; they are data and the founder updates them. |
| Q4 | Bank account and PIN: now or later? | Later. The app rebuild is what adds them. |
| Q5 | Is the reference site the standard for the app too? | No. Landing page only. |

---

## 10. Landing page rebuild: what landed, what is pending

The founder supplied a finished HTML design (an OpenDesign project) and asked for it to be built as
real React in this repository, with the old page kept beside it for comparison.

### 10.1 What landed

| Commit | What it does |
|---|---|
| `e59b14d` | The page became a list of blocks from `data/ui/landing.en.json`: notice, header, hero, source strip, statement, pinned stage, form picker, schedules, calculator, income tabs, mistakes, price, limits, FAQ, closing, footer. The stage pins with `position: sticky` and its progress drives which of four steps is live; each step opens a detail panel. The calculator calls `computeBothRegimes`, so no second tax table exists. |
| `8e80c23` | Paper palette back (Fraunces on bone paper, seal green) plus a dark side of the same palette. The theme control became a switch with `role="switch"`. The header sticks. Every sentence that claimed we file, verify or submit was rewritten. |
| `4da0376` | Pencil sketch behind the hero; the statement band (the old page's own sentence) centred with a word-by-word fade; two layout bugs fixed: a broad `p` rule left the hero paragraph off-centre, and the small print sat 18 px under the buttons. |
| `846b824` | The sketch became a real page of pencil scribble (about 1,500 loops and 240 strokes from a fixed seed) instead of three stray lines. The browser tour was added. |
| 2026-10-30 | L1, L2, L5, L6 and L8 closed. The bar stays see-through and gains a blur. Six untrue claims removed, two of them found while fixing the first four. The price footnote has its own copy key. Two new browser gates: the bar must stay see-through *and* blur, and no untrue price or form claim may appear. |
| 2026-10-30 (second pass) | The founder asked for a very light scribble and for the reference site's letter-fill effect on the statement. The scribble is 0.12 opacity on paper and 0.07 on dark, down from 0.3. The statement now holds still while the reader scrolls and fills in letter by letter, copied from open-design.ai after driving that site in a real browser. Two new browser checks cover both, and both were proven to fail when broken. |
| 2026-10-30 (third pass) | The founder asked for the reference site's hero box, then chose a soft wash with a faint grid and a thinner header. The hero now sits in a rounded panel inset 8 px from the screen edges, filled by a new `heroBox` colour in each theme preset and the page's own dot grid at half strength. The pencil scribble is deleted with its styles. The header bar is 66 px instead of 84 and the notice strip 34 instead of 40, with the brand mark, menu links and Start button shrunk to match. The three hero facts stay. Two browser checks replaced the scribble one: the box must be drawn with a faint grid and the three facts present, and the box must take the dark paper's own shade. Both were proven to fail when broken. The two hero screenshots were re-saved. |
| 2026-10-30 (fourth pass) | The founder said the headline and the sentence must each be one line, and that the panel did not read like the reference's. Three faults, all fixed. The two-line headline was not a size problem: `.land-h1__lead` was `display: block` and the heading rule's `text-wrap: balance` forced the break, so both went and the size came down to 62 px, where the whole sentence fits. The sentence dropped to 15 px and holds one line from 1260 px up; below that it would need under 13 px to fit, so it wraps rather than shrinking out of reading size. The panel is now capped to the screen less 120 px, so both its bottom corners are seen without scrolling, with the demo card faded out at the cut. Two new checks: both hero lines hold one line with no sideways overflow, and the panel's bottom edge is on the first screen. Both were proven to fail when broken. |

**Kept beside the old page:** `/classic` is the current page; `/compare` shows both in frames.

**Gates at `846b824`:** 1118 unit tests, 32 browser tests plus 1 founder-gated skip, `tsc` clean.

**Page weight:** `/` measures 392.4 KB brotli. **There is no limit.** The founder withdrew the 400 KB rule on
2026-10-30, so no check enforces it any more.

**The browser tour** (`test/e2e-ui/tour.spec.ts`, `tour2.spec.ts`) walks the page, opens its
interactive parts, and writes screenshots to `test-results/tour/`. It is a reading aid, not a gate.

### 10.2 Decisions the founder made, recorded so they are not lost

| Decision | Value |
|---|---|
| Hero line | "Your ITR, produced without the guesswork." The word is **produced**, never filed. |
| The old page's line | Lives in the statement band after the source strip, not in the hero. |
| Scroll feel | Each detail owns a whole screen; they stack, one covering the last. No snap. |
| Text animation | Word by word, by fading in. Not by colour: that would need the motion rule amended. |
| Dots | A moving dot canvas on **both** dark bands. |
| Images | Dummy pictures for now, with content, not empty boxes. |
| Fonts | Configurable; the paper preset is the default. |
| Pricing | Configurable data, updated by the founder. |
| AIS | Stays on the page; the code gets connected later (see L11). |
| Prefill steps | Generic wording now; the exact portal menu path to be verified once. |
| Hero background (2026-10-30) | A rounded box inset from the screen edges, filled with a soft wash and a faint grid. The pencil scribble is gone. The header is thinner to give the hero more room. The three hero facts stay. |
| Hero shape (2026-10-30) | The headline and the sentence each hold one line on a laptop; the headline is 62 px, the sentence 15 px. The box is capped to the first screen, so all four of its corners are seen, with the demo card faded out at the cut rather than the page being cut short. |

### 10.3 Pending items on the landing page

**Closed in `Docs` on 2026-10-30: L1, L2, L5, L6.** They are kept in the table with what actually
happened, because the founder's rule is that the bar stays see-through, and that changes the fix.

Each was found by driving the real browser, not by reading the code. Severity is the founder's
experience, in the order a visitor would hit it.

| # | Item | Evidence | Severity |
|---|---|---|---|
| ~~**L1**~~ | **Closed: the bar stays see-through, as the founder asked.** What changed: it now blurs what passes behind it (`backdrop-filter: blur(20px)`, a 76-88% tint), so a heading under it turns into soft colour instead of half-readable text. A browser without blur support falls back to the 88% tint. | probe: `background … / 0.88`, `blur(20px) saturate(1.6)`; gate `journey.spec.ts` "the header stays see-through, but blurs what passes behind it" | Closed |
| ~~**L2**~~ | **Closed, and it was never a spacing bug.** Measured with the real menu: the headings already land 106 px below the bar. The only band that reached it was `#land-steps` (gap -3 px), and that was the section box, not its heading. What the screenshots showed was text being *readable through* the transparent bar, which is L1. No `scroll-margin` or padding was changed, because none was needed. | probe: `CLICK #land-form gap=106`, `#land-calc gap=106`, `#land-price gap=106` | Closed |
| **L3** | **The pinned stage is taller than the window.** The panel is 1022 px in an 800 px viewport, so steps 3 and 4 can never be read while stuck. | measured `panelTallerThanViewport: true` | High |
| **L4** | **The stage lights the wrong step.** At one position nothing is lit; scrolling on, "Compare both rules" lights while "Bring your papers" stays darkest. | `tour-04`, `tour-06` | High |
| ~~**L5**~~ | **Closed on the price section, and three more of the same kind were found and closed.** The three named claims are gone. Replacement rules state only what the app does: no account needed, and the price shown is the price charged once it is on sale. Beyond the three listed here, the same untrue claim was also in the FAQ ("a bank account" in the documents list) and in the "your file" step ("your bank account, so a refund has somewhere to go"); both are fixed. The mistake card that promised a written refund block and the one that promised a repeated 80C claim would be caught were also rewritten to what the engine does: it reduces a claim to its statutory cap and warns. | `price.rule.human`, `price.rule.moneyBack`, `land.mistakes.fix.3`, `land.mistakes.fix.4`, `land.faq.a2`, `land.popup.4.give.1`; gate "no price or form claim names something the app does not do" | Closed |
| ~~**L6**~~ | **Closed.** "Bank details" is gone from both form cards. ITR-1 now says "Aadhaar linked to PAN" and ITR-4 says the same, both of which the app really requires. | `land.form.needs.itr1.2`, `land.form.needs.itr4.2` | Closed |
| **L7** | **Mistakes are three across, not 2x2**, so the fourth box sits alone beside empty space. No hover movement either. | measured `mistakeColumns: 3`; `tour-10` | Medium |
| **L8** | **Closed.** The price footnote reused the section intro's copy key, so the paragraph printed twice. The footnote now has its own key and says the tax year and that nothing is charged yet. | `land.price.note`; measured `priceNoteCount: 1` | Closed |
| **L9** | **The price cards are still bordered boxes with a button each**, which the founder called "dumb box, no great aesthetics". Proposal: one strip of four columns on hairlines, price large, a quiet underlined link. | `tour-11` | Medium |
| **L10** | **No dot canvas on the dark bands.** The dark band is flat black; there is no dot layer and no movement. | `tour-14`, `tour-18` | Medium |
| **L11** | **AIS is listed as a paper the app reads, but the drop box skips it.** `classifyFiles` accepts only PDF, JSON and workbook; the AIS reader exists in `src/modules/parsers/ais.ts` and no route reaches it. | `src/ui/session/runFiling.ts` | Medium |
| **L12** | **The dark switch glyph is clipped**: the moon is cut off at the right edge of the pill. | `tour-18`, top right | Low |
| **L13** | **The calculator fields still look like buttons.** Needs the template's field: normal-weight number, visible caret, `₹` in its own cell, clear focus ring, Indian grouping as you type. No stepper arrows. | `tour-09` | Medium |
| **L14** | **The detail pop-up is text only.** No images, and its four groups lay out as three plus one orphan. | `tour-07` | Medium |
| **L15** | **The hero dashboard is cut by the fold.** The hero now sits in a box and the bar is thinner, so 249 px of the card shows instead of 194 px; the card still runs past the fold on purpose, with its own foot note reachable by scrolling. The pencil scribble is gone entirely: replaced by the box's soft wash and faint grid, as the founder asked on 2026-10-30. | `journey.spec.ts` "the hero sits in its own box" | Low |
| **L16** | **The six full screens do not exist yet.** The page has one pinned stage of four steps. The approved design is six stacked screens: bring papers, map, compare, file, in the utility, nothing leaves the laptop. | plan in §10.4 | High |
| **L17** | **The "where each paper comes from" band does not exist.** The four guides already exist in `data/ui/guides/` and are shown nowhere. | absent | Medium |
| **L18** | **The papers table under the statement band does not exist**, though the copy for it does (`land.papers.*`). | absent | Medium |
| **L19** | **The prefill path is generic.** `data/ui/guides/prefill.en.json` says the portal offers a prefill download once a return is open, but the real menu names were never verified. | not verified | Low |
| ~~**L20**~~ | **Closed, then overtaken.** Dark mode was checked and the sketch given its own lighter opacity. The founder then asked for the pencil to go altogether, so the hero is now a themed box with a faint grid, and the check measures the box's dark shade instead. | `journey.spec.ts` "the hero box takes the dark paper shade" | Closed |
| **L21** | **Withdrawn.** The 400 KB page weight rule was removed by the founder on 2026-10-30, so this item no longer exists. The page measures 392.4 KB; `scripts/check-budget.mjs` is no longer run by any check. | `392.4 KB`, no limit | Withdrawn |

### 10.4 The approved band order, once L16 to L18 land

| # | Band | State |
|---|---|---|
| 1 | Notice bar | built |
| 2 | Header | built (L1, L2 open) |
| 3 | Hero: line, box, dashboard | built (L15 open) |
| 4 | Source strip | built |
| 5 | Statement band plus papers table | statement built, table missing (L18) |
| 6 | Where each paper comes from (four guides) | missing (L17) |
| 7 | Screen 1, bring your papers | part of the pinned stage today |
| 8 | Screen 2, we map every entry | part of the pinned stage today |
| 9 | Screen 3, compare both rules | part of the pinned stage today |
| 10 | Screen 4, your file | part of the pinned stage today |
| 11 | Screen 5, in the government utility | missing (L16) |
| 12 | Screen 6, nothing leaves this laptop | missing (L16) |
| 13 | Form picker | built (L6 open) |
| 14 | Schedules band, centred, moving dots | built, dots missing (L10) |
| 15 | Calculator | built (L13 open) |
| 16 | Income tabs | built |
| 17 | Mistakes 2x2 with hover | built as three across (L7) |
| 18 | Price | built (L5, L8, L9 open) |
| 19 | Limits | built |
| 20 | FAQ | built |
| 21 | Closing and footer | built |

### 10.5 Why the copy pass matters more than the looks

F16 said the old page contained claims that were not true. The rebuild fixed the ones it touched and
**introduced three new ones**, because the template's own price rules promise a refund policy, a
human on email and a validated bank account, none of which exist.

Until L5 and L6 are closed, `/classic` is the only honest landing page on this site.

---

## 11. Suggested order for the landing page items

| Step | Items | Why |
|---|---|---|
| ~~1~~ | ~~L1, L2, L5, L6~~ | **Done 2026-10-30.** L1 kept see-through by founder decision, L2 was a misreading that needed no change, L5 and L6 removed untrue claims |
| 2 | L3, L4 | The stage is the page's main idea and it does not work |
| 3 | L16, L17, L18 | The six screens and the papers band are the approved structure |
| 4 | L10, L7, L9 | The look of the bands the founder called dumb (L8 is done) |
| 5 | L13, L14, L11, L12, L15, L19, L20 | The remaining details (L21 is withdrawn with the weight rule) |

---

## 12. Suggested order of work, one item at a time

Chosen so each item leaves the product honest at the end of the item, never half-rebuilt.

| Step | Item | Why this order |
|---|---|---|
| 1 | **Landing page** (the founder's pick) | It is the first thing anyone sees; it can be made honest without touching the app |
| 2 | Words: strip the jargon from every screen and the step names | Cheap, and it makes every later screenshot readable |
| 3 | One-question-at-a-time flow, with the papers answer deciding what appears | The founder's clearest single complaint |
| 4 | Field checks next to each field, plus required marks and help text | Makes the form feel like a product |
| 5 | Remove or fix the questions that do not work (F2); add bank account and PIN (F3, F5) | Stops the app producing a file that cannot be paid or used |
| 6 | Old-rules deduction questions (F4) | Makes the regime comparison trustworthy |
| 7 | Capital-gains questions, then business questions (F1) | Makes ITR-2, ITR-3 and ITR-4 reachable, and only then keeps their prices |
| 8 | Visual pass over the app screens | Last, because the structure above will change every screen |

Steps 1 to 4 can be done without touching the tax core. Steps 5 to 7 touch the core contract, so
each needs its own plan and its own tests. The landing page items are tracked separately as L1 to
L20 in §10.3.
