# ITRBridge app flow — design specification

**Status: DRAFT for founder review.** Approved section by section in conversation on 2026-10-31, then
reviewed twice by independent reviewers. Every correction from the second review was checked against
its source first and then applied. Nothing implemented. No implementation plan exists yet.

**Date:** 2026-10-31
**Amends:** nothing. This is a new spec for the `/app` flow. It sits under the existing
`Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` and does not replace it: the landing page,
the theme, the motion charter and the scene-runner architecture all stay as they are.

**Precedence:** `Docs/ITRBridge-master-blueprint-v2.md` → `Docs/ITRBridge-architecture.md` →
`Docs/ITRBridge-wedge-and-pricing.md` → execution plans → `Research/`. Where this spec and any of
those disagree, they win and this spec gets fixed.

**Evidence base:** every claim about current behaviour in this document comes from
`Docs/ITRBridge-gap-register-2026-10-31.md`, which was reviewed once by an independent reviewer and
re-checked item by item afterwards. Item numbers (E, R, S, C) refer to that register.

---

## 0. The problem this replaces

The app opens on two buttons and a dropzone, on the same screen. Clicking "I have my papers" only
saves a value; nothing changes (S1). Behind it sits one page of 22 fields plus a 3-field declaration
block, with no grouping, no required marks and no help text. Money and whole numbers are checked as
they are typed and show a message; name, address and date fields accept any text (S3). Nothing
resumes on reload (S2). The review screen builds one chapter — the taxes chapter — out of the eight
heads an ITR-1 composes; ITR-2 and ITR-4 compose nine and ITR-3 eleven (S8). The form the person is
filing is never named (S10).

This spec replaces all of that with a flow that asks one thing at a time, reads one document at a
time, and never guesses.

---

## 1. Principles

These bind every screen. Where a later section is ambiguous, these decide it.

1. **One question at a time.** A screen shows what it needs and nothing else.
2. **Never a silent empty.** A section with no data is not finished until the person says it is empty.
   Confirmed-empty and not-yet-opened are different states and look different.
3. **Never a number without a source.** Every figure carries a tag: read from a named document, or
   typed by the person. A figure with no tag does not appear.

   **The tags**, in the words shown on screen — one per document the flow actually reads:

   | Tag | Means |
   |---|---|
   | **from your Form 16** | read out of that document |
   | **from your prefill file** | read out of that document |
   | **from your AIS** | read out of that document |
   | **from your broker's file** | read out of that document |
   | **from your 26AS** | read out of that document |
   | **from your proof** | read out of an 80C or 80D receipt |
   | **you entered this** | typed by the person |
   | **still missing** | needed, and not yet supplied |

   Six document tags, one for each document in §2.3, plus the two that are not documents. A tag names
   the document it came from; there is no generic "from a document", and no tag for a document the flow
   never reads. A number with no tag is a defect, not a default.

   Three of these tags are not shown until their reader exists, which is the same condition §2.3 puts
   on the documents themselves.
4. **Never a code, never a form name, never a section number.** The person is asked about their
   salary, their house, their savings. ITR-1, 112A, 80C and ISIN are the app's problem.
5. **A document never overwrites a typed answer.** Where both exist the screen shows both and asks.
6. **Refuse out loud.** A case the app cannot build is named in plain words before the work is asked
   for, never after.
7. **Nothing leaves this device.** No request, no account, no server. Uploaded file bytes are parsed
   and discarded; only the result is kept.
8. **Resume is the default.** Opening the app restores the saved filing. Starting fresh is a choice
   that deletes, and it asks first.

---

## 2. The entry flow

Four screens before the section work begins. Only screen 3 is skipped when the person has no documents.

### 2.1 Start

One question, one answering line, two choices. No dropzone, no file input, nothing else on the screen.

> **What do you have for this year?**
> Form 16 from your employer, the portal's prefill file, or a broker's statement — whatever you
> already have.
>
> - **I have documents I can upload**
> - **I don't have them — I'll fill it in myself**

Nothing appears until one is chosen. This removes S1: the dropzone can no longer be shown to someone
who has not said they have documents.

### 2.2 The facts

Four yes/no questions on one screen, each with `yes` / `no` / `not sure`. They exist because **no
document contains these facts**, and the form cannot be decided without them.

| Question | Why it must be asked |
|---|---|
| Do you have business, freelance or professional income? | The only fact separating ITR-3 and ITR-4 from ITR-1 and ITR-2 |
| **How many houses or flats do you own?** (none / one / two / more than two) | Reveals the house section, and the count is what decides the form: more than two leaves ITR-1 and ITR-4. A yes-or-no answer cannot tell one property from three — `hpCount > 2` is the rule the engine reads |
| Did you sell any shares or mutual funds this year? | Opens the share section and decides whether capital gains exist at all. *Shares and mutual funds that pay dividends and are taxed as capital gains* — a **debt fund** is taxed at the slab rate and is refused, so the question says which it means |
| Do you have a loss carried forward from an earlier year? | ITR-1 and ITR-4 are **legally unavailable** to anyone with one (department's ITR-1 exclusion (o)). The engine does not check this today (E5, E6) |

A `not sure` answer is not a dodge: it opens a short explanation and the relevant section asks
properly later. A guessed `no` is worse than `not sure`.

**One more line belongs on this screen**, because seven of the refusals in §6.1 cannot be decided from
the four facts above and are asked nowhere else today. One checkbox line covers all seven:

> **Is any of this true for you?** Tick anything that applies.
> - I was not a resident of India for this year
> - I have income from crypto or virtual assets
> - I won money in a lottery or game show
> - I have farm income above ₹5,000
> - I file as a Hindu undivided family, not as an individual
> - I hold foreign shares, or had foreign income
> - I sold a debt fund or anything else taxed at my slab rate
> - I am not sure — show me what these mean

Each opens one sentence of explanation. Without this, a refusal arrives after ten sections of work,
which is the failure §6.1 exists to prevent.

### 2.3 Documents, one at a time

Shown only when the person chose "I have documents I can upload". One document per screen, in this
order, each with a "where to find it" panel built from the guides already in `data/ui/guides/`.

| Order | Document | Why here |
|---|---|---|
| 1 | Form 16 | The largest single source of figures |
| 2 | Portal prefill file | Fills details, address, bank and tax paid in one go |
| 3 | AIS | Interest and dividend |
| 4 | Broker statement | Share sales |
| 5 | Form 26AS | Cross-check of tax already paid |
| 6 | 80C and 80D proofs | The savings claims |

Every screen offers the same three actions: **Choose file**, **I don't have this**, **Skip**. After
an upload the screen stays and reports what was read, in plain words, using the three cases in §6.2.

Nothing advances to the next document until the person answers.

**Batch dependency:** document 3, AIS, **has a reader** — three of them, one for each shape the portal
offers — and nothing in the app calls any of them yet. Documents 5 and 6 have no reader at all: 26AS and
the 80C/80D proofs (R1). They appear in the flow only when their readers are built, in that order. The copy that promises them stays on the landing page — it describes the product being built,
and it is a launch condition, not a lie to delete (register §5).

### 2.4 The verdict

One thing to settle, then the sections.

**This screen may not name the form.** The form is chosen from the figures, and the figures do not
exist until the sections are filled and the return is computed — `selectForm` reads the taxable total.
Naming it here would be a guess, and business income entered later would contradict it within minutes.

So this screen does the part it can do honestly: it names the refusals, using the sentences in §6.1,
for every case the facts and documents have already decided. Everything else is decided after the
sections.

**The verdict sentence belongs after the first compile**, and reads:

> **You are filing ITR-1.**
> Salary, one house, and bank interest — nothing here needs a longer form.

with a quiet *"Why this form?"* that opens the reasons the engine recorded. It is shown again after
every re-run, so it always describes the figures that exist. This is what closes S10 — the form is
named, once it is known, and never before.

The facts that decide it are still collected here, because a refusal must arrive before the work:
whether there is business income, how many houses, and whether a loss is carried forward. If any is
still `not sure`, the screen says what it will assume and offers to go back and answer.

---

## 3. The sections

Twelve sections, **all always shown**, in this order. A section the person has nothing for is not
hidden: it stays in the list marked *"nothing to add"*, and can be opened again at any point.

Every one of them is **fillable by hand**, including the share section: a person with no documents at
all can type a share sale, a tax credit or a saving. The document loop only fills them faster.

| # | Section | Can be confirmed empty |
|---|---|---|
| 1 | Your details | No — always needed |
| 2 | Your salary | Yes |
| 3 | Your house | Yes |
| 4 | Your other income | Yes |
| 5 | Your shares | Yes |
| 6 | Your savings | Yes |
| 7 | Tax already paid | Yes |
| 8 | Losses | Yes |
| 9 | Business | Yes |
| 10 | Your numbers, checked (§3.10) | No |
| 11 | Check and compare | No |
| 12 | Your file | No |

**Losses and Business are separate sections**, not folded into others, and appear in that order after
the common ones.

### 3.1 Section 1 — Your details

| Field | Source | Checking |
|---|---|---|
| PAN | prefill or typed | Ten characters, `AAAAA9999A` |
| First, middle, last name | prefill or typed | |
| Date of birth | prefill or typed | A real past date; the age band is shown back (*under 60*, *senior*) |
| Email | prefill or typed | One `@`, a dot after it, no spaces |
| Mobile | prefill or typed | Ten digits starting 6–9 |
| House number, locality, city, state, PIN | prefill or typed | State from a list of names, not a code; PIN six digits |
| Bank account, IFSC, account type, bank name | prefill or typed | **Account type is asked** — the prefill carries the account but not its type, and without a type the bank row is discarded (R3) |
| Father's name, capacity, place | **always typed** | The declaration. Never mirrored from anything |
| Aadhaar linked to PAN | asked | **Optional in all four schemas** — it appears in no required list. Recorded because the government utility is expected to want it; that expectation is unverified until D46 |
| Is there a second address where post should reach you? | asked, defaults to *no* | **Required in all four schemas.** Today the file answers "no" for everyone without asking, which is a silent answer on a declaration-shaped field |
| Resident status | asked, in the §2.2 checkbox line | Decides whether the return can be built at all |

Closes S5 (no bank), S6 (no PIN), S7 and R8 (no mobile), and the state-code-as-typed-string problem.

### 3.2 Section 2 — Your salary

One block per employer, one block per Form 16.

| Field | Source |
|---|---|
| Employer name, TAN | Form 16 |
| **Employer address** | **asked** — not printed on a Form 16 |
| **Nature of employment** | **asked** — government / private / PSU, not printed |
| Salary 17(1), perquisites 17(2), profits in lieu 17(3) | Form 16 |
| Gross salary, exemptions under section 10, retirement part | Form 16 |
| Standard deduction, professional tax, employer NPS | Form 16 |

The two asked fields are what ITR-2 and ITR-3 need and a Form 16 does not carry (E7). They are shown
on every form but required only where the schedule uses them.

Multiple employers: one block per certificate. Today only the first Form 16 is read (R4); §4 fixes it.

When no Form 16 was uploaded the same fields are typed, with arithmetic checked aloud:
*"Gross salary and the three parts do not add up — ₹12,00,000 against ₹11,80,000."*

**What exists today:** the salary writer is complete and the form asks for employer name and gross salary.
The employer address and the nature of employment are asked nowhere, so ITR-2 and ITR-3 fail their own
check with *"the salary total is non-zero but no employer row is present"* (E7). The per-field checking
and the arithmetic message are new.

### 3.3 Section 3 — Your house

One block per property, ordered so a person who owns one and lives in it answers least.

| Question | Shown when |
|---|---|
| Is this the home you live in? | always |
| Rent received | let out |
| Municipal taxes paid | let out |
| Home-loan interest paid | always |
| Loan purpose, where interest is claimed | self-occupied — it decides ₹2,00,000 or ₹30,000 |
| Address, ownership share | always |

**The cap is shown, not merely applied.** Under the interest box for a self-occupied home:
*"Your ₹3,00,000 is capped at ₹2,00,000 for the home you live in. The rest cannot be claimed."*

The caps, verified against s.24(b) on 2026-10-31 and recorded as correct: **₹2,00,000** where the
person says the loan was for buying or building, **₹30,000** where they say it was not, and **no cap**
for a let-out property. The app asks for the loan purpose; it never works it out from the loan date.

A let-out loss above **₹2,00,000** is set off up to that limit and the rest carries forward
(s.71(3A), s.71B).

**Ownership share is asked and today only 100% is supported.** The engine refuses any other share with
*"only 100% ownership is supported"*, so the screen must ask it on the first property and stop there
with the sentence in §6.1, rather than letting the person fill three properties first.

**Two self-occupied loans of different kinds cannot be entered together.** One total cap covers all
self-occupied homes, so the engine refuses a mix of a purchase loan and a repair loan with
`HP_LOAN_CATEGORY_MIXED`. The screen asks the purpose once for every self-occupied property and says
why: *"Both your home loans have to fall under the same ₹2,00,000 or ₹30,000 limit. Tell us the purpose
for each, and we will tell you if they cannot be combined."*

**One number, one input.** The screen computes the net from the rows, so the person never types it.
This closes R7 in the screen, where the engine currently takes the same figure twice in two shapes
and the two can disagree without either naming house property. The engine-side half of R7 is a core
fix, and the register puts it in batch 6, not here.

**What exists today:** the house-property writer is correct and tested: its three s.24(b) caps —
₹2,00,000 for a purchase or construction loan, ₹30,000 otherwise, and none for a let-out property — and
the separate s.71(3A) limit on setting the loss off (§6 of the register). The app asks only *"house properties owned"* as a number; it asks nothing about
rent, interest, loan purpose or address, so no property row can be built. The whole screen is new.

### 3.4 Section 4 — Your other income

One row per source, with a plain nature and an amount:

| Nature shown | Engine nature |
|---|---|
| Bank interest — savings | SAV |
| Bank interest — deposit | IFD |
| Dividend | DIV |
| Interest on a tax refund | TAX |
| Family pension | FAP |
| Anything else | OTH |

**Prefill figures arrive as questions, not as facts:**

> **Your prefill file shows ₹8,000 dividend and ₹17,000 interest.**
> Is this right?
> **Yes, use these** · **No, let me type them**

This is the confirm-before-use step. It closes R2 **only if the confirmed figure is written to both
the other-income rows and the head total**. With rows alone the engine refuses with *"Other-sources
income is present but no detail rows were supplied"*; with the total alone the two can disagree. The
screen must write both.

**What exists today:** the other-sources writer is complete, and the form asks for *"Other income"* and
*"Dividend income"* as two plain amounts. Both answers make the whole filing refuse, because the app
never builds the detail rows the engine needs (R2, A3 — the same defect as F2 in the 2026-10-29
findings). So the two questions that exist today are unusable, and the confirm step is new.

### 3.5 Section 5 — Your shares

An **editable table**, one row per sale, pooled from every broker file. Rows are shown whether or not
their required cells were filled, because the engine's merge and the schedule both need them.

| Field | Where it comes from | Needed for |
|---|---|---|
| Share or fund name | broker file | display and matching |
| ISIN | **looked up from a name-to-ISIN table, to be built (§8 D1)** — never asked | the ITR-2 share schedule requires it |
| Quantity | broker file | |
| Bought on, sold on | broker file | short-term vs long-term |
| Amount bought, amount sold, charges | broker file | |

Under each row the app shows what it worked out: *"Held 14 months — long-term. Taxed at 12.5% above
₹1,25,000."*

**Name matching across brokers.** The lookup matches the printed name case- and punctuation-insensitively,
and ignores a trailing `Ltd` or `Limited`, so two spellings of one company do not become two rows.
Where two brokers print genuinely different names for one ISIN, the row is held as a visible gap and
the person is asked — the engine refuses that case outright (`CG_ISIN_NAME_CONFLICT`), and the screen
must catch it before the file is built.

**Two rules that matter, both derived from the register:**

- **Never ask for an ISIN.** ITR-2's `Schedule112A115ADType` requires `ISINCode`, and ITR-1 does not
  require it at all (R11). The app looks the code up from a bundled name-to-ISIN table, so the person
  never sees one. A name not in the table is held as a **visible** gap on that row, never guessed and
  never dropped.
- **Ask for the capital-gains report, not the plain P&L.** A broker's P&L summary produces rows with
  neither a purchase date nor an ISIN (R10). The screen says so and asks for the right export:
  *"The rows in this file have no purchase date and no ISIN, so this cannot become the share
  schedule. Download the capital-gains report from your broker instead."* The missing cells stay
  fillable, because not every broker offers a fuller export.

**The merge itself is existing, working behaviour and must not be broken.** Verified on
2026-10-31: two lots of the same ISIN merge into one row, on both ITR-1 and ITR-2, with the pre-2018
grandfathering arithmetic correct. The engine groups by ISIN plus the 31-Jan-2018 split, which is the
form's own rule.

### 3.6 Section 6 — Your savings

The old-rules claims, in one screen:

| Section | What it covers | The most the law allows | The cap reduces the tax today |
|---|---|---|---|
| 80C | provident fund, life insurance, ELSS, tuition, home-loan principal | ₹1,50,000 | **yes** |
| 80CCD(1) | your own NPS, inside the 80C limit | 10% of basic and dearness allowance | **yes**, and it needs that figure from Your salary |
| 80CCD(1B) | the extra NPS ₹50,000 | ₹50,000 | **yes** |
| 80D | health insurance, self and parents | ₹25,000, or ₹50,000 from age 60; parents by their own age | no — see below |
| 80TTA / 80TTB | interest deduction | ₹10,000, or ₹50,000 from age 60 | **yes** |
| 80E | education-loan interest | uncapped | **yes** |
| 80G | donations | 50% or 100%; cash above ₹2,000 per donee excluded | no — see below |
| 80GGA | scientific research or rural development | **not on ITR-4** | no — see below |
| 80DD, 80U | disability | ₹75,000 / ₹1,25,000 by severity | the ₹1,25,000 ceiling only |

**80TTA and 80TTB are one box, not a choice.** The distinction is the person's age, which the app
knows from the date of birth on Your details, so it shows one box and one cap and picks the right
section itself.

**What "the cap reduces the tax today" means.** It is an honest statement of the engine as it stands,
and the screen must not promise more than that. For 80D, 80G, 80GGA and 80DD/80U the amount written
into the tax computation is still the raw claim: the age tiers and the 50/100 donation split are
worked out only for the detail schedule, and the overall-deduction block takes the claim as typed.
That is D32, which is **PARTIAL**, not closed.

So on this screen, for the four rows marked *no*:

> **You claimed ₹1,00,000. This is your claim — the amount the law allows may be lower, and the
> government utility will check it when you import the file.**

And the one line that is true on every row:

> *"You claimed ₹1,80,000; the most allowed under 80C is ₹1,50,000."*

**The engine fix is recorded, not done.** Applying the 80D age tiers, the 80G rate and its cash cap,
and the 80DD/80U severity tier to the amount that reduces tax is a core change, not a screen change.
It belongs with batch 6 and it is a condition for the screen ever saying *"allowed"* on those rows.
Until then the app tells the person their figure is a claim, which is true.

**80CCD(1) needs one figure from Your salary.** The engine caps it at a share of basic and dearness
allowance and refuses without that base, so the savings screen reads it from the salary section and
says where it came from: *"₹42,000, taken from the basic pay in your Form 16."* When the salary section
has no basic pay, the NPS box is shown with that figure still missing rather than guessed.

The screen says at the top, in one sentence: *"These only reduce tax under the old rules. If the new
rules are cheaper they make no difference — you will see both on the check screen."*

**On the section names.** §7 forbids codes on screen. This screen is the one place where a statutory
name is also the only honest label — a person reading their own investment proof looks for "80C". So
the section name is shown *beside* the plain description, never instead of it: "Tax-saving
investments (80C)".

**What exists today:** every section in the table above is written, and 80C, 80CCD(1),
80CCD(1B), 80TTA/80TTB, 80E and the 80DD/80U ceiling are applied to the amount that reduces tax.
80D, 80G, 80GGA and the 80DD/80U severity tier are written but not capped — D32 is PARTIAL, and the
register's line for it stands. The app asks for **none** of these: the only deduction question is NPS,
which needs basic and dearness allowance and throws today when it is missing. So an old-rules
comparison computed today ignores every saving a person has, and can recommend the wrong regime. The
screen is new; most of the engine under it is done.

### 3.7 Section 7 — Tax already paid

| Row | Source |
|---|---|
| TDS on salary | Form 16, 26AS |
| TDS on interest or dividend | 26AS, prefill |
| TCS | 26AS, prefill |
| Advance tax | prefill, or typed — **needs the BSR code, the challan serial and the date** |
| Self-assessment tax | prefill, or typed — **same three** |

**A typed payment is three fields, not one.** The writer refuses a challan without its BSR code and
serial and skips the row with a visible leftover, so a person who types only an amount would see the
payment counted on screen and missing from the file. The screen therefore asks for all three, or
states plainly that the payment cannot be written and only the prefill can supply it.

**A cross-check, not a form — and new behaviour.** Where two documents disagree the screen shows both
and asks: *"Your Form 16 shows ₹80,000 deducted; 26AS shows ₹82,000. Which is right?"* The app never
picks.

**What exists today** is a comparison between values that arrive on the same internal path, and it
already covers four of them: **salary TDS** against the Form 16 certificate, **advance tax** and
**self-assessment tax** between the typed answers and the prefill, and the **capital-gains totals**
between the typed rows and a broker file. The bank account and the identity fields are compared the
same way. What is genuinely new is comparing anything against **26AS** — that needs the reader in §8 D3
— and **interest TDS and TCS**, which one source supplies today, so there is nothing to compare them
with. The screen that shows both sides and asks is new; the comparison behind four of its rows is not.

### 3.8 Section 8 — Losses

Three parts:

- **Loss this year** — a house-property loss above the ₹2,00,000 set-off limit
- **Brought forward** — from which year, which head, how much
- **Carried forward** — what remains after this year

This screen carries the sentence that makes E5 and E6 visible to the person:

> **Because you have a loss to carry forward, your return has to be ITR-2 or later.**
> ITR-1 cannot record a carried-forward loss.

**Until E5 and E6 are fixed, the engine may still choose ITR-1 for this person.** In that case the
result is shown as not buildable rather than trusted: the app must not present a file that contradicts
the sentence it just displayed. The sentence stays; the file waits for the engine fix in batch 6.

**What exists today:** the loss writer exists and writes Schedule CYLA, BFLA and CFL on ITR-2 and
ITR-3. The app asks no loss question at all, so nothing reaches it. And the form rule reads only
brought-forward amounts, never a loss carried forward supplied on its own (E5) or the current-year
unabsorbed house-property loss (E6), so it can choose ITR-1 for someone who cannot file it. The screen
is new; the form-rule fix is batch 6.

### 3.9 Section 9 — Business

Two shapes, and the second is refused.

**Presumptive (44AD, 44ADA)** — turnover, cash receipts, profit. The statutory floor and ceiling are
checked as the person types:

- *"Presumptive turnover needs at least ₹1,60,000 profit on ₹20,00,000 (8% of cash receipts, 6% of
  other receipts)."*
- *"Turnover above the limit for your scheme is outside the presumptive scheme: ₹2,00,00,000, or
  ₹3,00,00,000 when cash receipts are 5% or less of turnover. For a profession it is ₹50,00,000, or
  ₹75,00,000 under the same test."*

**Books (a real profit and loss)** — refused before the person starts:

> **A business with regular account books needs a full business return.**
> This version does not build one. A person filing under the presumptive scheme is supported.

This is D17, kept as a v1 refusal by founder decision.

**What exists today:** the presumptive writer is complete for the figures, on both ITR-3 and ITR-4,
including the 44AD and 44ADA caps and the minimum-profit floor, all tested. It is **not** complete for
the business itself: the business name and the nature-of-business code are not part of the input
contract, so every presumptive return carries a warning that they must be added in the utility before
validating. The app asks nothing about business income, so neither form is reachable from the screens
(E1). The screen is new; batch 8 decides whether to add those two fields, because a screen that cannot
supply them leaves the person work to finish elsewhere.

### 3.10 Section 10 — Your numbers, checked

Sections 1 to 9 collect the figures. This screen shows them back so the person can check every number
against their paper before the file is built. It comes before *Check and compare*.

**Seven chapters, in the form's own order.** The forms range from eight to eleven parts — ITR-1
composes eight, ITR-2 and ITR-4 nine, ITR-3 eleven — and this screen covers the seven that carry
figures a person can check against paper. The other parts are not repeated here: **Your details**,
**Losses** and **Business** each have their own section, where the person entered the figures and
where they are shown back with their sources.

| Chapter | Rows | Read from | Shown as |
|---|---|---|---|
| Your salary | gross, exemptions, standard deduction, professional tax, employer NPS, employer name | the salary part of the written form | one block per employer |
| Your house | rent, municipal taxes, interest, net | the house-property schedule | one row per property |
| Your other income | interest by type, dividend, family pension | the other-sources total and rows | one row per source |
| Your shares | **one row per share on ITR-2 and ITR-3; one total on ITR-1 and ITR-4** | the share schedule | see below |
| Your savings | each section claimed, and whether its cap applied | the deduction schedule | one row per section |
| Tax already paid | TDS, TCS, advance, self-assessment | the tax-paid schedules | one row per credit |
| Tax this year | tax, cess, interest, total | the tax computation | one row per figure |

**The share rows cannot be per share on every form, and the screen must not pretend otherwise.**
ITR-1 and ITR-4 have a share part with three totals and no per-share field at all; only ITR-2 and ITR-3
carry a row per share with its ISIN. So on ITR-1 and ITR-4 the shares chapter shows one total and says
so: *"This form records only the total. To check a single share, use Your shares, where you entered
them."* A per-share table on a form that stores no shares would be a figure with no source.

**Every row shows its source tag** (principle 3). A row with no source does not appear.

**The figures are read back out of the written form, never recomputed for display.** That rule
already holds for the taxes chapter and must hold for the rest: a shown figure cannot then drift from
the figure in the file you download.

**What exists today:** only the taxes chapter. The other six have no reader (S8). This is the single
largest screen to build, and it is Batch 7.

**On ITR-1 and ITR-4 the shares chapter has no per-share rows to read**, because those forms store
totals only. That is a property of the form, not a gap in the reader.

**A row the person cannot confirm** is shown with what is missing and a way to go and fix it, not a
green mark. Nothing is sealed on the person's behalf.

---

### 3.11 Section 11 — Check and compare

Both regimes, on the same numbers. Worked example, measured on the engine for a salary of ₹12,00,000
with no deductions and an age under 60:

| | Old rules | New rules |
|---|---|---|
| Total income | ₹11,50,000 | ₹11,25,000 |
| Tax | ₹1,63,800 | **₹0** (the rebate applies) |
| Difference | | **₹1,63,800 less** |

The person chooses. The engine's recommendation is shown as advice, never applied as a default on
this screen and never used to write the file: the download needs a choice, and the compare screen
starts with nothing picked.

**One honest exception.** The screen before this one — *Your numbers, checked* — has no choice to read
from, so it shows the figures for the recommended side and says so in one line: *"Shown under the new
rules, which looks cheaper for you. You choose on the next screen."* Without that line the person would
be looking at one side's numbers believing they are the only ones.

The difference is shown as a comparison of the two tax figures. While D1 is PARTIAL, the screen does
not present it as a final payable or refund figure — that waits for the 234-I citation.

**What exists today:** this screen is already built and working. `regimeCompare` shows two cards with
each side's tax and total income, a bar for each, the engine's recommendation with its reason, and a
choice the person makes — nothing pre-picked. So this section needs **no build work**. The only change
is the D1 wording above, which is part of the batch 7 plain-word pass.

### 3.12 Section 12 — Your file

The JSON download, the validation result, the utility-import guide, and the delete button.

The validation wording is fixed by §6.5: the app never claims more than its own checks can prove.

**What exists today:** the screen is built. It offers the JSON download, shows the L1 and L2 results
and L3 as pending, and carries the delete button. What it lacks is the honest sentence in §6.5 — today
it can read as a clean pass — and that wording is batch 7.

---

## 4. The document loop

The flow needs one document parsed, its result kept, and the next document offered. Today
`runFiling` takes a whole file list and compiles once (R5). This section defines the replacement.

**One document per step.**

1. The person chooses a file for the current document.
2. The file's bytes are read and passed to that document's reader.
3. The reader's result is stored under that document's slot (§5.2).
4. The bytes are discarded.
5. The screen reports what was read, in the words of §6.2.
6. The next document is offered.

**Per document:**

| Document | Reader | Writes to |
|---|---|---|
| Form 16 | `parseForm16` | `documents.form16[]` — **appended**, so several employers work (R4) |
| Prefill | `mapPrefill` | `documents.prefill` |
| AIS | `parseAisPdf`, `aisFromCsv`, `aisFromJson` | `documents.ais[]` |
| Broker | `normalizeBrokerStatement` for a statement profile, `normalizeBroker` otherwise (R9) | `documents.broker[]` — **pooled** across files |
| 26AS | to be built (§8 D3) | `documents.statement26as[]` |
| 80C / 80D proofs | to be built (§8 D4) | `documents.deductions[]` |

**Broker files must walk the statement blocks the profile declares.** The cause is narrower than a
missing reader. `brokerRowsFromWorkbook` calls `normalizeBroker` with the profile's **top-level**
columns. Both `broker_statement` profiles declare their columns per block instead, so no symbol
column is found and it throws on Upstox and Angel One (R9).

The statement reader already exists — `normalizeBrokerStatement` in
`src/modules/parsers/brokerStatement.ts`, matched by `matchStatementTables`. Measured against the real
fixtures on 2026-11-01, it reads **both statement profiles correctly**: Angel One gives rows with an
ISIN on every trade, and Upstox gives ten trades and eight charge lines, with dates and ISIN, because
the charges block is present in that file and the profile declares it. The reader refuses only when an
expected charges block is genuinely absent, and that refusal is correct — dropping charges would lose
money.

So the app fails on both brokers for one reason and one only: `brokerRowsFromWorkbook` calls
`normalizeBroker` with the profile's top-level columns and never calls `normalizeBrokerStatement`. The
work in this section is to call the reader that already exists. Nothing else, and nothing about the
charges block needs deciding.

---

## 5. The data model

### 5.1 Principles

One saved record holds everything. Every screen reads from it and writes back to it. No screen state
that matters lives only in a component.

**Never stored:** the uploaded file itself. Bytes are parsed and discarded; only the result is kept.
That is what "nothing leaves this device" means in practice, and it keeps the store small.

### 5.2 The shape

```
{
  version: 1,
  screen: 'section:salary',
  door: 'papers' | 'empty' | null,     // top level, as the store already keeps it
  facts: { business: false, house: true, shares: true, carriedLoss: false },
  answers: { ... },                    // typed values, in paise for money
  documents: {
    form16: [ ... ],                   // one entry per employer
    prefill: { raw, mapped, fragments, warnings }, // raw is what the engine is given; it maps it itself
    broker: [ ... ],                   // pooled from every workbook
    ais:     [ ... ],
    statement26as: [ ... ],
    deductions: [ ... ]
  },
  confirmed: {
    skipped: [ 'savings' ],            // sections the person said are empty
    prefillIncome: true,
    regime: 'new'
  },
  result: { ... } | null
}
```

**`confirmed.skipped` is separate from empty answers, and the separation matters.** A section
with no data and a section the person said has no data are different states. Only the second counts
as finished. This is the rule that stops E4 recurring, where income went missing while both checks
reported green.

### 5.3 Where each screen reads and writes

| Screen | Reads | Writes |
|---|---|---|
| Start | nothing | `door` |
| The facts | `facts` | the four answers, plus the checkbox line |
| Documents | `documents` | one document's result per screen |
| The verdict | `facts`, `documents` | — |
| Your details | `documents.prefill`, `answers` | `answers` |
| Your salary | `documents.form16`, `answers` | `answers` |
| Your house | `answers` | `answers` |
| Your other income | `documents.ais`, `documents.prefill`, `answers` | `answers`, `confirmed.prefillIncome` |
| Your shares | `documents.broker`, the ISIN table, `answers` | `answers` |
| Your savings | `documents.deductions`, `answers` | `answers` |
| Tax already paid | `documents.statement26as`, `documents.form16`, `documents.prefill` | `answers` |
| Losses | `answers` | `answers` |
| Business | `answers` | `answers` |
| Your numbers, checked | `result` | — |
| Check and compare | `result` | `confirmed.regime` |
| Your file | `result` | — |

### 5.4 What the engine receives

The return is built from one assembled object, never from screen state. Money becomes paise when the
answer is stored, once, and is never converted again.

**One number, one source.** Where two screens could supply the same fact, the record holds one value
shown with its tag. This is how R7 is closed in the screens.

**A document never overwrites a typed answer.** If a salary is typed and a Form 16 is then uploaded,
the screen shows both and asks which to use. Neither is silently preferred.

### 5.5 Resume

**Opening the app always restores the saved filing.** Not only a page reload: closing the browser,
closing the machine, and starting again tomorrow all open on the saved work, with every answer and
document result in place.

When a filing is already saved, the opening screen is:

> **Pick up where you left off**
> Your details, your salary, and 4 more sections are saved on this device.
>
> - **Continue** — go back to where you stopped
> - **Start a new return** — deletes what is saved

`Start a new return` asks once before deleting: *"This deletes everything saved on this device. It
cannot be undone."*

**What is restored:**

| Saved | Restored |
|---|---|
| Any screen | that screen |
| A section screen | the section, with every answer as it was |
| A document screen | the **document list**, not the document screen left on — the file is gone, so re-showing "we read 14 figures" would be a lie |
| Check and compare | the screen, with both regimes recomputed from the stored answers |
| Your file | the screen, if a result exists; otherwise the last section still open |

**The one exception.** If a result was stored but the documents behind it were not, the app says so
and asks for the documents again rather than showing figures it cannot stand behind. The existing
`runner.lost` message stays for exactly this case and no other.

**Two tests must pass before this is claimed to work:** type a PAN, reload, the PAN is there; leave on
"Your house", reload, open on "Your house". Today the first fails and the second does not exist (S2).

### 5.6 What this section does not decide

- **The IndexedDB layout.** The store keeps one record under one key today, and that is adequate. No
  migration is planned because nothing has been released, so there is no old shape to carry forward.
- **Whether the compiled result is stored at all.** It can be re-derived from the saved answers **and**
  the saved document results — not from the answers alone, because the compile also consumes the Form
  16 summary, the prefill fragments, the house-property rows, the share rows and the loss rows. Keeping
  the compiled result is a speed choice, not a correctness one. Either way §5.5's exception still
  applies.
- **How the ISIN table is loaded.** It is a bundled data file; its format is a batch 1 detail, and its
  source is still D1.
- **How a document result is versioned** if a reader changes between releases. Not a problem while
  nothing has been released; it becomes one the first time a reader's output shape changes.

---

## 6. Refusal and empty states

### 6.1 When the case is outside v1

Said as soon as the fact that decides it is known: on the verdict screen where the facts collected so
far decide it, otherwise on the section that asks for that fact. Nothing is refused after the person
has done the work.

| Case | Wording |
|---|---|
| Non-resident | *"This version handles residents only. A non-resident return needs forms this app does not build."* |
| Business on books | *"A business with regular account books needs a full business return. This version does not build one — a person filing under the presumptive scheme is supported."* |
| Crypto | *"Income from crypto or virtual assets needs its own schedule, which this version does not build."* |
| Lottery or game-show winnings | *"Winnings from a lottery or game show need their own schedule, which this version does not build."* |
| Combined F&O and intraday turnover at or above ₹1 crore | *"Trading turnover of ₹1 crore or more needs an audit before filing, which is outside this app."* |
| Presumptive turnover above the scheme's limit | *"Turnover above the limit for your scheme is outside the presumptive scheme: ₹2,00,00,000, or ₹3,00,00,000 when cash receipts are 5% or less. For a profession it is ₹50,00,000, or ₹75,00,000 under the same test."* |
| Agricultural income above ₹5,000 | *"Farm income above ₹5,000 needs a calculation this app does not do."* |
| Gains taxed at your slab rate, such as a debt fund | *"A debt fund or any other gain taxed at your slab rate has no place in this version. A person with one needs a return this app does not build."* |
| A Hindu undivided family | *"This version builds returns for individuals only. A family filing as a Hindu undivided family needs a different return."* |
| Foreign shares, foreign income or foreign assets | *"This version does not build the part of the return that declares foreign assets or foreign income."* |
| A home owned jointly with someone else | *"A home you own jointly with someone else needs the figures split by share before this app can use them."* |
| Two self-occupied home loans of different kinds | *"One limit covers all the homes you live in, so a purchase loan and a repair loan cannot be claimed together. Use the utility or a tax professional."* |

Each names the reason and stops. None pretends to work.

**Seven of these cannot be decided from the four facts in §2.2** on their own, and all seven are asked
on the one checkbox line: residence, crypto, lottery winnings, agricultural income, a Hindu undivided
family, foreign shares or income, and a gain taxed at the slab rate. Without them a refusal would
arrive after the work, which is the failure this section exists to prevent.

### 6.2 When a document cannot be read

Three distinct cases, three distinct sentences.

| Case | Wording |
|---|---|
| Not the right document | *"This does not look like a Form 16. It may be a different document, or one from another year."* |
| Right document, unreadable | *"We could not read this file. It may be a scanned copy or password-protected. Try the original download, or type the figures."* |
| Partly read | *"Read 14 figures. Two we could not read: the professional tax, and the employer's address. You can add those in Your salary."* |

Every one keeps **Skip** and **Choose another file** available, and blocks nothing.

### 6.3 When a section is empty

| State | Wording | Actions |
|---|---|---|
| Not opened | *"Nothing added yet"* | **Add details** · **Nothing to add** |
| Confirmed empty | *"Nothing to add here"* | **Change this** (quiet) |

Only the second counts as finished for the step list.

### 6.4 When the return cannot be built

> **We cannot build this return.**
> Nothing was filed and nothing was lost. Every reason is listed below, and your answers stay on this
> device.
>
> - **Back to my answers**
> - **Download my answers**
> - **Start again** — deletes what is saved

### 6.5 What the app may claim about the file

The app may not show a green tick for something it has not checked. Where a figure has no source, or a
schedule the law requires was not written (E2, E3), the file screen says exactly what was checked:

> **Your file passed our own checks.**
> Those checks cover the form's structure and its internal arithmetic. They do not replace the
> government utility's own validation, which runs when you import the file.

**That sentence cannot be shown yet, and this is why.** The screen can see the three check results and
the warnings, and nothing else. It cannot see a schedule that was silently dropped, because the step
that removes an unused schedule records nothing — which is exactly why E2 and E3 pass both checks while
Schedule AL and Schedule SI are missing. So *"exactly what was checked"* is not available to it today.

**What this section requires first**, as part of batch 6 rather than batch 7: the return must carry a
list of the checks that ran and the schedules that were left out. Only then may the screen say what was
checked. Until then it may say only what the two checks cover, and it must name them: *"The form's
structure and its internal arithmetic were checked. Nothing else was."*

---

## 7. Language

Plain words throughout. The existing ban list stands (`AGENTS.md`), and this spec adds the app's own
vocabulary:

| Never shown | Shown instead |
|---|---|
| The ledger | Your numbers |
| The gaps | A few more details |
| Needs your eyes | We cannot build this return |
| Seal this row | This looks right |
| The journey | Steps |
| Regime fight | Old rules or new rules |
| The door, the drop, assembly, the receipt | Start, add your documents, how it adds up, what I found |
| Papers | Documents, or the document's own name |

**No form names, section numbers or codes on any `/app` screen.** ITR-1, 112A, 80C and ISIN are the
app's problem, not the person's. (The landing page names all four forms deliberately; it is not
covered by this rule.) Three exceptions exist inside `/app`, each because the code is the thing the
person came for:

1. The verdict sentence *"You are filing ITR-1"* in §2.4.
2. The savings sections, named beside their plain description in §3.6.
3. The file's own name, which is what the government utility expects.

---

## 8. Dependencies that are not settled

Listed so the implementation plan cannot assume them.

| # | Dependency | State |
|---|---|---|
| D1 | The ISIN name-to-code table: its source, licence, size, matching rule and update path | **Not researched.** Founder decision is to build a table; finding it is implementation work. A name with no entry is a visible gap, never a guess |
| D2 | A real AIS sample to trust the AIS reader | D26, open |
| D3 | The 26AS reader | Does not exist. Batch 4 |
| D4 | The 80C / 80D proof reader | Does not exist, and receipt layouts differ per insurer. Batch 5 |
| D5 | The AY-2026 utility key-trees | D46, open. Blocks any claim of utility conformance, and blocks confirming E2 and E3 against the real utility |
| D6 | A real AY 2025-26 Form 16 for the browser PDF check | D8, partial |
| D7 | ~~The Upstox charges block~~ | **Withdrawn 2026-11-01.** Both statement files read correctly through `normalizeBrokerStatement`, so there is nothing to decide. The app fails only because it never calls that reader (§4) |

---

## 9. What this spec does not cover

- The landing page. It is built and its own design governs it.
- The tax engine's arithmetic, except where a screen must show a cap or a refusal.
- The theme, the motion charter and the page's visual layer. They stay as they are.
- Payment, accounts and pricing behaviour.
- The engine defects E2 to E6. They are in the gap register with their own batches; this spec only
  states what the screens may claim while they stand.

---

## 10. How this becomes work

The register's batches map onto this spec as follows.

| Batch | This spec's section | Notes |
|---|---|---|
| 0 | §5.5 | Resume: load the saved session on startup, and restore the view the person was on. The CSS-class fix that used to be listed here is done (`5744f9b`) |
| 1 | §2, §4, §5.2 | The entry flow, the document loop, the data model, the broker statement reader call (R9, R10, R11) |
| 2 | §3.4 | AIS connected, prefill income confirmed (R2), bank account written (R3) |
| 3 | §3.1–§3.7 | The typed sections with checks. §3.3 needs the core fix that R7 describes, which the register puts in batch 6, so the house section is complete only when both are done. **Losses (§3.8) moves to batch 6**, because this spec says its file must not be trusted until E5 and E6 are fixed and a batch must end honest. **Business (§3.9) belongs to batch 8 only** |
| 4 | §3.7 | The 26AS reader |
| 5 | §3.6 | The 80C/80D reader |
| 6 | §3.8 | Engine defects E2 to E6, plus the two engine items this review added: the 80D/80G caps that do not reduce tax (§3.6), and the list of checks and dropped schedules the file screen needs (§6.5). The **Losses** screen (§3.8) is built here, with the E5/E6 fix it depends on |
| 7 | §3.10, §3.11, §3.12, §7 | The review chapters (new), the D1 comparison wording, the step strip, and the plain-word pass. §3.11 is already built; only its wording changes. §3.12's honest wording waits for the batch 6 list that tells it what was checked (§6.5) |
| 8 | §3.9 | The ITR-3 screens |

**This is three plans, not one.** The entry flow and data model (batches 0–1) are one; the typed
sections and their readers (2–5) are another; the review screen and the engine fixes (6–7) are a
third. Each leaves the product honest at its end.

---

## 11. Open questions for the founder

**None that blocks the design.** Every question raised during the design was answered on 2026-10-31
and is recorded in the sections above. Four implementation choices are named in §5.6, and seven
outside dependencies in §8 — one of them withdrawn. None was decided on 2026-10-31, and none needs a
decision before batch 0:

| Question | Answer |
|---|---|
| Does the typed path build the certificate behind the scenes? | Yes |
| Is prefill income shown and confirmed before use? | Yes, and written to both the rows and the total |
| Are skipped sections hidden or shown? | Shown, always, and can be reopened |
| Are losses and business their own screens? | Yes |
| Can the same share come from several brokers and merge? | Yes, and it already does |
| How is the ISIN obtained? | Build a table; never ask the person |
| What opens on a return visit? | "Pick up where you left off" |
