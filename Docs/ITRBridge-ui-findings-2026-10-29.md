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

Asked before any work starts; each answer changes what gets built.

| # | Question | Why it matters |
|---|---|---|
| Q1 | Should the landing page show real screenshots of the app, or a drawn preview? | Real screenshots need the app screens to be finished first; a drawing can ship now and be replaced later |
| Q2 | Should the page keep the six full-screen scroll scenes, or drop them for a normal page with sections? | The scenes are the main reason the page feels unlike the reference and cannot work without JavaScript |
| Q3 | Until ITR-3 and ITR-4 are reachable from the app, should their prices stay on the page? | Keeping them repeats F15; removing them makes the page honest but smaller |
| Q4 | For the bank account and PIN code gaps (F3, F5): ask these questions now, or fix them when the app rebuild reaches that screen? | Asking now makes the downloaded file usable; it adds two questions to the current form |
| Q5 | Is `open-design.ai` the standard for the landing page only, or for the app screens too? | The app needs a form-first look, not a marketing look |

---

## 10. Suggested order of work, one item at a time

Chosen so each item leaves the product honest at the end of the item, never half-rebuilt.

| Step | Item | Why this order |
|---|---|---|
| 1 | **Landing page** (this was the founder's pick) | It is the first thing anyone sees; it can be made honest without touching the app |
| 2 | Words: strip the jargon from every screen and the step names | Cheap, and it makes every later screenshot readable |
| 3 | One-question-at-a-time flow, with the papers answer deciding what appears | The founder's clearest single complaint |
| 4 | Field checks next to each field, plus required marks and help text | Makes the form feel like a product |
| 5 | Remove or fix the questions that do not work (F2); add bank account and PIN (F3, F5) | Stops the app producing a file that cannot be paid or used |
| 6 | Old-rules deduction questions (F4) | Makes the regime comparison trustworthy |
| 7 | Capital-gains questions, then business questions (F1) | Makes ITR-2, ITR-3 and ITR-4 reachable, and only then keeps their prices |
| 8 | Visual pass over the app screens | Last, because the structure above will change every screen |

Steps 1–4 can be done without touching the tax core. Steps 5–7 touch the core contract, so each
needs its own plan and its own tests.
