# ITRBridge app flow — batches 2 to 5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the AIS, make prefill income usable without double counting, give the prefill's bank
account a type so a refund has somewhere to go, and build the two readers the landing page already
promises — 26AS and the 80C/80D proofs.

**Architecture:** Nothing new. Batch 2 is a data entry plus a reader in the list that plan 1 built. Batches
4 and 5 are one reader each, in the same registry shape. **No screen changes in this plan** except one: the
bank account type has to be asked somewhere, and §3.1 puts it on Your details.

**Tech Stack:** Astro 5 · React 18 · the existing parsers · Vitest + jsdom · Playwright (founder-run).

**Spec:** `Docs/superpowers/specs/2026-10-31-itrbridge-app-flow-design.md` — §2.3 (the document list),
§3.1 (your details), §3.4 (other income and the confirm step), §3.7 (tax already paid), §5.2 (the record).

**Depends on:** `Docs/superpowers/plans/2026-11-01-itrbridge-app-flow-batches-0-1.md`. That plan builds the
document loop, `READERS`, `data/ui/documents.en.json` and the record. This plan adds entries to all three
and rebuilds none of them.

**Evidence register:** `Docs/ITRBridge-gap-register-2026-10-31.md` — **partly** closes R1 (it connects the AIS
reader; it does not prove the read is right, which needs D26), R3 (the writer and mapping; the question is
plan 3 Task 6), C3, C4. **Does not close** R2 (Task 2's scalar needs plan 3 Task 7's rows), C7 (nothing here
confirms an AIS row with the person), C9, or D26.

**One owner per register item, decided here so two plans cannot both claim it:**

| Item | Owner |
|---|---|
| R1, the AIS reader | this plan, Task 1 |
| R1, the 26AS reader | this plan, Task 4 |
| R1, the 80C/80D reader | this plan, Task 5 |
| R3, the writer and mapping | **this plan, Task 3** |
| R3, the question on screen | **plan 3, Task 6** — not here |
| R2 | **plan 3, Task 7** — not this plan |
| C7 | **nobody yet.** Reading is not confirming; the row confirmation is a batch 3 screen item |
| C3, C4 | the reader half here; the promise is true only after a real file is read |

**Scope — out:**

- The twelve section screens (§3.1–§3.9) are batch 3. Where this plan needs a screen, it names it and says
  which batch owns it.
- The engine defects E2–E6 are batch 6.
- The review chapters are batch 7.
- Payment, accounts, the ITR-3 screens.

---

## Current evidence (measured, not remembered)

Run on 2026-11-02 at `d4d92e6`.

**The AIS reader exists and nothing calls it.** `src/modules/parsers/ais.ts` exports `aisFromCsv` (`:62`),
`aisFromJson` (`:108`) and `aisFromLines` (`:139`), plus `classifyOtherSource` (`:28`) which returns `null`
for TDS/TCS so they are never counted as income. A grep of `src/ui/` for those names returns **zero** call
sites. Its own header says *"there is no public filled sample yet (D26)"*, so the reader has never been run
against a real file.

**Prefill income cannot reach the engine on its own.** Measured and recorded in R2:

| Input | Result |
|---|---|
| Prefill with interest and dividend, no rows | refused: *"Other-sources income is present but no detail rows were supplied"* |
| Prefill with those keys stripped | passes, `IncomeOthSrc: 0` |
| Rows only, no prefill, no scalars | refused: `TotalIncome … does not tie to the engine's …` |
| Prefill income **and** rows equal to it | passes, `IncomeOthSrc: 25000`, counted **once** |

There is no double count. What there is: the head is counted from the **scalar**, and a row set alone is
invisible to it.

**The prefill's bank account is thrown away.** `identityFromUse` passes the bank through, and the identity
writer refuses it with *"accountType missing - bank not written"* (`src/sections/identity/index.ts`).
Nothing asks for the type, so a person whose own prefill file carries their account still gets an empty
refund block.

**Neither new reader exists.** `grep "26AS" src/modules/parsers/` finds nothing, and there is no reader for an
80C or 80D receipt.

---

## Global Constraints

- **Document knowledge is data.** `data/ui/documents.en.json` (built in plan 1) is the only list. Adding a
  document is one entry there, one function in `READERS`, and one widening of the `DocumentKind` union. **No
  screen changes and no `if (kind === …)` anywhere.**
- **A reader never invents a figure.** Anything it cannot read is a warning naming the field, and the person
  types it instead. §6.2's three sentences are the only refusal wording.
- **Money is integer paise.** Parsers already convert at the boundary with `toPaise`; nothing in `src/ui/`
  does arithmetic on money.
- **The uploaded file is never stored.** Bytes are read and dropped; only `AisResult.rows` and the parsed
  26AS figures are kept.
- **Screen copy never lives in code.** Every sentence a screen *displays* is a key in
  `data/ui/copy.en.json`; run `npm run copy:types` after editing it. **Parser refusals are the exception, and
  they follow the house precedent**: `src/modules/parsers/form16.ts` throws English sentences, and §6.2 shows
  the reader's own words to the person. So a `NormalizeError('This does not look like a Form 26AS.')` is
  correct and is not a copy-gate violation — that gate only reads `src/ui/`.
- **Tests mirror `src/` 1:1.** A new parser gets `test/modules/parsers/<name>.test.ts`.
- **No new dependency.** CSV is split by hand; PDF text comes from `readLines`, which already exists in
  `form16.ts`; there is no OCR and this plan does not add one.
- **Every commit is green**, in this order, one command per line: `npm run copy:types`, `npx vitest run`,
  `npx tsc --noEmit`.
- **Playwright is founder-run.** Batch 2 changes one screen (Your details gains the account type), so the
  three `/app` baselines may shift. That is a founder step at the end of Task 3, not a claim made here.
- **D26 blocks trust, not the build.** No real AIS sample exists. The reader is built and tested against
  hand-written fixtures, and the screen says the read is unconfirmed until a real file has been through it.

## Review Focus

1. **A prefilled bank written with the wrong type.** The whole point of Task 3 is that the account type is
   never guessed. If it defaults to `savings`, a current account gets written as savings and the refund goes
   to the wrong place. Task 3 asks, and refuses to write the row without an answer.
2. **AIS rows arriving as facts instead of questions.** §1 principle 5. Task 2 shows the figure and asks; it
   never writes the head from the AIS without a confirm.
3. **A 26AS reader that silently drops a line it cannot parse.** The 26AS is the document that decides
   whether the tax already paid is right. A dropped line understates tax paid and shows a payable where
   there is a refund. Every unreadable line must be a warning that names it.
4. **An 80D receipt reader that reads the wrong year's premium.** Receipts are per-insurer and often carry
   several years. This is the reader most likely to be wrong, and it must show what it read per row rather
   than a single total.
5. **The document list growing without its reader.** `parseDocuments` refuses an entry with no reader, so the
   data file cannot get ahead of the code. Task 1's test pins that it still does.

---

### Task 1: The AIS joins the document flow

**Files:**
- Modify: `data/ui/documents.en.json` (one entry, third in order per §2.3)
- Modify: `src/ui/session/record.ts` (`DocumentKind` gains `'ais'`; `AisSlot` added to `DocumentSlots`)
- Modify: `src/ui/session/documents.ts` (`READERS.ais`)
- Modify: `data/ui/copy.en.json` (`documents.ais.title`, `documents.ais.help`)
- Create: `test/fixtures/ais/sample.csv` (a small hand-written AIS-shaped file, five rows)
- Test: `test/ui/session/documents.test.ts` (add cases)
- Test: `test/modules/parsers/ais.test.ts` (exists — add one case for the fixture)

**Interfaces:**
- Produces: `AisSlot { name: string; rows: OtherSourcesRow[]; warnings: string[] }`
- **Also widens `DocumentRead`'s slot union.** Plan 1 declares
  `slot: Form16Slot | PrefillSlot | BrokerSlot` (lines 1660 and 1887); adding a fourth kind without adding
  `AisSlot` to that union does not compile. The durable fix, and the one this plan takes: change plan 1's
  union to `DocumentSlots[keyof DocumentSlots]`, so a new slot type is picked up from the record and the union
  is never edited again. That one-line change is the first step of this task.
- Produces: `READERS.ais` — tries CSV, then JSON, then PDF text, in that order, and reports which one worked.

**Why the order is CSV, JSON, then PDF.** The AIS download page offers a CSV first; JSON is the API shape; the
PDF is the fallback for people who only saved that. Trying the cheapest first means the common file is read
without parsing a PDF at all. The reader decides by content, never by the file extension alone, so a
misnamed file still reads.

- [ ] **Step 1: Write the failing test**

Add to `test/ui/session/documents.test.ts`:

```ts
it('reads an AIS into rows and names what it could not read', async () => {
  const text = [
    'Description,Value',
    'Savings bank interest,12500',
    'Dividend from MFs,8000',
    'TDS on interest,2500',
  ].join('\n');

  const read = await readDocument('ais', {
    name: 'ais.csv',
    bytes: new TextEncoder().encode(text).buffer as ArrayBuffer,
  });

  expect(read.ok).toBe(true);
  if (!read.ok) return;
  const slot = read.slot as { rows: Array<{ nature: string; amount: number }>; warnings: string[] };
  expect(slot.rows).toHaveLength(2);
  // TDS is not income and must not become a row.
  expect(slot.rows.map((row) => row.nature)).not.toContain('TAX');
  expect(slot.warnings).toEqual([]);
});

it('reports a line it cannot read instead of dropping it', async () => {
  const text = ['Description,Value', 'Something new,1200'].join('\n');
  const read = await readDocument('ais', {
    name: 'ais.csv',
    bytes: new TextEncoder().encode(text).buffer as ArrayBuffer,
  });

  expect(read.ok).toBe(true);
  if (!read.ok) return;
  const slot = read.slot as { rows: unknown[]; warnings: string[] };
  expect(slot.rows).toHaveLength(0);
  expect(slot.warnings[0]).toMatch(/something new/i);
});
```

And to `test/ui/session/record.test.ts`:

```ts
it('offers the AIS, third in the data order', () => {
  expect(DOCUMENTS.map((doc) => doc.id)).toContain('ais');
});

it('still refuses a document whose reader is missing', () => {
  expect(() =>
    parseDocuments([{ id: 'form26as', titleKey: 'a.b', helpKey: 'a.b', accept: ['.pdf'] }]),
  ).toThrow(/no reader/i);
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run test/ui/session/documents.test.ts test/ui/session/record.test.ts`
Expected: FAIL — `readDocument('ais', …)` has no reader; `DOCUMENTS` does not contain `ais`.

- [ ] **Step 3: Add the data entry and the kind**

**One existing assertion must change, and it is plan 1's.** `test/ui/session/record.test.ts` pins the order to
`['form16', 'prefill', 'broker']` (plan 1, line 812). §2.3 puts the AIS third, so the assertion becomes
`['form16', 'prefill', 'ais', 'broker']`. Change it in this commit — a pinned order is there to be updated
deliberately, not bypassed.

`data/ui/documents.en.json`, between `prefill` and `broker` (§2.3's order):

```json
  {
    "id": "ais",
    "titleKey": "documents.ais.title",
    "helpKey": "documents.ais.help",
    "accept": [".csv", ".json", ".pdf"]
  },
```

`src/ui/session/record.ts`:

```ts
export type DocumentKind = 'form16' | 'prefill' | 'ais' | 'broker';

export interface AisSlot {
  name: string;
  rows: unknown[];
  warnings: string[];
}
```

`DocumentSlots` gains `ais?: AisSlot`. Copy keys:

```json
  "documents.ais.title": "Your AIS",
  "documents.ais.help": "The income the department already knows about, from your own AIS."
```

`documents.ais.help` names the guide the help panel shows; `data/ui/guides/ais.en.json` already exists.

- [ ] **Step 4: Add the reader**

In `src/ui/session/documents.ts`:

```ts
  ais: async (file) => {
    // A PDF is checked first: its bytes begin `%PDF-` and its body is full of commas, so a
    // comma test would send every real AIS to the CSV reader and return zero rows with a warning —
    // a silent empty. Then JSON, then CSV, then the PDF text.
    const head = new Uint8Array(file.bytes, 0, 4);
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    const text = new TextDecoder().decode(file.bytes);
    const { aisFromCsv, aisFromJson, aisFromLines } = await import('../../modules/parsers/ais');
    const { readLines } = await import('../../modules/parsers/form16');

    const result = isPdf
      ? aisFromLines(await readLines(file.bytes))
      : text.trimStart().startsWith('{') || text.trimStart().startsWith('[')
        ? aisFromJson(JSON.parse(text))
        : text.includes(',')
          ? aisFromCsv(text)
          : aisFromLines(await readLines(file.bytes));

    return {
      ok: true,
      slot: { name: file.name, rows: result.rows, warnings: result.warnings },
      warnings: result.warnings,
    };
  },
```

Confirm `readLines` takes an `ArrayBuffer` and returns lines, and that `aisFromLines` accepts them — both are
in `form16.ts` and `ais.ts`, and the signature must be read rather than assumed.

- [ ] **Step 5: Run them again**

Run: `npx vitest run test/ui/session/documents.test.ts test/ui/session/record.test.ts test/modules/parsers/ais.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```
git add data/ui/documents.en.json data/ui/copy.en.json src/ui/session/record.ts src/ui/session/documents.ts src/ui/session/copy.types.ts test/ui/session/documents.test.ts test/ui/session/record.test.ts test/modules/parsers/ais.test.ts
git commit -m "feat(documents): the AIS joins the loop, through the reader that was already there"
```

**What this does not prove.** No real AIS has been through this reader (D26). The screen must say the read is
unconfirmed until one has, and Task 2 carries that sentence.

---

### Task 2: Prefill income is shown, confirmed, then used

**Files:**
- Modify: `src/ui/theme/app.css` (`facts__confirm`, `facts__value`, `facts__quiet` — three classes this task
  renders, and the coverage gate fails the commit without their rules)
- Create: `data/ui/income-confirm.en.json` (which prefill key becomes which question, and its label key)
- Create: `src/ui/session/confirmIncome.ts`
- Create: `test/ui/session/confirmIncome.test.ts`
- Modify: `src/ui/scenes/facts/index.tsx` or a new scene — see below
- Modify: `data/ui/copy.en.json`
- Test: `test/ui/scenes/…` for the confirm step

**Interfaces:**
- Produces: `export function incomeQuestions(prefill: PrefillSlot | undefined): IncomeQuestion[]` — a list of
  `{ key: 'dividend' | 'interest'; labelKey: CopyKey; paise: number }`, empty when the prefill carries none.
- Produces: `export function confirmIncome(answers: ManualAnswers, questions: IncomeQuestion[]): ManualAnswers`
  — writes **both** the rows and the scalar, which is the only pairing the engine accepts.

**Why both, in one function.** R2's table is the reason. Rows alone are invisible to the head; the scalar
alone cannot be written because the schedule needs rows. The two must be written together or the filing
refuses. Putting that pairing in one tested function means no screen can get it half right.

- [ ] **Step 1: Write the failing test**

`test/ui/session/confirmIncome.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { incomeQuestions, confirmIncome } from '../../src/ui/session/confirmIncome';

const prefill = {
  name: 'prefill.json',
  raw: {},
  mapped: {},
  fragments: {},
  warnings: [],
  // The mapper puts income in `mapped`; the fixture mirrors that shape.
} as never;

describe('incomeQuestions', () => {
  it('finds nothing when the prefill carries no income', () => {
    expect(incomeQuestions(undefined)).toEqual([]);
  });

  it('reads the dividend and interest the prefill carried', () => {
    const questions = incomeQuestions({
      ...(prefill as object),
      mapped: { dividend: 800000, otherIncome: 1700000 },
    } as never);
    expect(questions.map((q) => q.key)).toEqual(['dividend', 'interest']);
    expect(questions[0].paise).toBe(800000);
  });
});

describe('confirmIncome', () => {
  it('writes the scalar and the detail together, or the filing refuses', () => {
    const next = confirmIncome({}, [
      { key: 'dividend', labelKey: 'confirm.dividend', paise: 800000 },
      { key: 'interest', labelKey: 'confirm.interest', paise: 1700000 },
    ]);
    expect(next.dividend).toBe(800000);
    expect(next.otherIncome).toBe(1700000);
  });

  it('writes nothing when the person rejects the figures', () => {
    expect(confirmIncome({}, [])).toEqual({});
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/session/confirmIncome.test.ts`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Add the binding data, then implement**

`data/ui/income-confirm.en.json`:

```json
[
  { "from": "dividend", "key": "dividend", "labelKey": "confirm.dividend" },
  { "from": "otherIncome", "key": "otherIncome", "labelKey": "confirm.interest" }
]
```

The screen renders one question per entry, so a third head in a later batch is one line here.

```ts
import bindingsJson from '../../../data/ui/income-confirm.en.json';
import type { ManualAnswers } from './answers';
import type { CopyKey } from './copy.types';
import type { PrefillSlot } from './record';

/** `data/ui/income-confirm.en.json`: which prefill key becomes which confirmed answer. */
interface IncomeBinding {
  /** The key on `PrefillSlot.mapped` the figure arrives under. */
  from: string;
  /** The `ManualAnswers` field the confirmed figure is written to. */
  key: 'dividend' | 'otherIncome';
  labelKey: CopyKey;
}

const INCOME_BINDINGS = bindingsJson as IncomeBinding[];

export interface IncomeQuestion {
  key: 'dividend' | 'interest';
  labelKey: CopyKey;
  paise: number;
}

/**
 * Only the heads the prefill can carry as income; everything else is a row the person types. The
 * list of pairs lives in data, so adding a third head in a later batch is one entry, not a third `if`.
 */
export function incomeQuestions(prefill: PrefillSlot | undefined): IncomeQuestion[] {
  const mapped = (prefill?.mapped ?? {}) as Record<string, number | undefined>;
  return INCOME_BINDINGS.flatMap((binding) => {
    const paise = mapped[binding.from];
    return paise === undefined
      ? []
      : [{ key: binding.key, labelKey: binding.labelKey, paise }];
  });
}

/**
 * The confirmed figures, written to the scalar the head is counted from.
 *
 * **This alone refuses the filing.** A non-zero other-income scalar with no `inputs.otherSources` throws
 * "Other-sources income is present but no detail rows were supplied" (orchestrator.ts:639-645), which is
 * exactly R2's defect. The rows are added in plan 3 Task 7, which owns the other-income screen; **this task
 * must not be committed as a working feature until that lands**, and its commit message says so.
 */
export function confirmIncome(answers: ManualAnswers, questions: IncomeQuestion[]): ManualAnswers {
  const next = { ...answers };
  for (const question of questions) {
    if (question.key === 'dividend') next.dividend = question.paise;
    else next.otherIncome = question.paise;
  }
  return next;
}
```

- [ ] **Step 4: Put the question on a screen**

The confirm step belongs where the other-income figures are first shown, which is §3.4 — a batch 3 screen. In
this batch, put it on the facts screen as one extra block, shown only when the prefill carries income:

```tsx
{questions.length === 0 ? null : (
  <section className="facts__confirm" data-confirm="income">
    <p className="facts__label">{copy('confirm.lead', { count: questions.length })}</p>
    {questions.map((question) => (
      <p className="facts__value" key={question.key}>
        {copy(question.labelKey)} <MoneyFig paise={question.paise} />
      </p>
    ))}
    <button type="button" className="facts__next" onClick={() => onChange({ ...current, prefillIncome: true })}>
      {copy('confirm.yes')}
    </button>
    <button type="button" className="facts__quiet" onClick={() => onChange({ ...current, prefillIncome: false })}>
      {copy('confirm.no')}
    </button>
  </section>
)}
```

**There is no new flag.** `ConfirmedState.prefillIncome` already exists (plan 1, line 976) and §5.3 gives it to
this write. When the person agrees, the runner writes `confirmed.prefillIncome: true` and merges
`confirmIncome(answers, questions)` into the answers before the compile; when they do not, it writes `false` and
the person types the figures. Do **not** add `prefillIncome` to `FilingFacts` — two flags for one fact is how
the two screens start disagreeing.

- [ ] **Step 5: Add the three classes to `app.css`**

```css
.facts__confirm { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--ledger-hairline);
  border-radius: var(--ledger-radius); background: var(--ledger-card); }
.facts__value { display: flex; gap: 8px; align-items: baseline; color: var(--ledger-ink); }
.facts__quiet { justify-self: start; padding: 10px 18px; border-radius: var(--ledger-radius);
  border: 1px solid var(--ledger-hairline); background: transparent; color: inherit;
  cursor: pointer; font: inherit; }
```

Tokens only, and only the ones the theme defines (`--ledger-hairline`, `--ledger-radius`, `--ledger-card`,
`--ledger-ink`). `app.css` is gated against a literal hex colour.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run test/ui/session/confirmIncome.test.ts test/ui/scenes/facts test/ui/theme/app-css.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```
git add src/ui/session/confirmIncome.ts test/ui/session/confirmIncome.test.ts src/ui/scenes/facts data/ui/copy.en.json data/ui/income-confirm.en.json src/ui/session/copy.types.ts src/ui/theme/app.css
git commit -m "feat(income): prefill income is shown back, and the rows wait for the other-income screen"
```

The commit message says "the rows wait", because they do: a non-zero scalar with no rows refuses the filing
until plan 3 Task 7 lands.

**The honest limit, and it is the important one.** Writing the scalar without the rows turns the facts
screen into a refusal generator. Plan 3 Task 7 must add `inputs.otherSources.rows` from the same confirmed
figures before this is called working, and that task carries the compile-and-read-back test.

This fixes the *screen* half of R2. The *engine* half
remains: a row set on its own is still invisible to the head, because `summaries.ts` counts the head from the
scalar. So a person who types their interest by hand, with no prefill, still refuses. That is a
`src/core/` change — the head should be derived from the rows when rows exist — and it belongs in batch 6
with the other engine defects. **This task must not claim R2 is closed.**

---

### Task 3: The bank account gets its type

**Files:**
- Modify: `src/ui/session/answers.ts` (carry the four bank fields; map the type to the schema enum)
- Modify: `test/ui/session/answers.test.ts`
- **No screen in this plan.** The bank question belongs on "Your details" (§3.1, spec line 676), which plan 3
  Task 6 builds. This task does the reader, the mapping and the test; plan 3 Task 6 puts the four fields on that
  screen and removes "bank account + IFSC + name + type" from its own list so the work is not done twice.

**Interfaces:**
- Produces: `ManualAnswers.bankAccountType?: 'savings' | 'current'` — the screen's own two words, mapped to the
  schema's enum in `buildManualInputs`: `savings → 'SB'`, `current → 'CA'`. `IdentityFrag.banks[].accountType`
  is `'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH'` (`src/modules/types/index.ts`), and the screen must never show a
  two-letter code.
- Produces: the writes that make the identity writer emit the row, with no `leftovers` entry.

**Where the number, IFSC and name come from.** Not from the person. The prefill already carries them into
`documents.prefill.fragments.identity.banks[0]`, and reconciliation keeps the **manual** side when both exist
(`src/core/sourceReconciliation.ts`), so writing an empty manual bank would *drop* the prefill's account. The
screen therefore seeds those three fields from the prefill slot and asks only the type. When there is no prefill
bank, it asks all four. Missing that step is how R3 stays open while looking closed.

**Why the type is asked and never defaulted.** `src/sections/identity/index.ts` refuses the bank row when
`accountType` is missing, and that refusal is correct: savings and current accounts are different codes in
the form, and a refund to the wrong one is a real problem. A default would be a guess dressed as a value.

- [ ] **Step 1: Write the failing test**

Add to `test/ui/session/answers.test.ts`:

```ts
it('writes the bank row only when the account type is known', () => {
  const withType = buildManualInputs({
    pan: 'ABCPE1234F',
    firstName: 'Ravi',
    lastName: 'Sharma',
    dob: '1990-01-15',
    bankAccount: '1234567890',
    bankIfsc: 'HDFC0001234',
    bankName: 'HDFC Bank',
    bankAccountType: 'savings',
  });
  expect(withType.manualIdentity?.banks?.[0]).toMatchObject({
    accountNumber: '1234567890',
    accountType: 'SB',
  });
});

it('leaves the bank out when the account type is missing, rather than guessing it', () => {
  const withoutType = buildManualInputs({
    pan: 'ABCPE1234F',
    bankAccount: '1234567890',
    bankIfsc: 'HDFC0001234',
    bankName: 'HDFC Bank',
  });
  expect(withoutType.manualIdentity?.banks).toBeUndefined();
});
```

The exact field names and the code the writer expects (`'SB'` or `'savings'`) must be read from
`src/sections/identity/index.ts` and `IdentityFrag` before writing this — the test above is the shape, not a
substitute for reading them.

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/session/answers.test.ts`
Expected: FAIL — `buildManualInputs` has no bank fields at all.

- [ ] **Step 3: Add the fields and the question**

`ManualAnswers` gains `bankAccount`, `bankIfsc`, `bankName`, `bankAccountType`, and `buildManualInputs`
writes `banks` only when all four are present. The screen asks all four in one block, and the account type is
a two-option select — never a text field, so an unknown code cannot be typed.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/questions`
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add src/ui/session/answers.ts src/ui/scenes/questions data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/session/answers.test.ts
git commit -m "feat(details): ask for the bank account type, so a refund has somewhere to go"
```

**Founder check:** a prefill carrying a bank account, plus the type answered, must produce a
`Refund.BankAccountDtls` with one row. Before this task it is `{}`.

---

### Task 4: The 26AS reader

**Files:**
- Create: `src/modules/parsers/statement26as.ts`
- Create: `test/modules/parsers/statement26as.test.ts`
- Create: `test/fixtures/26as/sample-lines.ts` (hand-written text lines, not a PDF)
- Modify: `data/ui/documents.en.json`, `record.ts`, `documents.ts`
- Modify: `data/ui/copy.en.json`

**Interfaces:**
- Produces: `export interface Statement26asResult { salaryTds: TdsRow[]; otherTds: TdsRow[]; tcs: TdsRow[]; advance: PaymentRow[]; selfAssessment: PaymentRow[]; warnings: string[] }`
- Produces: `export function parse26as(lines: Line[]): Statement26asResult`
- Produces: `READERS['26as']` — reads the PDF text through `readLines` and hands it to `parse26as`.

**Why lines and not a PDF in the test.** The repo has no real 26AS (`D26`, `D8`), and inventing one would be
fabrication. The reader takes **text lines**, which is what the PDF reader already produces, so the parsing
logic is fully tested and only the extraction is untested until a real file exists.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { parse26as } from '../../../src/modules/parsers/statement26as';

/** A `Line` is `{ page, y, cells }` (form16.ts:18-22); the helper keeps the fixtures honest. */
const line = (text: string): Line => ({ page: 1, y: 0, cells: [{ x: 0, text }] });

const LINES = [
  'FORM 26AS',
  'Assessment Year 2026-27',
  'PART A - Details of Tax Deducted at Source',
  'TAN Name Section TDS Amount',
  'AAAA12345B Acme Systems 192B 80000.00',
  'BBBB67890C HDFC Bank 194A 2500.00',
  'PART C - Details of Tax Collected at Source',
  'CCCC11223D Dealer 206C 1500.00',
  'PART G - Advance Tax',
  'Challan 00123 01/03/2026 40000.00',
];

describe('parse26as', () => {
  it('separates salary TDS, other TDS, TCS and advance tax', () => {
    const result = parse26as(LINES.map(line));
    expect(result.salaryTds).toHaveLength(1);
    expect(result.salaryTds[0].amount).toBe(8000000);
    expect(result.otherTds).toHaveLength(1);
    expect(result.tcs).toHaveLength(1);
    expect(result.advance).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  it('names a line it cannot place rather than dropping it', () => {
    const result = parse26as([...LINES.map(line), line('TAN Unknown 9999.00')]);
    expect(result.warnings.join(' ')).toMatch(/unknown/i);
  });

  it('refuses a document that is not a 26AS', () => {
    expect(() => parse26as([line('some other pdf')])).toThrow(/26as/i);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/modules/parsers/statement26as.test.ts`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Implement the parser**

Section-driven, because a 26AS is organised in named parts and the part is what tells a row what it is:

```ts
import { toPaise } from '../money/money';
import { NormalizeError } from './io/errors';
import type { Line } from './form16';

/**
 * A `Line` is `{ page, y, cells: { x, text }[] }` (form16.ts:13-22) — there is no `text` on the
 * line itself. Flattening the cells here is the only place that shape is known.
 */
const textOf = (line: Line): string => line.cells.map((cell) => cell.text).join(' ');

/** Only what the document prints. `name` is deliberately absent until it is read. */
export interface TdsRow {
  tan: string;
  section: string;
  amount: number;
}

export interface PaymentRow {
  challan: string;
  date: string;
  amount: number;
}

export interface Statement26asResult {
  salaryTds: TdsRow[];
  otherTds: TdsRow[];
  tcs: TdsRow[];
  advance: PaymentRow[];
  selfAssessment: PaymentRow[];
  warnings: string[];
}

/** Which part a heading starts. A row is read under the part it appears in, never guessed. */
const PART: Array<{ match: RegExp; key: keyof Statement26asResult | 'ignore' }> = [
  { match: /^PART\s*A\b/i, key: 'salaryTds' },
  { match: /^PART\s*C\b/i, key: 'tcs' },
  { match: /^PART\s*G\b/i, key: 'advance' },
  { match: /^PART\s*(B|D|E|F|H)\b/i, key: 'ignore' },
];

const MONEY_AT_END = /([\d,]+\.\d{2})\s*$/;

export function parse26as(lines: Line[]): Statement26asResult {
  const text = lines.map(textOf);
  if (!text.some((line) => /26AS/i.test(line))) {
    throw new NormalizeError('This does not look like a Form 26AS.');
  }

  const result: Statement26asResult = {
    salaryTds: [],
    otherTds: [],
    tcs: [],
    advance: [],
    selfAssessment: [],
    warnings: [],
  };

  let part: string = 'none';
  for (const line of text) {
    const heading = PART.find((entry) => entry.match.test(line.trim()));
    if (heading) {
      part = String(heading.key);
      continue;
    }
    const money = MONEY_AT_END.exec(line.trim());
    if (!money) continue;
    const amount = toPaise(money[1].replace(/,/g, ''));

    // The section is printed on the document, so it is read, never invented. A line with no
    // section token is a warning, because guessing one picks the TDS head (register E5's lesson).
    const section = /\b(192[A-Z]?|194[A-Z]?|206C[AB]?)\b/.exec(line)?.[1];
    if (part === 'salaryTds' || part === 'tcs') {
      if (section === undefined) {
        result.warnings.push(`This line names no section: ${line.trim().slice(0, 80)}`);
        continue;
      }
      const row = { tan: line.split(/\s+/)[0], section, amount };
      if (part === 'tcs') result.tcs.push(row);
      else if (/^192/.test(section)) result.salaryTds.push(row);
      else result.otherTds.push(row);
      continue;
    }
    // A payment needs a real date and a challan serial. Without both it is not a payment, and
    // pushing it would invent a credit the person never paid.
    if (part === 'advance') {
      const date = /\b(\d{2}\/\d{2}\/\d{4})\b/.exec(line)?.[1];
      const challan = line.split(/\s+/).find((word) => /^\d{3,5}$/.test(word));
      if (date === undefined || challan === undefined) {
        result.warnings.push(`This payment line is missing its date or challan: ${line.trim().slice(0, 80)}`);
        continue;
      }
      result.advance.push({ challan, date, amount });
      continue;
    }
    if (part === 'ignore') continue;
    result.warnings.push(`This line could not be placed: ${line.trim().slice(0, 80)}`);
  }

  return result;
}
```

**The warning is the point.** A 26AS line that is not placed is a figure the person paid that will not appear
in the file. That must be visible, not silent.

- [ ] **Step 4: Wire it in**

Add to `data/ui/documents.en.json` **after** `26as`'s reader exists — the entry is the last step, so the data
can never get ahead of the code:

```json
  {
    "id": "26as",
    "titleKey": "documents.26as.title",
    "helpKey": "documents.26as.help",
    "accept": [".pdf"]
  },
```

and `READERS['26as']` reads the PDF through `readLines` and calls `parse26as`. `DocumentKind` gains `'26as'`,
and `DocumentSlots` gains `statement26as?: Statement26asSlot[]`.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run test/modules/parsers/statement26as.test.ts test/ui/session/documents.test.ts test/ui/session/record.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```
git add src/modules/parsers/statement26as.ts test/modules/parsers/statement26as.test.ts test/fixtures/26as data/ui/documents.en.json data/ui/copy.en.json src/ui/session/record.ts src/ui/session/documents.ts src/ui/session/copy.types.ts test/ui/session/documents.test.ts
git commit -m "feat(papers): read a Form 26AS, and say so when a line cannot be placed"
```

**What this does not prove.** The parser is tested against hand-written lines. The PDF extraction is not
tested against a real 26AS, because none exists in the repo (`D8` is the same gap for Form 16). Before this is
called working, the founder must put a real 26AS through it — and if the layout differs, the parser changes,
not the promise on the landing page.

---

### Task 5: The 80C and 80D proof reader

**Files:**
- Create: `src/modules/parsers/deductionProof.ts`
- Create: `test/modules/parsers/deductionProof.test.ts`
- Modify: `data/ui/documents.en.json`, `record.ts`, `documents.ts`
- Modify: `data/ui/copy.en.json`

**Interfaces:**
- Produces: `export interface ProofResult { section: '80C' | '80D' | '80CCD' | 'unknown'; amount?: number; warnings: string[] }`
- Produces: `export function parseDeductionProof(lines: Line[]): ProofResult[]` — one result per receipt in the
  file, because a single PDF often holds several.
- Produces: `READERS.deductions`

**This is the reader most likely to be wrong, and the plan treats it that way.** Every insurer's receipt looks
different (register D4 says so). So it does the smallest useful thing: find a total that looks like a premium,
find which section the words around it name, and report **per receipt** with the amount and the warning. It
never sums them into one figure, because a wrong sum is worse than three right rows.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { parseDeductionProof } from '../../../src/modules/parsers/deductionProof';

describe('parseDeductionProof', () => {
  it('reads an 80C premium and names its section', () => {
    const [proof] = parseDeductionProof([
      { text: 'Life Insurance Premium Receipt' },
      { text: 'Section 80C' },
      { text: 'Premium paid 25000.00' },
    ]);
    expect(proof.section).toBe('80C');
    expect(proof.amount).toBe(2500000);
  });

  it('reads an 80D premium', () => {
    const [proof] = parseDeductionProof([
      { text: 'Health Insurance' },
      { text: 'Section 80D' },
      { text: 'Total premium 21800.00' },
    ]);
    expect(proof.section).toBe('80D');
    expect(proof.amount).toBe(2180000);
  });

  it('reports a receipt it cannot place, with no amount', () => {
    const [proof] = parseDeductionProof([{ text: 'Some receipt' }, { text: '12000.00' }]);
    expect(proof.section).toBe('unknown');
    expect(proof.amount).toBeUndefined();
    expect(proof.warnings[0]).toMatch(/cannot tell which section/i);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/modules/parsers/deductionProof.test.ts`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Implement it, small on purpose**

```ts
import { toPaise } from '../money/money';
import type { Line } from './form16';

export interface ProofResult {
  section: '80C' | '80D' | '80CCD' | 'unknown';
  amount?: number;
  warnings: string[];
}

const SECTION = [
  { match: /80\s*CCD/i, section: '80CCD' as const },
  { match: /80\s*D\b/i, section: '80D' as const },
  { match: /\b80\s*C\b/i, section: '80C' as const },
];

const MONEY = /([\d,]+\.\d{2})/;

/**
 * The smallest useful read: which section the receipt names, and the last amount on it. It is
 * deliberately not clever — a wrong guess here changes the tax, so an unreadable receipt is a
 * warning and the person types the figure.
 */
export function parseDeductionProof(lines: Line[]): ProofResult[] {
  const text = lines.map((line) => line.text);
  const section = SECTION.find((entry) => text.some((line) => entry.match.test(line)))?.section ?? 'unknown';

  let amount: number | undefined;
  for (const line of text) {
    const found = MONEY.exec(line);
    if (found) amount = toPaise(found[1].replace(/,/g, ''));
  }

  if (section === 'unknown') {
    return [{ section, warnings: ['This receipt does not say which section it belongs to, so we cannot tell which saving it is.'] }];
  }
  if (amount === undefined) {
    return [{ section, warnings: ['This receipt names a section but carries no readable amount — type the figure.'] }];
  }
  return [{ section, amount, warnings: [] }];
}
```

- [ ] **Step 4: Wire it in, data last**

Add the `deductions` entry to `data/ui/documents.en.json`, widen `DocumentKind`, add `READERS.deductions`.
The screen shows each proof as a row with its section, its amount and its warning, and the person confirms
before it reaches the savings section (batch 5's screen half is batch 3's savings screen; until then the
confirm writes to `answers`, not to a schedule).

- [ ] **Step 5: Run the tests**

Run: `npx vitest run test/modules/parsers/deductionProof.test.ts test/ui/session/documents.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```
git add src/modules/parsers/deductionProof.ts test/modules/parsers/deductionProof.test.ts data/ui/documents.en.json data/ui/copy.en.json src/ui/session/record.ts src/ui/session/documents.ts src/ui/session/copy.types.ts test/ui/session/documents.test.ts
git commit -m "feat(papers): read an 80C or 80D receipt, and say when it cannot tell which"
```

**Founder check:** the landing page's 80C/80D row and its guide step 4 promise *"the app takes the figure
either way"*. That sentence is only true once this task is done **and** a real insurer receipt has been
through it. Until then it stays a launch condition (C4), not a claim.

---

## What this plan does not close

| Item | Why it is still open |
|---|---|
| **R2's engine half** | A row set alone is still invisible to the head. The fix is in `src/core/summaries.ts` and belongs with batch 6 |
| **D26 / D2** | No real AIS sample. The reader is tested against hand-written data and is not trusted until one exists |
| **D8** | No real 26AS or Form 16 PDF. The text parsers are tested; the PDF extraction is not |
| **D4** | The 80C/80D reader will fail on receipts it does not recognise. That is by design; the fallback is typing |
| **C9** | The landing FAQ tells people to bring 26AS and proofs. True when this plan is done *and* a real file of each has been read |
| **The sections those documents feed** | Batch 3. This plan stores figures; it does not lay out a savings screen |
| **The 80G cash cap, 80D tiers, 80DD/U severity** | Batch 6. D32 is PARTIAL and this plan does not change that |

## Before the first commit

```
git status --short
npx vitest run
npx tsc --noEmit
```

Expected: `git status` shows only this plan file as untracked at the time it is written; the suite is green at
whatever count `plan 1` left; `tsc` silent.
